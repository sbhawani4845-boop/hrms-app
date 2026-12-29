/* =========================================================
   Home: what is happening today and what needs you.
   HR sees the whole company; a manager sees their team.
   Leave requests and expense claims can be decided right here.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, E = HR.engine, S = HR.service, A = HR.att;

  function greet(name) { var hr = new Date().getHours(); return "Good " + (hr < 12 ? "morning" : hr < 17 ? "afternoon" : "evening") + ", " + esc(String(name || "").split(" ")[0]); }
  function card(title, link, body, cls) {
    return '<section class="card hm-card ' + (cls || "") + '"><div class="hm-head"><h3>' + title + "</h3>" + (link ? '<a class="small" href="#/' + link[0] + '"' + (link[2] ? ' data-hm-sub="' + link[2] + '"' : "") + ">" + link[1] + " →</a>" : "") + "</div>" + body + "</section>";
  }
  function chips(list, max) {
    max = max || 8;
    return '<div class="who">' + list.slice(0, max).map(function (x) { return '<span class="who-chip" data-emp-open="' + x.e.id + '" title="' + esc(x.title || "") + '">' + h.avatar(x.e.name) + "<span>" + esc(x.e.name.split(" ")[0]) + (x.sub ? ' <i>' + esc(x.sub) + "</i>" : "") + "</span></span>"; }).join("") +
      (list.length > max ? '<span class="muted small">+' + (list.length - max) + " more</span>" : "") + "</div>";
  }
  function addMonths(k, n) { var d = A.parseKey(k); d.setMonth(d.getMonth() + n); return A.dkey(d); }
  function daysTo(k, from) { return Math.round((A.parseKey(k) - A.parseKey(from)) / 86400000); }
  function when(k, today) { var n = daysTo(k, today); return n === 0 ? "today" : n === 1 ? "tomorrow" : n < 0 ? Math.abs(n) + " d ago" : "in " + n + " d"; }

  /* ---------- shared calculations ---------- */
  function todayBoard(d, people, today) {
    var off = A.isOff(today, d.company, d.holidays), shift = d.shifts[0], now = new Date();
    var pastStart = now.getHours() * 60 + now.getMinutes() > A.mins(shift.start) + (shift.graceMin || 0);
    var b = { off: off, onTime: [], late: [], leave: [], notIn: [], total: people.length };
    people.forEach(function (e) {
      if (e.doj && e.doj > today) { b.total--; return; }
      var ps = d.punches.filter(function (p) { return p.empId === e.id && A.dkey(p.at) === today; }).map(function (p) { return p.at; }).sort();
      var st = A.dayStatus(e, today, ps, d, today);
      if (st.code === "LV" || st.code === "LWP") { b.leave.push({ e: e, sub: st.half ? "½ day" : "", title: st.label }); return; }
      if (off) return;
      if (!ps.length) { b.notIn.push({ e: e }); return; }
      var late = A.dayStatus(e, today, [ps[0], ps[0]], d, today).late;
      (late ? b.late : b.onTime).push({ e: e, sub: A.hm(ps[0]), title: "In at " + A.hm(ps[0]) });
    });
    b.present = b.onTime.length + b.late.length; b.pastStart = pastStart;
    return b;
  }
  function attBar(b) {
    if (b.off) return '<p class="hm-off">' + esc(b.off.label) + " today — no attendance expected.</p>";
    var seg = [["ok", b.onTime.length, "On time"], ["warn", b.late.length, "Late"], ["info", b.leave.length, "On leave"], ["bad", b.notIn.length, b.pastStart ? "Not in yet" : "Not in yet (shift starting)"]];
    var tot = Math.max(1, b.total);
    return '<div class="att-bar" role="img" aria-label="' + seg.map(function (s) { return s[1] + " " + s[2]; }).join(", ") + '">' + seg.map(function (s) { return s[1] ? '<i class="s-' + s[0] + '" style="flex:' + s[1] + '"></i>' : ""; }).join("") + "</div>" +
      '<div class="att-legend">' + seg.map(function (s) { return '<span><i class="s-' + s[0] + '"></i><b>' + s[1] + "</b> " + s[2] + "</span>"; }).join("") + "</div>";
  }
  // attendance % over the last 7 working days
  function trend(d, people, today) {
    var out = [], k = today, guard = 0;
    while (out.length < 7 && guard++ < 25) {
      k = A.dkey(new Date(A.parseKey(k).getTime() - 86400000));
      if (A.isOff(k, d.company, d.holidays)) continue;
      var n = 0, p = 0;
      people.forEach(function (e) {
        if (e.doj && e.doj > k) return; n++;
        var ps = d.punches.filter(function (x) { return x.empId === e.id && A.dkey(x.at) === k; }).map(function (x) { return x.at; }).sort();
        var c = A.dayStatus(e, k, ps, d, today).code;
        if (c === "P" || c === "L" || c === "HD" || c === "MP" || c === "LV") p++;
      });
      out.unshift({ k: k, pct: n ? Math.round(p / n * 100) : 0 });
    }
    if (!out.length) return "";
    var avg = Math.round(out.reduce(function (s, x) { return s + x.pct; }, 0) / out.length);
    return '<div class="spark-wrap"><div class="spark">' + out.map(function (x) { return '<i style="height:' + Math.max(6, x.pct) + '%" title="' + HR.docs.fmtDay(x.k) + ": " + x.pct + '%"></i>'; }).join("") + '</div><span class="small muted">Last 7 working days · avg <b>' + avg + "%</b> present (incl. leave)</span></div>";
  }
  function leaveRow(l, actions, d) {
    var e = h.emp(l.empId) || { name: "?", leave: {} }, bal = (e.leave || {})[l.type], tags = [];
    if (l.type !== "LWP") tags.push('<span class="tag ' + (bal >= l.days ? "" : "bad-tag") + '">Balance ' + (bal || 0) + " → " + ((bal || 0) - l.days) + "</span>");
    var clash = d.leaves.filter(function (o) { var oe = h.emp(o.empId); return o.id !== l.id && o.status === "approved" && oe && oe.managerId === e.managerId && o.from <= l.to && o.to >= l.from; });
    if (clash.length) tags.push('<span class="tag warn">' + clash.length + " teammate(s) off then</span>");
    var rule = HR.pol.leaveRules(d.company)[l.type], ahead = daysTo(l.from, A.dkey(new Date()));
    if (rule && rule.notice && ahead < rule.notice) tags.push('<span class="tag warn">' + Math.max(0, ahead) + "/" + rule.notice + " days notice</span>");
    return '<div class="hq-row">' + h.avatar(e.name) + '<div class="hq-main"><b>' + esc(e.name) + '</b> <span class="muted small">' + esc(A.LEAVE_TYPES[l.type]) + "</span>" +
      '<div class="small hq-note">' + h.fmtShort(l.from) + (l.to !== l.from ? " – " + h.fmtShort(l.to) : "") + " · " + l.days + " day(s)" + (l.reason ? " · " + esc(l.reason) : "") + "</div>" +
      '<div class="hq-tags">' + (tags.join(" ") || '<span class="tag ok">No issues</span>') + "</div></div>" +
      (actions ? '<div class="hq-act"><button class="btn btn-primary btn-sm" data-leave-ok="' + l.id + '" title="Approve">✓</button><button class="btn btn-ghost btn-sm" data-leave-no="' + l.id + '" title="Reject">✕</button></div>' : "") + "</div>";
  }
  function offThisWeek(d, people, today) {
    var end = A.dkey(new Date(A.parseKey(today).getTime() + 6 * 86400000)), ids = {};
    people.forEach(function (e) { ids[e.id] = 1; });
    return d.leaves.filter(function (l) { return ids[l.empId] && l.status === "approved" && l.from <= end && l.to >= today; }).sort(function (a, b) { return a.from < b.from ? -1 : 1; })
      .map(function (l) { return { e: h.emp(l.empId), sub: h.fmtShort(l.from) + (l.to !== l.from ? "–" + h.fmtShort(l.to) : ""), title: A.LEAVE_TYPES[l.type] }; });
  }
  function comingUp(d, people, today, withIncrements) {
    var end = A.dkey(new Date(A.parseKey(today).getTime() + 30 * 86400000)), y = +today.slice(0, 4), ev = [];
    function nextAnnual(k) { var t = y + k.slice(4); return t < today ? (y + 1) + k.slice(4) : t; }
    people.forEach(function (e) {
      if (e.doj && e.doj < today) {
        var an = nextAnnual(e.doj), yrs = +an.slice(0, 4) - +e.doj.slice(0, 4);
        if (yrs >= 1 && an <= end) ev.push({ k: an, ico: "🎉", text: esc(e.name) + " · " + yrs + " year" + (yrs > 1 ? "s" : "") + " with us" });
        var pr = addMonths(e.doj, 6);
        if (pr >= A.dkey(new Date(A.parseKey(today).getTime() - 7 * 86400000)) && pr <= end) ev.push({ k: pr, ico: "✅", text: esc(e.name) + " · probation ends — confirm" });
      }
      if (e.dob) { var bd = nextAnnual(e.dob); if (bd <= end) ev.push({ k: bd, ico: "🎂", text: esc(e.name) + "'s birthday" }); }
    });
    d.holidays.forEach(function (x) { if (x.date >= today && x.date <= end) ev.push({ k: x.date, ico: "📅", text: esc(x.name) + " (holiday)" }); });
    if (withIncrements) (d.increments || []).forEach(function (x) { if (x.status === "scheduled" && x.effective >= today) { var e = h.emp(x.empId); ev.push({ k: x.effective, ico: "₹", text: "Increment for " + esc(e ? e.name : "") + " takes effect" }); } });
    ev.sort(function (a, b) { return a.k < b.k ? -1 : 1; });
    if (!ev.length) return '<p class="muted small">Nothing in the next 30 days.</p>';
    return '<ul class="hm-events">' + ev.slice(0, 8).map(function (x) { return '<li><span class="hm-ico">' + x.ico + '</span><span>' + x.text + '</span><span class="muted small nowrap">' + HR.docs.fmtDay(x.k).replace(/ \d{4}$/, "") + " · " + when(x.k, today) + "</span></li>"; }).join("") + "</ul>";
  }
  function teamOf(d, managerId) {
    var out = [], q = [managerId], seen = {};
    while (q.length) { var m = q.shift(); d.employees.forEach(function (e) { if (e.managerId === m && e.status === "active" && !seen[e.id]) { seen[e.id] = 1; out.push(e); q.push(e.id); } }); }
    return out;
  }

  /* ---------- HR / company view ---------- */
  function hrHome(d) {
    var today = A.dkey(new Date()), act = d.employees.filter(function (e) { return e.status === "active"; }), mk = today.slice(0, 7);
    var b = todayBoard(d, act, today), pend = S.pending();
    var pLeaves = d.leaves.filter(function (l) { return l.status === "pending"; }).sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    var pClaims = (d.claims || []).filter(function (c) { return c.status === "pending"; });
    var others = pend.filter(function (s) { return s.type !== "leave" && s.type !== "claim"; });
    var joined = d.employees.filter(function (e) { return e.doj && e.doj.slice(0, 7) === mk; }).length, left = d.employees.filter(function (e) { return e.status === "exited" && (e.exitDate || "").slice(0, 7) === mk; }).length;
    var mp = HR.org.manpower(d), gaps = mp.reduce(function (s, m) { return s + m.gap; }, 0);
    var run = d.payruns.filter(function (p) { return p.month === mk && p.status === "approved"; })[0], est = run ? run.totals : HR.pay.totals(S.computeRun(+mk.slice(0, 4), +mk.slice(5) - 1).lines);
    var toPay = (d.claims || []).filter(function (c) { return c.status === "approved"; }).reduce(function (s, c) { return s + c.approvedAmount; }, 0);

    var kp = [
      ["Employees", act.length, "people", (joined ? "+" + joined + " joined" : "no joiners") + (left ? " · " + left + " left" : "") + " this month"],
      ["Present today", b.off ? "—" : b.present + "/" + b.total, "attendance", b.off ? b.off.label : (b.total ? Math.round(b.present / b.total * 100) : 0) + "% · " + b.late.length + " late"],
      ["On leave today", b.leave.length, "attendance", pLeaves.length + " request(s) waiting"],
      ["Waiting for you", pend.length, null, pLeaves.length + " leave · " + pClaims.length + " claims · " + others.length + " other"],
      ["Open positions", gaps, "manpower", d.jobs.filter(function (j) { return j.status === "open"; }).length + " jobs live"],
      [(run ? "Paid " : "Payroll ") + new Date().toLocaleDateString("en-IN", { month: "short" }), est.count ? HR.docs.lakh(est.net) : "—", "payroll", run ? "approved · net" : "estimate · net" + (toPay ? " incl. " + h.inr(toPay) + " claims" : "")]
    ];

    // things that will block or bite later
    var noBank = act.filter(function (e) { return !e.bank || !e.bank.acc || !e.bank.ifsc || !e.pan; }).length;
    var mpDays = 0; act.forEach(function (e) { mpDays += A.monthSummary(e, +mk.slice(0, 4), +mk.slice(5) - 1, d).missing; });
    var span = HR.org.spanIssues(d).length, acks = d.policies.reduce(function (s, p) { return s + act.filter(function (e) { return p.acks.indexOf(e.id) === -1; }).length; }, 0);
    var items = HR.pol.dueItems(d).length, noMgr = act.filter(function (e) { return !e.managerId; }).length - 1;
    var alerts = [
      [noBank, "employee(s) missing bank or PAN — payroll will block", "people"],
      [mpDays, "missing punch(es) this month", "attendance"],
      [span, "manager(s) with more reports than allowed", "orgchart"],
      [acks, "policy acknowledgement(s) pending", "docs"],
      [items, "item line(s) due to issue", "people"],
      [Math.max(0, noMgr), "people without a reporting manager", "people"]
    ].filter(function (a) { return a[0] > 0; });

    // hiring snapshot
    var st = {}; d.candidates.forEach(function (c) { st[c.stage] = (st[c.stage] || 0) + 1; });
    var now = new Date().toISOString(), wk = new Date(Date.now() + 7 * 86400000).toISOString();
    var ivs = d.interviews.filter(function (i) { return i.status === "scheduled" && i.start >= now && i.start <= wk; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    var reqs = (d.requisitions || []).filter(function (q) { return q.status === "pending"; }).length;

    var f = h.sub("home", "all"), mods = {};
    others.forEach(function (s) { mods[s.module] = (mods[s.module] || 0) + 1; });

    return '<div class="view-head"><div><h2>' + greet(S.user().name) + '</h2><p class="muted">' + new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }) + " · " +
      (pend.length ? pend.length + " thing(s) need your decision; the system has prepared each one." : "Nothing waiting for you.") + "</p></div>" +
      (pend.length > 1 ? '<button class="btn btn-ghost btn-sm" id="approveAll">✓ Approve all (' + pend.length + ")</button>" : "") + "</div>" +
      '<section class="kpis hm-kpis" id="kpis">' + kp.map(function (k) { return (k[2] ? '<a class="kpi" href="#/' + k[2] + '">' : '<a class="kpi" href="#inbox" data-scroll="hm-wait">') + "<b>" + k[1] + "</b><span>" + k[0] + '</span><em>' + esc(k[3]) + "</em></a>"; }).join("") + "</section>" +
      '<div class="hm-grid">' +
      card("Attendance today", ["attendance", "Register", "today"], attBar(b) +
        (b.off ? "" : (b.late.length ? '<h4 class="hm-sub">Late</h4>' + chips(b.late) : "") + (b.notIn.length ? '<h4 class="hm-sub">' + (b.pastStart ? "Not in yet" : "Not in yet · shift starts " + d.shifts[0].start) + "</h4>" + chips(b.notIn) : "") +
          (b.leave.length ? '<h4 class="hm-sub">On leave</h4>' + chips(b.leave) : "")) + trend(d, act, today)) +
      card("Leave requests" + (pLeaves.length ? ' <span class="count">' + pLeaves.length + "</span>" : ""), ["attendance", "All leave", "leave"],
        (pLeaves.length ? '<div class="hq-list" id="hm-wait">' + pLeaves.slice(0, 5).map(function (l) { return leaveRow(l, true, d); }).join("") + "</div>" : '<p class="muted small">No leave waiting. ✓</p>') +
        (function () { var o = offThisWeek(d, act, today); return o.length ? '<h4 class="hm-sub">Off this week</h4>' + chips(o) : ""; })()) +
      card("Expense claims" + (pClaims.length ? ' <span class="count">' + pClaims.length + "</span>" : ""), ["payroll", "All claims", "claims"],
        (pClaims.length ? '<div class="hq-list">' + pClaims.slice(0, 5).map(function (c) { return HR.claimsUI.row(c, true); }).join("") + "</div>" : '<p class="muted small">No claims waiting. ✓</p>') +
        (toPay ? '<p class="small muted">' + h.inr(toPay) + " approved · paid automatically with " + new Date().toLocaleDateString("en-IN", { month: "long" }) + " payroll.</p>" : "")) +
      card("Hiring", ["hiring", "Pipeline", "pipeline"],
        '<div class="funnel">' + ["Applied", "Shortlisted", "Interview", "Offer", "Hired"].map(function (s) { return '<span><b>' + (st[s] || 0) + "</b>" + s + "</span>"; }).join("") + "</div>" +
        (ivs.length ? '<h4 class="hm-sub">Interviews this week</h4><ul class="hm-events">' + ivs.slice(0, 4).map(function (i) { var c = E.findById(d.candidates, i.candidateId), j = E.findById(d.jobs, i.jobId); return '<li><span class="hm-ico">🗓</span><span>' + esc(c ? c.name : "") + ' <span class="muted small">' + esc(j ? j.title : "") + '</span></span><span class="muted small nowrap">' + new Date(i.start).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" }) + "</span></li>"; }).join("") + "</ul>" : '<p class="muted small">No interviews in the next 7 days.</p>') +
        (reqs ? '<p class="small"><a href="#/hiring" data-hm-sub="requests">' + reqs + " hiring request(s) waiting →</a></p>" : "")) +
      card("Coming up · 30 days", null, comingUp(d, act, today, true)) +
      card("Needs attention", null, alerts.length ? '<ul class="hm-alerts">' + alerts.map(function (a) { return '<li><a href="#/' + a[2] + '"><b>' + a[0] + "</b> " + a[1] + "</a></li>"; }).join("") + "</ul>" : '<p class="ok-text small">All clear — no data problems found.</p>') +
      "</div>" +
      (others.length ? '<h3 class="hm-section">Other approvals <span class="muted small">prepared by the system</span></h3>' +
        '<div class="sg-filter" data-subtabs="home"><button data-sub="all" aria-selected="' + (f === "all") + '">All ' + others.length + "</button>" +
        Object.keys(mods).map(function (m) { return '<button data-sub="' + m + '" aria-selected="' + (f === m) + '">' + (HR.h.modLabel(m)) + " " + mods[m] + "</button>"; }).join("") + "</div>" +
        '<div id="inbox">' + h.suggestionList(f === "all" ? null : f, ["leave", "claim"]) + "</div>" : "");
  }

  /* ---------- manager view: my team ---------- */
  function managerHome(d, me) {
    var today = A.dkey(new Date()), team = teamOf(d, me.id), direct = team.filter(function (e) { return e.managerId === me.id; });
    if (!team.length) return '<div class="view-head"><div><h2>' + greet(me.name) + "</h2></div></div>" + h.empty("No one reports to you yet.", "When people are added under you, their attendance, leave and claims show up here.");
    var ids = {}; team.forEach(function (e) { ids[e.id] = 1; });
    var b = todayBoard(d, team, today);
    var pLeaves = d.leaves.filter(function (l) { return l.status === "pending" && ids[l.empId]; });
    var pClaims = (d.claims || []).filter(function (c) { return c.status === "pending" && (c.approverId === me.id || ids[c.empId]); });
    var myReq = (d.requisitions || []).filter(function (q) { return q.empId === me.id; }).sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }).slice(0, 4);
    var now = new Date().toISOString(), ivs = d.interviews.filter(function (i) { return i.status === "scheduled" && i.start >= now && i.panel.indexOf(me.id) > -1; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    var statusOf = function (e) {
      var x = b.onTime.concat(b.late).filter(function (y) { return y.e.id === e.id; })[0];
      if (b.leave.some(function (y) { return y.e.id === e.id; })) return '<span class="tag info">On leave</span>';
      if (b.off) return '<span class="tag">' + esc(b.off.label) + "</span>";
      if (!x) return '<span class="tag bad-tag">Not in</span>';
      return '<span class="tag ' + (b.late.indexOf(x) > -1 ? "warn" : "ok") + '">In ' + x.sub + "</span>";
    };
    var kp = [["My team", team.length, direct.length + " direct report(s)"], ["Present today", b.off ? "—" : b.present + "/" + b.total, b.off ? b.off.label : b.late.length + " late"],
      ["On leave today", b.leave.length, offThisWeek(d, team, today).length + " leave(s) this week"], ["Waiting for you", pLeaves.length + pClaims.length, pLeaves.length + " leave · " + pClaims.length + " claims"]];
    return '<div class="view-head"><div><h2>' + greet(me.name) + '</h2><p class="muted">' + new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }) + " · your team at a glance</p></div></div>" +
      '<section class="kpis hm-kpis">' + kp.map(function (k) { return '<div class="kpi"><b>' + k[1] + "</b><span>" + k[0] + "</span><em>" + esc(k[2]) + "</em></div>"; }).join("") + "</section>" +
      '<div class="hm-grid">' +
      card("Leave requests" + (pLeaves.length ? ' <span class="count">' + pLeaves.length + "</span>" : ""), null,
        (pLeaves.length ? '<div class="hq-list">' + pLeaves.map(function (l) { return leaveRow(l, true, d); }).join("") + "</div>" : '<p class="muted small">No leave waiting. ✓</p>') +
        (function () { var o = offThisWeek(d, team, today); return o.length ? '<h4 class="hm-sub">Off this week</h4>' + chips(o) : ""; })()) +
      card("Expense claims" + (pClaims.length ? ' <span class="count">' + pClaims.length + "</span>" : ""), null,
        pClaims.length ? '<div class="hq-list">' + pClaims.map(function (c) { return HR.claimsUI.row(c, true); }).join("") + "</div>" : '<p class="muted small">No claims waiting. ✓</p>') +
      card("Team today", ["attendance", "Register", "register"], attBar(b) + '<ul class="hm-team">' + team.slice(0, 12).map(function (e) { var r = h.role(e.roleId); return '<li data-emp-open="' + e.id + '">' + h.avatar(e.name) + '<span><b>' + esc(e.name) + '</b><span class="muted small">' + esc(r ? r.title : "") + "</span></span>" + statusOf(e) + "</li>"; }).join("") + "</ul>" + trend(d, team, today)) +
      card("Hiring", ["hiring", "Requests", "requests"],
        (myReq.length ? '<ul class="hm-events">' + myReq.map(function (q) { var r = h.role(q.roleId); return '<li><span class="hm-ico">👤</span><span>' + q.count + " × " + esc(r ? r.title : "") + (q.note ? ' <span class="muted small">' + esc(q.note) + "</span>" : "") + '</span><span class="tag ' + (q.status === "approved" ? "ok" : q.status === "pending" ? "warn" : "bad-tag") + '">' + q.status + "</span></li>"; }).join("") + "</ul>" : '<p class="muted small">No hiring requests from you.</p>') +
        (ivs.length ? '<h4 class="hm-sub">You are interviewing</h4><ul class="hm-events">' + ivs.slice(0, 3).map(function (i) { var c = E.findById(d.candidates, i.candidateId); return '<li><span class="hm-ico">🗓</span><span>' + esc(c ? c.name : "") + '</span><span class="muted small nowrap">' + new Date(i.start).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" }) + "</span></li>"; }).join("") + "</ul>" : "") +
        '<button class="btn btn-ghost btn-sm" id="hmReq">Request a hire</button>') +
      card("Coming up · 30 days", null, comingUp(d, team, today, false)) +
      "</div>";
  }

  function decideLeave(id, approve) {
    if (approve) { var r = S.decideLeave(id, true); h.toast(r.ok ? "Leave approved" : r.errors[0], r.ok ? "ok" : ""); return; }
    var l = E.findById(h.D().leaves, id), e = h.emp(l.empId);
    h.openModal("Reject leave — " + e.name, '<form id="lrf" class="form">' + h.field("note", "Reason *", "", "text", "data-autofocus") + '<div id="lrErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-danger">Reject leave</button></div></form>', function (bx) {
      $("#lrf", bx).addEventListener("submit", function (ev) {
        ev.preventDefault(); var n = ev.target.note.value.trim(); if (!n) { $("#lrErr", bx).innerHTML = h.errorBox(["Add a reason so " + e.name.split(" ")[0] + " knows why."]); return; }
        S.decideLeave(id, false, n); h.closeModal(); h.toast("Leave rejected");
      });
    });
  }

  HR.views.home = {
    render: function () {
      var d = h.D(), u = S.user(), me = S.me();
      return u.role === "Manager" && me ? managerHome(d, me) : hrHome(d);
    },
    mount: function (el) {
      el.addEventListener("click", function (ev) {
        var t = ev.target.closest("button,[data-emp-open],a[data-hm-sub],a[data-scroll]"); if (!t) return;
        if (t.id === "approveAll") { var r = S.approveAll(); h.toast(r.done + " approved" + (r.failed ? " · " + r.failed + " need your input" : ""), "ok"); return; }
        if (t.id === "hmReq") { HR.hiringUI.requestForm(); return; }
        if (t.dataset.leaveOk) { decideLeave(t.dataset.leaveOk, true); return; }
        if (t.dataset.leaveNo) { decideLeave(t.dataset.leaveNo, false); return; }
        if (t.dataset.hmSub) { ev.preventDefault(); HR.ui.go(t.getAttribute("href").slice(2), t.dataset.hmSub); return; }
        if (t.dataset.scroll) { ev.preventDefault(); var x = document.getElementById(t.dataset.scroll) || document.getElementById("inbox"); if (x) x.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        if (t.dataset.empOpen) {
          var r2 = (S.user() || {}).role;
          if ((r2 === "HR Manager" || r2 === "HR Admin" || r2 === "Recruiter") && HR.people) HR.people.profile(t.dataset.empOpen);
        }
      });
    }
  };
})(window.HR = window.HR || {});
