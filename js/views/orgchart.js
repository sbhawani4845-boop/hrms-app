/* =========================================================
   Org chart, drawn the way large companies do it:
   CEO on top, uniform cards (photo/initials, name, title,
   department, location), straight connector lines, department
   colours, vacant seats as dashed cards, teams of individual
   contributors hanging on both sides of one line, direct-report
   counts to expand/collapse, find a person, zoom, pan, print.
   Views: People (reporting lines) or Departments.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, E = HR.engine;
  var oc = { mode: "people", branch: "", open: true, zoom: null, collapsed: {}, find: "" };
  var PALETTE = ["#2563eb", "#0d9488", "#7c3aed", "#d97706", "#db2777", "#059669", "#4f46e5", "#dc2626", "#0891b2", "#65a30d"];

  function isHR() { var r = (HR.service.user() || {}).role; return r === "HR Manager" || r === "HR Admin" || r === "Recruiter"; }
  function ini(n) { var p = String(n || "").trim().split(/\s+/); return esc(((p[0] || "")[0] || "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase(); }
  function colorOf(d, fnId) { var i = d.functions.findIndex(function (f) { return f.id === fnId; }); return i < 0 ? "var(--primary)" : PALETTE[i % PALETTE.length]; }
  function tog(id, n, closed) {
    return n ? '<button class="oc-tog" data-tog="' + id + '" aria-expanded="' + !closed + '" title="' + (closed ? "Show" : "Hide") + ' team">' + n + ' <span aria-hidden="true">' + (closed ? "▾" : "▴") + "</span></button>" : "";
  }
  // individual contributors (no team) hang on both sides of one line, so wide teams stay compact
  function hang(cards) {
    var n = cards.length, last = n % 2 ? n - 1 : n - 2;
    return '<div class="oc-hang">' + cards.map(function (c, i) { return '<div class="oc-h ' + (i % 2 ? "r" : "l") + (i >= last ? " last" : "") + '">' + c + "</div>"; }).join("") + "</div>";
  }
  // small teams: one column hanging to the right of a line from the manager's card
  function stack(cards, free) {
    return '<div class="oc-stack' + (free ? " free" : "") + '">' + cards.map(function (c, i) { return '<div class="oc-s' + (i === cards.length - 1 ? " last" : "") + '">' + c + "</div>"; }).join("") + "</div>";
  }
  function group(items, leaves) {
    var n = leaves.length;
    if (!items.length) {
      if (n === 1) return "<ul><li>" + leaves[0] + "</li></ul>";
      return n ? (n > 4 ? hang(leaves) : stack(leaves)) : "";
    }
    if (n === 1) items.push("<li>" + leaves[0] + "</li>");
    else if (n) items.push("<li>" + (n > 4 ? hang(leaves) : stack(leaves, true)) + "</li>");
    return "<ul>" + items.join("") + "</ul>";
  }

  /* ---------- people ---------- */
  function peopleTree(d) {
    var act = d.employees.filter(function (e) { return e.status === "active" && (!oc.branch || e.branchId === oc.branch); });
    var issues = HR.org.spanIssues(d), kids = {}, vac = {}, big = act.length > 40, me = (HR.service.user() || {}).empId;
    act.forEach(function (e) { var m = e.managerId && E.findById(act, e.managerId) ? e.managerId : "_root"; (kids[m] = kids[m] || []).push(e); });
    if (oc.open) HR.org.manpower(d).forEach(function (m) {
      if (!m.gap) return;
      var mgr = HR.org.suggestManager(m.role.id, oc.branch || null, d), at = mgr && E.findById(act, mgr.id) ? mgr.id : "_root";
      (vac[at] = vac[at] || []).push(m);
    });
    // big companies open three levels deep; everyone can expand further
    function closed(id, depth) { return oc.collapsed[id] != null ? oc.collapsed[id] : big && depth >= 2; }
    function team(e) { return (kids[e.id] || []).length + (vac[e.id] || []).reduce(function (s, m) { return s + m.gap; }, 0); }
    function hasTeam(e, depth) { return team(e) > 0 && !closed(e.id, depth); }
    function card(e, depth) {
      var r = h.role(e.roleId), p = HR.org.rolePath(r, d), b = h.branch(e.branchId), ks = kids[e.id] || [], n = team(e);
      var over = issues.some(function (i) { return i.manager.id === e.id; });
      var meta = [p.department ? p.department.name : "", b ? b.city || b.name : ""].filter(Boolean).join(" · ");
      return '<div class="oc-node' + (over ? " over" : "") + (e.id === me ? " me" : "") + (oc.find === e.id ? " hit" : "") + '" data-emp="' + e.id + '" style="--c:' + colorOf(d, p.fn && p.fn.id) + '" title="' + esc(p.text) + '">' +
        '<span class="oc-av">' + ini(e.name) + '</span><div class="oc-txt"><b>' + esc(e.name) + "</b><span>" + esc(r ? r.title : "") + "</span><em>" + esc(meta) + "</em>" +
        (over ? '<i class="oc-flag">Over span · ' + ks.length + "/" + (r ? r.bandwidth.maxReports : "") + "</i>" : "") + (e.id === me ? '<i class="oc-you">You</i>' : "") + "</div>" + tog(e.id, n, closed(e.id, depth)) + "</div>";
    }
    function vacCard(m) {
      var p = HR.org.rolePath(m.role, d);
      return '<div class="oc-node vac" data-vac="' + m.role.id + '" style="--c:' + colorOf(d, p.fn && p.fn.id) + '"><span class="oc-av">+</span><div class="oc-txt"><b>Vacant' + (m.gap > 1 ? " × " + m.gap : "") + "</b><span>" + esc(m.role.title) +
        "</span><em>" + (m.openJobs ? "Hiring now" : "Approved · not yet hiring") + "</em></div></div>";
    }
    function children(list, vs, depth) {
      var wide = list.filter(function (e) { return hasTeam(e, depth); }), leaves = list.filter(function (e) { return !hasTeam(e, depth); }).map(function (e) { return card(e, depth); });
      (vs || []).forEach(function (m) { leaves.push(vacCard(m)); });
      return group(wide.map(function (e) { return node(e, depth); }), leaves);
    }
    function node(e, depth) { return "<li>" + card(e, depth) + (closed(e.id, depth) ? "" : children(kids[e.id] || [], vac[e.id], depth + 1)) + "</li>"; }
    var top = children(kids._root || [], vac._root, 0);
    if (!top) return "";
    return /^<ul>/.test(top) ? top.replace(/^<ul>/, '<ul class="oc-tree">') : '<ul class="oc-tree"><li>' + top + "</li></ul>";
  }

  /* ---------- departments ---------- */
  function deptTree(d) {
    var act = d.employees.filter(function (e) { return e.status === "active" && (!oc.branch || e.branchId === oc.branch); });
    function inRoles(roles) { return act.filter(function (e) { return roles.some(function (r) { return r.id === e.roleId; }); }); }
    function plan(roles) { return roles.reduce(function (s, r) { return s + r.bandwidth.positions; }, 0); }
    function head(people) {
      var ids = {}; people.forEach(function (e) { ids[e.id] = 1; });
      return people.slice().sort(function (a, b) {
        var ta = ids[a.managerId] ? 1 : 0, tb = ids[b.managerId] ? 1 : 0; if (ta !== tb) return ta - tb;
        var ra = h.role(a.roleId), rb = h.role(b.roleId); return (rb ? rb.bandwidth.maxReports : 0) - (ra ? ra.bandwidth.maxReports : 0);
      })[0];
    }
    function box(u) {
      var ppl = inRoles(u.roles), ap = plan(u.roles), hd = head(ppl), n = ppl.length, hr = hd && h.role(hd.roleId), pct = ap ? Math.min(100, Math.round(n / ap * 100)) : 0;
      return '<div class="oc-node unit u-' + u.kind + '" style="--c:' + u.color + '" data-unit="' + u.id + '">' +
        '<div class="oc-row"><span class="oc-av' + (hd ? "" : " none") + '">' + (hd ? ini(hd.name) : "?") + '</span><div class="oc-txt"><b>' + esc(u.name) + "</b><span>" + (hd ? esc(hd.name) + (hr ? " · " + esc(hr.title) : "") : "Head not assigned") + "</span>" +
        "<em>" + n + " of " + ap + " positions filled" + (n < ap ? ' · <span class="warn-text">' + (ap - n) + " vacant</span>" : "") + "</em></div></div>" +
        '<div class="oc-fill" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
        (u.list ? '<div class="oc-roles">' + u.roles.map(function (r) { var k = inRoles([r]).length; return '<div class="oc-rrow" data-role="' + r.id + '"><span>' + esc(r.title) + '</span><i class="' + (k < r.bandwidth.positions ? "warn-text" : "") + '">' + k + "/" + r.bandwidth.positions + "</i></div>"; }).join("") + "</div>" : "") +
        tog(u.id, u.kids.length, !!oc.collapsed[u.id]) + "</div>";
    }
    function render(u) {
      if (!u.kids.length || oc.collapsed[u.id]) return "<li>" + box(u) + "</li>";
      var open = function (k) { return k.kids.length && !oc.collapsed[k.id]; };
      return "<li>" + box(u) + group(u.kids.filter(open).map(render), u.kids.filter(function (k) { return !open(k); }).map(box)) + "</li>";
    }
    var fns = d.functions.map(function (f) {
      var color = colorOf(d, f.id), fRoles = [];
      var deps = d.departments.filter(function (x) { return x.functionId === f.id; }).map(function (dp) {
        var dRoles = [];
        var secs = d.sections.filter(function (s) { return s.departmentId === dp.id; }).map(function (s) {
          var roles = d.roles.filter(function (r) { return r.sectionId === s.id; }); dRoles = dRoles.concat(roles);
          return { id: s.id, kind: "sec", name: s.name, roles: roles, color: color, kids: [], list: true };
        });
        fRoles = fRoles.concat(dRoles);
        if (secs.length === 1) return { id: dp.id, kind: "dep", name: dp.name + (secs[0].name !== dp.name ? " · " + secs[0].name : ""), roles: dRoles, color: color, kids: [], list: true };
        return { id: dp.id, kind: "dep", name: dp.name, roles: dRoles, color: color, kids: secs };
      });
      if (deps.length === 1) { var only = deps[0]; return Object.assign({}, only, { id: f.id, kind: "fn", name: f.name + " › " + only.name }); }
      return { id: f.id, kind: "fn", name: f.name, roles: fRoles, color: color, kids: deps };
    });
    return '<ul class="oc-tree">' + render({ id: "_co", kind: "co", name: d.company.name, roles: d.roles, color: "var(--primary)", kids: fns }) + "</ul>";
  }

  function fit(el) {
    var wrap = $(".oc-wrap", el), cv = $(".oc-canvas", el); if (!wrap || !cv) return;
    cv.style.zoom = 1;
    // default: whole company if it stays readable, else readable size with drag to move; "Fit" always shows everything
    var whole = Math.min(1, (wrap.clientWidth - 8) / cv.offsetWidth);
    var s = oc.zoom === "fit" ? whole : oc.zoom != null ? oc.zoom : whole >= 0.45 ? whole : 0.72;
    s = Math.max(0.2, Math.min(1.5, s));
    cv.style.zoom = s; oc._s = s;
    if (oc.zoom == null && s > whole) { var root = $(".oc-tree > li > .oc-node", el); if (root) wrap.scrollLeft = Math.max(0, (root.offsetLeft + root.offsetWidth / 2) * s - wrap.clientWidth / 2); }
    var z = $("#ocZoom", el); if (z) z.textContent = Math.round(s * 100) + "%";
  }

  function miniCard(id) {
    var d = h.D(), e = h.emp(id), r = h.role(e.roleId), p = HR.org.rolePath(r, d), m = h.emp(e.managerId), b = h.branch(e.branchId);
    var team = d.employees.filter(function (x) { return x.managerId === id && x.status === "active"; });
    h.openModal(e.name, '<div class="prof-head">' + h.avatar(e.name) + "<div><h3>" + esc(e.name) + '</h3><span class="muted">' + esc(r ? r.title : "") + "</span></div></div>" +
      '<div class="detail-row"><span>Department</span><b>' + esc(p.text) + '</b></div><div class="detail-row"><span>Branch</span><b>' + esc(b ? b.name : "—") + "</b></div>" +
      '<div class="detail-row"><span>Reports to</span><b>' + esc(m ? m.name : "—") + '</b></div><div class="detail-row"><span>Team</span><b>' + (team.length ? team.map(function (t) { return esc(t.name); }).join(", ") : "—") + "</b></div>" +
      '<div class="detail-row"><span>Contact</span><b>' + esc(e.email || "") + (e.phone ? " · " + esc(e.phone) : "") + "</b></div>" +
      '<div class="form-actions"><button class="btn btn-primary" data-close>Close</button></div>');
  }

  function findPerson(q) {
    var d = h.D(), s = String(q || "").trim().toLowerCase(); if (!s) { oc.find = ""; return; }
    var act = d.employees.filter(function (e) { return e.status === "active"; });
    var e = act.filter(function (x) { return x.name.toLowerCase() === s; })[0] || act.filter(function (x) { return x.name.toLowerCase().indexOf(s) >= 0 || (x.code || "").toLowerCase() === s; })[0];
    if (!e) { h.toast("No one called “" + q + "”", "warn"); return; }
    oc.find = e.id; oc.mode = "people";
    if (oc.branch && e.branchId !== oc.branch) oc.branch = "";
    for (var m = h.emp(e.managerId), guard = 0; m && guard < 50; m = h.emp(m.managerId), guard++) oc.collapsed[m.id] = false;
  }

  HR.views.orgchart = {
    render: function () {
      var d = h.D(), act = d.employees.filter(function (e) { return e.status === "active"; });
      var mp = HR.org.manpower(d), gaps = mp.reduce(function (s, m) { return s + m.gap; }, 0), issues = HR.org.spanIssues(d);
      var body = oc.mode === "people" ? peopleTree(d) : deptTree(d);
      return '<div class="view-head"><div><h2>Org chart</h2><p class="muted">' + esc(d.company.name) + " · " + act.length + " people · " + d.departments.length + " departments · " + d.branches.length + " branches · " +
        (gaps ? '<span class="warn-text">' + gaps + " vacant</span>" : "no vacancies") + (issues.length ? ' · <span class="bad">' + issues.length + " over span</span>" : "") + "</p></div></div>" +
        '<div class="toolbar oc-bar"><div class="seg" role="group" aria-label="Chart type"><button data-ocmode="people" aria-pressed="' + (oc.mode === "people") + '">Reporting lines</button><button data-ocmode="dept" aria-pressed="' + (oc.mode === "dept") + '">Departments</button></div>' +
        '<input id="ocFind" class="oc-find" list="ocNames" placeholder="Find a person…" aria-label="Find a person" value="' + esc(oc.find ? (h.emp(oc.find) || {}).name || "" : "") + '"><datalist id="ocNames">' + act.map(function (e) { return "<option value=\"" + esc(e.name) + "\">"; }).join("") + "</datalist>" +
        '<select id="ocBranch" aria-label="Branch"><option value="">All branches</option>' + d.branches.map(function (b) { return '<option value="' + b.id + '"' + (oc.branch === b.id ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") + "</select>" +
        (oc.mode === "people" ? '<label class="toggle"><input type="checkbox" id="ocOpen"' + (oc.open ? " checked" : "") + "> Vacancies</label>" : "") +
        '<span class="oc-zoom"><button class="btn btn-ghost btn-sm" data-z="-" aria-label="Zoom out">−</button><button class="btn btn-ghost btn-sm" data-z="fit" title="Fit to screen"><span id="ocZoom">Fit</span></button><button class="btn btn-ghost btn-sm" data-z="+" aria-label="Zoom in">+</button></span>' +
        '<button class="btn btn-ghost btn-sm" id="ocExpand">Expand all</button><button class="btn btn-ghost btn-sm" id="ocCollapse">Top levels</button><button class="btn btn-ghost btn-sm" id="ocPrint">Print / PDF</button></div>' +
        (body ? '<div class="oc-wrap"><div class="oc-canvas">' + body + "</div></div>" : h.empty("No one here yet.", "Add people (or pick another branch) and the chart draws itself from who reports to whom.")) +
        '<div class="oc-legend">' + d.functions.map(function (f) { return '<span><i style="--c:' + colorOf(d, f.id) + '"></i>' + esc(f.name) + "</span>"; }).join("") +
        (oc.mode === "people" ? '<span><i class="v"></i>Vacant seat</span><span class="muted">Number under a card = direct reports (click to show or hide). Drag to move around.</span>' : '<span class="muted">Bar = positions filled vs approved.</span>') + "</div>";
    },
    mount: function (el) {
      requestAnimationFrame(function () {
        fit(el);
        var hit = $(".oc-node.hit", el); if (hit) hit.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
      });
      var onResize = function () { if (!document.body.contains(el)) { window.removeEventListener("resize", onResize); return; } if (oc.zoom == null || oc.zoom === "fit") fit(el); };
      window.addEventListener("resize", onResize);
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button,[data-emp],[data-vac],[data-role]"); if (!t || el._dragged) return;
        if (t.dataset.tog) {
          e.stopPropagation(); var n = t.closest(".oc-node"), wasClosed = t.getAttribute("aria-expanded") === "false";
          oc.collapsed[t.dataset.tog] = !wasClosed; HR.ui.render(); return;
        }
        if (t.dataset.ocmode) { oc.mode = t.dataset.ocmode; oc.collapsed = {}; HR.ui.render(); return; }
        if (t.dataset.z) { var s = oc._s || 1; oc.zoom = t.dataset.z === "fit" ? "fit" : Math.max(0.2, Math.min(1.5, s + (t.dataset.z === "+" ? 0.15 : -0.15))); fit(el); return; }
        if (t.id === "ocExpand") { var all = {}; h.D().employees.forEach(function (x) { all[x.id] = false; }); oc.collapsed = oc.mode === "people" ? all : {}; HR.ui.render(); return; }
        if (t.id === "ocCollapse") { var c = {}, d = h.D(); if (oc.mode === "people") d.employees.forEach(function (x) { var m = h.emp(x.managerId); if (m && m.managerId) c[m.id] = true; }); else d.functions.forEach(function (f) { c[f.id] = true; }); oc.collapsed = c; HR.ui.render(); return; }
        if (t.id === "ocPrint") { var w = $(".oc-wrap", el); if (!w) return; var z0 = oc.zoom; oc.zoom = "fit"; fit(el); w.classList.add("print-area"); window.print(); w.classList.remove("print-area"); oc.zoom = z0; fit(el); return; }
        if (t.dataset.emp) { if (isHR() && HR.people) HR.people.profile(t.dataset.emp); else miniCard(t.dataset.emp); return; }
        if (t.dataset.vac && isHR()) { HR.ui.go("manpower"); return; }
        if (t.dataset.role && isHR() && HR.orgUI) HR.orgUI.roleForm(t.dataset.role);
      });
      // drag the background to move around a big chart
      var wrap = $(".oc-wrap", el);
      if (wrap) wrap.addEventListener("pointerdown", function (ev) {
        if (ev.button !== 0 || ev.target.closest("button,.oc-rrow")) return;
        var x0 = ev.clientX, y0 = ev.clientY, sl = wrap.scrollLeft, st = wrap.scrollTop; el._dragged = false;
        function mv(m) { var dx = m.clientX - x0, dy = m.clientY - y0; if (Math.abs(dx) + Math.abs(dy) > 5) { el._dragged = true; wrap.classList.add("grabbing"); } wrap.scrollLeft = sl - dx; wrap.scrollTop = st - dy; }
        function up() { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); wrap.classList.remove("grabbing"); setTimeout(function () { el._dragged = false; }, 0); }
        window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
      });
      var fd = $("#ocFind", el); if (fd) fd.addEventListener("change", function () { findPerson(fd.value); HR.ui.render(); });
      var br = $("#ocBranch", el); if (br) br.addEventListener("change", function () { oc.branch = br.value; HR.ui.render(); });
      var op = $("#ocOpen", el); if (op) op.addEventListener("change", function () { oc.open = op.checked; HR.ui.render(); });
    }
  };
})(window.HR = window.HR || {});
