/* =========================================================
   HRMS UI. Renders views from HR.store data and calls HR.service.
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine, S = HR.service, store = HR.store;
  var STAGES = ["Applied", "Shortlisted", "Interview", "Offer", "Hired", "Rejected"];
  var params = new URLSearchParams(location.search);
  var MODE = params.get("mode") === "demo" ? "demo" : "try";
  var state = { tab: "inbox", jobFilter: "all" };

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function D() { return store.get(); }
  function job(id) { return E.findById(D().jobs, id); }
  function cand(id) { return E.findById(D().candidates, id); }
  function person(id) { return E.findById(D().panel, id); }
  function first(n) { return String(n || "").split(" ")[0]; }
  function fmtDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) + " · " +
      d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  }
  function fmtAgo(iso) {
    var m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return "just now"; if (m < 60) return m + " min ago";
    var h = Math.round(m / 60); if (h < 24) return h + " h ago";
    return Math.round(h / 24) + " d ago";
  }
  function toLocalInput(iso) {
    var d = new Date(iso), p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function matchChip(score) {
    if (score == null) return "";
    var cls = score >= 75 ? "hi" : score >= 55 ? "mid" : "lo";
    return '<span class="match ' + cls + '" title="Match with the job">' + score + "%</span>";
  }
  function bar(score) { return '<div class="bar"><i style="width:' + Math.max(4, score) + '%"></i></div>'; }
  function toast(msg, kind) {
    var t = $("#toast"); t.textContent = msg; t.className = "toast show " + (kind || "");
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = "toast"; }, 3200);
  }
  function errorBox(errs) {
    return errs && errs.length ? '<div class="errors" role="alert"><b>Fix before saving</b><ul>' +
      errs.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul></div>" : "";
  }
  HR.fmtDate = fmtDate;

  /* ---------- modal ---------- */
  var modal = $("#modal");
  function openModal(title, html, onMount) {
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = html;
    modal.hidden = false;
    document.body.classList.add("no-scroll");
    if (onMount) onMount($("#modalBody"));
    var f = $("#modalBody [data-autofocus]") || $("#modalBody input:not([type=checkbox]):not([type=radio])"); if (f && $("#tour").hidden) f.focus();
  }
  function closeModal() { modal.hidden = true; document.body.classList.remove("no-scroll"); }
  modal.addEventListener("click", function (e) { if (e.target === modal || e.target.closest("[data-close]")) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !modal.hidden && $("#tour").hidden) closeModal(); });

  /* ---------- header ---------- */
  function setTheme(name) {
    document.documentElement.setAttribute("data-theme", name);
    try { localStorage.setItem("bs-theme", name); } catch (e) {}
    $$("[data-theme-btn]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.themeBtn === name)); });
  }
  $$("[data-theme-btn]").forEach(function (b) { b.addEventListener("click", function () { setTheme(b.dataset.themeBtn); }); });

  function renderHeader() {
    var d = D();
    $("#userSelect").innerHTML = d.users.map(function (u) {
      return '<option value="' + u.id + '"' + (u.id === d.currentUser ? " selected" : "") + ">" + esc(u.name) + " · " + esc(u.role) + "</option>";
    }).join("");
    $("#modePill").textContent = MODE === "demo" ? "Demo" : "Try";
    $("#modebar").innerHTML = MODE === "demo"
      ? '<span><b>Guided demo</b> · sample data, resets every visit</span><span class="modebar-actions"><button class="btn btn-ghost btn-sm" id="restartTour">Restart tour</button><a class="btn btn-primary btn-sm" href="?mode=try">Try it yourself →</a></span>'
      : '<span><b>Test version</b> · sample data, saved only in this browser</span><span class="modebar-actions"><a class="btn btn-ghost btn-sm" href="?mode=demo">Watch demo</a><button class="btn btn-ghost btn-sm" id="resetData">Reset sample data</button></span>';
  }
  $("#userSelect").addEventListener("change", function (e) { S.setUser(e.target.value); toast("Now acting as " + cand_user(e.target.value)); });
  function cand_user(id) { var u = E.findById(D().users, id); return u ? u.name : ""; }
  $("#modebar").addEventListener("click", function (e) {
    if (e.target.id === "resetData") {
      openModal("Reset sample data?", '<p class="muted">Everything you added or changed in this browser will be replaced with fresh sample data.</p><div class="form-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-danger" id="confirmReset">Reset</button></div>', function (b) {
        $("#confirmReset", b).addEventListener("click", function () { store.reset(); closeModal(); toast("Sample data restored"); });
      });
    }
    if (e.target.id === "restartTour" && HR.tour) HR.tour.start();
  });
  $("#addCandidateBtn").addEventListener("click", function () { candidateForm(); });

  function renderKpis() {
    var d = D(), weekEnd = Date.now() + 7 * 86400000;
    var open = d.jobs.filter(function (j) { return j.status !== "closed"; }).length;
    var active = d.candidates.filter(function (c) { return c.stage !== "Hired" && c.stage !== "Rejected"; }).length;
    var pend = S.pending().length;
    var wk = d.interviews.filter(function (i) { var t = new Date(i.start).getTime(); return i.status === "scheduled" && t > Date.now() && t < weekEnd; }).length;
    var kp = [["Open jobs", open, "jobs"], ["Active candidates", active, "pipeline"], ["Awaiting your approval", pend, "inbox"], ["Interviews next 7 days", wk, "interviews"]];
    $("#kpis").innerHTML = kp.map(function (k) {
      return '<button class="kpi" data-goto="' + k[2] + '"><b>' + k[1] + "</b><span>" + k[0] + "</span></button>";
    }).join("");
    $("#inboxCount").textContent = pend;
    $("#inboxCount").classList.toggle("zero", pend === 0);
  }
  $("#kpis").addEventListener("click", function (e) { var b = e.target.closest("[data-goto]"); if (b) go(b.dataset.goto); });

  /* ---------- tabs ---------- */
  $("#tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) go(b.dataset.tab); });
  function go(tab) {
    state.tab = tab;
    $$("#tabs [data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.tab === tab)); });
    render();
  }

  function render() {
    renderHeader(); renderKpis();
    var v = $("#view");
    v.innerHTML = ({ inbox: viewInbox, pipeline: viewPipeline, jobs: viewJobs, interviews: viewInterviews, audit: viewAudit })[state.tab]();
    if (state.tab === "pipeline") bindDnD();
  }
  HR.ui = { render: render, go: go, candidateForm: candidateForm, jobForm: jobForm, scheduleModal: scheduleModal, closeModal: closeModal, MODE: MODE, toast: toast };

  /* ---------- Suggestions inbox ---------- */
  function suggestionCard(s) {
    var c = cand(s.candidateId), j = job(s.jobId);
    if (!c) return "";
    var title, body, badge;
    if (s.type === "schedule") {
      badge = '<span class="badge b-schedule">Schedule</span>';
      title = "Interview " + esc(c.name) + " · " + esc(j ? j.title : "");
      body = '<div class="sg-slot">' + (s.start ? "<b>" + esc(fmtDate(s.start)) + "</b>" : "<b>No slot found</b>") +
        ' <span class="muted">· panel: ' + esc(s.panel.map(function (p) { var m = person(p); return m ? m.name : p; }).join(", ")) + "</span></div>" +
        '<p class="reason">' + esc(s.reason) + "</p>";
    } else {
      var sl = s.type === "shortlist";
      badge = '<span class="badge ' + (sl ? "b-short" : "b-reject") + '">' + (sl ? "Shortlist" : "Reject") + "</span>";
      title = esc(c.name) + " → " + esc(j ? j.title : "");
      body = '<div class="sg-score">' + matchChip(s.score) + bar(s.score) + "</div>" + '<p class="reason">' + esc(s.reason) + "</p>";
    }
    return '<article class="card sg" data-sid="' + s.id + '">' +
      '<div class="sg-head">' + badge + "<h3>" + title + '</h3><span class="muted small">' + fmtAgo(s.createdAt) + "</span></div>" + body +
      '<div class="sg-actions"><button class="btn btn-primary btn-sm" data-approve="' + s.id + '">✓ Approve</button>' +
      '<button class="btn btn-ghost btn-sm" data-change="' + s.id + '">Change</button>' +
      '<button class="link small" data-open="' + c.id + '">View candidate</button></div></article>';
  }
  function viewInbox() {
    var p = S.pending();
    var head = '<div class="view-head"><div><h2>Suggestions</h2><p class="muted">The system did the work. Approve with one click or change it.</p></div>' +
      (p.length > 1 ? '<button class="btn btn-ghost btn-sm" id="approveAll">✓ Approve all (' + p.length + ")</button>" : "") + "</div>";
    if (!p.length) return head + '<div class="empty card"><b>All caught up.</b><p class="muted">New suggestions appear here as candidates come in.</p><button class="btn btn-primary btn-sm" data-add>+ Add a candidate</button></div>';
    return head + '<div class="sg-list">' + p.map(suggestionCard).join("") + "</div>";
  }

  $("#view").addEventListener("click", function (e) {
    var t = e.target.closest("button, a"); if (!t) return;
    if (t.dataset.approve) {
      var r = S.approve(t.dataset.approve);
      if (r.ok) toast(r.msg, "ok");
      else if (r.errors) { var s = E.findById(D().suggestions, t.dataset.approve); scheduleModal(s.candidateId, { suggestion: s, errors: r.errors }); }
    }
    if (t.dataset.change) changeSuggestion(t.dataset.change);
    if (t.dataset.open) candidateDetail(t.dataset.open);
    if (t.id === "approveAll") { var res = S.approveAll(); toast(res.done + " approved" + (res.failed ? " · " + res.failed + " need a new time" : ""), "ok"); }
    if (t.hasAttribute("data-add")) candidateForm();
    if (t.dataset.newjob != null) jobForm();
    if (t.dataset.editjob) jobForm(t.dataset.editjob);
    if (t.dataset.resched) { var iv = E.findById(D().interviews, t.dataset.resched); scheduleModal(iv.candidateId, { reschedule: iv }); }
    if (t.dataset.cancel) { S.cancelInterview(t.dataset.cancel); toast("Interview cancelled · new slot suggested"); }
  });
  $("#view").addEventListener("change", function (e) { if (e.target.id === "jobFilter") { state.jobFilter = e.target.value; render(); } });

  function changeSuggestion(sid) {
    var s = E.findById(D().suggestions, sid), c = cand(s.candidateId);
    if (s.type === "schedule") return scheduleModal(c.id, { suggestion: s });
    var opts = [["Shortlisted", "Shortlist"], ["Rejected", "Reject"], ["Applied", "Keep in Applied (decide later)"]]
      .filter(function (o) { return o[0] !== (s.type === "shortlist" ? "Shortlisted" : "Rejected"); });
    openModal("Change suggestion", '<p>System suggested <b>' + esc(s.type) + "</b> for " + esc(c.name) + " (" + s.score + "% match).</p>" +
      '<div class="choice">' + opts.map(function (o, i) { return '<label><input type="radio" name="dec" value="' + o[0] + '"' + (i === 0 ? " checked" : "") + "> " + o[1] + "</label>"; }).join("") + "</div>" +
      '<label class="field"><span>Note for the audit log (optional)</span><input id="decNote" placeholder="e.g. strong referral"></label>' +
      '<div class="form-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="decSave">Save change</button></div>', function (b) {
      $("#decSave", b).addEventListener("click", function () {
        var v = $("input[name=dec]:checked", b).value;
        S.changeDecision(sid, v, $("#decNote", b).value.trim()); closeModal(); toast("Changed · logged in audit", "ok");
      });
    });
  }

  /* ---------- Pipeline ---------- */
  function viewPipeline() {
    var d = D();
    var list = d.candidates.filter(function (c) { return state.jobFilter === "all" || c.jobId === state.jobFilter; });
    var head = '<div class="view-head"><div><h2>Pipeline</h2><p class="muted">Drag a card to move it. Click to open.</p></div>' +
      '<select id="jobFilter" aria-label="Filter by job"><option value="all">All jobs</option>' +
      d.jobs.map(function (j) { return '<option value="' + j.id + '"' + (state.jobFilter === j.id ? " selected" : "") + ">" + esc(j.title) + "</option>"; }).join("") + "</select></div>";
    var cols = STAGES.map(function (st) {
      var cs = list.filter(function (c) { return c.stage === st; });
      return '<section class="col" data-stage="' + st + '"><h3>' + st + ' <span class="count">' + cs.length + "</span></h3>" +
        cs.map(function (c) {
          var iv = S.nextInterview(c.id), j = job(c.jobId);
          var pend = d.suggestions.some(function (s) { return s.candidateId === c.id && s.status === "pending"; });
          return '<div class="pcard" draggable="true" data-id="' + c.id + '" tabindex="0">' +
            '<div class="pcard-top"><b>' + esc(c.name) + "</b>" + matchChip(c.match && c.match.score) + "</div>" +
            '<span class="muted small">' + esc(j ? j.title : "") + "</span>" +
            (iv ? '<span class="small iv-chip">📅 ' + esc(fmtDate(iv.start)) + "</span>" : "") +
            (pend ? '<span class="small pend-chip">● suggestion waiting</span>' : "") + "</div>";
        }).join("") + "</section>";
    }).join("");
    return head + '<div class="board">' + cols + "</div>";
  }
  function bindDnD() {
    $$(".pcard").forEach(function (el) {
      el.addEventListener("dragstart", function (e) { e.dataTransfer.setData("text/plain", el.dataset.id); el.classList.add("dragging"); });
      el.addEventListener("dragend", function () { el.classList.remove("dragging"); });
      el.addEventListener("click", function () { candidateDetail(el.dataset.id); });
      el.addEventListener("keydown", function (e) { if (e.key === "Enter") candidateDetail(el.dataset.id); });
    });
    $$(".col").forEach(function (col) {
      col.addEventListener("dragover", function (e) { e.preventDefault(); col.classList.add("over"); });
      col.addEventListener("dragleave", function () { col.classList.remove("over"); });
      col.addEventListener("drop", function (e) { e.preventDefault(); col.classList.remove("over"); moveTo(e.dataTransfer.getData("text/plain"), col.dataset.stage); });
    });
  }
  function moveTo(id, stage) {
    var r = S.moveStage(id, stage);
    if (r.needSchedule) { scheduleModal(id); return; }
    var c = cand(id);
    toast(c.name + " → " + stage + (stage === "Shortlisted" ? " · interview slot suggested" : ""), "ok");
  }

  /* ---------- Candidate detail ---------- */
  function candidateDetail(id) {
    var c = cand(id), j = job(c.jobId), d = D();
    var r = E.score(c, j);
    var ivs = d.interviews.filter(function (i) { return i.candidateId === id; }).sort(function (a, b) { return new Date(b.start) - new Date(a.start); });
    var html = '<div class="detail">' +
      '<div class="detail-row"><span>Job</span><b>' + esc(j ? j.title + " · " + j.location : "—") + "</b></div>" +
      '<div class="detail-row"><span>Stage</span><b>' + esc(c.stage) + "</b></div>" +
      '<div class="detail-row"><span>Contact</span><b>' + esc(c.email) + " · " + esc(c.phone) + "</b></div>" +
      '<div class="detail-row"><span>Experience</span><b>' + esc(c.exp) + " yrs · " + esc(c.location || "—") + "</b></div>" +
      '<div class="detail-row"><span>Match</span><div>' + matchChip(r.score) + ' <span class="muted small">' + esc(r.reason) + "</span></div></div>" +
      '<div class="chips">' + (c.skills || []).map(function (s) { return '<span class="chip' + (r.matched.indexOf(s) > -1 ? " on" : "") + '">' + esc(s) + "</span>"; }).join("") + "</div>" +
      (ivs.length ? '<h4>Interviews</h4><ul class="plain">' + ivs.map(function (i) { return "<li>" + esc(fmtDate(i.start)) + ' <span class="muted">· ' + esc(i.status) + "</span></li>"; }).join("") + "</ul>" : "") +
      (c.cvText ? '<details><summary>CV text</summary><pre class="cv">' + esc(c.cvText) + "</pre></details>" : "") +
      '<h4>Move to</h4><div class="stage-btns">' + STAGES.filter(function (s) { return s !== c.stage; }).map(function (s) { return '<button class="btn btn-ghost btn-sm" data-move="' + s + '">' + s + "</button>"; }).join("") + "</div>" +
      '<div class="form-actions"><button class="btn btn-ghost" id="editCand">Edit</button>' +
      (c.stage !== "Rejected" && c.stage !== "Hired" ? '<button class="btn btn-primary" id="schedCand">' + (S.nextInterview(id) ? "Reschedule" : "Schedule interview") + "</button>" : "") + "</div></div>";
    openModal(c.name, html, function (b) {
      $$("[data-move]", b).forEach(function (btn) { btn.addEventListener("click", function () { closeModal(); moveTo(id, btn.dataset.move); }); });
      $("#editCand", b).addEventListener("click", function () { candidateForm(id); });
      var sb = $("#schedCand", b); if (sb) sb.addEventListener("click", function () { var iv = S.nextInterview(id); scheduleModal(id, iv ? { reschedule: iv } : {}); });
    });
  }

  /* ---------- Candidate form (paste CV → auto-extract → approve) ---------- */
  function candidateForm(id, preset) {
    var d = D(), c = id ? cand(id) : null;
    var v = c || preset || {};
    var html =
      (c ? "" : '<div class="paste"><label class="field"><span>Paste CV text <em class="muted">(the system fills the form for you)</em></span>' +
        '<textarea id="cvText" rows="6" placeholder="Paste the CV here…" data-autofocus>' + esc(v.cvText || "") + "</textarea></label>" +
        '<div class="paste-actions"><button class="btn btn-primary btn-sm" id="extractBtn" type="button">✨ Extract details</button>' +
        '<span class="muted small">Sample CV:</span>' + HR.seed.SAMPLE_CVS.map(function (s, i) { return '<button class="link small" type="button" data-sample="' + i + '">' + esc(s.label) + "</button>"; }).join("") +
        "</div></div>") +
      '<form id="candForm" novalidate><div class="grid2">' +
      field("name", "Full name *", v.name) + field("email", "Email *", v.email, "email") +
      field("phone", "Phone *", v.phone, "tel") + field("location", "Location", v.location) +
      field("exp", "Experience (years)", v.exp, "number") +
      '<label class="field" data-f="jobId"><span>Job *</span><select name="jobId"><option value="">Select…</option>' +
      d.jobs.map(function (j) { return '<option value="' + j.id + '"' + (v.jobId === j.id ? " selected" : "") + ">" + esc(j.title) + " · " + esc(j.location) + "</option>"; }).join("") + "</select></label>" +
      "</div>" + field("skills", "Skills (comma separated)", (v.skills || []).join(", ")) +
      '<div id="jobHint" class="hint"></div><div id="liveDup"></div><div id="candErrors"></div>' +
      '<div class="form-actions"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">' + (c ? "Save changes" : "Approve & save") + "</button></div></form>";
    openModal(c ? "Edit " + c.name : "Add candidate", html, function (b) {
      var form = $("#candForm", b), auto = {};
      function read() {
        var o = { id: c ? c.id : undefined };
        ["name", "email", "phone", "location", "exp", "jobId"].forEach(function (k) { o[k] = form.elements[k].value.trim(); });
        o.skills = form.elements.skills.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
        var cv = $("#cvText", b); if (cv && cv.value.trim()) o.cvText = cv.value.trim(); else if (c) o.cvText = c.cvText;
        return o;
      }
      function hint() {
        var o = read(), h = $("#jobHint", b);
        var best = E.bestJob(o, d.jobs);
        if (!best || !o.skills.length) { h.innerHTML = ""; return; }
        var cur = o.jobId ? E.score(o, job(o.jobId)) : null;
        var html = cur ? "Match with selected job: " + matchChip(cur.score) + ' <span class="muted small">' + esc(cur.reason) + "</span>" : "";
        if (!o.jobId || best.job.id !== o.jobId) html += (html ? "<br>" : "") + "Best fit: <b>" + esc(best.job.title) + "</b> " + matchChip(best.result.score) +
          ' <button class="link small" type="button" id="useBest" data-j="' + best.job.id + '">Use this job</button>';
        h.innerHTML = html;
      }
      function liveDup() {
        var o = read();
        var errs = E.validateCandidate(o, d.candidates).filter(function (e) { return /^Duplicate/.test(e); });
        $("#liveDup", b).innerHTML = errs.length ? '<div class="warn">⚠ ' + errs.map(esc).join("<br>⚠ ") + "</div>" : "";
      }
      function markAuto(keys) {
        $$(".field", form).forEach(function (f) { f.classList.toggle("auto", !!keys[f.dataset.f]); });
      }
      function extract(text) {
        var p = E.parseCV(text, d.jobs);
        auto = p.auto;
        if (p.name) form.elements.name.value = p.name;
        if (p.email) form.elements.email.value = p.email;
        if (p.phone) form.elements.phone.value = p.phone;
        if (p.location) form.elements.location.value = p.location;
        if (p.exp !== "") form.elements.exp.value = p.exp;
        if (p.skills.length) form.elements.skills.value = p.skills.join(", ");
        var best = E.bestJob(read(), d.jobs);
        if (best && !form.elements.jobId.value) { form.elements.jobId.value = best.job.id; auto.jobId = true; }
        markAuto(auto); hint(); liveDup();
        var n = Object.keys(auto).length;
        var missing = ["name", "email", "phone"].filter(function (k) { return !auto[k]; });
        toast(n ? "Auto-filled " + n + " fields" + (missing.length ? " · please add " + missing.join(", ") : " · check and approve") : "Nothing found. Fill the form manually.", n ? "ok" : "");
      }
      var ex = $("#extractBtn", b);
      if (ex) ex.addEventListener("click", function () { extract($("#cvText", b).value); });
      $$("[data-sample]", b).forEach(function (s) {
        s.addEventListener("click", function () { var t = HR.seed.SAMPLE_CVS[+s.dataset.sample].text; $("#cvText", b).value = t; form.reset(); extract(t); });
      });
      form.addEventListener("input", function (e) {
        var f = e.target.closest(".field"); if (f) f.classList.remove("auto");
        if (f) auto[f.dataset.f] = false;
        hint(); if (e.target.name === "email" || e.target.name === "phone") liveDup();
      });
      form.addEventListener("change", function (e) { if (e.target.name === "jobId") hint(); });
      b.addEventListener("click", function (e) { if (e.target.id === "useBest") { form.elements.jobId.value = e.target.dataset.j; hint(); } });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var r = S.saveCandidate(read(), auto);
        if (!r.ok) { $("#candErrors", b).innerHTML = errorBox(r.errors); return; }
        closeModal();
        if (c) { toast("Saved", "ok"); return; }
        var s = r.suggestion;
        toast("Saved · system suggests " + s.type + " (" + s.score + "%) — see Suggestions", "ok");
        go("inbox");
      });
      if (c || preset) hint();
      HR.ui._candForm = { extract: extract, form: form, body: b };
    });
  }
  function field(name, label, val, type) {
    return '<label class="field" data-f="' + name + '"><span>' + label + '</span><input name="' + name + '" type="' + (type || "text") + '" value="' + esc(val == null ? "" : val) + '"' +
      (type === "number" ? ' min="0" step="0.5"' : "") + "></label>";
  }

  /* ---------- Job form ---------- */
  function jobForm(id) {
    var d = D(), j = id ? job(id) : null, v = j || { panel: [] };
    var html = '<form id="jobForm" novalidate><div class="grid2">' +
      field("title", "Role *", v.title) + field("location", "Location *", v.location) +
      field("minExp", "Min experience (years) *", v.minExp, "number") + "</div>" +
      field("skills", "Skills * (comma separated)", (v.skills || []).join(", ")) +
      '<div id="skillSuggest" class="hint"></div>' +
      '<fieldset class="field"><span>Interview panel *</span><div class="choice">' + d.panel.map(function (p) {
        return '<label><input type="checkbox" name="panel" value="' + p.id + '"' + (v.panel.indexOf(p.id) > -1 ? " checked" : "") + "> " + esc(p.name) + ' <span class="muted small">' + esc(p.role) + "</span></label>";
      }).join("") + "</div></fieldset>" +
      '<div id="jobErrors"></div><div class="form-actions"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">' + (j ? "Save job" : "Create job") + "</button></div></form>";
    openModal(j ? "Edit job" : "New job opening", html, function (b) {
      var form = $("#jobForm", b);
      function suggest() {
        var have = form.elements.skills.value.split(",").map(function (s) { return s.trim().toLowerCase(); });
        var sug = E.suggestSkillsForRole(form.elements.title.value).filter(function (s) { return have.indexOf(s.toLowerCase()) === -1; });
        $("#skillSuggest", b).innerHTML = sug.length ? "Suggested skills: " + sug.map(function (s) { return '<button type="button" class="chip add" data-skill="' + esc(s) + '">+ ' + esc(s) + "</button>"; }).join("") +
          (sug.length > 1 ? ' <button type="button" class="link small" data-skill-all>Add all</button>' : "") : "";
      }
      function addSkills(list) {
        var cur = form.elements.skills.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
        form.elements.skills.value = cur.concat(list).join(", "); suggest();
      }
      form.elements.title.addEventListener("input", suggest);
      form.elements.skills.addEventListener("input", suggest);
      b.addEventListener("click", function (e) {
        if (e.target.dataset.skill) addSkills([e.target.dataset.skill]);
        if (e.target.hasAttribute("data-skill-all")) addSkills(E.suggestSkillsForRole(form.elements.title.value).filter(function (s) { return form.elements.skills.value.toLowerCase().indexOf(s.toLowerCase()) === -1; }));
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var o = { id: j ? j.id : undefined, title: form.elements.title.value.trim(), location: form.elements.location.value.trim(), minExp: form.elements.minExp.value.trim(),
          skills: form.elements.skills.value.split(","), panel: $$("input[name=panel]:checked", form).map(function (x) { return x.value; }) };
        var r = S.saveJob(o);
        if (!r.ok) { $("#jobErrors", b).innerHTML = errorBox(r.errors); return; }
        closeModal(); toast(j ? "Job saved · candidates re-scored" : "Job created", "ok");
      });
      suggest();
    });
  }

  /* ---------- Jobs view ---------- */
  function viewJobs() {
    var d = D();
    var head = '<div class="view-head"><div><h2>Job openings</h2><p class="muted">Type a role and the system suggests the skills.</p></div><button class="btn btn-primary btn-sm" data-newjob>+ New job</button></div>';
    return head + '<div class="jobs">' + d.jobs.map(function (j) {
      var cs = d.candidates.filter(function (c) { return c.jobId === j.id; });
      var counts = STAGES.map(function (s) { var n = cs.filter(function (c) { return c.stage === s; }).length; return n ? '<span class="small"><b>' + n + "</b> " + s + "</span>" : ""; }).join("");
      return '<article class="card job"><div class="job-head"><h3>' + esc(j.title) + '</h3><button class="btn btn-ghost btn-sm" data-editjob="' + j.id + '">Edit</button></div>' +
        '<p class="muted small">' + esc(j.location) + " · " + esc(j.minExp) + "+ yrs · panel: " + esc(j.panel.map(function (p) { var m = person(p); return m ? first(m.name) : p; }).join(", ")) + "</p>" +
        '<div class="chips">' + j.skills.map(function (s) { return '<span class="chip">' + esc(s) + "</span>"; }).join("") + "</div>" +
        '<div class="job-counts">' + (counts || '<span class="muted small">No candidates yet</span>') + "</div></article>";
    }).join("") + "</div>";
  }

  /* ---------- Scheduling ---------- */
  function scheduleModal(candidateId, opts) {
    opts = opts || {};
    var d = D(), c = cand(candidateId), j = job(c.jobId);
    var panel = opts.suggestion ? opts.suggestion.panel.slice() : opts.reschedule ? opts.reschedule.panel.slice() : j.panel.slice();
    var html = '<p class="muted">' + esc(c.name) + " · " + esc(j.title) + "</p>" +
      '<fieldset class="field"><span>Panel</span><div class="choice">' + d.panel.map(function (p) {
        return '<label><input type="checkbox" name="panel" value="' + p.id + '"' + (panel.indexOf(p.id) > -1 ? " checked" : "") + "> " + esc(p.name) + "</label>";
      }).join("") + "</div></fieldset>" +
      '<div class="field"><span>Free slots for candidate + panel</span><div id="slots" class="slots"></div></div>' +
      '<label class="field"><span>Or pick another time</span><input type="datetime-local" id="customSlot" step="3600"></label>' +
      '<div id="schedErrors">' + errorBox(opts.errors) + "</div>" +
      '<div class="form-actions"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" id="confirmSched">Confirm interview</button></div>';
    openModal(opts.reschedule ? "Reschedule interview" : "Schedule interview", html, function (b) {
      var chosen = null;
      function selPanel() { return $$("input[name=panel]:checked", b).map(function (x) { return x.value; }); }
      function drawSlots() {
        var data = opts.reschedule ? Object.assign({}, d, { interviews: d.interviews.filter(function (i) { return i.id !== opts.reschedule.id; }) }) : d;
        var slots = E.freeSlots(candidateId, selPanel(), data, { limit: 6 });
        var pre = opts.suggestion && opts.suggestion.start && slots.indexOf(opts.suggestion.start) > -1 ? opts.suggestion.start : slots[0];
        chosen = pre || null;
        $("#slots", b).innerHTML = slots.length ? slots.map(function (s, i) {
          return '<button type="button" class="slot' + (s === chosen ? " sel" : "") + '" data-slot="' + s + '">' + esc(fmtDate(s)) + (i === 0 ? ' <em>Best</em>' : "") + "</button>";
        }).join("") : '<span class="muted small">No common free slot in the next 14 days. Change the panel or pick a time.</span>';
        $("#customSlot", b).value = "";
      }
      b.addEventListener("change", function (e) { if (e.target.name === "panel") drawSlots(); if (e.target.id === "customSlot") { chosen = null; $$(".slot", b).forEach(function (x) { x.classList.remove("sel"); }); } });
      b.addEventListener("click", function (e) {
        var s = e.target.closest("[data-slot]");
        if (s) { chosen = s.dataset.slot; $$(".slot", b).forEach(function (x) { x.classList.toggle("sel", x === s); }); $("#customSlot", b).value = ""; }
      });
      $("#confirmSched", b).addEventListener("click", function () {
        var custom = $("#customSlot", b).value;
        var start = custom ? new Date(custom).toISOString() : chosen;
        if (!start) { $("#schedErrors", b).innerHTML = errorBox(["Pick a slot or a time."]); return; }
        var changed = !!opts.suggestion && start !== opts.suggestion.start;
        var r = S.schedule(candidateId, start, selPanel(), {
          rescheduleId: opts.reschedule && opts.reschedule.id, changed: changed,
          via: opts.suggestion ? (changed ? "Changed suggestion: interview" : "Approved suggestion: interview") : "Scheduled interview"
        });
        if (!r.ok) { $("#schedErrors", b).innerHTML = errorBox(r.errors); return; }
        closeModal(); toast("Interview booked · " + fmtDate(start), "ok");
      });
      drawSlots();
    });
  }

  /* ---------- Interviews view ---------- */
  function viewInterviews() {
    var d = D(), now = Date.now();
    var up = d.interviews.filter(function (i) { return i.status === "scheduled"; }).sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
    var head = '<div class="view-head"><div><h2>Interviews</h2><p class="muted">Double-booking and past times are blocked before saving.</p></div></div>';
    var rows = up.length ? up.map(function (i) {
      var c = cand(i.candidateId), j = job(i.jobId), past = new Date(i.start).getTime() < now;
      return "<tr><td><b>" + esc(fmtDate(i.start)) + "</b>" + (past ? ' <span class="muted small">(done)</span>' : "") + "</td><td>" + esc(c ? c.name : "") + '<br><span class="muted small">' + esc(j ? j.title : "") + "</span></td><td>" +
        esc(i.panel.map(function (p) { var m = person(p); return m ? m.name : p; }).join(", ")) + '</td><td class="right">' +
        (past ? "" : '<button class="btn btn-ghost btn-sm" data-resched="' + i.id + '">Reschedule</button> <button class="link small" data-cancel="' + i.id + '">Cancel</button>') + "</td></tr>";
    }).join("") : '<tr><td colspan="4" class="muted">No interviews booked. Approve a schedule suggestion to book one.</td></tr>';
    var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var avail = d.panel.map(function (p) {
      var a = Object.keys(p.availability).map(function (k) { return days[k] + " " + p.availability[k].map(function (h) { return (h % 12 || 12) + (h < 12 ? "a" : "p"); }).join(","); }).join(" · ");
      return "<li><b>" + esc(p.name) + '</b> <span class="muted small">' + esc(p.role) + '</span><br><span class="small">' + esc(a) + "</span></li>";
    }).join("");
    return head + '<div class="card table-wrap"><table><thead><tr><th>When</th><th>Candidate</th><th>Panel</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<h3 class="sub">Panel availability <span class="muted small">(1-hour slots)</span></h3><ul class="card avail">' + avail + "</ul>";
  }

  /* ---------- Audit ---------- */
  function viewAudit() {
    var d = D();
    return '<div class="view-head"><div><h2>Audit log</h2><p class="muted">Every approval and change, with who did it.</p></div></div>' +
      '<div class="card table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>' +
      d.audit.map(function (a) {
        return '<tr><td class="nowrap small">' + esc(fmtAgo(a.at)) + '</td><td class="nowrap">' + esc(a.by) + "</td><td><b>" + esc(a.action) + '</b></td><td class="small">' + esc(a.detail) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* ---------- boot ---------- */
  var site = (HR.config && HR.config.websiteUrl) || "";
  if (site) { $("#logoLink").href = site; $("#logoLink").title = "Business Solution home"; }
  store.init(MODE);
  store.onChange(render);
  setTheme(document.documentElement.getAttribute("data-theme") || "neon");
  document.body.classList.add("mode-" + MODE);
  go(params.get("tab") || "inbox");
})(window.HR = window.HR || {});
