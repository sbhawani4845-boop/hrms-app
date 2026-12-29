/* =========================================================
   Hiring end to end: job (from manpower gap) → CV paste → auto-shortlist
   → interview slot → offer letter → accepted → employee + appointment letter.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$, E = HR.engine, S = HR.service;
  var STAGES = ["Applied", "Shortlisted", "Interview", "Offer", "Hired", "Rejected"];
  var jobFilter = "all";
  function cand(id) { return E.findById(h.D().candidates, id); }
  function job(id) { return E.findById(h.D().jobs, id); }
  function panelNames(ids) { return (ids || []).map(function (id) { var p = h.emp(id); return p ? p.name : id; }).join(", "); }

  /* ---------- pipeline ---------- */
  function viewPipeline() {
    var d = h.D(), list = d.candidates.filter(function (c) { return jobFilter === "all" || c.jobId === jobFilter; });
    var head = '<div class="toolbar"><select id="jobFilter"><option value="all">All jobs</option>' + d.jobs.map(function (j) { return '<option value="' + j.id + '"' + (jobFilter === j.id ? " selected" : "") + ">" + esc(j.title) + " · " + esc(j.location) + "</option>"; }).join("") +
      '</select><span class="muted small">Drag a card to move it. Click to open.</span></div>';
    return head + '<div class="board">' + STAGES.map(function (st) {
      var cs = list.filter(function (c) { return c.stage === st; });
      return '<section class="col" data-stage="' + st + '"><h3>' + st + ' <span class="count">' + cs.length + "</span></h3>" + cs.map(function (c) {
        var iv = S.nextInterview(c.id), j = job(c.jobId), pend = d.suggestions.some(function (s) { return s.candidateId === c.id && s.status === "pending"; });
        return '<div class="pcard" draggable="true" data-cid="' + c.id + '" tabindex="0"><div class="pcard-top"><b>' + esc(c.name) + "</b>" + h.matchChip(c.match && c.match.score) + "</div>" +
          '<span class="muted small">' + esc(j ? j.title : "") + "</span>" + (iv ? '<span class="small iv-chip">📅 ' + esc(h.fmtDate(iv.start)) + "</span>" : "") +
          (c.employeeId ? '<span class="small ok-text">✓ Employee ' + esc((h.emp(c.employeeId) || {}).code || "") + "</span>" : "") +
          (pend ? '<span class="small pend-chip">● suggestion waiting</span>' : "") + "</div>";
      }).join("") + "</section>";
    }).join("") + "</div>";
  }
  function moveTo(id, stage) {
    var r = S.moveStage(id, stage);
    if (r.needSchedule) { scheduleModal(id); return; }
    var msg = { Shortlisted: " · interview slot suggested", Offer: " · offer letter drafted", Hired: " · employee record ready to approve" }[stage] || "";
    h.toast(cand(id).name + " → " + stage + msg, "ok");
  }

  /* ---------- jobs ---------- */
  function viewJobs() {
    var d = h.D();
    return '<div class="toolbar"><span class="muted small">' + (hrTeam() ? "Jobs open from approved hiring requests, or pick a role and the system fills skills, location and panel." : "Need someone? Raise a hiring request; HR approves it and the job opens here.") + "</span>" +
      (hrTeam() ? '<button class="btn btn-primary btn-sm" id="newJob">+ New job</button>' : '<button class="btn btn-primary btn-sm" id="reqHire2">Request a hire</button>') + '</div><div class="jobs">' +
      d.jobs.map(function (j) {
        var cs = d.candidates.filter(function (c) { return c.jobId === j.id; });
        var counts = STAGES.map(function (s) { var n = cs.filter(function (c) { return c.stage === s; }).length; return n ? '<span class="small"><b>' + n + "</b> " + s + "</span>" : ""; }).join("");
        var r = h.role(j.roleId);
        return '<article class="card job"><div class="job-head"><h3>' + esc(j.title) + (Number(j.openings) > 1 ? ' <span class="chip">' + j.openings + " openings</span>" : "") + (j.status === "closed" ? ' <span class="chip">closed</span>' : "") + "</h3>" + (hrTeam() ? '<button class="btn btn-ghost btn-sm" data-editjob="' + j.id + '">Edit</button>' : "") + "</div>" +
          '<p class="muted small">' + esc(j.location) + " · " + esc(j.minExp) + "+ yrs" + (r && r.ctcMin ? " · " + h.lakh(r.ctcMin) + "–" + h.lakh(r.ctcMax) : "") + " · panel: " + esc(panelNames(j.panel)) + "</p>" +
          '<div class="chips">' + j.skills.map(function (s) { return '<span class="chip">' + esc(s) + "</span>"; }).join("") + "</div>" +
          '<div class="job-counts">' + (counts || '<span class="muted small">No candidates yet</span>') + "</div></article>";
      }).join("") + "</div>";
  }
  function jobForm(id, preset) {
    var d = h.D(), j = id ? job(id) : null, v = j || preset || { panel: [], skills: [] };
    var html = '<form id="jf" novalidate><div class="grid2">' +
      h.select("roleId", "Role (from your organization)", [["", "— none —"]].concat(d.roles.map(function (r) { return [r.id, r.title]; })), v.roleId) +
      h.field("title", "Job title *", v.title) + h.select("branchId", "Branch", d.branches.map(function (b) { return [b.id, b.name]; }), v.branchId) + h.field("location", "Location *", v.location) +
      h.field("minExp", "Min experience (years) *", v.minExp, "number") + (j ? h.select("status", "Status", [["open", "Open"], ["closed", "Closed"]], j.status) : "") + "</div>" +
      h.field("skills", "Skills * (comma separated)", (v.skills || []).join(", ")) + '<div id="skillSuggest" class="hint"></div>' +
      '<fieldset class="field"><span>Interview panel *</span><div class="choice scroll-choice">' + d.employees.filter(function (e) { return e.status === "active"; }).map(function (p) {
        return '<label><input type="checkbox" name="panel" value="' + p.id + '"' + ((v.panel || []).indexOf(p.id) > -1 ? " checked" : "") + "> " + esc(p.name) + ' <span class="muted small">' + esc((h.role(p.roleId) || {}).title || "") + "</span></label>";
      }).join("") + "</div></fieldset>" + (preset && !j ? '<p class="hint">✨ Filled from the role: skills, branch and a panel (team manager + HR). Check and create.</p>' : "") +
      '<div id="jfErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">' + (j ? "Save job" : "Create job") + "</button></div></form>";
    h.openModal(j ? "Edit job" : "New job opening", html, function (b) {
      var f = $("#jf", b).elements;
      function suggest() {
        var have = f.skills.value.split(",").map(function (s) { return s.trim().toLowerCase(); });
        var sug = E.suggestSkillsForRole(f.title.value).filter(function (s) { return have.indexOf(s.toLowerCase()) === -1; });
        $("#skillSuggest", b).innerHTML = sug.length ? "Suggested skills: " + sug.map(function (s) { return '<button type="button" class="chip add" data-skill="' + esc(s) + '">+ ' + esc(s) + "</button>"; }).join("") : "";
      }
      f.roleId.addEventListener("change", function () {
        if (!f.roleId.value) return;
        var p = S.jobFromRole(f.roleId.value);
        f.title.value = p.title; f.branchId.value = p.branchId; f.location.value = p.location; if (!f.minExp.value) f.minExp.value = p.minExp;
        if (!f.skills.value) f.skills.value = p.skills.join(", ");
        $$("input[name=panel]", b).forEach(function (x) { x.checked = p.panel.indexOf(x.value) > -1; });
        suggest(); h.toast("Filled from role — check and create");
      });
      f.branchId.addEventListener("change", function () { var br = h.branch(f.branchId.value); if (br) f.location.value = br.city; });
      f.title.addEventListener("input", suggest); f.skills.addEventListener("input", suggest);
      b.addEventListener("click", function (e) { if (e.target.dataset.skill) { var cur = f.skills.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean); f.skills.value = cur.concat([e.target.dataset.skill]).join(", "); suggest(); } });
      $("#jf", b).addEventListener("submit", function (e) {
        e.preventDefault();
        var o = { id: j && j.id, roleId: f.roleId.value, title: f.title.value.trim(), branchId: f.branchId.value, location: f.location.value.trim(), minExp: f.minExp.value.trim(),
          skills: f.skills.value.split(","), panel: $$("input[name=panel]:checked", b).map(function (x) { return x.value; }) };
        if (j) o.status = f.status.value;
        var r = S.saveJob(o);
        if (!r.ok) { $("#jfErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast(j ? "Job saved · candidates re-scored" : "Job created", "ok");
      });
      suggest();
    }, true);
  }

  /* ---------- candidate form ---------- */
  function candidateForm(id) {
    var d = h.D(), c = id ? cand(id) : null, v = c || {};
    var html = (c ? "" : '<div class="paste"><label class="field"><span>Paste CV text <em class="muted">(the system fills the form)</em></span><textarea id="cvText" rows="5" placeholder="Paste the CV here…" data-autofocus></textarea></label>' +
      '<div class="paste-actions"><button class="btn btn-primary btn-sm" id="extractBtn" type="button">✨ Extract details</button><span class="muted small">Sample CV:</span>' +
      HR.seed.SAMPLE_CVS.map(function (s, i) { return '<button class="link small" type="button" data-sample="' + i + '">' + esc(s.label) + "</button>"; }).join("") + "</div></div>") +
      '<form id="cf" novalidate><div class="grid2">' + h.field("name", "Full name *", v.name) + h.field("email", "Email *", v.email, "email") + h.field("phone", "Phone *", v.phone, "tel") +
      h.field("location", "Location", v.location) + h.field("exp", "Experience (years)", v.exp, "number") +
      h.select("jobId", "Job *", [["", "Select…"]].concat(d.jobs.filter(function (j) { return j.status !== "closed"; }).map(function (j) { return [j.id, j.title + " · " + j.location]; })), v.jobId) + "</div>" +
      h.field("skills", "Skills (comma separated)", (v.skills || []).join(", ")) + '<div id="jobHint" class="hint"></div><div id="liveDup"></div><div id="cfErr"></div>' +
      '<div class="form-actions"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary">' + (c ? "Save" : "Approve & save") + "</button></div></form>";
    h.openModal(c ? "Edit " + c.name : "Add candidate", html, function (b) {
      var form = $("#cf", b), auto = {};
      function read() {
        var o = { id: c && c.id };
        ["name", "email", "phone", "location", "exp", "jobId"].forEach(function (k) { o[k] = form.elements[k].value.trim(); });
        o.skills = form.elements.skills.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
        var cv = $("#cvText", b); if (cv && cv.value.trim()) o.cvText = cv.value.trim(); else if (c) o.cvText = c.cvText;
        return o;
      }
      function hint() {
        var o = read(), box = $("#jobHint", b), best = E.bestJob(o, d.jobs);
        if (!best || !o.skills.length) { box.innerHTML = ""; return; }
        var cur = o.jobId ? E.score(o, job(o.jobId)) : null;
        var x = cur ? "Match: " + h.matchChip(cur.score) + ' <span class="muted small">' + esc(cur.reason) + "</span>" : "";
        if (!o.jobId || best.job.id !== o.jobId) x += (x ? "<br>" : "") + "Best fit: <b>" + esc(best.job.title) + "</b> " + h.matchChip(best.result.score) + ' <button class="link small" type="button" id="useBest" data-j="' + best.job.id + '">Use this job</button>';
        box.innerHTML = x;
      }
      function liveDup() {
        var errs = E.validateCandidate(read(), d.candidates).filter(function (e) { return /^Duplicate/.test(e); });
        $("#liveDup", b).innerHTML = errs.length ? '<div class="warn">⚠ ' + errs.map(esc).join("<br>⚠ ") + "</div>" : "";
      }
      function extract(text) {
        var p = E.parseCV(text, d.jobs); auto = p.auto;
        ["name", "email", "phone", "location"].forEach(function (k) { if (p[k]) form.elements[k].value = p[k]; });
        if (p.exp !== "") form.elements.exp.value = p.exp;
        if (p.skills.length) form.elements.skills.value = p.skills.join(", ");
        var best = E.bestJob(read(), d.jobs);
        if (best && !form.elements.jobId.value) { form.elements.jobId.value = best.job.id; auto.jobId = true; }
        $$(".field", form).forEach(function (f) { f.classList.toggle("auto", !!auto[f.dataset.f]); });
        hint(); liveDup();
        var n = Object.keys(auto).length, missing = ["name", "email", "phone"].filter(function (k) { return !auto[k]; });
        h.toast(n ? "Auto-filled " + n + " fields" + (missing.length ? " · please add " + missing.join(", ") : " · check and approve") : "Nothing found. Fill the form manually.", n ? "ok" : "");
      }
      var ex = $("#extractBtn", b); if (ex) ex.addEventListener("click", function () { extract($("#cvText", b).value); });
      $$("[data-sample]", b).forEach(function (s) { s.addEventListener("click", function () { var t = HR.seed.SAMPLE_CVS[+s.dataset.sample].text; $("#cvText", b).value = t; form.reset(); extract(t); }); });
      form.addEventListener("input", function (e) { var f = e.target.closest(".field"); if (f) { f.classList.remove("auto"); auto[f.dataset.f] = false; } hint(); if (/email|phone/.test(e.target.name)) liveDup(); });
      form.addEventListener("change", function (e) { if (e.target.name === "jobId") hint(); });
      b.addEventListener("click", function (e) { if (e.target.id === "useBest") { form.elements.jobId.value = e.target.dataset.j; hint(); } });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var r = S.saveCandidate(read(), auto);
        if (!r.ok) { $("#cfErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal();
        if (c) { h.toast("Saved", "ok"); return; }
        h.toast("Saved · system suggests " + r.suggestion.type + " (" + r.suggestion.score + "%) — see Home", "ok");
      });
      if (c) hint();
      HR.hiringUI._candForm = { extract: extract, form: form, body: b };
    }, true);
  }

  /* ---------- candidate detail ---------- */
  function candidateDetail(id) {
    var c = cand(id), j = job(c.jobId), d = h.D(), r = E.score(c, j);
    var ivs = d.interviews.filter(function (i) { return i.candidateId === id; }).sort(function (a, b) { return new Date(b.start) - new Date(a.start); });
    var letter = c.offer && c.offer.letterId && E.findById(d.letters, c.offer.letterId);
    var next = "";
    if (c.stage === "Offer") next = letter ? '<button class="btn btn-primary" id="accept">Mark offer accepted</button>' : '<button class="btn btn-primary" id="offer">Prepare offer letter</button>';
    else if (c.stage === "Hired" && !c.employeeId) next = '<button class="btn btn-primary" id="onboard">Create employee</button>';
    else if (c.stage !== "Rejected" && c.stage !== "Hired") next = '<button class="btn btn-primary" id="sched">' + (S.nextInterview(id) ? "Reschedule" : "Schedule interview") + "</button>";
    var html = '<div class="detail">' + dr("Job", j ? j.title + " · " + j.location : "—") + dr("Stage", c.stage) + dr("Contact", c.email + " · " + c.phone) + dr("Experience", c.exp + " yrs · " + (c.location || "—")) +
      '<div class="detail-row"><span>Match</span><div>' + h.matchChip(r.score) + ' <span class="muted small">' + esc(r.reason) + "</span></div></div>" +
      (c.offer ? dr("Offer", h.lakh(c.offer.ctc) + " · joining " + h.fmtShort(c.offer.doj) + (letter ? " · letter issued" : " · letter not issued")) : "") +
      (c.employeeId ? dr("Employee", (h.emp(c.employeeId) || {}).code || "") : "") +
      '<div class="chips">' + (c.skills || []).map(function (s) { return '<span class="chip' + (r.matched.indexOf(s) > -1 ? " on" : "") + '">' + esc(s) + "</span>"; }).join("") + "</div>" +
      (ivs.length ? '<h4>Interviews</h4><ul class="plain">' + ivs.map(function (i) { return "<li>" + esc(h.fmtDate(i.start)) + ' <span class="muted">· ' + esc(i.status) + " · " + esc(panelNames(i.panel)) + "</span></li>"; }).join("") + "</ul>" : "") +
      (letter ? '<p><button class="link" id="viewLetter">View offer letter</button></p>' : "") +
      (c.cvText ? '<details><summary>CV text</summary><pre class="cv">' + esc(c.cvText) + "</pre></details>" : "") +
      '<h4>Move to</h4><div class="stage-btns">' + STAGES.filter(function (s) { return s !== c.stage; }).map(function (s) { return '<button class="btn btn-ghost btn-sm" data-move="' + s + '">' + s + "</button>"; }).join("") + "</div>" +
      '<div class="form-actions"><button class="btn btn-ghost" id="editCand">Edit</button>' + next + "</div></div>";
    h.openModal(c.name, html, function (b) {
      $$("[data-move]", b).forEach(function (x) { x.addEventListener("click", function () { h.closeModal(); moveTo(id, x.dataset.move); }); });
      $("#editCand", b).addEventListener("click", function () { candidateForm(id); });
      var on = function (sel, fn) { var x = $(sel, b); if (x) x.addEventListener("click", fn); };
      on("#sched", function () { var iv = S.nextInterview(id); scheduleModal(id, iv ? { reschedule: iv } : {}); });
      on("#offer", function () { offerForm(id); });
      on("#accept", function () { var r2 = S.acceptOffer(id); h.closeModal(); h.toast(r2.ok ? c.name + " accepted · employee record ready on Home" : r2.errors[0], r2.ok ? "ok" : ""); });
      on("#onboard", function () { var s = d.suggestions.filter(function (x) { return x.type === "onboard" && x.candidateId === id && x.status === "pending"; })[0]; onboardForm(id, s); });
      on("#viewLetter", function () { HR.docsUI.viewLetter(letter.id); });
    });
  }
  function dr(k, v) { return '<div class="detail-row"><span>' + k + "</span><b>" + esc(v) + "</b></div>"; }

  /* ---------- offer letter ---------- */
  function offerForm(id, sgId) {
    var c = cand(id), j = job(c.jobId), role = j && h.role(j.roleId);
    if (!c.offer) { var dd = new Date(); dd.setDate(dd.getDate() + 21); c.offer = { ctc: role ? Math.round((role.ctcMin + role.ctcMax) / 2 / 10000) * 10000 : 600000, doj: HR.att.dkey(dd) }; }
    var html = '<form id="of"><div class="grid2">' + h.field("ctc", "Annual CTC (₹) *", c.offer.ctc, "number") + h.field("doj", "Joining date *", c.offer.doj, "date") + "</div>" +
      '<p class="hint" id="ofHint">' + (role && role.ctcMin ? "Role band " + h.lakh(role.ctcMin) + "–" + h.lakh(role.ctcMax) : "") + '</p><label class="field"><span>Letter (edit freely)</span><textarea name="text" rows="14" class="letter-text"></textarea></label>' +
      '<div id="ofErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Issue offer letter</button></div></form>';
    h.openModal("Offer letter — " + c.name, html, function (b) {
      var f = $("#of", b).elements, touched = false;
      function fill() { if (touched) return; var tmp = Object.assign({}, c, { offer: { ctc: Number(f.ctc.value), doj: f.doj.value } }); f.text.value = S.offerLetter(tmp).text;
        var w = role && role.ctcMin && (Number(f.ctc.value) < role.ctcMin || Number(f.ctc.value) > role.ctcMax);
        $("#ofHint", b).innerHTML = (role && role.ctcMin ? "Role band " + h.lakh(role.ctcMin) + "–" + h.lakh(role.ctcMax) : "") + (w ? ' <span class="warn-text">· offer is outside the band</span>' : ""); }
      f.ctc.addEventListener("input", fill); f.doj.addEventListener("change", fill); f.text.addEventListener("input", function () { touched = true; });
      fill();
      $("#of", b).addEventListener("submit", function (e) {
        e.preventDefault();
        var changed = Number(f.ctc.value) !== c.offer.ctc || f.doj.value !== c.offer.doj || touched;
        var r = S.issueOffer(id, { ctc: f.ctc.value, doj: f.doj.value, changed: changed }, f.text.value);
        if (!r.ok) { $("#ofErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast("Offer letter issued to " + c.name, "ok");
      });
    }, true);
  }

  /* ---------- onboarding ---------- */
  function onboardForm(id, s) {
    var c = cand(id), d = h.D(), p = (s && s.payload) || {};
    var j = job(c.jobId);
    if (!p.code) { var br = h.branch(j.branchId) || d.branches[0]; var m = HR.org.suggestManager(j.roleId, br.id, d); p = { code: S.previewCode(br.id, c.offer && c.offer.doj), managerId: m ? m.id : "", branchId: br.id, roleId: j.roleId }; }
    var html = '<form id="obf"><div class="grid2">' + h.field("code", "Employee code", p.code) + h.select("roleId", "Role", d.roles.map(function (r) { return [r.id, r.title]; }), p.roleId) +
      h.select("branchId", "Branch", d.branches.map(function (b) { return [b.id, b.name]; }), p.branchId) +
      h.select("managerId", "Reports to", [["", "—"]].concat(d.employees.filter(function (e) { return e.status === "active"; }).map(function (e) { return [e.id, e.name]; })), p.managerId) + "</div>" +
      '<p class="hint">Joining ' + h.fmtShort(c.offer && c.offer.doj) + " · CTC " + h.lakh(c.offer && c.offer.ctc) + ". The appointment letter is issued automatically.</p>" +
      '<div id="obErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Create employee</button></div></form>';
    h.openModal("New employee from " + c.name, html, function (b) {
      $("#obf", b).addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target.elements;
        var r = S.onboard(id, { code: f.code.value.trim(), roleId: f.roleId.value, branchId: f.branchId.value, managerId: f.managerId.value });
        if (!r.ok) { $("#obErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast(c.name + " is now " + r.employee.code + " · appointment letter issued", "ok");
      });
    });
  }

  /* ---------- scheduling ---------- */
  function scheduleModal(candidateId, opts) {
    opts = opts || {};
    var d = h.D(), c = cand(candidateId), j = job(c.jobId);
    var panel = opts.suggestion ? opts.suggestion.panel.slice() : opts.reschedule ? opts.reschedule.panel.slice() : j.panel.slice();
    var html = '<p class="muted">' + esc(c.name) + " · " + esc(j.title) + "</p>" +
      '<fieldset class="field"><span>Panel</span><div class="choice scroll-choice">' + d.employees.filter(function (e) { return e.status === "active"; }).map(function (p) {
        return '<label><input type="checkbox" name="panel" value="' + p.id + '"' + (panel.indexOf(p.id) > -1 ? " checked" : "") + "> " + esc(p.name) + "</label>";
      }).join("") + "</div></fieldset>" +
      '<div class="field"><span>Free slots for candidate + panel</span><div id="slots" class="slots"></div></div>' +
      '<label class="field"><span>Or pick another time</span><input type="datetime-local" id="customSlot" step="3600"></label>' +
      '<div id="schedErrors">' + h.errorBox(opts.errors) + '</div><div class="form-actions"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" id="confirmSched">Confirm interview</button></div>';
    h.openModal(opts.reschedule ? "Reschedule interview" : "Schedule interview", html, function (b) {
      var chosen = null;
      function selPanel() { return $$("input[name=panel]:checked", b).map(function (x) { return x.value; }); }
      function draw() {
        var data = opts.reschedule ? Object.assign({}, d, { interviews: d.interviews.filter(function (i) { return i.id !== opts.reschedule.id; }) }) : d;
        var slots = E.freeSlots(candidateId, selPanel(), data, { limit: 6 });
        chosen = opts.suggestion && opts.suggestion.start && slots.indexOf(opts.suggestion.start) > -1 ? opts.suggestion.start : slots[0] || null;
        $("#slots", b).innerHTML = slots.length ? slots.map(function (s, i) { return '<button type="button" class="slot' + (s === chosen ? " sel" : "") + '" data-slot="' + s + '">' + esc(h.fmtDate(s)) + (i === 0 ? " <em>Best</em>" : "") + "</button>"; }).join("") :
          '<span class="muted small">No common free slot in the next 14 days. Change the panel or pick a time.</span>';
        $("#customSlot", b).value = "";
      }
      b.addEventListener("change", function (e) { if (e.target.name === "panel") draw(); if (e.target.id === "customSlot") { chosen = null; $$(".slot", b).forEach(function (x) { x.classList.remove("sel"); }); } });
      b.addEventListener("click", function (e) { var s = e.target.closest("[data-slot]"); if (s) { chosen = s.dataset.slot; $$(".slot", b).forEach(function (x) { x.classList.toggle("sel", x === s); }); $("#customSlot", b).value = ""; } });
      $("#confirmSched", b).addEventListener("click", function () {
        var custom = $("#customSlot", b).value, start = custom ? new Date(custom).toISOString() : chosen;
        if (!start) { $("#schedErrors", b).innerHTML = h.errorBox(["Pick a slot or a time."]); return; }
        var changed = !!opts.suggestion && start !== opts.suggestion.start;
        var r = S.schedule(candidateId, start, selPanel(), { rescheduleId: opts.reschedule && opts.reschedule.id, changed: changed,
          via: opts.suggestion ? (changed ? "Changed suggestion: interview" : "Approved suggestion: interview") : "Scheduled interview" });
        if (!r.ok) { $("#schedErrors", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast("Interview booked · " + h.fmtDate(start), "ok");
      });
      draw();
    });
  }

  function viewInterviews() {
    var d = h.D(), now = Date.now();
    var up = d.interviews.filter(function (i) { return i.status === "scheduled"; }).sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
    return '<p class="muted small">Double-booking, past times and times outside a panel member\'s calendar are blocked before saving.</p>' +
      '<div class="card table-wrap"><table><thead><tr><th>When</th><th>Candidate</th><th>Panel</th><th></th></tr></thead><tbody>' +
      (up.length ? up.map(function (i) {
        var c = cand(i.candidateId), j = job(i.jobId), past = new Date(i.start).getTime() < now;
        return "<tr><td><b>" + esc(h.fmtDate(i.start)) + "</b>" + (past ? ' <span class="muted small">(done)</span>' : "") + "</td><td>" + esc(c ? c.name : "") + '<br><span class="muted small">' + esc(j ? j.title : "") + "</span></td><td class=\"small\">" +
          esc(panelNames(i.panel)) + '</td><td class="right nowrap">' + (past ? "" : '<button class="btn btn-ghost btn-sm" data-resched="' + i.id + '">Reschedule</button> <button class="link small" data-cancel="' + i.id + '">Cancel</button>') + "</td></tr>";
      }).join("") : '<tr><td colspan="4" class="muted">No interviews booked.</td></tr>') + "</tbody></table></div>";
  }

  /* ---------- hiring requests ---------- */
  function hrTeam() { var r = (S.user() || {}).role; return r === "HR Manager" || r === "HR Admin" || r === "Recruiter"; }
  function isHR() { var r = (S.user() || {}).role; return r === "HR Manager" || r === "HR Admin"; }
  function planLine(p) {
    return p.approved + " approved · " + p.filled + " in seat · " + p.hiring + " being hired" + (p.others ? " · " + p.others + " already requested" : "") + " → <b>" + p.free + " free seat(s)</b>";
  }
  function viewRequests() {
    var d = h.D(), me = S.me(), mine = !isHR();
    var list = d.requisitions.filter(function (q) { return !mine || (me && q.empId === me.id); }).sort(function (a, b) { return a.status === b.status ? (a.createdAt < b.createdAt ? 1 : -1) : a.status === "pending" ? -1 : b.status === "pending" ? 1 : 0; });
    return '<div class="toolbar"><span class="muted small">' + (mine ? "Your hiring requests. HR approves them; the job then opens in Jobs." : "Requests from managers and staff. Approving opens the job (or adds openings) and raises the approved plan if needed.") + '</span><button class="btn btn-primary btn-sm" id="reqHire2">Request a hire</button></div>' +
      '<div class="card table-wrap"><table><thead><tr><th>Need</th><th>Branch</th><th>Asked by</th><th>Why</th><th>Plan</th><th>Status</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (q) {
        var r = h.role(q.roleId), b = h.branch(q.branchId), p = S.reqPlan(q.roleId, q.count, q.replacesId);
        var fit = q.status !== "pending" ? "" : p.beyond ? '<span class="warn-text">' + p.beyond + " beyond plan</span>" : '<span class="ok-text">within plan</span>';
        return "<tr><td><b>" + q.count + " × " + esc(r ? r.title : "?") + '</b><span class="muted small" style="display:block">' + (q.replacesId ? "replacing " + esc((h.emp(q.replacesId) || {}).name || "") : "new position") + (q.neededBy ? " · by " + h.fmtShort(q.neededBy) : "") + "</span></td>" +
          '<td class="small">' + esc(b ? b.name : "") + '</td><td class="small">' + esc(q.raisedByName || "") + '<span class="muted" style="display:block">' + h.fmtShort(q.createdAt) + '</span></td><td class="small">' + esc(q.justification) + "</td><td class=\"small\">" + fit + "</td>" +
          '<td><span class="tag ' + (q.status === "approved" ? "ok" : q.status === "pending" ? "warn" : "") + '">' + q.status + "</span>" + (q.note ? '<span class="muted small" style="display:block">' + esc(q.note) + "</span>" : "") + "</td>" +
          '<td class="right nowrap">' + (q.status === "pending" && isHR() ? '<button class="btn btn-primary btn-sm" data-rqok="' + q.id + '">Approve</button> <button class="link small" data-rqno="' + q.id + '">Reject</button>' : q.jobId ? '<button class="link small" data-gojobs>View job</button>' : "") + "</td></tr>";
      }).join("") : '<tr><td colspan="7" class="muted">No hiring requests yet.</td></tr>') + "</tbody></table></div>";
  }
  function requestForm(preset) {
    preset = preset || {};
    var d = h.D(), me = S.me(), team = me ? d.employees.filter(function (e) { return e.managerId === me.id && e.status === "active"; }) : [];
    var common = {}; team.forEach(function (e) { common[e.roleId] = (common[e.roleId] || 0) + 1; });
    var guessRole = preset.roleId || Object.keys(common).sort(function (a, b) { return common[b] - common[a]; })[0] || "";
    var roles = [["", "Select…"]].concat(d.roles.map(function (r) { var pth = HR.org.rolePath(r, d); return [r.id, r.title + (pth.department ? " — " + pth.department.name : "")]; }));
    var nb = new Date(); nb.setDate(nb.getDate() + 30);
    var html = '<form id="rqf"><div class="grid2">' + h.select("roleId", "Role needed *", roles, guessRole) + h.field("count", "How many *", preset.count || 1, "number") +
      h.select("branchId", "Branch *", d.branches.map(function (b) { return [b.id, b.name]; }), preset.branchId || (me && me.branchId) || (d.branches[0] && d.branches[0].id)) +
      h.select("reason", "Reason *", [["new", "New position (more work)"], ["replacement", "Replacement for someone leaving"]], preset.replacesId ? "replacement" : "new") +
      '<div id="rqRep"></div>' + h.field("neededBy", "Needed by", HR.att.dkey(nb), "date") + "</div>" +
      h.field("justification", "Why is this needed? *", "") + '<div id="rqPlan" class="hint"></div><div id="rqErr"></div>' +
      '<div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Send to HR</button></div></form>';
    h.openModal("Request a hire", html, function (b) {
      var f = $("#rqf", b).elements;
      function rep() {
        if (f.reason.value !== "replacement") { $("#rqRep", b).innerHTML = ""; return; }
        var ppl = d.employees.filter(function (e) { return e.roleId === f.roleId.value; }).sort(function (a, c) { return a.status === "exited" ? -1 : c.status === "exited" ? 1 : 0; });
        $("#rqRep", b).innerHTML = h.select("replacesId", "Replacing *", [["", "Select…"]].concat(ppl.map(function (e) { return [e.id, e.name + (e.status === "exited" ? " (left " + (e.lwd || "") + ")" : "")]; })), preset.replacesId || (ppl[0] && ppl[0].status === "exited" ? ppl[0].id : ""));
      }
      function plan() {
        if (!f.roleId.value) { $("#rqPlan", b).innerHTML = ""; return; }
        var p = S.reqPlan(f.roleId.value, f.count.value, f.replacesId && f.replacesId.value);
        $("#rqPlan", b).innerHTML = "Plan for this role: " + planLine(p) + ". " + (p.beyond ? '<span class="warn-text">⚠ ' + p.beyond + " beyond the approved plan — HR will need to raise approved positions.</span>" : '<span class="ok-text">✓ Within the approved plan.</span>');
      }
      $("#rqf", b).addEventListener("change", function (e) { if (e.target.name === "reason" || e.target.name === "roleId") rep(); plan(); });
      f.count.addEventListener("input", plan); rep(); plan();
      $("#rqf", b).addEventListener("submit", function (e) {
        e.preventDefault();
        var r = S.raiseRequisition({ roleId: f.roleId.value, count: f.count.value, branchId: f.branchId.value, reason: f.reason.value, replacesId: f.replacesId ? f.replacesId.value : "", neededBy: f.neededBy.value, justification: f.justification.value });
        if (!r.ok) { $("#rqErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast("Request sent to HR" + (r.plan.beyond ? " · flagged as beyond plan" : ""), "ok");
      });
    });
  }
  function decideForm(id) {
    var q = E.findById(h.D().requisitions, id), r = h.role(q.roleId), p = S.reqPlan(q.roleId, q.count, q.replacesId);
    h.openModal("Hiring request: " + q.count + " × " + (r ? r.title : ""), '<p>' + esc(q.raisedByName) + ": “" + esc(q.justification) + "”</p><p class=\"small\">Plan: " + planLine(p) + "</p>" +
      (p.beyond ? '<div class="warn">Approving raises approved positions for ' + esc(r.title) + " from " + p.approved + " to " + (p.approved + p.beyond) + ".</div>" : "") +
      h.field("note", "Note (required to reject; shared with the requester)", "") + '<div id="dqErr"></div><div class="form-actions"><button class="btn btn-ghost danger-text" id="dqNo">Reject</button><button class="btn btn-primary" id="dqOk">Approve & open job</button></div>', function (b) {
      $("#dqOk", b).addEventListener("click", function () { var x = S.decideRequisition(id, true, $("[name=note]", b).value.trim()); if (!x.ok) { if (x.openJob) { h.closeModal(); jobForm(null, x.openJob); h.toast("Finish the job details, then save"); return; } $("#dqErr", b).innerHTML = h.errorBox(x.errors); return; } h.closeModal(); h.toast("Approved · job open: " + x.job.title, "ok"); });
      $("#dqNo", b).addEventListener("click", function () { var x = S.decideRequisition(id, false, $("[name=note]", b).value.trim()); if (!x.ok) { $("#dqErr", b).innerHTML = h.errorBox(x.errors); return; } h.closeModal(); h.toast("Request rejected · logged"); });
    });
  }
  HR.sgTypes.hirereq = {
    label: "Hiring request", cls: "b-schedule",
    title: function (s) { var q = E.findById(h.D().requisitions, s.reqId), r = q && h.role(q.roleId); return q && q.status === "pending" ? "Hire " + q.count + " × " + esc(r ? r.title : "") + " — asked by " + esc(q.raisedByName) : ""; },
    change: function (s, errors) { if (errors) h.toast(errors[0]); decideForm(s.reqId); }
  };

  HR.views.hiring = {
    render: function () {
      var t = h.sub("hiring", "pipeline"), pend = h.D().requisitions.filter(function (q) { return q.status === "pending"; }).length;
      return '<div class="view-head"><div><h2>Hiring</h2><p class="muted">Request → approval → job → candidates → offer → employee. The system scores, shortlists, finds slots and drafts letters.</p></div>' + (hrTeam() ? '<button class="btn btn-primary btn-sm" id="addCand">+ Candidate</button>' : '<button class="btn btn-primary btn-sm" id="reqHire3">Request a hire</button>') + "</div>" +
        h.tabs("hiring", [["requests", "Requests" + (pend && isHR() ? " (" + pend + ")" : "")], ["pipeline", "Pipeline"], ["jobs", "Jobs"], ["interviews", "Interviews"], ["inbox", "Suggestions"]], t) +
        ({ requests: viewRequests, pipeline: viewPipeline, jobs: viewJobs, interviews: viewInterviews, inbox: function () { return h.suggestionList("hiring"); } })[t]();
    },
    mount: function (el) {
      var ac = $("#addCand", el); if (ac) ac.addEventListener("click", function () { candidateForm(); });
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button,[data-cid]"); if (!t) return;
        if (t.id === "reqHire2" || t.id === "reqHire3") requestForm();
        if (t.dataset.rqok || t.dataset.rqno) decideForm(t.dataset.rqok || t.dataset.rqno);
        if (t.hasAttribute("data-gojobs")) HR.ui.go("hiring", "jobs");
        if (t.id === "newJob") jobForm();
        if (t.dataset.editjob) jobForm(t.dataset.editjob);
        if (t.dataset.cid) candidateDetail(t.dataset.cid);
        if (t.dataset.resched) { var iv = E.findById(h.D().interviews, t.dataset.resched); scheduleModal(iv.candidateId, { reschedule: iv }); }
        if (t.dataset.cancel) { S.cancelInterview(t.dataset.cancel); h.toast("Interview cancelled · new slot suggested"); }
      });
      var jf = $("#jobFilter", el); if (jf) jf.addEventListener("change", function () { jobFilter = jf.value; HR.ui.render(); });
      $$(".pcard", el).forEach(function (c) {
        c.addEventListener("dragstart", function (e) { e.dataTransfer.setData("text/plain", c.dataset.cid); c.classList.add("dragging"); });
        c.addEventListener("dragend", function () { c.classList.remove("dragging"); });
        c.addEventListener("keydown", function (e) { if (e.key === "Enter") candidateDetail(c.dataset.cid); });
      });
      $$(".col", el).forEach(function (col) {
        col.addEventListener("dragover", function (e) { e.preventDefault(); col.classList.add("over"); });
        col.addEventListener("dragleave", function () { col.classList.remove("over"); });
        col.addEventListener("drop", function (e) { e.preventDefault(); col.classList.remove("over"); moveTo(e.dataTransfer.getData("text/plain"), col.dataset.stage); });
      });
    }
  };

  /* ---------- suggestion cards ---------- */
  function decisionBody(s) { return '<div class="sg-score">' + h.matchChip(s.score) + h.bar(s.score) + '</div><p class="reason">' + esc(s.reason) + "</p>"; }
  function decisionChange(s) {
    var c = cand(s.candidateId);
    var opts = [["Shortlisted", "Shortlist"], ["Rejected", "Reject"], ["Applied", "Keep in Applied (decide later)"]].filter(function (o) { return o[0] !== (s.type === "shortlist" ? "Shortlisted" : "Rejected"); });
    h.openModal("Change suggestion", "<p>System suggested <b>" + esc(s.type) + "</b> for " + esc(c.name) + " (" + s.score + "% match).</p>" +
      '<div class="choice">' + opts.map(function (o, i) { return '<label><input type="radio" name="dec" value="' + o[0] + '"' + (i === 0 ? " checked" : "") + "> " + o[1] + "</label>"; }).join("") + "</div>" +
      '<label class="field"><span>Note for the audit log (optional)</span><input id="decNote" placeholder="e.g. strong referral"></label>' +
      '<div class="form-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="decSave">Save change</button></div>', function (b) {
      $("#decSave", b).addEventListener("click", function () { S.changeDecision(s.id, $("input[name=dec]:checked", b).value, $("#decNote", b).value.trim()); h.closeModal(); h.toast("Changed · logged in audit", "ok"); });
    });
  }
  function nameJob(s) { var c = cand(s.candidateId), j = job(s.jobId); return c ? esc(c.name) + " → " + esc(j ? j.title : "") : ""; }
  HR.sgTypes.shortlist = { label: "Shortlist", cls: "b-short", title: nameJob, body: decisionBody, change: decisionChange };
  HR.sgTypes.reject = { label: "Reject", cls: "b-reject", title: nameJob, body: decisionBody, change: decisionChange };
  HR.sgTypes.schedule = {
    label: "Interview", cls: "b-schedule",
    title: function (s) { var c = cand(s.candidateId); return c ? "Interview " + esc(c.name) : ""; },
    body: function (s) { return '<div class="sg-slot">' + (s.start ? "<b>" + esc(h.fmtDate(s.start)) + "</b>" : "<b>No slot found</b>") + ' <span class="muted small">· panel: ' + esc(panelNames(s.panel)) + '</span></div><p class="reason">' + esc(s.reason) + "</p>"; },
    change: function (s, errors) { scheduleModal(s.candidateId, { suggestion: s, errors: errors }); }
  };
  HR.sgTypes.offer = { label: "Offer", cls: "b-short", title: function (s) { var c = cand(s.candidateId); return c ? "Send offer to " + esc(c.name) : ""; }, change: function (s) { offerForm(s.candidateId, s.id); } };
  HR.sgTypes.onboard = { label: "Onboard", cls: "b-short", title: function (s) { var c = cand(s.candidateId); return c ? "Create employee: " + esc(c.name) : ""; }, change: function (s, errors) { onboardForm(s.candidateId, s); } };

  HR.hiringUI = { jobForm: jobForm, candidateForm: candidateForm, scheduleModal: scheduleModal, offerForm: offerForm, requestForm: requestForm };
})(window.HR = window.HR || {});
