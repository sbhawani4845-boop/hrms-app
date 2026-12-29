/* =========================================================
   Company setup in 4 steps. The industry template fills in
   functions, departments, sections, roles, bandwidth, KRAs and KPIs.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$;
  var CITY_CHIPS = ["Bengaluru", "Mumbai", "Pune", "Delhi", "Gurugram", "Noida", "Hyderabad", "Chennai", "Kolkata", "Ahmedabad", "Jaipur", "Kochi", "Indore"];
  var W = null;
  function reset() { W = { step: 1, name: "", industry: "IT & Services", weeklyOff: [0, 6], codePrefix: "", branches: [], roleIds: null, positions: {}, people: "", errors: [] }; }

  function tpl() { return HR.org.fromTemplate(W.industry); }

  function stepCompany() {
    var t = tpl();
    return '<div class="grid2">' + h.field("name", "Company name *", W.name, "text", ' data-autofocus placeholder="e.g. Sunrise Technologies"') +
      h.field("codePrefix", "Employee code prefix", W.codePrefix || prefix(W.name), "text", ' maxlength="5"') + "</div>" +
      '<div class="field"><span>Industry <em class="muted">(sets up your structure, roles and KPIs)</em></span><div class="pick">' +
      Object.keys(HR.org.TEMPLATES).map(function (k) {
        var x = HR.org.fromTemplate(k);
        return '<button type="button" class="pick-card' + (W.industry === k ? " on" : "") + '" data-industry="' + esc(k) + '"><b>' + esc(k) + '</b><span class="muted small">' + x.departments.length + " departments · " + x.roles.length + " roles</span></button>";
      }).join("") + "</div></div>" +
      '<div class="field"><span>Weekly off</span><div class="choice">' +
      [["0", "Sunday only"], ["0,6", "Saturday + Sunday"]].map(function (o) { return '<label><input type="radio" name="wo" value="' + o[0] + '"' + (W.weeklyOff.join(",") === o[0] ? " checked" : "") + "> " + o[1] + "</label>"; }).join("") + "</div></div>" +
      '<p class="hint">Employee codes will look like <b id="codePreview">' + esc((W.codePrefix || prefix(W.name) || "EMP") + "-0001") + "</b>. You can change the pattern later.</p>" +
      '<p class="muted small">Template preview: ' + t.functions.map(function (f) { return esc(f.name); }).join(" · ") + "</p>";
  }
  function prefix(n) { return String(n || "").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase(); }

  function stepRoles() {
    var t = tpl(), sel = W.roleIds || t.roles.map(function (r) { return r.id; });
    var out = '<p class="hint">The system set up <b>' + t.functions.length + " functions, " + t.departments.length + " departments, " + t.sections.length + " sections and " + t.roles.length +
      " roles</b>, each with approved positions (bandwidth) and ready KRAs/KPIs. Untick roles you don't have and adjust positions.</p><div class=\"tree\">";
    t.functions.forEach(function (f) {
      out += '<div class="tree-fn"><b>' + esc(f.name) + "</b>";
      t.departments.filter(function (d) { return d.functionId === f.id; }).forEach(function (d) {
        out += '<div class="tree-dept"><span class="muted small">' + esc(d.name) + "</span>";
        t.sections.filter(function (s) { return s.departmentId === d.id; }).forEach(function (s) {
          t.roles.filter(function (r) { return r.sectionId === s.id; }).forEach(function (r) {
            var pos = W.positions[r.id] != null ? W.positions[r.id] : r.bandwidth.positions;
            out += '<label class="tree-role"><input type="checkbox" data-role="' + r.id + '"' + (sel.indexOf(r.id) > -1 ? " checked" : "") + "> <span>" + esc(r.title) +
              ' <em class="muted small">' + esc(s.name) + " · " + r.kras.reduce(function (n, k) { return n + k.kpis.length; }, 0) + ' KPIs</em></span><input type="number" min="0" class="pos" data-pos="' + r.id + '" value="' + pos + '" title="Approved positions"></label>';
          });
        });
        out += "</div>";
      });
      out += "</div>";
    });
    return out + "</div>";
  }

  function stepBranches() {
    return '<p class="hint">Click your cities. Branch codes are filled in for you (used in attendance and employee codes).</p>' +
      '<div class="chips">' + CITY_CHIPS.map(function (c) { var on = W.branches.some(function (b) { return b.city === c; }); return '<button type="button" class="chip add' + (on ? " on" : "") + '" data-city="' + c + '">' + (on ? "✓ " : "+ ") + c + "</button>"; }).join("") + "</div>" +
      '<div class="inline-add"><input id="otherCity" placeholder="Other city"><button type="button" class="btn btn-ghost btn-sm" id="addCity">Add</button></div>' +
      (W.branches.length ? '<table class="mini"><thead><tr><th>Branch</th><th>Code</th><th>State</th><th></th></tr></thead><tbody>' + W.branches.map(function (b, i) {
        return '<tr><td><input data-bname="' + i + '" value="' + esc(b.name) + '"></td><td><input data-bcode="' + i + '" value="' + esc(b.code) + '" maxlength="4" class="short"></td><td class="muted small">' + esc(HR.org.stateOf(b.city) || "—") + '</td><td><button type="button" class="link small" data-bdel="' + i + '">Remove</button></td></tr>';
      }).join("") + "</tbody></table>" : "");
  }

  function stepPeople() {
    return '<p class="hint">Optional: paste your people (from Excel or any list). The system matches roles and branches, makes employee codes and picks managers. You can also skip and add people later.</p>' +
      '<label class="field"><span>One person per line: name, email, phone, role, branch, CTC</span><textarea id="peopleText" rows="6" placeholder="Ritu Saxena, ritu@company.in, 9811122233, Backend Developer, Pune, 11 L">' + esc(W.people) + "</textarea></label>" +
      '<button type="button" class="link small" id="samplePeople">Use sample list</button><div id="peoplePreview"></div>';
  }

  function render() {
    if (!W) reset();
    var steps = ["Company", "Structure & roles", "Branches", "People"];
    var body = [stepCompany, stepRoles, stepBranches, stepPeople][W.step - 1]();
    return '<div class="setup card"><div class="setup-head"><h2>Set up your company</h2><p class="muted">4 short steps. The system fills in most of it.</p>' +
      '<ol class="steps">' + steps.map(function (s, i) { return '<li class="' + (i + 1 === W.step ? "on" : i + 1 < W.step ? "done" : "") + '"><span>' + (i + 1 < W.step ? "✓" : i + 1) + "</span>" + s + "</li>"; }).join("") + "</ol></div>" +
      '<div class="setup-body" id="setupBody">' + body + "</div>" + h.errorBox(W.errors) +
      '<div class="form-actions">' + (W.step > 1 ? '<button class="btn btn-ghost" id="setupBack">Back</button>' : (HR.store.get().employees.length || HR.ui.MODE === "live" ? "" : '<button class="btn btn-ghost" id="setupSample">Use the sample company instead</button>')) +
      (W.step < 4 ? '<button class="btn btn-primary" id="setupNext">Next</button>' : '<button class="btn btn-ghost" id="setupSkip">Skip people</button><button class="btn btn-primary" id="setupDone">Finish setup</button>') + "</div></div>";
  }

  function collect(el) {
    if (W.step === 1) {
      W.name = $("[name=name]", el).value.trim(); W.codePrefix = $("[name=codePrefix]", el).value.trim().toUpperCase();
      var wo = $("input[name=wo]:checked", el); W.weeklyOff = wo.value.split(",").map(Number);
    }
    if (W.step === 2) {
      W.roleIds = $$("[data-role]", el).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.role; });
      $$("[data-pos]", el).forEach(function (i) { W.positions[i.dataset.pos] = Math.max(0, parseInt(i.value, 10) || 0); });
    }
    if (W.step === 3) {
      $$("[data-bname]", el).forEach(function (i) { W.branches[+i.dataset.bname].name = i.value.trim(); });
      $$("[data-bcode]", el).forEach(function (i) { W.branches[+i.dataset.bcode].code = i.value.trim().toUpperCase(); });
    }
    if (W.step === 4) { var t = $("#peopleText", el); W.people = t ? t.value : ""; }
  }
  function validate() {
    var e = [];
    if (W.step === 1 && !W.name) e.push("Company name is required.");
    if (W.step === 2 && !W.roleIds.length) e.push("Keep at least one role.");
    if (W.step === 3) {
      if (!W.branches.length) e.push("Add at least one branch.");
      var codes = {}; W.branches.forEach(function (b) { if (!b.code) e.push(b.name + ": code is required."); if (codes[b.code]) e.push("Two branches use code " + b.code + "."); codes[b.code] = 1; });
    }
    return e;
  }
  function addCity(c) {
    c = c.trim(); if (!c) return;
    if (W.branches.some(function (b) { return b.city.toLowerCase() === c.toLowerCase(); })) { W.branches = W.branches.filter(function (b) { return b.city.toLowerCase() !== c.toLowerCase(); }); return; }
    var code = c.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase(), n = 2;
    while (W.branches.some(function (b) { return b.code === code; })) code = code.slice(0, 2) + n++;
    W.branches.push({ city: c, name: W.branches.length ? c : c + " HQ", code: code });
  }
  // sample people that fit the roles and branches picked in steps 2-3
  function sampleList() {
    var names = ["Ritu Saxena", "Gaurav Menon", "Anita Das", "Kiran Bhat", "Neha Kulkarni", "Imran Qureshi"];
    var roles = tpl().roles.filter(function (r) { return W.roleIds.indexOf(r.id) > -1; });
    var dom = (W.name || "company").toLowerCase().split(/\s+/)[0].replace(/[^a-z]/g, "") || "company";
    return ["Name, Email, Phone, Role, Branch, CTC"].concat(names.slice(0, Math.min(names.length, Math.max(3, roles.length))).map(function (n, i) {
      var r = roles[i % roles.length], b = W.branches[i % W.branches.length];
      var ctc = Math.round((r.ctcMin + r.ctcMax) / 2 / 50000) * 0.5;
      return [n, n.toLowerCase().replace(" ", ".") + "@" + dom + ".example", "98" + String(11122233 + i * 1111111).slice(0, 8), r.title, b ? b.city : "", ctc + " L"].join(", ");
    })).join("\n");
  }
  function finish(withPeople) {
    var r = HR.service.setupCompany({ name: W.name, industry: W.industry, weeklyOff: W.weeklyOff, codePrefix: W.codePrefix || prefix(W.name), branches: W.branches, roleIds: W.roleIds });
    if (!r.ok) { W.errors = r.errors; HR.ui.render(); return; }
    var d = HR.store.get();
    d.roles.forEach(function (ro) { if (W.positions[ro.id] != null) ro.bandwidth.positions = W.positions[ro.id]; });
    var msg = "Company set up";
    if (withPeople && W.people.trim()) {
      var res = HR.service.bulkAdd(HR.org.parsePeopleList(W.people, d));
      msg += " · " + res.added.length + " people added" + (res.failed.length ? " · " + res.failed.length + " need fixing in People" : "");
    } else HR.store.save();
    reset(); h.toast(msg, "ok"); HR.ui.go("home");
  }

  HR.views.setup = {
    render: render,
    mount: function (el) {
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button"); if (!t) return;
        var body = $("#setupBody", el);
        if (t.dataset.industry) { collect(body); W.industry = t.dataset.industry; W.roleIds = null; W.positions = {}; HR.ui.render(); }
        if (t.dataset.city) { collect(body); addCity(t.dataset.city); HR.ui.render(); }
        if (t.id === "addCity") { collect(body); addCity($("#otherCity", el).value); HR.ui.render(); }
        if (t.dataset.bdel != null) { collect(body); W.branches.splice(+t.dataset.bdel, 1); HR.ui.render(); }
        if (t.id === "setupNext") { collect(body); W.errors = validate(); if (!W.errors.length) W.step++; HR.ui.render(); }
        if (t.id === "setupBack") { collect(body); W.errors = []; W.step--; HR.ui.render(); }
        if (t.id === "setupSample") { HR.store.reset(); reset(); HR.ui.go("home"); }
        if (t.id === "setupSkip") finish(false);
        if (t.id === "setupDone") { collect(body); finish(true); }
        if (t.id === "samplePeople") { $("#peopleText", el).value = sampleList(); preview(el); }
      });
      el.addEventListener("input", function (e) {
        if (e.target.name === "name" || e.target.name === "codePrefix") {
          var p = $("[name=codePrefix]", el);
          if (e.target.name === "name" && !W.codePrefix) p.value = prefix(e.target.value);
          if (e.target.name === "codePrefix") W.codePrefix = p.value.toUpperCase();
          $("#codePreview", el).textContent = (p.value.toUpperCase() || "EMP") + "-0001";
        }
        if (e.target.id === "peopleText") preview(el);
      });
    }
  };

  // Show how each pasted line was understood (roles from the template chosen in step 2)
  function preview(el) {
    var t = tpl(), roles = t.roles.filter(function (r) { return !W.roleIds || W.roleIds.indexOf(r.id) > -1; });
    var fake = { roles: roles, branches: W.branches.map(function (b, i) { return { id: "tmp" + i, name: b.name, city: b.city }; }) };
    var rows = HR.org.parsePeopleList($("#peopleText", el).value, fake);
    $("#peoplePreview", el).innerHTML = rows.length ? '<table class="mini"><thead><tr><th>Name</th><th>Role</th><th>Branch</th><th>CTC</th></tr></thead><tbody>' + rows.map(function (r) {
      var ro = HR.engine.findById(roles, r.roleId), br = HR.engine.findById(fake.branches, r.branchId);
      return "<tr><td>" + esc(r.name || "—") + "</td><td>" + (ro ? esc(ro.title) : '<span class="bad">not matched</span>') + "</td><td>" + esc(br ? br.name : "—") + "</td><td>" + (r.ctc ? h.lakh(r.ctc) : "—") + "</td></tr>";
    }).join("") + "</tbody></table>" : "";
  }
})(window.HR = window.HR || {});
