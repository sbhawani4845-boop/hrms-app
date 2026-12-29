/* =========================================================
   Letters (offer, appointment, increment, experience, relieving) from
   editable templates, and company policies with acknowledgements.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$, E = HR.engine, S = HR.service;

  function viewLetters() {
    var d = h.D();
    return '<div class="toolbar"><button class="btn btn-primary btn-sm" id="newLetter">+ New letter</button><span class="muted small">Pick a person and a type — the letter is written for you from the template.</span></div>' +
      '<div class="card table-wrap"><table class="rows"><thead><tr><th>Letter</th><th>Type</th><th>Issued</th><th>By</th></tr></thead><tbody>' +
      (d.letters.length ? d.letters.map(function (l) { return '<tr data-letter="' + l.id + '" tabindex="0"><td><b>' + esc(l.title) + "</b></td><td>" + esc((d.templates[l.type] || {}).name || l.type) + '</td><td class="small">' + h.fmtShort(l.createdAt) + '</td><td class="small">' + esc(l.by || "") + "</td></tr>"; }).join("") :
        '<tr><td colspan="4" class="muted">No letters yet.</td></tr>') + "</tbody></table></div>";
  }

  function letterForm(preset) {
    preset = preset || {};
    var d = h.D(), types = Object.keys(d.templates).filter(function (t) { return t !== "offer"; });
    var html = '<form id="lf2"><div class="grid2">' + h.select("type", "Letter *", types.map(function (t) { return [t, d.templates[t].name]; }), preset.type || "increment") +
      h.select("empId", "Employee *", [["", "Select…"]].concat(d.employees.map(function (e) { return [e.id, e.name + " · " + e.code + (e.status === "exited" ? " (exited)" : "")]; })), preset.empId) + "</div>" +
      '<div id="lfExtra" class="grid2"></div><label class="field"><span>Letter (edit freely)</span><textarea name="text" rows="14" class="letter-text"></textarea></label><div id="lfMiss"></div><div id="lfErr2"></div>' +
      '<div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Issue letter</button></div></form>';
    h.openModal("New letter", html, function (b) {
      var f = $("#lf2", b).elements, touched = false;
      function extras() {
        var t = f.type.value, e = h.emp(f.empId.value);
        $("#lfExtra", b).innerHTML = t === "increment" ? h.field("newCtc", "New annual CTC (₹)", e ? Math.round(e.ctc * 1.1 / 1000) * 1000 : "", "number") + h.field("effective", "Effective from", HR.att.dkey(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)), "date") :
          (t === "experience" || t === "relieving") ? h.field("lwd", "Last working day", e && e.lwd ? e.lwd : "", "date") : "";
      }
      function fill() {
        if (touched) return;
        var e = h.emp(f.empId.value); if (!e) { f.text.value = ""; return; }
        var ex = {};
        if (f.newCtc) { ex = { oldCtc: h.inr(e.ctc), ctc: h.inr(f.newCtc.value), ctcWords: HR.docs.inWords(f.newCtc.value), effective: HR.docs.fmtDay(f.effective.value) }; }
        if (f.lwd) ex.lwd = HR.docs.fmtDay(f.lwd.value);
        var r = HR.docs.render(d.templates[f.type.value].body, HR.docs.varsForEmployee(e, d, ex));
        f.text.value = r.text;
        $("#lfMiss", b).innerHTML = r.missing.length ? '<div class="warn">⚠ Fill in: ' + r.missing.map(esc).join(", ") + "</div>" : "";
      }
      $("#lf2", b).addEventListener("change", function (ev) { if (ev.target.name === "type" || ev.target.name === "empId") { touched = false; extras(); } if (ev.target.name !== "text") fill(); });
      $("#lf2", b).addEventListener("input", function (ev) { if (ev.target.name === "newCtc") fill(); if (ev.target.name === "text") touched = true; });
      extras(); fill();
      $("#lf2", b).addEventListener("submit", function (ev) {
        ev.preventDefault(); var e = h.emp(f.empId.value);
        if (!e) { $("#lfErr2", b).innerHTML = h.errorBox(["Pick the employee."]); return; }
        if (f.type.value === "increment") {
          // recorded as an increment: letter + salary change now or on the effective date
          if (/\[\w+\]/.test(f.text.value)) { $("#lfErr2", b).innerHTML = h.errorBox(["Fill the highlighted [fields] before issuing."]); return; }
          var x = S.applyIncrements([{ empId: e.id, newCtc: Number(f.newCtc.value), text: f.text.value }], f.effective.value, "Individual increment");
          if (!x.ok) { $("#lfErr2", b).innerHTML = h.errorBox(x.errors); return; }
          h.closeModal(); h.toast("Increment letter issued · " + (f.effective.value <= HR.att.dkey(new Date()) ? "CTC updated" : "CTC changes on " + HR.docs.fmtDay(f.effective.value)), "ok"); viewLetter(h.D().letters[0].id); return;
        }
        var r = S.issueLetter({ type: f.type.value, empId: e.id, title: d.templates[f.type.value].name + " — " + e.name, text: f.text.value });
        if (!r.ok) { $("#lfErr2", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast("Letter issued", "ok"); viewLetter(r.letter.id);
      });
    }, true);
  }

  function viewLetter(id) {
    var l = E.findById(h.D().letters, id);
    h.openModal(l.title, '<div class="print-area letter"><pre>' + esc(l.text) + '</pre></div><div class="form-actions no-print"><button class="btn btn-ghost" data-close>Close</button><button class="btn btn-primary" onclick="window.print()">Print / Save PDF</button></div>', null, true);
  }

  function viewTemplates() {
    var d = h.D();
    return '<p class="muted small">Use {{fields}} such as {{name}}, {{role}}, {{ctc}}, {{doj}}, {{manager}}, {{company}}. They are filled in automatically.</p><div class="cards3">' +
      Object.keys(d.templates).map(function (k) { return '<article class="card"><h3>' + esc(d.templates[k].name) + '</h3><p class="small muted clamp">' + esc(d.templates[k].body.slice(0, 160)) + '…</p><button class="btn btn-ghost btn-sm" data-tpl="' + k + '">Edit template</button></article>'; }).join("") + "</div>";
  }
  function templateForm(k) {
    var t = h.D().templates[k];
    h.openModal("Template — " + t.name, '<textarea id="tplBody" rows="18" class="letter-text">' + esc(t.body) + '</textarea><div class="form-actions"><button class="btn btn-ghost" id="tplReset">Restore default</button><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="tplSave">Save</button></div>', function (b) {
      $("#tplSave", b).addEventListener("click", function () { S.saveTemplate(k, $("#tplBody", b).value); h.closeModal(); h.toast("Template saved", "ok"); });
      $("#tplReset", b).addEventListener("click", function () { $("#tplBody", b).value = HR.docs.LETTERS[k].body; });
    }, true);
  }

  function viewPolicies() {
    var d = h.D(), act = d.employees.filter(function (e) { return e.status === "active"; });
    return '<div class="toolbar"><button class="btn btn-primary btn-sm" id="newPolicy">+ Policy</button><span class="muted small">Editing a policy makes a new version and asks everyone to acknowledge again.</span></div><div class="cards3">' +
      d.policies.map(function (p) {
        var n = act.filter(function (e) { return p.acks.indexOf(e.id) > -1; }).length, pct = act.length ? Math.round(n / act.length * 100) : 0;
        return '<article class="card"><div class="job-head"><h3>' + esc(p.title) + ' <span class="muted small">v' + p.version + "</span></h3></div>" + h.bar(pct, pct < 90 ? "gap" : "") +
          '<p class="small">' + n + "/" + act.length + " acknowledged (" + pct + '%)</p><div class="btn-row"><button class="btn btn-ghost btn-sm" data-pol="' + p.id + '">View / edit</button>' +
          (pct < 100 ? '<button class="btn btn-ghost btn-sm" data-remind="' + p.id + '">Remind ' + (act.length - n) + "</button>" : "") + "</div></article>";
      }).join("") + "</div>";
  }
  function policyForm(id) {
    var p = id ? E.findById(h.D().policies, id) : null;
    h.openModal(p ? p.title : "New policy", '<form id="pf">' + h.field("title", "Title *", p ? p.title : "") + h.textarea("body", "Policy text *", p ? p.body : "", 12) +
      '<div id="pfErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>', function (b) {
      $("#pf", b).addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target.elements;
        var r = S.savePolicy({ id: p && p.id, title: f.title.value.trim(), body: f.body.value.trim() });
        if (!r.ok) { $("#pfErr", b).innerHTML = h.errorBox(r.errors); return; } h.closeModal(); h.toast("Policy saved", "ok");
      });
    }, true);
  }

  HR.views.docs = {
    render: function () {
      var t = h.sub("docs", "letters");
      return '<div class="view-head"><div><h2>Letters & policies</h2></div></div>' + h.tabs("docs", [["letters", "Letters"], ["templates", "Templates"], ["policies", "Policies"]], t) +
        ({ letters: viewLetters, templates: viewTemplates, policies: viewPolicies })[t]();
    },
    mount: function (el) {
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button,[data-letter]"); if (!t) return;
        if (t.id === "newLetter") letterForm();
        if (t.dataset.letter) viewLetter(t.dataset.letter);
        if (t.dataset.tpl) templateForm(t.dataset.tpl);
        if (t.id === "newPolicy") policyForm();
        if (t.dataset.pol) policyForm(t.dataset.pol);
        if (t.dataset.remind) { var r = S.remindPolicy(t.dataset.remind); h.toast("Reminder sent to " + r.count + " people", "ok"); }
      });
    }
  };
  HR.docsUI = { letterForm: letterForm, viewLetter: viewLetter };
})(window.HR = window.HR || {});
