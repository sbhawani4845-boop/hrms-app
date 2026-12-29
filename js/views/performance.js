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

  HR.views.performance = {
    render: function () {
      var d = h.D(), period = HR.docs.quarterOf(), me = S.me();
      var list = d.employees.filter(function (e) { return e.status === "active" && (!myTeam || (me && e.managerId === me.id)); });
      var rows = list.map(function (e) {
        var role = h.role(e.roleId), rv = review(e.id, period), sc = HR.docs.scorecard(role, rv ? rv.actuals : {});
        var total = role ? role.kras.reduce(function (s, k) { return s + k.kpis.length; }, 0) : 0, filled = rv ? Object.keys(rv.actuals).filter(function (k) { return rv.actuals[k] !== ""; }).length : 0;
        return { e: e, role: role, rv: rv, sc: sc, total: total, filled: filled };
      });
      var rated = rows.filter(function (r) { return r.sc.overall != null; }), below = rated.filter(function (r) { return r.sc.overall < 80; });
      return '<div class="view-head"><div><h2>Performance</h2><p class="muted">' + period + " · KRAs and KPIs come from each role. Enter actuals; scores and ratings are calculated.</p></div>" +
        (me ? '<label class="toggle"><input type="checkbox" id="myTeam"' + (myTeam ? " checked" : "") + "> Only my team</label>" : "") + "</div>" +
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
      el.addEventListener("click", function (e) { var r = e.target.closest("[data-sc]"); if (r) scorecardModal(r.dataset.sc); });
      var t = $("#myTeam", el); if (t) t.addEventListener("change", function () { myTeam = t.checked; HR.ui.render(); });
    }
  };
  HR.perfUI = { scorecard: scorecardModal };
})(window.HR = window.HR || {});
