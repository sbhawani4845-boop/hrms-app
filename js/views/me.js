/* =========================================================
   My space: employee self-service, built mobile-first.
   Punch in/out, attendance, leave, expense claims, payslips, KPIs, policies, letters.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, E = HR.engine, S = HR.service, A = HR.att;

  HR.views.me = {
    render: function () {
      var d = h.D(), e = S.me();
      if (!e) return '<div class="view-head"><div><h2>My space</h2></div></div>' + h.empty("No employee profile linked.", HR.ui.MODE === "live"
        ? "Your account isn't linked to an employee record yet. HR can link it in Users & access (add yourself in People first if needed)."
        : "Pick a person in “Acting as” (top right) to see their self-service screen, or add yourself in People.");
      var now = new Date(), today = A.dkey(now);
      var ps = d.punches.filter(function (p) { return p.empId === e.id && A.dkey(p.at) === today; }).map(function (p) { return p.at; }).sort();
      var inNow = ps.length % 2 === 1, off = A.isOff(today, d.company, d.holidays);
      var s = A.monthSummary(e, now.getFullYear(), now.getMonth(), d);
      var slips = d.payruns.filter(function (p) { return p.status === "approved" && p.lines.some(function (l) { return l.empId === e.id && !l.hold; }); }).sort(function (a, b) { return a.month < b.month ? 1 : -1; });
      var myLeaves = d.leaves.filter(function (l) { return l.empId === e.id; }).sort(function (a, b) { return a.from < b.from ? 1 : -1; }).slice(0, 4);
      var pol = d.policies.filter(function (p) { return p.acks.indexOf(e.id) === -1; });
      var role = h.role(e.roleId), rv = d.reviews.filter(function (r) { return r.empId === e.id && r.period === HR.docs.quarterOf(); })[0], sc = HR.docs.scorecard(role, rv ? rv.actuals : {});
      var letters = d.letters.filter(function (l) { return l.empId === e.id; });
      var team = d.employees.filter(function (x) { return x.managerId === e.id && x.status === "active"; });
      var teamPending = d.leaves.filter(function (l) { return l.status === "pending" && team.some(function (t) { return t.id === l.empId; }); });
      var myReq = (d.requisitions || []).filter(function (q) { return q.empId === e.id; }).sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }).slice(0, 3);
      var myItems = (d.issues || []).filter(function (x) { return x.empId === e.id && (!x.returnable || !x.returnedOn); });
      var LR = HR.pol.leaveRules(d.company), nx = HR.pol.nextCreditDate(LR.EL);
      return '<div class="me">' +
        '<div class="me-head">' + h.avatar(e.name) + "<div><h2>Hi, " + esc(e.name.split(" ")[0]) + '</h2><span class="muted small">' + esc(e.code) + " · " + esc(role ? role.title : "") + "</span></div></div>" +
        '<section class="card punch"><div><b>' + (off ? esc(off.label) : inNow ? "You're checked in" : ps.length ? "You're checked out" : "Not checked in yet") + '</b><span class="muted small">' +
        (ps.length ? ps.map(function (p, i) { return (i % 2 ? "out " : "in ") + A.hm(p); }).join(" · ") : "Shift " + d.shifts[0].start + "–" + d.shifts[0].end) + "</span></div>" +
        '<button class="btn btn-primary punch-btn" id="punch">' + (inNow ? "Punch out" : "Punch in") + "</button></section>" +
        (teamPending.length ? '<section class="card"><b>Your team</b><p class="small">' + teamPending.length + ' leave request(s) waiting for you.</p><button class="btn btn-ghost btn-sm" id="teamLeave">Review</button></section>' : "") +
        '<section class="card"><div class="job-head"><b>This month</b><span class="small muted">' + s.present + " present · " + s.late + " late · " + s.absent + " absent</span></div>" +
        '<div class="strip big">' + s.days.map(function (x) { return '<i class="d d-' + x.code + '" title="' + x.key + ": " + (A.CODES[x.code] || "") + '"></i>'; }).join("") + "</div>" +
        (s.missing ? '<p class="small warn-text">' + s.missing + " missing punch(es) — HR has been asked to regularise.</p>" : "") + "</section>" +
        '<section class="card"><div class="job-head"><b>Leave</b><button class="btn btn-ghost btn-sm" id="myLeave">Apply</button></div>' +
        '<div class="bal"><span><b>' + (e.leave.CL || 0) + "</b>Casual</span><span><b>" + (e.leave.SL || 0) + "</b>Sick</span><span><b>" + (e.leave.EL || 0) + "</b>Earned</span></div>" +
        '<p class="muted small">Next credit ' + HR.docs.fmtDay(A.dkey(nx)) + ": " + HR.pol.TYPES.filter(function (t) { return HR.pol.periodOf(nx, LR[t].credit) !== HR.pol.periodOf(new Date(), LR[t].credit); }).map(function (t) { return "+" + HR.pol.perCredit(LR[t]) + " " + t; }).join(", ") + "</p>" +
        (myLeaves.length ? '<ul class="plain small">' + myLeaves.map(function (l) { return "<li>" + esc(l.type) + " · " + h.fmtShort(l.from) + (l.to !== l.from ? " – " + h.fmtShort(l.to) : "") + ' · <span class="tag ' + (l.status === "approved" ? "ok" : l.status === "pending" ? "warn" : "") + '">' + l.status + "</span></li>"; }).join("") + "</ul>" : "") + "</section>" +
        HR.claimsUI.myClaims(e) +
        '<section class="card"><b>Payslips</b>' + (slips.length ? '<ul class="plain">' + slips.slice(0, 6).map(function (p) { var l = p.lines.filter(function (x) { return x.empId === e.id; })[0]; return '<li><button class="link" data-slip="' + p.month + '">' + p.month + "</button> · net " + h.inr(l.net) + "</li>"; }).join("") + "</ul>" : '<p class="muted small">None yet.</p>') + "</section>" +
        '<section class="card"><b>My KPIs — ' + HR.docs.quarterOf() + "</b>" + (sc.overall != null ? '<p><b class="big">' + sc.overall + "</b> " + h.stars(sc.rating.stars) + "</p>" : "") +
        (role ? '<ul class="plain small">' + role.kras.map(function (k) { return "<li>" + esc(k.title) + " (" + k.weight + "%): " + k.kpis.map(function (p) { return esc(p.name) + " → " + p.target + " " + esc(p.unit); }).join("; ") + "</li>"; }).join("") + "</ul>" : "") + "</section>" +
        '<section class="card"><div class="job-head"><b>' + (team.length ? "Need someone in your team?" : "Hiring requests") + '</b><button class="btn btn-ghost btn-sm" id="myReq">Request a hire</button></div>' +
        (myReq.length ? '<ul class="plain small">' + myReq.map(function (q) { var r = h.role(q.roleId); return "<li>" + q.count + " × " + esc(r ? r.title : "") + ' · <span class="tag ' + (q.status === "approved" ? "ok" : q.status === "pending" ? "warn" : "") + '">' + q.status + "</span>" + (q.note ? ' <span class="muted">· ' + esc(q.note) + "</span>" : "") + "</li>"; }).join("") + "</ul>" : '<p class="muted small">Ask HR for a new or replacement hire; you\'ll see the status here.</p>') + "</section>" +
        (myItems.length ? '<section class="card"><b>Items with me</b><ul class="plain small">' + myItems.map(function (x) { return "<li>" + esc(x.item) + (x.qty > 1 ? " ×" + x.qty : "") + ' <span class="muted">· ' + h.fmtShort(x.issuedOn) + (x.returnable ? " · return when leaving" : "") + "</span></li>"; }).join("") + "</ul></section>" : "") +
        (pol.length ? '<section class="card"><b>Policies to acknowledge</b><ul class="plain">' + pol.map(function (p) { return '<li><button class="link" data-readpol="' + p.id + '">' + esc(p.title) + " v" + p.version + "</button></li>"; }).join("") + "</ul></section>" : "") +
        (letters.length ? '<section class="card"><b>My letters</b><ul class="plain">' + letters.map(function (l) { return '<li><button class="link" data-myletter="' + l.id + '">' + esc(l.title) + "</button></li>"; }).join("") + "</ul></section>" : "") +
        "</div>";
    },
    mount: function (el) {
      var e = S.me(); if (!e) return;
      el.addEventListener("click", function (ev) {
        var t = ev.target.closest("button"); if (!t) return;
        if (t.id === "punch") {
          var r = S.webPunch(e.id);
          h.toast(r.ok ? "Punched " + r.kind + " at " + A.hm(new Date()) : r.errors[0], r.ok ? "ok" : "");
        }
        if (t.id === "myLeave") HR.attUI.leaveForm(e.id);
        if (t.id === "myReq") HR.hiringUI.requestForm();
        if (t.id === "teamLeave") HR.ui.go("attendance", "leave");
        if (t.dataset.slip) HR.payUI.payslip(h.D().payruns.filter(function (p) { return p.month === t.dataset.slip && p.status === "approved"; })[0], e.id);
        if (t.dataset.myletter) HR.docsUI.viewLetter(t.dataset.myletter);
        if (t.dataset.readpol) {
          var p = E.findById(h.D().policies, t.dataset.readpol);
          h.openModal(p.title, '<pre class="policy">' + esc(p.body) + '</pre><div class="form-actions"><button class="btn btn-ghost" data-close>Later</button><button class="btn btn-primary" id="ack">I have read and accept</button></div>', function (b) {
            $("#ack", b).addEventListener("click", function () { S.ackPolicy(p.id, e.id); h.closeModal(); h.toast("Acknowledged · thank you", "ok"); });
          });
        }
      });
    }
  };
})(window.HR = window.HR || {});
