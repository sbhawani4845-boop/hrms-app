/* =========================================================
   Payroll: the system prepares the month from CTC + attendance (LOP),
   flags anything unusual, blocks missing bank/PAN; you approve.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$, E = HR.engine, S = HR.service;
  var sel = null, edits = {}; // edits[month][empId] = { hold, adj }

  function defMonth() {
    var p = HR.service.pending().filter(function (s) { return s.type === "payroll"; })[0];
    if (p) return { y: p.year, m: p.mon };
    var n = new Date(); return { y: n.getFullYear(), m: n.getMonth() };
  }
  function key(m) { return m.y + "-" + String(m.m + 1).padStart(2, "0"); }
  function label(m) { return new Date(m.y, m.m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" }); }
  function approvedRun(k) { return h.D().payruns.filter(function (p) { return p.month === k && p.status === "approved"; })[0]; }

  function draft() {
    var k = key(sel), run = S.computeRun(sel.y, sel.m), ed = edits[k] || {};
    run.lines.forEach(function (l) { var x = ed[l.empId]; if (x) { l.hold = !!x.hold; l.adj = Number(x.adj) || 0; l.net = l.gross + l.adj + (l.reimb || 0) - l.deductions; l.cost = l.gross + l.adj + (l.reimb || 0) + l.erPF + l.erESI; } });
    run.totals = HR.pay.totals(run.lines);
    return run;
  }

  function totalsBar(t) {
    return '<section class="kpis">' + [["Net pay", h.inr(t.net)], ["Gross", h.inr(t.gross)], ["Cost to company", h.inr(t.cost)], ["Employees paid", t.count]]
      .map(function (k) { return '<div class="kpi"><b>' + k[1] + "</b><span>" + k[0] + "</span></div>"; }).join("") + "</section>" +
      '<p class="small muted">Statutory: PF ' + h.inr(t.pf) + " (employee + employer) · ESI " + h.inr(t.esi) + " · Professional tax " + h.inr(t.pt) + " · TDS " + h.inr(t.tds) + (t.reimb ? " · Expense claims paid " + h.inr(t.reimb) + " (not taxed)" : "") + "</p>";
  }

  function table(run, editable) {
    return '<div class="card table-wrap"><table class="pay"><thead><tr>' + (editable ? "<th>Hold</th>" : "") + '<th>Employee</th><th>Paid days</th><th>Gross</th><th>Bonus / recovery</th><th>Claims</th><th>PF</th><th>ESI</th><th>PT</th><th>TDS</th><th>Net</th><th>Checks</th>' + (editable ? "" : "<th></th>") + "</tr></thead><tbody>" +
      run.lines.map(function (l) {
        var issues = l.errors.map(function (x) { return '<span class="tag bad-tag">' + esc(x) + "</span>"; }).join("") + l.flags.map(function (x) { return '<span class="tag warn">' + esc(x) + "</span>"; }).join("");
        return '<tr class="' + (l.hold ? "held" : "") + '">' + (editable ? '<td><input type="checkbox" data-hold="' + l.empId + '"' + (l.hold ? " checked" : "") + "></td>" : "") +
          '<td class="nowrap"><b>' + esc(l.name) + '</b> <span class="muted small">' + esc(l.code) + "</span></td><td>" + l.paidDays + "/" + l.days + (l.lop ? ' <span class="bad small">−' + l.lop + "</span>" : "") +
          "</td><td>" + h.inr(l.gross) + "</td><td>" + (editable ? '<input type="number" class="short" data-adj="' + l.empId + '" value="' + (l.adj || "") + '" placeholder="0">' : (l.adj ? h.inr(l.adj) : "—")) +
          "</td><td>" + (l.reimb ? h.inr(l.reimb) : "—") + "</td><td>" + h.inr(l.pf) + "</td><td>" + (l.esi ? h.inr(l.esi) : "—") + "</td><td>" + (l.pt ? h.inr(l.pt) : "—") + "</td><td>" + (l.tds ? h.inr(l.tds) : "—") + "</td><td><b>" + (l.hold ? "On hold" : h.inr(l.net)) + "</b></td>" +
          '<td class="checks">' + (issues || '<span class="ok-text small">✓</span>') + (l.errors.length ? ' <button class="link small" data-fix="' + l.empId + '">Fix</button>' : "") + "</td>" +
          (editable ? "" : '<td><button class="btn btn-ghost btn-sm" data-slip="' + l.empId + '"' + (l.hold ? " disabled" : "") + ">Payslip</button></td>") + "</tr>";
      }).join("") + "</tbody></table></div>";
  }

  function viewRun() {
    var k = key(sel), done = approvedRun(k);
    var nav = '<div class="toolbar"><button class="btn btn-ghost btn-sm" id="pmPrev">‹</button><b>' + label(sel) + '</b><button class="btn btn-ghost btn-sm" id="pmNext">›</button>' +
      (done ? '<span class="tag ok">Approved by ' + esc(done.approvedBy) + " · " + h.fmtAgo(done.approvedAt) + "</span>" : '<span class="tag warn">Draft — prepared by the system</span>') + "</div>";
    if (done) {
      return nav + totalsBar(done.totals) + '<div class="btn-row"><button class="btn btn-ghost btn-sm" id="bankFile">Bank transfer file</button><button class="btn btn-ghost btn-sm" id="statFile">PF / ESI / PT / TDS summary</button><button class="btn btn-ghost btn-sm" id="rerun">Re-open for changes</button></div>' + table(done, false);
    }
    var run = draft(), block = HR.pay.blocking(run);
    var future = new Date(sel.y, sel.m, 1) > new Date();
    return nav + (future ? '<div class="card info-card">This month has not started yet.</div>' :
      totalsBar(run.totals) + (block.length ? h.errorBox(block.map(function (l) { return l.name + ": " + l.errors.join(", "); }), "Fix or hold these before approving") : "") +
      '<p class="hint">Salaries come from CTC; paid days come from attendance (absences, half days and leave without pay). Tick Hold to keep someone out of this run.</p>' + table(run, true) +
      '<div class="form-actions"><button class="btn btn-primary" id="approveRun"' + (block.length ? " disabled" : "") + ">✓ Approve " + label(sel) + " payroll</button></div>");
  }

  function viewStructures() {
    var d = h.D();
    return '<p class="muted small">Monthly split made from annual CTC: Basic 40%, HRA 50% of Basic in metros (40% elsewhere), the rest Special allowance; employer PF and ESI come out of CTC.</p>' +
      '<div class="card table-wrap"><table><thead><tr><th>Employee</th><th>CTC</th><th>Basic</th><th>HRA</th><th>Special</th><th>Gross</th><th>Employer PF</th><th>ESI</th></tr></thead><tbody>' +
      d.employees.filter(function (e) { return e.status === "active"; }).map(function (e) {
        var b = h.branch(e.branchId), s = HR.pay.structure(e.ctc, b && b.city);
        return "<tr><td>" + esc(e.name) + "</td><td>" + h.lakh(e.ctc) + "</td><td>" + h.inr(s.basic) + "</td><td>" + h.inr(s.hra) + "</td><td>" + h.inr(s.special) + "</td><td><b>" + h.inr(s.gross) + "</b></td><td>" + h.inr(s.erPF) + "</td><td>" + (s.erESI ? h.inr(s.erESI) : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function payslip(run, empId) {
    var d = h.D(), l = run.lines.filter(function (x) { return x.empId === empId; })[0], e = h.emp(empId), r = h.role(e.roleId), b = h.branch(e.branchId);
    var m = new Date(+run.month.slice(0, 4), +run.month.slice(5) - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    var html = '<div class="print-area payslip"><div class="ps-head"><div><b>' + esc(d.company.legalName || d.company.name) + '</b><br><span class="small">' + esc(b ? b.address : "") + '</span></div><div class="right"><b>Payslip</b><br>' + m + "</div></div>" +
      '<div class="ps-grid"><div>Name: <b>' + esc(e.name) + "</b></div><div>Code: " + esc(e.code) + "</div><div>Role: " + esc(r ? r.title : "") + "</div><div>PAN: " + esc(e.pan || "—") + "</div><div>UAN: " + esc(e.uan || "—") + "</div><div>Paid days: " + l.paidDays + " / " + l.days + "</div></div>" +
      '<table class="ps"><thead><tr><th>Earnings</th><th class="right">₹</th><th>Deductions</th><th class="right">₹</th></tr></thead><tbody>' +
      "<tr><td>Basic</td><td class=\"right\">" + h.inr(l.earn.basic) + "</td><td>Provident fund</td><td class=\"right\">" + h.inr(l.pf) + "</td></tr>" +
      "<tr><td>HRA</td><td class=\"right\">" + h.inr(l.earn.hra) + "</td><td>ESI</td><td class=\"right\">" + h.inr(l.esi) + "</td></tr>" +
      "<tr><td>Special allowance</td><td class=\"right\">" + h.inr(l.earn.special) + "</td><td>Professional tax</td><td class=\"right\">" + h.inr(l.pt) + "</td></tr>" +
      "<tr><td>" + (l.adj ? "Bonus / recovery" : "") + '</td><td class="right">' + (l.adj ? h.inr(l.adj) : "") + "</td><td>Income tax (TDS)</td><td class=\"right\">" + h.inr(l.tds) + "</td></tr>" +
      (l.reimb ? "<tr><td>Expense reimbursement</td><td class=\"right\">" + h.inr(l.reimb) + "</td><td></td><td></td></tr>" : "") +
      "<tr class=\"tot\"><td>Total earnings</td><td class=\"right\">" + h.inr(l.gross + (l.adj || 0) + (l.reimb || 0)) + "</td><td>Total deductions</td><td class=\"right\">" + h.inr(l.deductions) + "</td></tr></tbody></table>" +
      '<p class="ps-net">Net pay: <b>' + h.inr(l.net) + '</b><br><span class="small">' + HR.docs.inWords(l.net) + "</span></p>" +
      '<p class="small muted">Computer-generated payslip. Paid to account ••••' + esc(((e.bank || {}).acc || "").slice(-4)) + ".</p></div>" +
      '<div class="form-actions no-print"><button class="btn btn-ghost" data-close>Close</button><button class="btn btn-primary" onclick="window.print()">Print / Save PDF</button></div>';
    h.openModal("Payslip — " + e.name, html, null, true);
  }
  HR.payUI = { payslip: payslip };

  function download(name, rows) {
    var csv = rows.map(function (r) { return r.map(function (x) { x = x == null ? "" : String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(","); }).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name; a.click();
  }

  HR.views.payroll = {
    render: function () {
      if (!sel) sel = defMonth();
      var t = h.sub("payroll", "run");
      return '<div class="view-head"><div><h2>Payroll</h2><p class="muted">Prepared from CTC and attendance. Review the flags, approve, send payslips.</p></div></div>' +
        h.tabs("payroll", [["run", "Monthly run"], ["claims", "Expense claims" + (HR.claimsUI ? HR.claimsUI.pendingBadge() : "")], ["structures", "Salary structures"]], t) + (t === "run" ? viewRun() : t === "claims" ? HR.claimsUI.viewAll() : viewStructures()) +
        '<p class="muted small">Rules are simplified (PF, ESI, professional tax for major states, new-regime TDS FY 2025-26). Check with your CA before paying real salaries.</p>';
    },
    mount: function (el) {
      var k = key(sel); edits[k] = edits[k] || {};
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button"); if (!t) return;
        if (t.id === "pmPrev") { sel.m--; if (sel.m < 0) { sel.m = 11; sel.y--; } HR.ui.render(); }
        if (t.id === "pmNext") { sel.m++; if (sel.m > 11) { sel.m = 0; sel.y++; } HR.ui.render(); }
        if (t.dataset.fix && HR.people) HR.people.employeeForm(t.dataset.fix);
        if (t.dataset.slip) payslip(approvedRun(k), t.dataset.slip);
        if (t.id === "approveRun") {
          var r = S.approveRun(draft());
          if (!r.ok) { h.openModal("Can't approve yet", h.errorBox(r.errors, "Blocking issues") + '<div class="form-actions"><button class="btn btn-primary" data-close>OK</button></div>'); return; }
          h.toast(label(sel) + " payroll approved · net " + h.inr(r.totals.net) + " · payslips ready", "ok");
        }
        if (t.id === "rerun") h.confirm("Re-open " + label(sel) + "?", "The approved run is replaced by a new draft. Payslips already sent stay as they are.", "Re-open", function () {
          var d = h.D(); d.payruns = d.payruns.filter(function (p) { return p.month !== k; });
          (d.claims || []).forEach(function (c) { if (c.paidIn === k) { c.status = "approved"; c.paidIn = null; } });
          HR.store.save(); h.toast("Re-opened as draft");
        });
        var run = approvedRun(k);
        if (t.id === "bankFile") download("salary-transfer-" + k + ".csv", [["Employee code", "Name", "Account", "IFSC", "Amount"]].concat(run.lines.filter(function (l) { return !l.hold; }).map(function (l) { var e = h.emp(l.empId) || {}; return [l.code, l.name, (e.bank || {}).acc, (e.bank || {}).ifsc, l.net]; })));
        if (t.id === "statFile") download("statutory-" + k + ".csv", [["Code", "Name", "UAN", "PF employee", "PF employer", "ESI employee", "ESI employer", "PT", "TDS"]].concat(run.lines.filter(function (l) { return !l.hold; }).map(function (l) { var e = h.emp(l.empId) || {}; return [l.code, l.name, e.uan, l.pf, l.erPF, l.esi, l.erESI, l.pt, l.tds]; })));
      });
      el.addEventListener("change", function (e) {
        var t = e.target, id = t.dataset.hold || t.dataset.adj; if (!id) return;
        edits[k][id] = edits[k][id] || {};
        if (t.dataset.hold) edits[k][id].hold = t.checked; else edits[k][id].adj = Number(t.value) || 0;
        HR.ui.render();
      });
    }
  };

  HR.sgTypes.payroll = {
    label: "Payroll", cls: "b-schedule",
    title: function (s) { return "Approve " + esc(label({ y: s.year, m: s.mon })) + " payroll"; },
    change: function (s) { sel = { y: s.year, m: s.mon }; HR.ui.go("payroll", "run"); }
  };
})(window.HR = window.HR || {});
