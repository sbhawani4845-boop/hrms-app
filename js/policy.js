/* =========================================================
   HR policy rules: leave credit, items issued per role, increments.
   Pure functions: no DOM, no storage.
   ========================================================= */
(function (HR) {
  "use strict";

  /* ================= leave credit ================= */
  // perYear: days in a calendar year · credit: when they are added · carry: most days kept into the next year
  // maxAtOnce: longest single request (0 = no limit) · notice: days ahead to apply · proRata: new joiners get the rest of the year only
  var LEAVE_DEFAULTS = {
    CL: { perYear: 12, credit: "monthly", carry: 0, maxAtOnce: 3, notice: 1, proRata: true },
    SL: { perYear: 12, credit: "monthly", carry: 0, maxAtOnce: 0, notice: 0, proRata: true },
    EL: { perYear: 18, credit: "monthly", carry: 30, maxAtOnce: 0, notice: 7, proRata: true }
  };
  var CREDIT = { monthly: { n: 12, label: "1st of every month" }, quarterly: { n: 4, label: "1st of Jan, Apr, Jul, Oct" }, yearly: { n: 1, label: "1 January, all at once" } };
  var TYPES = ["CL", "SL", "EL"];

  function leaveRules(company) {
    var r = (company && company.leaveRules) || {}, out = {};
    TYPES.forEach(function (t) { out[t] = Object.assign({}, LEAVE_DEFAULTS[t], r[t] || {}); });
    return out;
  }
  function r2(n) { return Math.round(n * 100) / 100; }
  // which credit period a date falls in: "2026-12" (monthly), "2026-Q4" (quarterly), "2026" (yearly)
  function periodOf(date, credit) {
    var d = new Date(date), y = d.getFullYear(), m = d.getMonth();
    if (credit === "yearly") return String(y);
    if (credit === "quarterly") return y + "-Q" + (Math.floor(m / 3) + 1);
    return y + "-" + String(m + 1).padStart(2, "0");
  }
  function periodStart(key) {
    var p = key.split("-"), y = +p[0];
    if (p.length === 1) return new Date(y, 0, 1);
    if (p[1][0] === "Q") return new Date(y, (+p[1].slice(1) - 1) * 3, 1);
    return new Date(y, +p[1] - 1, 1);
  }
  function nextPeriod(key, credit) {
    var d = periodStart(key);
    d.setMonth(d.getMonth() + (credit === "yearly" ? 12 : credit === "quarterly" ? 3 : 1));
    return periodOf(d, credit);
  }
  function perCredit(rule) { return r2(rule.perYear / CREDIT[rule.credit].n); }

  // Opening balance for someone joining on doj: this period's credit (if joined in its first half) or a pro-rata share for yearly credit.
  // Someone who joined before this month (existing staff being loaded) starts earning from this month; HR enters their real balance.
  function openingLeave(company, doj, today) {
    var rules = leaveRules(company), j = HR.att.parseKey(doj), now = today || new Date(), m1 = new Date(now.getFullYear(), now.getMonth(), 1), bal = { _cr: {} };
    if (j < m1) j = m1;
    TYPES.forEach(function (t) {
      var r = rules[t], amt = perCredit(r), mid = j.getDate() > 15 ? 1 : 0;
      if (r.proRata) {
        if (r.credit === "monthly") amt = mid ? 0 : amt;
        else if (r.credit === "quarterly") amt = r2(r.perYear / 12 * (3 - j.getMonth() % 3 - mid));
        else amt = r2(r.perYear / 12 * (12 - j.getMonth() - mid));
      }
      bal[t] = Math.max(0, amt); bal._cr[t] = periodOf(j, r.credit);
    });
    return bal;
  }

  // Credit every period that has started since the last credit. Year change: balances above "carry" lapse first.
  // Returns [{empId, type, days, lapsed, period}] and updates employees in place.
  function accrue(data, today) {
    var rules = leaveRules(data.company), now = today || new Date(), out = [];
    (data.employees || []).forEach(function (e) {
      if (e.status === "exited") return;
      e.leave = e.leave || {}; e.leave._cr = e.leave._cr || {};
      TYPES.forEach(function (t) {
        var r = rules[t], cur = periodOf(now, r.credit);
        if (!e.leave._cr[t]) { e.leave._cr[t] = cur; return; } // first run: today's balances already include this period
        var guard = 0;
        while (e.leave._cr[t] < cur && guard++ < 60) {
          var p = nextPeriod(e.leave._cr[t], r.credit), lapsed = 0;
          if (String(periodStart(p).getFullYear()) !== String(periodStart(e.leave._cr[t]).getFullYear())) {
            var b = e.leave[t] || 0; if (b > r.carry) { lapsed = r2(b - r.carry); e.leave[t] = r.carry; }
          }
          var add = perCredit(r);
          e.leave[t] = r2((e.leave[t] || 0) + add); e.leave._cr[t] = p;
          out.push({ empId: e.id, type: t, days: add, lapsed: lapsed, period: p });
        }
      });
    });
    return out;
  }

  function nextCreditDate(rule, today) { var now = today || new Date(); return periodStart(nextPeriod(periodOf(now, rule.credit), rule.credit)); }

  function leavePolicyText(company) {
    var r = leaveRules(company), N = HR.att.LEAVE_TYPES;
    var lines = ["Leave year: January to December."];
    TYPES.forEach(function (t) {
      var x = r[t];
      lines.push(N[t] + ": " + x.perYear + " days a year, credited " + (x.credit === "yearly" ? "on 1 January" : x.credit === "quarterly" ? perCredit(x) + " days on the 1st of every quarter" : perCredit(x) + " day(s) on the 1st of every month") + "." +
        (x.carry ? " Up to " + x.carry + " unused days carry forward to the next year." : " Unused days lapse on 31 December.") +
        (x.maxAtOnce ? " At most " + x.maxAtOnce + " days at a time." : "") + (x.notice ? " Apply at least " + x.notice + " day(s) ahead." : ""));
    });
    lines.push("New joiners get leave from the month they join" + (r.CL.proRata ? " (joining after the 15th starts from the next month)." : "."));
    lines.push("Leave without approval is treated as loss of pay.");
    return lines.join("\n");
  }

  /* ================= items issued per role ================= */
  // [item, qty, every N months (0 = once, at joining), returnable on exit]
  var KITS = {
    office: [["ID card", 1, 0, true], ["Laptop", 1, 36, true], ["Welcome kit", 1, 0, false]],
    sales: [["ID card", 1, 0, true], ["Laptop", 1, 36, true], ["SIM card", 1, 0, true], ["Visiting cards (box)", 1, 6, false]],
    floor: [["ID card", 1, 0, true], ["Uniform", 2, 6, false], ["Safety shoes", 1, 12, false], ["Helmet", 1, 24, true]],
    operator: [["ID card", 1, 0, true], ["Uniform", 2, 6, false], ["Safety shoes", 1, 12, false], ["Helmet", 1, 24, true], ["Gloves (pairs)", 4, 1, false]],
    retail: [["ID card", 1, 0, true], ["Uniform", 2, 6, false], ["Name badge", 1, 0, true]],
    warehouse: [["ID card", 1, 0, true], ["Uniform", 2, 6, false], ["Safety shoes", 1, 12, false]]
  };
  var KIT_OF = { prodop: "operator", prodsup: "floor", quality: "floor", maint: "operator", store: "warehouse", logistics: "warehouse", retail: "retail", storemgr: "retail", sales: "sales", saleshead: "sales" };
  function kitFor(kraKey) {
    return (KITS[KIT_OF[kraKey] || "office"]).map(function (k, i) { return { id: "kit" + i, item: k[0], qty: k[1], every: k[2], returnable: k[3] }; });
  }
  function guessKit(title) {
    var t = String(title || "");
    if (/operator|technician|maintenance/i.test(t)) return kitFor("prodop");
    if (/supervisor|inspector|quality|production/i.test(t)) return kitFor("prodsup");
    if (/store ?keeper|logistic|warehouse|dispatch/i.test(t)) return kitFor("store");
    if (/retail|cashier|store manager|associate/i.test(t)) return kitFor("retail");
    if (/sales/i.test(t)) return kitFor("sales");
    return kitFor("office");
  }
  function addMonths(key, n) { var d = HR.att.parseKey(key); d.setMonth(d.getMonth() + n); return HR.att.dkey(d); }
  function everyLabel(n) { return !n ? "Once, at joining" : n === 1 ? "Every month" : n === 12 ? "Every year" : n % 12 === 0 ? "Every " + n / 12 + " years" : "Every " + n + " months"; }

  // What is due now: never issued, or the last issue is older than "every"
  function dueItems(data, today) {
    var tk = HR.att.dkey(today || new Date()), out = [];
    (data.employees || []).forEach(function (e) {
      if (e.status !== "active" || e.doj > tk) return;
      var role = HR.engine.findById(data.roles, e.roleId); if (!role || !role.kit) return;
      role.kit.forEach(function (k) {
        var last = (data.issues || []).filter(function (x) { return x.empId === e.id && x.item === k.item; }).sort(function (a, b) { return a.issuedOn < b.issuedOn ? 1 : -1; })[0];
        var due = !last ? e.doj : k.every ? addMonths(last.issuedOn, k.every) : null;
        if (due && due <= tk) out.push({ empId: e.id, item: k.item, qty: k.qty, every: k.every, returnable: k.returnable, due: due, last: last ? last.issuedOn : null });
      });
    });
    return out;
  }
  function toReturn(data, empId) { return (data.issues || []).filter(function (x) { return x.empId === empId && x.returnable && !x.returnedOn; }); }

  /* ================= increments ================= */
  var MATRIX = { 5: 15, 4: 10, 3: 7, 2: 3, 1: 0 };
  function incrementRules(company) {
    var c = (company && company.increment) || {};
    return { matrix: Object.assign({}, MATRIX, c.matrix || {}), minMonths: c.minMonths == null ? 6 : c.minMonths, defaultStars: c.defaultStars || 3 };
  }
  function nextApril(today) { var d = today || new Date(), y = d.getMonth() >= 3 ? d.getFullYear() + 1 : d.getFullYear(); return HR.att.dkey(new Date(y, 3, 1)); }
  function monthsBetween(a, b) { var x = HR.att.parseKey(a), y = HR.att.parseKey(b); return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth() - (y.getDate() < x.getDate() ? 1 : 0); }

  // Suggested increment for every active employee, from their rating and the matrix
  function incrementPlan(data, effective) {
    var R = incrementRules(data.company), lines = [];
    (data.employees || []).forEach(function (e) {
      if (e.status !== "active" || !(Number(e.ctc) > 0)) return;
      var role = HR.engine.findById(data.roles, e.roleId);
      var fin = (data.reviews || []).filter(function (r) { return r.empId === e.id && r.status === "final" && r.stars; }).sort(function (a, b) { return a.period < b.period ? 1 : -1; })[0];
      var stars, src;
      if (fin) { stars = fin.stars; src = "final review " + fin.period; }
      else {
        var dr = (data.reviews || []).filter(function (r) { return r.empId === e.id; }).sort(function (a, b) { return a.period < b.period ? 1 : -1; })[0];
        var sc = HR.docs.scorecard(role, dr ? dr.actuals : {});
        if (sc.overall != null) { stars = sc.rating.stars; src = "KPI score " + sc.overall + " (review not final)"; }
        else { stars = R.defaultStars; src = "no review — default " + R.defaultStars + "★"; }
      }
      var months = monthsBetween(e.doj, effective), note = [], pct = R.matrix[stars] || 0;
      if (months < R.minMonths) { pct = 0; note.push("joined " + Math.max(0, months) + " month(s) before; needs " + R.minMonths); }
      var newCtc = Math.round(e.ctc * (1 + pct / 100) / 1000) * 1000;
      if (role && role.ctcMax && newCtc > role.ctcMax && pct > 0) { note.push("above role band max " + HR.docs.lakh(role.ctcMax)); }
      if (role && role.ctcMin && newCtc < role.ctcMin) { note.push("below role band min " + HR.docs.lakh(role.ctcMin)); }
      lines.push({ empId: e.id, stars: stars, src: src, oldCtc: e.ctc, pct: pct, newCtc: newCtc, note: note.join(" · ") });
    });
    return lines;
  }
  function planTotals(lines) {
    var o = lines.reduce(function (s, l) { return s + l.oldCtc; }, 0), n = lines.reduce(function (s, l) { return s + l.newCtc; }, 0);
    return { old: o, new: n, increase: n - o, pct: o ? Math.round((n - o) / o * 1000) / 10 : 0, count: lines.filter(function (l) { return l.newCtc !== l.oldCtc; }).length };
  }

  HR.pol = { LEAVE_DEFAULTS: LEAVE_DEFAULTS, CREDIT: CREDIT, TYPES: TYPES, leaveRules: leaveRules, periodOf: periodOf, perCredit: perCredit, openingLeave: openingLeave, accrue: accrue,
    nextCreditDate: nextCreditDate, leavePolicyText: leavePolicyText,
    kitFor: kitFor, guessKit: guessKit, dueItems: dueItems, toReturn: toReturn, everyLabel: everyLabel, addMonths: addMonths,
    MATRIX: MATRIX, incrementRules: incrementRules, nextApril: nextApril, monthsBetween: monthsBetween, incrementPlan: incrementPlan, planTotals: planTotals };
})(window.HR = window.HR || {});
