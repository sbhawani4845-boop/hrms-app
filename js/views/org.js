/* =========================================================
   Organization: company → branches; function → department → section → role.
   Roles carry bandwidth (approved positions, span, hours) and KRAs/KPIs.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$, E = HR.engine, S = HR.service;
  var KRA_LABELS = { ceo: "Leadership", head: "Function head", mgr: "Manager", lead: "Tech lead", dev: "Developer", qa: "QA", pm: "Product", finhead: "Finance head", acct: "Accountant",
    saleshead: "Sales head", sales: "Sales", hr: "HR", recruit: "Recruiter", prodop: "Production operator", prodsup: "Production supervisor", quality: "Quality", maint: "Maintenance",
    store: "Stores", purchase: "Purchase", storemgr: "Store manager", retail: "Retail staff", logistics: "Logistics" };

  function filled(roleId) { return h.D().employees.filter(function (e) { return e.roleId === roleId && e.status !== "exited"; }).length; }

  /* ---------- structure tree ---------- */
  function viewStructure() {
    var d = h.D();
    var out = '<div class="view-head"><div><p class="muted">Function › Department › Section › Role. Click any name to edit.</p></div><button class="btn btn-ghost btn-sm" data-unit="functions">+ Function</button></div><div class="org-tree">';
    d.functions.forEach(function (f) {
      out += '<section class="card tree-card"><div class="tree-row lvl0"><button class="link-plain" data-edit-unit="functions:' + f.id + '"><b>' + esc(f.name) + '</b></button><button class="link small" data-unit="departments" data-parent="' + f.id + '">+ Department</button></div>';
      d.departments.filter(function (x) { return x.functionId === f.id; }).forEach(function (dp) {
        out += '<div class="tree-row lvl1"><button class="link-plain" data-edit-unit="departments:' + dp.id + '">' + esc(dp.name) + '</button><button class="link small" data-unit="sections" data-parent="' + dp.id + '">+ Section</button></div>';
        d.sections.filter(function (s) { return s.departmentId === dp.id; }).forEach(function (s) {
          out += '<div class="tree-row lvl2"><button class="link-plain muted" data-edit-unit="sections:' + s.id + '">' + esc(s.name) + '</button><button class="link small" data-newrole="' + s.id + '">+ Role</button></div>';
          d.roles.filter(function (r) { return r.sectionId === s.id; }).forEach(function (r) {
            var n = filled(r.id), p = r.bandwidth.positions;
            out += '<div class="tree-row lvl3"><button class="link-plain" data-role="' + r.id + '">' + esc(r.title) + ' <span class="muted small">' + esc(r.grade || "") + "</span></button>" +
              '<span class="fill">' + h.bar(p ? n / p * 100 : 100, n > p ? "over" : n < p ? "gap" : "") + '<span class="small">' + n + "/" + p + "</span></span></div>";
          });
        });
      });
      out += "</section>";
    });
    return out + "</div>";
  }

  function unitForm(kind, u, parent) {
    var d = h.D(), parentKey = { departments: "functionId", sections: "departmentId" }[kind];
    var parents = kind === "departments" ? d.functions.map(function (x) { return [x.id, x.name]; }) : kind === "sections" ? d.departments.map(function (x) { var f = E.findById(d.functions, x.functionId); return [x.id, (f ? f.name + " › " : "") + x.name]; }) : null;
    var label = { functions: "function", departments: "department", sections: "section" }[kind];
    h.openModal((u ? "Edit " : "New ") + label, '<form id="uf">' + h.field("name", "Name *", u ? u.name : "") +
      (parents ? h.select("parent", "Belongs to *", [["", "Select…"]].concat(parents), u ? u[parentKey] : parent) : "") + '<div id="ufErr"></div>' +
      '<div class="form-actions">' + (u ? '<button type="button" class="btn btn-ghost danger-text" id="ufDel">Delete</button>' : "") + '<button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>', function (b) {
      $("#uf", b).addEventListener("submit", function (e) {
        e.preventDefault();
        var o = { id: u && u.id, name: $("[name=name]", b).value.trim() }; if (parentKey) o[parentKey] = $("[name=parent]", b).value;
        var r = S.saveUnit(kind, o); if (!r.ok) { $("#ufErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast("Saved", "ok");
      });
      var del = $("#ufDel", b); if (del) del.addEventListener("click", function () { var r = S.deleteUnit(kind, u.id); if (!r.ok) { $("#ufErr", b).innerHTML = h.errorBox(r.errors, "Can't delete"); return; } h.closeModal(); h.toast("Deleted"); });
    });
  }

  /* ---------- roles ---------- */
  function viewRoles() {
    var d = h.D();
    return '<div class="view-head"><div><p class="muted">Bandwidth = approved positions, how many people one person can manage, and weekly hours. Every role has KRAs with weighted KPIs.</p></div><button class="btn btn-primary btn-sm" data-newrole="">+ Role</button></div>' +
      '<div class="card table-wrap"><table><thead><tr><th>Role</th><th>Where</th><th>Filled</th><th>Span</th><th>CTC band</th><th>KRAs / KPIs</th><th></th></tr></thead><tbody>' +
      d.roles.map(function (r) {
        var n = filled(r.id), p = HR.org.rolePath(r, d);
        return "<tr><td><b>" + esc(r.title) + '</b> <span class="muted small">' + esc(r.grade || "") + '</span></td><td class="small muted">' + esc(p.text) + "</td><td>" +
          '<span class="' + (n < r.bandwidth.positions ? "warn-text" : n > r.bandwidth.positions ? "bad" : "") + '">' + n + " / " + r.bandwidth.positions + "</span></td><td>" + (r.bandwidth.maxReports || "—") +
          '</td><td class="small nowrap">' + (r.ctcMin ? h.lakh(r.ctcMin) + "–" + h.lakh(r.ctcMax) : "—") + "</td><td>" + r.kras.length + " / " + r.kras.reduce(function (s, k) { return s + k.kpis.length; }, 0) +
          '</td><td class="right"><button class="btn btn-ghost btn-sm" data-role="' + r.id + '">Edit</button></td></tr>';
      }).join("") + "</tbody></table></div>";
  }

  function roleForm(id, sectionId) {
    var d = h.D(), r0 = id ? E.findById(d.roles, id) : null;
    var r = r0 ? JSON.parse(JSON.stringify(r0)) : { title: "", sectionId: sectionId || "", grade: "", bandwidth: { positions: 1, maxReports: 0, hoursPerWeek: 45 }, ctcMin: "", ctcMax: "", kras: [], kit: [] };
    r.kit = r.kit || [];
    var EVERY = [[0, "Once, at joining"], [1, "Every month"], [3, "Every 3 months"], [6, "Every 6 months"], [12, "Every year"], [24, "Every 2 years"], [36, "Every 3 years"]];
    function kitHtml() {
      return '<div class="kra-head"><b>Items issued</b> <span class="muted small">given at joining, re-issued on schedule; returnable ones are collected at exit</span><button type="button" class="link small" id="kitSuggest">Suggest for this role</button></div>' +
        (r.kit.length ? r.kit.map(function (k, i) {
          return '<div class="kpi-row"><input data-ki="' + i + '" data-kf="item" value="' + esc(k.item) + '" placeholder="Item"><input data-ki="' + i + '" data-kf="qty" type="number" min="1" class="short" value="' + k.qty + '" title="Quantity">' +
            '<select data-ki="' + i + '" data-kf="every">' + EVERY.map(function (o) { return '<option value="' + o[0] + '"' + (Number(k.every) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" +
            '<label class="toggle small"><input type="checkbox" data-ki="' + i + '" data-kf="returnable"' + (k.returnable ? " checked" : "") + '> returnable</label><button type="button" class="link small" data-kidel="' + i + '">×</button></div>';
        }).join("") : '<p class="muted small">No items for this role.</p>') + '<button type="button" class="btn btn-ghost btn-sm" id="kitAdd">+ Item</button>';
    }
    var secs = d.sections.map(function (s) { var dp = E.findById(d.departments, s.departmentId); return [s.id, (dp ? dp.name + " › " : "") + s.name]; });
    function kraHtml() {
      var tw = r.kras.reduce(function (s, k) { return s + Number(k.weight || 0); }, 0);
      return '<div class="kra-head"><b>KRAs & KPIs</b> <span class="' + (tw === 100 || !r.kras.length ? "muted" : "bad") + ' small">weights total ' + tw + '%</span>' +
        '<select id="kraLib"><option value="">Load a ready KRA set…</option>' + Object.keys(HR.org.KRA).map(function (k) { return '<option value="' + k + '">' + esc(KRA_LABELS[k] || k) + "</option>"; }).join("") + "</select></div>" +
        r.kras.map(function (k, i) {
          return '<div class="kra"><div class="kra-row"><input data-k="' + i + '" data-kf="title" value="' + esc(k.title) + '" placeholder="KRA"><input data-k="' + i + '" data-kf="weight" type="number" class="short" value="' + k.weight + '"><span class="small muted">%</span><button type="button" class="link small" data-kdel="' + i + '">Remove</button></div>' +
            k.kpis.map(function (p, j) {
              return '<div class="kpi-row"><input data-k="' + i + '" data-p="' + j + '" data-pf="name" value="' + esc(p.name) + '" placeholder="KPI"><input data-k="' + i + '" data-p="' + j + '" data-pf="target" type="number" step="any" class="short" value="' + p.target + '" title="Target">' +
                '<input data-k="' + i + '" data-p="' + j + '" data-pf="unit" class="short" value="' + esc(p.unit) + '" title="Unit"><select data-k="' + i + '" data-p="' + j + '" data-pf="dir"><option value="up"' + (p.dir === "up" ? " selected" : "") + '>Higher is better</option><option value="down"' + (p.dir === "down" ? " selected" : "") + ">Lower is better</option></select>" +
                '<button type="button" class="link small" data-pdel="' + i + ":" + j + '">×</button></div>';
            }).join("") + '<button type="button" class="link small" data-padd="' + i + '">+ KPI</button></div>';
        }).join("") + '<button type="button" class="btn btn-ghost btn-sm" id="kraAdd">+ KRA</button>';
    }
    var html = '<form id="rf"><div class="grid2">' + h.field("title", "Role title *", r.title) + h.select("sectionId", "Section *", [["", "Select…"]].concat(secs), r.sectionId) +
      h.field("grade", "Grade", r.grade) + h.field("positions", "Approved positions *", r.bandwidth.positions, "number") +
      h.field("maxReports", "Max direct reports (span)", r.bandwidth.maxReports, "number") + h.field("hours", "Hours / week", r.bandwidth.hoursPerWeek, "number") +
      h.field("ctcMin", "CTC min (₹ lakh)", r.ctcMin ? r.ctcMin / 100000 : "", "number") + h.field("ctcMax", "CTC max (₹ lakh)", r.ctcMax ? r.ctcMax / 100000 : "", "number") + "</div>" +
      '<div id="kras">' + kraHtml() + '</div><div id="kit">' + kitHtml() + '</div><div id="rfErr"></div><div class="form-actions">' + (r0 ? '<button type="button" class="btn btn-ghost danger-text" id="rfDel">Delete role</button>' : "") +
      '<button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save role</button></div></form>';
    h.openModal(r0 ? "Edit role" : "New role", html, function (b) {
      function redraw() { $("#kras", b).innerHTML = kraHtml(); }
      function kitField(t) {
        var i = t.dataset.ki; if (i == null) return false;
        var f = t.dataset.kf; r.kit[i][f] = f === "returnable" ? t.checked : f === "item" ? t.value : Number(t.value); return true;
      }
      b.addEventListener("change", function (e) { kitField(e.target); });
      b.addEventListener("input", function (e) {
        var t = e.target, k = t.dataset.k; if (kitField(t) || k == null) return;
        if (t.dataset.kf) r.kras[k][t.dataset.kf] = t.dataset.kf === "weight" ? Number(t.value) : t.value;
        if (t.dataset.pf) r.kras[k].kpis[t.dataset.p][t.dataset.pf] = t.dataset.pf === "target" ? Number(t.value) : t.value;
        if (t.dataset.kf === "weight") $(".kra-head span", b).outerHTML = (function () { var tw = r.kras.reduce(function (s, x) { return s + Number(x.weight || 0); }, 0); return '<span class="' + (tw === 100 ? "muted" : "bad") + ' small">weights total ' + tw + "%</span>"; })();
      });
      b.addEventListener("change", function (e) {
        if (e.target.dataset.pf === "dir") r.kras[e.target.dataset.k].kpis[e.target.dataset.p].dir = e.target.value;
        if (e.target.id === "kraLib" && e.target.value) { r.kras = JSON.parse(JSON.stringify(HR.org.fromTemplate ? kraSet(e.target.value) : [])); redraw(); }
        if (e.target.name === "title" && !r.kras.length) { var g = guessKra(e.target.value); if (g) { r.kras = kraSet(g); redraw(); h.toast("KRAs suggested for this role — edit as needed"); } }
      });
      b.addEventListener("click", function (e) {
        var t = e.target;
        if (t.id === "kitAdd") { r.kit.push({ id: HR._internal.uid("kit"), item: "", qty: 1, every: 0, returnable: false }); $("#kit", b).innerHTML = kitHtml(); }
        if (t.dataset.kidel != null) { r.kit.splice(+t.dataset.kidel, 1); $("#kit", b).innerHTML = kitHtml(); }
        if (t.id === "kitSuggest") { r.kit = HR.pol.guessKit($("[name=title]", b).value || r.title); $("#kit", b).innerHTML = kitHtml(); h.toast("Suggested items loaded — edit as needed"); }
        if (t.id === "kraAdd") { r.kras.push({ id: HR._internal.uid("k"), title: "", weight: 0, kpis: [] }); redraw(); }
        if (t.dataset.kdel != null) { r.kras.splice(+t.dataset.kdel, 1); redraw(); }
        if (t.dataset.padd != null) { r.kras[+t.dataset.padd].kpis.push({ id: HR._internal.uid("p"), name: "", target: 100, unit: "%", dir: "up" }); redraw(); }
        if (t.dataset.pdel) { var q = t.dataset.pdel.split(":"); r.kras[+q[0]].kpis.splice(+q[1], 1); redraw(); }
      });
      $("#rf", b).addEventListener("submit", function (e) {
        e.preventDefault();
        var f = e.target.elements;
        var o = Object.assign(r, { id: r0 && r0.id, title: f.title.value.trim(), sectionId: f.sectionId.value, grade: f.grade.value.trim(),
          bandwidth: { positions: Number(f.positions.value), maxReports: Number(f.maxReports.value || 0), hoursPerWeek: Number(f.hours.value || 45) },
          ctcMin: f.ctcMin.value ? Math.round(f.ctcMin.value * 100000) : "", ctcMax: f.ctcMax.value ? Math.round(f.ctcMax.value * 100000) : "" });
        var res = S.saveRole(o); if (!res.ok) { $("#rfErr", b).innerHTML = h.errorBox(res.errors); return; }
        h.closeModal(); h.toast("Role saved", "ok");
      });
      var del = $("#rfDel", b); if (del) del.addEventListener("click", function () { var x = S.deleteUnit("roles", r0.id); if (!x.ok) { $("#rfErr", b).innerHTML = h.errorBox(x.errors, "Can't delete"); return; } h.closeModal(); h.toast("Role deleted"); });
    }, true);
  }
  function kraSet(key) {
    var t = { functions: [], departments: [], sections: [], roles: [] };
    return (HR.org.KRA[key] || []).map(function (k, i) { return { id: HR._internal.uid("k"), title: k[0], weight: k[1], kpis: k[2].map(function (p) { return { id: HR._internal.uid("p"), name: p[0], target: p[1], unit: p[2], dir: p[3] }; }) }; });
  }
  function guessKra(title) {
    var m = [[/chief|ceo|director|head of|plant head|business head/i, "ceo"], [/sales head|area sales/i, "saleshead"], [/sales/i, "sales"], [/recruit|talent/i, "recruit"], [/hr/i, "hr"], [/account/i, "acct"],
      [/finance/i, "finhead"], [/lead/i, "lead"], [/manager/i, "mgr"], [/qa|test/i, "qa"], [/develop|engineer/i, "dev"], [/product/i, "pm"], [/store/i, "store"], [/purchase/i, "purchase"], [/logistic/i, "logistics"], [/operator/i, "prodop"], [/quality/i, "quality"]];
    for (var i = 0; i < m.length; i++) if (m[i][0].test(title)) return m[i][1];
    return null;
  }

  /* ---------- branches ---------- */
  function viewBranches() {
    var d = h.D();
    return '<div class="view-head"><div><p class="muted">Each branch has a short code used in employee codes and attendance machines.</p></div><button class="btn btn-primary btn-sm" data-branch="">+ Branch</button></div>' +
      '<div class="cards3">' + d.branches.map(function (b) {
        var n = d.employees.filter(function (e) { return e.branchId === b.id && e.status !== "exited"; }).length, dv = d.devices.filter(function (x) { return x.branchId === b.id; }).length;
        return '<article class="card"><div class="job-head"><h3>' + esc(b.name) + ' <span class="chip">' + esc(b.code) + '</span></h3><button class="btn btn-ghost btn-sm" data-branch="' + b.id + '">Edit</button></div>' +
          '<p class="muted small">' + esc(b.address || b.city) + " · " + esc(b.state || "") + '</p><p class="small"><b>' + n + "</b> people · <b>" + dv + "</b> attendance machine(s)</p></article>";
      }).join("") + "</div>";
  }
  function branchForm(id) {
    var b = id ? E.findById(h.D().branches, id) : null;
    h.openModal(b ? "Edit branch" : "New branch", '<form id="bf"><div class="grid2">' + h.field("name", "Branch name *", b ? b.name : "") + h.field("city", "City *", b ? b.city : "", "text", ' list="cityList"') +
      h.field("code", "Short code *", b ? b.code : "", "text", ' maxlength="4"') + h.field("state", "State", b ? b.state : "") + "</div>" + h.field("address", "Address", b ? b.address : "") +
      '<datalist id="cityList">' + HR.engine.CITIES.map(function (c) { return "<option>" + c + "</option>"; }).join("") + '</datalist><div id="bfErr"></div><div class="form-actions">' +
      (b ? '<button type="button" class="btn btn-ghost danger-text" id="bfDel">Delete</button>' : "") + '<button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>', function (m) {
      var f = $("#bf", m).elements;
      f.city.addEventListener("input", function () { if (!b) { f.code.value = f.city.value.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase(); f.state.value = HR.org.stateOf(f.city.value); if (!f.name.value) f.name.value = f.city.value; } });
      $("#bf", m).addEventListener("submit", function (e) {
        e.preventDefault();
        var r = S.saveBranch({ id: b && b.id, name: f.name.value.trim(), city: f.city.value.trim(), code: f.code.value.trim(), state: f.state.value.trim(), address: f.address.value.trim() });
        if (!r.ok) { $("#bfErr", m).innerHTML = h.errorBox(r.errors); return; } h.closeModal(); h.toast("Branch saved", "ok");
      });
      var del = $("#bfDel", m); if (del) del.addEventListener("click", function () { var r = S.deleteUnit("branches", b.id); if (!r.ok) { $("#bfErr", m).innerHTML = h.errorBox(r.errors, "Can't delete"); return; } h.closeModal(); });
    });
  }

  /* ---------- org chart ---------- */
  function viewChart() {
    var d = h.D(), act = d.employees.filter(function (e) { return e.status !== "exited"; });
    var issues = HR.org.spanIssues(d);
    function node(e, depth) {
      var r = h.role(e.roleId), kids = act.filter(function (x) { return x.managerId === e.id; });
      var over = issues.some(function (i) { return i.manager.id === e.id; });
      return '<li><div class="oc-card' + (over ? " over" : "") + '" data-emp="' + e.id + '">' + h.avatar(e.name) + '<div><b>' + esc(e.name) + '</b><span class="small muted">' + esc(r ? r.title : "") + "</span>" +
        (kids.length ? '<span class="small">' + kids.length + " report" + (kids.length > 1 ? "s" : "") + (r && r.bandwidth.maxReports ? " / max " + r.bandwidth.maxReports : "") + "</span>" : "") + "</div></div>" +
        (kids.length ? '<ul>' + kids.map(function (k) { return node(k, depth + 1); }).join("") + "</ul>" : "") + "</li>";
    }
    var roots = act.filter(function (e) { return !e.managerId || !E.findById(act, e.managerId); });
    return '<div class="view-head"><div><p class="muted">Built from reporting lines. Click a person to open their profile.</p></div></div>' +
      (issues.length ? '<div class="warn card">⚠ ' + issues.map(function (i) { return esc(i.manager.name) + " has " + i.reports + " direct reports; the " + esc(i.role.title) + " role allows " + i.max + "."; }).join("<br>⚠ ") + "</div>" : "") +
      '<div class="orgchart card"><ul>' + roots.map(function (r) { return node(r, 0); }).join("") + "</ul></div>";
  }

  /* ---------- settings ---------- */
  function viewSettings() {
    var c = h.D().company, sh = h.D().shifts[0];
    return '<form id="cs" class="card form-card"><h3>Company</h3><div class="grid2">' + h.field("name", "Company name *", c.name) + h.field("legalName", "Legal name (for letters)", c.legalName) +
      h.select("industry", "Industry", Object.keys(HR.org.TEMPLATES), c.industry) + h.select("weeklyOff", "Weekly off", [["0", "Sunday"], ["0,6", "Saturday + Sunday"]], c.weeklyOff.join(",")) + "</div>" +
      "<h3>Employee code</h3><div class=\"grid2\">" + h.field("codePrefix", "Prefix", c.codePrefix) +
      h.select("codePattern", "Pattern", [["{PREFIX}-{SEQ}", "PREFIX-0001"], ["{PREFIX}-{BR}-{SEQ}", "PREFIX-BRANCH-0001"], ["{PREFIX}{YY}{SEQ}", "PREFIX + year + 0001"]], c.codePattern) + "</div>" +
      '<p class="hint">Next code: <b id="nextCode">' + esc(S.previewCode(h.D().branches[0] && h.D().branches[0].id)) + "</b></p>" +
      "<h3>Shift</h3><div class=\"grid2\">" + h.field("start", "Starts", sh.start, "time") + h.field("end", "Ends", sh.end, "time") + h.field("grace", "Grace (minutes)", sh.graceMin, "number") + h.field("half", "Half day below (hours)", sh.halfDayHours, "number") + "</div>" +
      "<h3>Adding people</h3>" + '<label class="toggle"><input type="checkbox" name="locked"' + (c.peopleLocked ? " checked" : "") + '> New people join only through approved hiring requests (turn off only to load existing staff)</label>' +
      '<div id="csErr"></div><div class="form-actions"><button class="btn btn-primary">Save settings</button></div></form>';
  }

  HR.views.org = {
    render: function () {
      var t = h.sub("org", "structure"); if (t === "chart") t = "structure";
      var body = { structure: viewStructure, roles: viewRoles, branches: viewBranches, settings: viewSettings }[t]();
      return '<div class="view-head"><div><h2>Organization</h2></div><a class="btn btn-ghost btn-sm" href="#/orgchart">⧉ See the org chart</a></div>' + h.tabs("org", [["structure", "Structure"], ["roles", "Roles & KPIs"], ["branches", "Branches"], ["settings", "Settings"]], t) + body;
    },
    mount: function (el) {
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button,[data-emp]"); if (!t) return;
        if (t.dataset.unit) unitForm(t.dataset.unit, null, t.dataset.parent);
        if (t.dataset.editUnit) { var p = t.dataset.editUnit.split(":"); unitForm(p[0], E.findById(h.D()[p[0]], p[1])); }
        if (t.dataset.role) roleForm(t.dataset.role);
        if (t.dataset.newrole != null) roleForm(null, t.dataset.newrole);
        if (t.dataset.branch != null) branchForm(t.dataset.branch || null);
        if (t.dataset.emp && HR.people) HR.people.profile(t.dataset.emp);
      });
      var cs = $("#cs", el);
      if (cs) {
        cs.addEventListener("change", function () {
          var c = Object.assign({}, h.D().company, { codePrefix: cs.elements.codePrefix.value.toUpperCase(), codePattern: cs.elements.codePattern.value });
          $("#nextCode", el).textContent = HR.org.nextCode(c, h.D().employees, h.D().branches[0], null);
        });
        cs.addEventListener("submit", function (e) {
          e.preventDefault(); var f = cs.elements;
          var r = S.saveCompany({ name: f.name.value.trim(), legalName: f.legalName.value.trim(), industry: f.industry.value, weeklyOff: f.weeklyOff.value.split(",").map(Number), codePrefix: f.codePrefix.value.trim().toUpperCase(), codePattern: f.codePattern.value });
          if (!r.ok) { $("#csErr", el).innerHTML = h.errorBox(r.errors); return; }
          S.saveShift({ start: f.start.value, end: f.end.value, graceMin: Number(f.grace.value), halfDayHours: Number(f.half.value) });
          if (!!f.locked.checked !== !!h.D().company.peopleLocked) S.lockPeople(f.locked.checked);
          h.toast("Settings saved", "ok");
        });
      }
    }
  };
  HR.orgUI = { roleForm: roleForm };
})(window.HR = window.HR || {});
