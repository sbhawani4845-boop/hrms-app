/* =========================================================
   Org chart: the whole organization on one screen.
   People (reporting lines, open positions) or Departments
   (function › department › section with headcount vs plan).
   Scales itself to fit; zoom, collapse, print.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, E = HR.engine;
  var oc = { mode: "people", branch: "", open: true, zoom: null, collapsed: {} };

  function hueOf(s) { var x = 0; s = String(s || ""); for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) % 360; return x; }
  function isHR() { var r = (HR.service.user() || {}).role; return r === "HR Manager" || r === "HR Admin" || r === "Recruiter"; }
  function toggle(id, n) { return n ? '<button class="oc-tog" data-tog="' + id + '" title="' + (oc.collapsed[id] ? "Show" : "Hide") + ' team" aria-label="' + (oc.collapsed[id] ? "Show" : "Hide") + ' team">' + (oc.collapsed[id] ? "+" + n : "–") + "</button>" : ""; }

  /* ---------- people ---------- */
  function peopleTree(d) {
    var act = d.employees.filter(function (e) { return e.status === "active" && (!oc.branch || e.branchId === oc.branch); });
    var issues = HR.org.spanIssues(d), kids = {}, vac = {};
    act.forEach(function (e) { var m = e.managerId && E.findById(act, e.managerId) ? e.managerId : "_root"; (kids[m] = kids[m] || []).push(e); });
    if (oc.open) HR.org.manpower(d).forEach(function (m) {
      if (!m.gap) return;
      var mgr = HR.org.suggestManager(m.role.id, oc.branch || null, d), at = mgr && E.findById(act, mgr.id) ? mgr.id : "_root";
      (vac[at] = vac[at] || []).push(m);
    });
    function hasTeam(e) { return !oc.collapsed[e.id] && ((kids[e.id] || []).length || (vac[e.id] || []).length); }
    function card(e) {
      var r = h.role(e.roleId), p = HR.org.rolePath(r, d), ks = kids[e.id] || [], n = ks.length + (vac[e.id] ? 1 : 0);
      var over = issues.some(function (i) { return i.manager.id === e.id; }), fn = p.function ? p.function.name : "";
      return '<div class="oc-node' + (over ? " over" : "") + '" data-emp="' + e.id + '" style="--h:' + hueOf(fn) + '" title="' + esc(p.text) + '">' + h.avatar(e.name) +
        '<div class="oc-txt"><b>' + esc(e.name) + "</b><span>" + esc(r ? r.title : "") + '</span><em>' + esc(p.department ? p.department.name : "") + (ks.length ? " · " + ks.length + (r && r.bandwidth.maxReports ? "/" + r.bandwidth.maxReports : "") : "") + "</em></div>" + toggle(e.id, n) + "</div>";
    }
    function vacCard(list) {
      return '<div class="oc-node vac" data-vac="1"><span class="avatar">+</span><div class="oc-txt"><b>Open positions</b>' +
        list.map(function (m) { return "<span>" + m.gap + " × " + esc(m.role.title) + (m.openJobs ? " · hiring" : "") + "</span>"; }).join("") + "</div></div>";
    }
    // people with a team spread sideways; people without one stack in a column, so the chart stays narrow
    function children(list, vs) {
      var wide = list.filter(hasTeam), leaf = list.filter(function (e) { return !hasTeam(e); }).map(card);
      if (vs && vs.length) leaf.push(vacCard(vs));
      var items = wide.map(node);
      if (leaf.length) items.push('<li class="oc-col"><div class="oc-colwrap">' + leaf.join("") + "</div></li>");
      return items.length ? "<ul>" + items.join("") + "</ul>" : "";
    }
    function node(e) { return "<li>" + card(e) + (oc.collapsed[e.id] ? "" : children(kids[e.id] || [], vac[e.id])) + "</li>"; }
    var top = children(kids._root || [], vac._root);
    return top ? top.replace(/^<ul>/, '<ul class="oc-tree">') : "";
  }

  /* ---------- departments ---------- */
  function deptTree(d) {
    var act = d.employees.filter(function (e) { return e.status === "active" && (!oc.branch || e.branchId === oc.branch); });
    function inRoles(roles) { return act.filter(function (e) { return roles.some(function (r) { return r.id === e.roleId; }); }); }
    function plan(roles) { return roles.reduce(function (s, r) { return s + r.bandwidth.positions; }, 0); }
    // head of a unit = its top person (whose manager is outside the unit); ties go to the bigger span
    function head(people) {
      var ids = {}; people.forEach(function (e) { ids[e.id] = 1; });
      return people.slice().sort(function (a, b) {
        var ta = ids[a.managerId] ? 1 : 0, tb = ids[b.managerId] ? 1 : 0; if (ta !== tb) return ta - tb;
        var ra = h.role(a.roleId), rb = h.role(b.roleId); return (rb ? rb.bandwidth.maxReports : 0) - (ra ? ra.bandwidth.maxReports : 0);
      })[0];
    }
    // u = {id, kind, name, roles, hue, kids:[u], list: bool (show roles inside the box)}
    function box(u) {
      var ppl = inRoles(u.roles), ap = plan(u.roles), hd = head(ppl), n = ppl.length;
      return '<div class="oc-node unit u-' + u.kind + '" style="--h:' + u.hue + '" data-unit="' + u.id + '"><div class="oc-txt"><b>' + esc(u.name) + "</b><span>" + (hd ? "Head: " + esc(hd.name) : "no one yet") + "</span>" +
        '<em class="' + (n < ap ? "warn-text" : n > ap ? "bad" : "") + '">' + n + " / " + ap + " people</em>" +
        (u.list ? u.roles.map(function (r) { var k = inRoles([r]).length; return '<span class="oc-role" data-role="' + r.id + '">' + esc(r.title) + ' <i class="' + (k < r.bandwidth.positions ? "warn-text" : "") + '">' + k + "/" + r.bandwidth.positions + "</i></span>"; }).join("") : "") +
        "</div>" + toggle(u.id, u.kids.length) + "</div>";
    }
    function render(u) {
      if (!u.kids.length || oc.collapsed[u.id]) return "<li>" + box(u) + "</li>";
      var wide = u.kids.filter(function (k) { return k.kids.length && !oc.collapsed[k.id]; }), leaf = u.kids.filter(function (k) { return !(k.kids.length && !oc.collapsed[k.id]); });
      var items = wide.map(render);
      if (leaf.length) items.push('<li class="oc-col"><div class="oc-colwrap">' + leaf.map(box).join("") + "</div></li>");
      return "<li>" + box(u) + "<ul>" + items.join("") + "</ul></li>";
    }
    var fns = d.functions.map(function (f) {
      var hue = hueOf(f.name), fRoles = [];
      var deps = d.departments.filter(function (x) { return x.functionId === f.id; }).map(function (dp) {
        var dRoles = [];
        var secs = d.sections.filter(function (s) { return s.departmentId === dp.id; }).map(function (s) {
          var roles = d.roles.filter(function (r) { return r.sectionId === s.id; }); dRoles = dRoles.concat(roles);
          return { id: s.id, kind: "sec", name: s.name, roles: roles, hue: hue, kids: [], list: true };
        });
        fRoles = fRoles.concat(dRoles);
        // a department with a single section: show its roles directly
        if (secs.length === 1) return { id: dp.id, kind: "dep", name: dp.name + (secs[0].name !== dp.name ? " · " + secs[0].name : ""), roles: dRoles, hue: hue, kids: [], list: true };
        return { id: dp.id, kind: "dep", name: dp.name, roles: dRoles, hue: hue, kids: secs };
      });
      // a function with a single department: merge the two boxes
      if (deps.length === 1) { var only = deps[0]; return Object.assign({}, only, { id: f.id, kind: "fn", name: f.name + " › " + only.name }); }
      return { id: f.id, kind: "fn", name: f.name, roles: fRoles, hue: hue, kids: deps };
    });
    return '<ul class="oc-tree">' + render({ id: "_co", kind: "co", name: d.company.name, roles: d.roles, hue: 220, kids: fns }) + "</ul>";
  }

  function fit(el) {
    var wrap = $(".oc-wrap", el), cv = $(".oc-canvas", el); if (!wrap || !cv) return;
    cv.style.transform = "none";
    var w = cv.scrollWidth, ht = cv.scrollHeight, avail = wrap.clientWidth - 8;
    var s = oc.zoom != null ? oc.zoom : Math.min(1, avail / w);
    s = Math.max(0.2, Math.min(1.6, s));
    cv.style.transform = "scale(" + s + ")";
    cv.style.marginLeft = Math.max(0, (avail - w * s) / 2) + "px";
    wrap.style.height = Math.ceil(ht * s + 16) + "px";
    var z = $("#ocZoom", el); if (z) z.textContent = Math.round(s * 100) + "%";
    oc._s = s;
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

  HR.views.orgchart = {
    render: function () {
      var d = h.D(), act = d.employees.filter(function (e) { return e.status === "active"; });
      var mp = HR.org.manpower(d), gaps = mp.reduce(function (s, m) { return s + m.gap; }, 0), issues = HR.org.spanIssues(d);
      var body = oc.mode === "people" ? peopleTree(d) : deptTree(d);
      return '<div class="view-head"><div><h2>Org chart</h2><p class="muted">' + act.length + " people · " + d.departments.length + " departments · " + d.branches.length + " branches · " +
        (gaps ? '<span class="warn-text">' + gaps + " open position(s)</span>" : "no open positions") + (issues.length ? ' · <span class="bad">' + issues.length + " manager(s) over span</span>" : "") + "</p></div></div>" +
        '<div class="toolbar oc-bar"><div class="seg" role="group" aria-label="Chart type"><button data-ocmode="people" aria-pressed="' + (oc.mode === "people") + '">People</button><button data-ocmode="dept" aria-pressed="' + (oc.mode === "dept") + '">Departments</button></div>' +
        '<select id="ocBranch"><option value="">All branches</option>' + d.branches.map(function (b) { return '<option value="' + b.id + '"' + (oc.branch === b.id ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") + "</select>" +
        (oc.mode === "people" ? '<label class="toggle"><input type="checkbox" id="ocOpen"' + (oc.open ? " checked" : "") + "> Open positions</label>" : "") +
        '<span class="oc-zoom"><button class="btn btn-ghost btn-sm" data-z="-" aria-label="Zoom out">−</button><button class="btn btn-ghost btn-sm" data-z="fit" title="Fit to screen"><span id="ocZoom">Fit</span></button><button class="btn btn-ghost btn-sm" data-z="+" aria-label="Zoom in">+</button></span>' +
        '<button class="btn btn-ghost btn-sm" id="ocExpand">Expand all</button><button class="btn btn-ghost btn-sm" id="ocPrint">Print / PDF</button></div>' +
        (body ? '<div class="oc-wrap card"><div class="oc-canvas">' + body + "</div></div>" : h.empty("No one here yet.", "Add people (or pick another branch) and the chart draws itself from who reports to whom.")) +
        '<p class="muted small">' + (oc.mode === "people" ? "Colour = function. Numbers show direct reports / the role's allowed span; red border = over span. Dashed boxes are approved positions not yet filled." : "Each box: people in seat / approved positions, and who heads it.") + "</p>";
    },
    mount: function (el) {
      requestAnimationFrame(function () { fit(el); });
      var onResize = function () { if (!document.body.contains(el)) { window.removeEventListener("resize", onResize); return; } if (oc.zoom == null) fit(el); };
      window.addEventListener("resize", onResize);
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button,[data-emp],[data-vac],[data-role]"); if (!t) return;
        if (t.dataset.tog) { e.stopPropagation(); oc.collapsed[t.dataset.tog] = !oc.collapsed[t.dataset.tog]; HR.ui.render(); return; }
        if (t.dataset.ocmode) { oc.mode = t.dataset.ocmode; oc.collapsed = {}; HR.ui.render(); return; }
        if (t.dataset.z) { var s = oc._s || 1; oc.zoom = t.dataset.z === "fit" ? null : Math.max(0.25, Math.min(1.6, s + (t.dataset.z === "+" ? 0.15 : -0.15))); fit(el); return; }
        if (t.id === "ocExpand") { oc.collapsed = {}; HR.ui.render(); return; }
        if (t.id === "ocPrint") { var w = $(".oc-wrap", el); if (!w) return; oc.zoom = null; fit(el); w.classList.add("print-area"); window.print(); w.classList.remove("print-area"); return; }
        if (t.dataset.emp) { if (isHR() && HR.people) HR.people.profile(t.dataset.emp); else miniCard(t.dataset.emp); return; }
        if (t.dataset.vac && isHR()) { HR.ui.go("manpower"); return; }
        if (t.dataset.role && isHR() && HR.orgUI) HR.orgUI.roleForm(t.dataset.role);
      });
      var br = $("#ocBranch", el); if (br) br.addEventListener("change", function () { oc.branch = br.value; HR.ui.render(); });
      var op = $("#ocOpen", el); if (op) op.addEventListener("change", function () { oc.open = op.checked; HR.ui.render(); });
    }
  };
})(window.HR = window.HR || {});
