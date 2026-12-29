/* =========================================================
   Payroll rules (India, simplified — verify with your CA before real use):
   - Structure from annual CTC: Basic 40%, HRA 50% (metro) / 40% of Basic, rest Special
   - PF 12% of Basic capped at ₹15,000 wage (employee + employer)
   - ESI when monthly gross ≤ ₹21,000: 0.75% employee, 3.25% employer
   - Professional tax by state (Karnataka, Maharashtra, others nil here)
   - TDS: new regime FY 2025-26 slabs, ₹75,000 standard deduction, 87A rebate to ₹12 L, 4% cess
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine;
  var PF_CAP = 15000, ESI_LIMIT = 21000;

  function r0(n) { return Math.round(n); }

  function structure(ctc, city) {
    var m = (Number(ctc) || 0) / 12;
    var basic = r0(m * 0.4);
    var erPF = r0(Math.min(basic, PF_CAP) * 0.12);
    var gross = m - erPF, erESI = 0;
    if (gross <= ESI_LIMIT) { gross = gross / 1.0325; erESI = r0(gross * 0.0325); }
    gross = r0(gross);
    var hra = r0(basic * (HR.org.isMetro(city) ? 0.5 : 0.4));
    var special = Math.max(0, gross - basic - hra);
    return { monthlyCTC: r0(m), basic: basic, hra: hra, special: special, gross: basic + hra + special, erPF: erPF, erESI: erESI };
  }

  function professionalTax(state, gross, month) {
    if (state === "Karnataka") return gross >= 25000 ? 200 : 0;
    if (state === "Maharashtra") { if (gross <= 7500) return 0; if (gross <= 10000) return 175; return month === 1 ? 300 : 200; }
    if (state === "West Bengal") return gross > 40000 ? 200 : gross > 25000 ? 150 : gross > 15000 ? 130 : gross > 10000 ? 110 : 0;
    if (state === "Tamil Nadu") return gross > 21000 ? 208 : 0;
    if (state === "Telangana") return gross > 20000 ? 200 : gross > 15000 ? 150 : 0;
    if (state === "Gujarat") return gross >= 12000 ? 200 : 0;
    return 0;
  }

  // Annual income tax, new regime FY 2025-26
  function annualTax(taxable) {
    var slabs = [[400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15], [2000000, 0.20], [2400000, 0.25], [Infinity, 0.30]];
    var tax = 0, prev = 0;
    slabs.forEach(function (s) { if (taxable > prev) tax += (Math.min(taxable, s[0]) - prev) * s[1]; prev = s[0]; });
    if (taxable <= 1200000) tax = 0; // section 87A rebate
    else tax = Math.min(tax, taxable - 1200000); // marginal relief just above ₹12 L
    return r0(tax * 1.04);
  }

  // One employee, one month
  function computeLine(emp, year, month, data) {
    var branch = E.findById(data.branches, emp.branchId) || {};
    var st = structure(emp.ctc, branch.city);
    var att = HR.att.monthSummary(emp, year, month, data);
    var days = att.total, paid = Math.max(0, att.paidDays), f = days ? paid / days : 0;
    var earn = { basic: r0(st.basic * f), hra: r0(st.hra * f), special: r0(st.special * f) };
    var gross = earn.basic + earn.hra + earn.special;
    var adj = 0; // one-off bonus (+) or recovery (−), edited on the run
    var mk = year + "-" + String(month + 1).padStart(2, "0");
    var claims = HR.claims ? HR.claims.dueInRun(data, emp.id, mk) : [];
    var reimb = claims.reduce(function (s, c) { return s + (Number(c.approvedAmount) || 0); }, 0); // approved expense claims, not taxed
    var pf = r0(Math.min(earn.basic, PF_CAP) * 0.12);
    var esi = st.erESI ? Math.ceil(gross * 0.0075) : 0;
    var pt = professionalTax(branch.state, gross, month);
    var taxable = Math.max(0, st.gross * 12 - 75000);
    var tds = r0(annualTax(taxable) / 12);
    var ded = pf + esi + pt + tds;
    var line = { empId: emp.id, code: emp.code, name: emp.name, days: days, paidDays: paid, lop: att.lopDays, missing: att.missing,
      earn: earn, gross: gross, adj: adj, reimb: reimb, claimIds: claims.map(function (c) { return c.id; }), pf: pf, esi: esi, pt: pt, tds: tds, deductions: ded, net: gross + adj + reimb - ded,
      erPF: r0(Math.min(earn.basic, PF_CAP) * 0.12), erESI: st.erESI ? r0(gross * 0.0325) : 0, hold: false, errors: [], flags: [] };
    line.cost = line.gross + line.adj + line.reimb + line.erPF + line.erESI;
    if (claims.length) line.flags.push(claims.length + " claim(s) · " + HR.docs.inr(reimb));
    if (!emp.ctc) line.errors.push("No CTC set");
    if (!emp.bank || !emp.bank.acc || !emp.bank.ifsc) line.errors.push("Bank account missing");
    if (tds > 0 && !emp.pan) line.errors.push("PAN missing (TDS applies)");
    if (att.lopDays > 0) line.flags.push(att.lopDays + " LOP day(s)");
    if (att.missing > 0) line.flags.push(att.missing + " missing punch(es)");
    if (att.notJoined > 0) line.flags.push("Joined mid-month");
    return line;
  }

  function computeRun(year, month, data) {
    var key = year + "-" + String(month + 1).padStart(2, "0");
    var last = (data.payruns || []).filter(function (p) { return p.status === "approved" && p.month < key; }).sort(function (a, b) { return a.month < b.month ? 1 : -1; })[0];
    var lines = data.employees.filter(function (e) {
      if (e.status === "exited" || e.status === "onboarding") return false;
      return !e.doj || e.doj <= key + "-31";
    }).map(function (e) {
      var l = computeLine(e, year, month, data);
      var prev = last && last.lines.filter(function (x) { return x.empId === e.id; })[0];
      if (prev && prev.net && Math.abs(l.net - prev.net) / prev.net > 0.15) l.flags.push("Net pay " + (l.net > prev.net ? "up" : "down") + " " + Math.round(Math.abs(l.net - prev.net) / prev.net * 100) + "% vs " + last.month);
      if (!prev && last) l.flags.push("First salary");
      return l;
    });
    return { month: key, lines: lines, totals: totals(lines) };
  }

  function totals(lines) {
    return lines.filter(function (l) { return !l.hold; }).reduce(function (t, l) {
      t.gross += l.gross + l.adj; t.net += l.net; t.reimb += l.reimb || 0; t.pf += l.pf + l.erPF; t.esi += l.esi + l.erESI; t.pt += l.pt; t.tds += l.tds; t.cost += l.cost; t.count++; return t;
    }, { gross: 0, net: 0, reimb: 0, pf: 0, esi: 0, pt: 0, tds: 0, cost: 0, count: 0 });
  }

  function blocking(run) { return run.lines.filter(function (l) { return !l.hold && l.errors.length; }); }

  HR.pay = { structure: structure, professionalTax: professionalTax, annualTax: annualTax, computeLine: computeLine, computeRun: computeRun, totals: totals, blocking: blocking };
})(window.HR = window.HR || {});
