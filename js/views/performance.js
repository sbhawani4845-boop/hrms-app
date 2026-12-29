/* =========================================================
   Performance: KRA/KPI scorecards from each role. Enter actuals;
   the system scores, weights and suggests the rating.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$, E = HR.engine, S = HR.service;
  var myTeam = false;

  function review(empId, period) { return h.D().reviews.filter(function (r) { return r.empId === empId && r.period === period; })[0]; }

  function scorecardModal(empId) {
    var period = HR.docs.quarterOf(), e = h.emp(empId), role = h.role(e.roleId), rv = review(empId, period), act = Object.assign({}, rv ? rv.actuals : {});
    var final = rv && rv.status === "final";
    function body() {
      var sc = HR.docs.scorecard(role, act);
      return sc.kras.map(function (k) {
        return '<div class="kra-block"><div class="kra-title"><b>' + esc(k.kra.title) + '</b> <span class="muted small">weight ' + k.kra.weight + "%</span><span class=\"right\">" + (k.score != null ? "<b>" + k.score + "</b>" : "—") + "</span></div>" +
          k.kpis.map(function (x) {
            return '<div class="kpi-line"><span>' + esc(x.kpi.name) + ' <em class="muted small">target ' + x.kpi.target + " " + esc(x.kpi.unit) + (x.kpi.dir === "down" ? " (lower is better)" : "") + "</em></span>" +
              '<input type="number" step="any" class="short" data-kpi="' + x.kpi.id + '" value="' + (x.actual == null ? "" : x.actual) + '"' + (final ? " disabled" : "") + '><span class="score">' + (x.score != null ? h.bar(x.score / 1.2) + x.score : "") + "</span></div>";
          }).join("") + "</div>";
      }).join("") + '<div class="overall">Overall <b>' + (sc.overall != null ? sc.overall : "—") + "</b> " + h.stars(sc.rating.stars) + ' <span class="muted">' + sc.rating.label + "</span></div>";
    }
    var html = '<p class="muted">' + esc(role ? role.title : "") + " · " + period + (final ? " · final" : "") + '</p><div id="sc">' + body() + "</div>" +
      (final ? '<p class="small">Final rating: ' + h.stars(rv.stars) + (rv.note ? " · " + esc(rv.note) : "") + "</p>" :
        '<div class="grid2"><label class="field"><span>Final rating</span><select id="ovr"><option value="">Use system rating</option>' + [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '">' + n + " ★</option>"; }).join("") + "</select></label>" +
        h.field("note", "Reason if you change the rating", "") + "</div>") +
      '<div id="scErr"></div><div class="form-actions"><button class="btn btn-ghost" data-close>Close</button>' + (final ? "" : '<button class="btn btn-ghost" id="scSave">Save actuals</button><button class="btn btn-primary" id="scFinal">Finalise review</button>') + "</div>";
    h.openModal(e.name + " — scorecard", html, function (b) {
      b.addEventListener("change", function (ev) { if (ev.target.dataset.kpi) { act[ev.target.dataset.kpi] = ev.target.value === "" ? "" : Number(ev.target.value); $("#sc", b).innerHTML = body(); } });
      var sv = $("#scSave", b); if (sv) sv.addEventListener("click", function () { S.saveActuals(empId, period, act); h.closeModal(); h.toast("KPIs saved", "ok"); });
      var fn = $("#scFinal", b); if (fn) fn.addEventListener("click", function () {
        S.saveActuals(empId, period, act);
        var r = S.finalizeReview(empId, period, Number($("#ovr", b).value) || 0, $("[name=note]", b).value.trim());
        if (!r.ok) { $("#scErr", b).innerHTML = h.errorBox(r.errors); return; } h.closeModal(); h.toast("Review finalised", "ok");
      });
    }, true);
  }

  /* ---------- increments ---------- */
  var inc = { effective: null, cycle: "", edits: {} };
  function isHR() { var r = (S.user() || {}).role; return r === "HR Manager" || r === "HR Admin"; }
  function incLines() {
    var d = h.D();
    if (!inc.effective) { inc.effective = HR.pol.nextApril(); inc.cycle = "Annual increment " + inc.effective.slice(0, 4); }
    return HR.pol.incrementPlan(d, inc.effective).map(function (l) {
      var x = inc.edits[l.empId] || {};
      return Object.assign({}, l, { pct: x.pct != null ? x.pct : l.pct, newCtc: x.newCtc != null ? x.newCtc : l.newCtc, include: x.include != null ? x.include : true, edited: x.pct != null || x.newCtc != null });
    });
  }
  function incTotals(lines) { return HR.pol.planTotals(lines.filter(function (l) { return l.include; })); }
  function totalsHtml(t) { return '<div class="kpi"><b>' + t.count + '</b><span>People getting an increase</span></div><div class="kpi"><b>' + h.lakh(t.increase) + '</b><span>Added yearly cost</span><em>+' + t.pct + "% of payroll</em></div>"; }
  function viewIncrements() {
    var d = h.D(), R = HR.pol.incrementRules(d.company), lines = incLines(), t = incTotals(lines);
    var hist = d.increments.slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 30);
    var sched = d.increments.filter(function (x) { return x.status === "scheduled"; });
    return '<div class="card form-card"><h3>Increment rules</h3><p class="muted small">Rating → increase. Ratings come from the latest final review (or the KPI score if not finalised). People who joined less than the minimum months before the effective date get none.</p><div class="inc-matrix">' +
      [5, 4, 3, 2, 1].map(function (s) { return '<label class="field"><span>' + h.stars(s) + '</span><input type="number" step="0.5" min="0" class="short" data-mx="' + s + '" value="' + R.matrix[s] + '"> %</label>'; }).join("") +
      '<label class="field"><span>Min months of service</span><input type="number" min="0" class="short" id="mxMin" value="' + R.minMonths + '"></label><button class="btn btn-ghost btn-sm" id="mxSave">Save rules</button></div></div>' +
      (sched.length ? '<div class="card info-card small">' + sched.length + " increment(s) scheduled; they apply to salary automatically on their effective date.</div>" : "") +
      '<div class="toolbar"><label class="field inline"><span>Cycle</span><input id="incCycle" value="' + esc(inc.cycle) + '"></label><label class="field inline"><span>Effective from</span><input type="date" id="incEff" value="' + inc.effective + '"></label><button class="btn btn-ghost btn-sm" id="incReset">Reset to suggested</button></div>' +
      '<section class="kpis" id="incTot">' + totalsHtml(t) + "</section>" +
      '<div class="card table-wrap"><table><thead><tr><th><input type="checkbox" id="incAll" checked aria-label="Include all"></th><th>Employee</th><th>Rating</th><th>Current CTC</th><th>Increase %</th><th>New CTC (₹)</th><th>Notes</th></tr></thead><tbody>' +
      lines.map(function (l) {
        var e = h.emp(l.empId), r = h.role(e.roleId);
        return '<tr data-inc="' + l.empId + '"><td><input type="checkbox" data-incl' + (l.include ? " checked" : "") + ' aria-label="Include"></td><td><b>' + esc(e.name) + '</b><span class="muted small" style="display:block">' + esc(r ? r.title : "") + "</span></td>" +
          "<td>" + h.stars(l.stars) + '<span class="muted small" style="display:block">' + esc(l.src) + '</span></td><td class="nowrap">' + h.lakh(l.oldCtc) + "</td>" +
          '<td><input type="number" step="0.5" min="0" class="short" data-pct value="' + l.pct + '"></td><td><input type="number" step="1000" min="0" class="mid" data-new value="' + l.newCtc + '"></td>' +
          '<td class="small ' + (l.note ? "warn-text" : "muted") + '">' + esc(l.note || "") + (l.edited ? ' <span class="chip">edited</span>' : "") + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<div id="incErr"></div><div class="form-actions"><span class="muted small">Each person gets an increment letter. ' + (inc.effective <= HR.att.dkey(new Date()) ? "Salary changes now." : "Salary changes on " + HR.docs.fmtDay(inc.effective) + ".") + '</span><button class="btn btn-primary" id="incGo">Approve & issue letters</button></div>' +
      '<h3 class="sub">History</h3><div class="card table-wrap"><table><thead><tr><th>Employee</th><th>Cycle</th><th>Change</th><th>Effective</th><th>Status</th></tr></thead><tbody>' +
      (hist.length ? hist.map(function (x) { var e = h.emp(x.empId); return "<tr><td>" + esc(e ? e.name : "") + '</td><td class="small">' + esc(x.cycle) + '</td><td class="nowrap">' + h.lakh(x.oldCtc) + " → " + h.lakh(x.newCtc) + " (" + x.pct + '%)</td><td class="small nowrap">' + h.fmtShort(x.effective) + '</td><td><span class="tag ' + (x.status === "applied" ? "ok" : "warn") + '">' + x.status + "</span></td></tr>"; }).join("") : '<tr><td colspan="5" class="muted">No increments yet.</td></tr>') +
      "</tbody></table></div>";
  }
  function mountIncrements(el) {
    function refreshTot() { var t = incTotals(incLines()); var x = $("#incTot", el); if (x) x.innerHTML = totalsHtml(t); }
    el.addEventListener("input", function (e) {
      var tr = e.target.closest("[data-inc]"); if (!tr) return;
      var id = tr.dataset.inc, ed = inc.edits[id] = inc.edits[id] || {}, emp = h.emp(id);
      if (e.target.hasAttribute("data-pct")) { ed.pct = Number(e.target.value) || 0; ed.newCtc = Math.round(emp.ctc * (1 + ed.pct / 100) / 1000) * 1000; $("[data-new]", tr).value = ed.newCtc; }
      if (e.target.hasAttribute("data-new")) { ed.newCtc = Number(e.target.value) || 0; ed.pct = Math.round((ed.newCtc - emp.ctc) / emp.ctc * 1000) / 10; $("[data-pct]", tr).value = ed.pct; }
      refreshTot();
    });
    el.addEventListener("change", function (e) {
      var tr = e.target.closest("[data-inc]");
      if (tr && e.target.hasAttribute("data-incl")) { (inc.edits[tr.dataset.inc] = inc.edits[tr.dataset.inc] || {}).include = e.target.checked; refreshTot(); }
      if (e.target.id === "incAll") { el.querySelectorAll("[data-incl]").forEach(function (c) { c.checked = e.target.checked; (inc.edits[c.closest("[data-inc]").dataset.inc] = inc.edits[c.closest("[data-inc]").dataset.inc] || {}).include = e.target.checked; }); refreshTot(); }
      if (e.target.id === "incEff") { inc.effective = e.target.value; HR.ui.render(); }
      if (e.target.id === "incCycle") inc.cycle = e.target.value;
    });
    el.addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t) return;
      if (t.id === "incReset") { inc.edits = {}; HR.ui.render(); }
      if (t.id === "mxSave") { var m = {}; el.querySelectorAll("[data-mx]").forEach(function (x) { m[x.dataset.mx] = Number(x.value) || 0; }); S.saveIncrementRules({ matrix: m, minMonths: Number($("#mxMin", el).value) || 0, defaultStars: 3 }); inc.edits = {}; h.toast("Increment rules saved · suggestions updated", "ok"); }
      if (t.id === "incGo") {
        var pick = incLines().filter(function (l) { return l.include && l.newCtc !== l.oldCtc; });
        h.confirm("Approve " + pick.length + " increment(s)?", "Adds " + h.lakh(incTotals(pick).increase) + " a year. Each person gets an increment letter" + (inc.effective <= HR.att.dkey(new Date()) ? " and their salary changes now." : "; salaries change on " + HR.docs.fmtDay(inc.effective) + "."), "Approve", function () {
          var r = S.applyIncrements(pick, inc.effective, inc.cycle);
          if (!r.ok) { var x = $("#incErr"); if (x) x.innerHTML = h.errorBox(r.errors); return; }
          inc.edits = {}; h.toast(r.count + " increments approved · letters issued", "ok");
        });
      }
    });
  }

  HR.views.performance = {
    render: function () {
      var d = h.D(), period = HR.docs.quarterOf(), me = S.me();
      var tab = isHR() ? h.sub("performance", "cards") : "cards";
      var tabsHtml = isHR() ? h.tabs("performance", [["cards", "Scorecards"], ["inc", "Increments"]], tab) : "";
      if (tab === "inc") return '<div class="view-head"><div><h2>Performance</h2><p class="muted">Ratings turn into suggested increments. Adjust anyone, then approve: letters and salary changes are done for you.</p></div></div>' + tabsHtml + viewIncrements();
      var list = d.employees.filter(function (e) { return e.status === "active" && (!myTeam || (me && e.managerId === me.id)); });
      var rows = list.map(function (e) {
        var role = h.role(e.roleId), rv = review(e.id, period), sc = HR.docs.scorecard(role, rv ? rv.actuals : {});
        var total = role ? role.kras.reduce(function (s, k) { return s + k.kpis.length; }, 0) : 0, filled = rv ? Object.keys(rv.actuals).filter(function (k) { return rv.actuals[k] !== ""; }).length : 0;
        return { e: e, role: role, rv: rv, sc: sc, total: total, filled: filled };
      });
      var rated = rows.filter(function (r) { return r.sc.overall != null; }), below = rated.filter(function (r) { return r.sc.overall < 80; });
      return '<div class="view-head"><div><h2>Performance</h2><p class="muted">' + period + " · KRAs and KPIs come from each role. Enter actuals; scores and ratings are calculated.</p></div>" +
        (me ? '<label class="toggle"><input type="checkbox" id="myTeam"' + (myTeam ? " checked" : "") + "> Only my team</label>" : "") + "</div>" + tabsHtml +
        '<section class="kpis"><div class="kpi"><b>' + rated.length + "/" + rows.length + '</b><span>Scorecards with data</span></div><div class="kpi"><b>' + (rated.length ? Math.round(rated.reduce(function (s, r) { return s + r.sc.overall; }, 0) / rated.length) : "—") +
        '</b><span>Average score</span></div><div class="kpi"><b>' + below.length + '</b><span>Below expectations</span><em>score under 80</em></div><div class="kpi"><b>' + rows.filter(function (r) { return r.rv && r.rv.status === "final"; }).length + "</b><span>Finalised</span></div></section>" +
        '<div class="card table-wrap"><table class="rows"><thead><tr><th>Employee</th><th>Role</th><th>KPIs entered</th><th>Score</th><th>Rating</th><th>Status</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr data-sc="' + r.e.id + '" tabindex="0"><td><b>' + esc(r.e.name) + '</b></td><td class="small">' + esc(r.role ? r.role.title : "") + "</td><td>" + r.filled + "/" + r.total + "</td><td>" +
            (r.sc.overall != null ? '<div class="scorebar">' + h.bar(r.sc.overall / 1.2, r.sc.overall < 80 ? "gap" : "") + "<b>" + r.sc.overall + "</b></div>" : "—") + "</td><td>" + (r.sc.overall != null ? h.stars(r.rv && r.rv.status === "final" ? r.rv.stars : r.sc.rating.stars) : "") +
            '</td><td><span class="tag ' + (r.rv && r.rv.status === "final" ? "ok" : "") + '">' + (r.rv && r.rv.status === "final" ? "final" : "draft") + "</span></td></tr>";
        }).join("") + "</tbody></table></div>";
    },
    mount: function (el) {
      if ($("#incTot", el)) { mountIncrements(el); return; }
      el.addEventListener("click", function (e) { var r = e.target.closest("[data-sc]"); if (r) scorecardModal(r.dataset.sc); });
      var t = $("#myTeam", el); if (t) t.addEventListener("change", function () { myTeam = t.checked; HR.ui.render(); });
    }
  };
  HR.perfUI = { scorecard: scorecardModal };
})(window.HR = window.HR || {});
