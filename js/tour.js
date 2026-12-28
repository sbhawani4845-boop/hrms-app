/* =========================================================
   Guided demo (?mode=demo): step-by-step tooltips over sample data.
   Each step can prepare the screen (before) and act on Next (onNext).
   ========================================================= */
(function (HR) {
  "use strict";
  var ui = HR.ui;
  function $(s) { return document.querySelector(s); }
  function pendingFor(name, type) {
    var d = HR.store.get();
    var c = d.candidates.filter(function (x) { return x.name === name; })[0];
    return c && d.suggestions.filter(function (s) { return s.candidateId === c.id && s.type === type && s.status === "pending"; })[0];
  }
  function card(s) { return s ? document.querySelector('[data-sid="' + s.id + '"]') : null; }
  function tab(t) { ui.closeModal(); ui.go(t); }

  var steps = [
    { title: "Welcome to Business Solution HRMS", text: "Hiring where the system does about 80% of the work: it reads CVs, scores candidates and finds interview slots. You just approve or change. Takes about a minute.", before: function () { tab("inbox"); } },
    { el: "#kpis", title: "Your hiring at a glance", text: "Open jobs, active candidates, what is waiting for you, and interviews this week. Click any number to jump there.", before: function () { tab("inbox"); } },
    { el: ".sg-list", title: "One inbox for every suggestion", text: "Shortlist, reject and interview-slot suggestions all land here, newest first.", before: function () { tab("inbox"); } },
    { el: function () { return card(pendingFor("Ananya Gupta", "shortlist")); }, title: "Match % with a reason", text: "Ananya scores high against Frontend Developer: skills, experience and location are checked. The system suggests Shortlist.", before: function () { tab("inbox"); } },
    { el: function () { var c = card(pendingFor("Ananya Gupta", "shortlist")); return c && c.querySelector("[data-approve]"); }, title: "Approve with one click", text: "Press Next and we will click Approve for you. Change would let you pick a different decision instead.",
      before: function () { tab("inbox"); },
      onNext: function () { var s = pendingFor("Ananya Gupta", "shortlist"); if (s) HR.service.approve(s.id); } },
    { el: function () { return card(pendingFor("Ananya Gupta", "schedule")) || document.querySelector(".b-schedule"); }, title: "Interview slot, already found", text: "Shortlisting Ananya created this: the earliest time her panel (Asha and Vikram) and she are all free. Approve books it; Change shows other free slots.", before: function () { tab("inbox"); } },
    { el: ".modal-box", title: "Paste a CV, get a filled form", text: "The system pulled out name, email, phone, skills, experience and city, and picked the best-fit job. Green fields were auto-filled. You check and approve.",
      before: function () { tab("inbox"); ui.candidateForm(); var f = ui._candForm; $("#cvText").value = HR.seed.SAMPLE_CVS[0].text; f.extract(HR.seed.SAMPLE_CVS[0].text); } },
    { el: function () { return document.querySelector("#candErrors .errors") || document.querySelector(".modal-box"); }, title: "Mistakes are blocked before saving", text: "This CV uses an email that already belongs to Ananya, so saving is refused. The same check catches duplicate phones and missing fields.",
      before: function () { tab("inbox"); ui.candidateForm(); var f = ui._candForm; var t = HR.seed.SAMPLE_CVS[2].text; $("#cvText").value = t; f.extract(t); f.form.requestSubmit(); } },
    { el: ".board", title: "Pipeline board", text: "Applied → Shortlisted → Interview → Offer → Hired / Rejected. Drag cards between stages; moving to Interview opens the scheduler.", before: function () { tab("pipeline"); } },
    { el: "#skillSuggest", title: "Jobs suggest their own skills", text: "Type a role like \"Backend Developer\" and the system proposes the skills. One click adds them.",
      before: function () { tab("jobs"); ui.jobForm(); var t = document.querySelector("#jobForm [name=title]"); t.value = "Backend Developer"; t.dispatchEvent(new Event("input", { bubbles: true })); } },
    { el: ".table-wrap", title: "No double-booking", text: "Every booking is checked: no candidate or panel member twice at the same time, no time in the past, only inside panel availability.", before: function () { tab("interviews"); } },
    { el: ".table-wrap", title: "Audit log", text: "Every approval and change is recorded with who did it. Your one-click approval of Ananya is at the top.", before: function () { tab("audit"); } },
    { title: "Now try it yourself", text: "The test version has the same sample data, saved in your browser. Add candidates, approve suggestions, book interviews. No login.", next: "Try it yourself →",
      before: function () { tab("inbox"); }, onNext: function () { location.href = "?mode=try"; } }
  ];

  var i = 0, tour = $("#tour"), spot = $("#tourSpot"), tip = $("#tourTip");

  function target(st) { if (!st.el) return null; return typeof st.el === "function" ? st.el() : document.querySelector(st.el); }

  function place() {
    var st = steps[i], el = target(st);
    var block = tour.querySelector(".tour-block");
    if (!el) {
      block.style.clipPath = "none";
      spot.classList.add("center");
      tip.style.left = Math.max(12, (innerWidth - tip.offsetWidth) / 2) + "px";
      tip.style.top = Math.max(12, innerHeight * 0.3) + "px";
      return;
    }
    spot.classList.remove("center");
    var r = el.getBoundingClientRect(), pad = 6;
    var top = Math.max(4, r.top - pad), h = Math.min(r.height + pad * 2, innerHeight - top - 4);
    var L = r.left - pad, T = top, R = r.right + pad, B = top + h;
    spot.style.left = L + "px"; spot.style.top = top + "px";
    spot.style.width = (r.width + pad * 2) + "px"; spot.style.height = h + "px";
    // dim everything except the target: a polygon with a rectangular hole
    block.style.clipPath = "polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, " +
      L + "px " + T + "px, " + L + "px " + B + "px, " + R + "px " + B + "px, " + R + "px " + T + "px, " + L + "px " + T + "px)";
    var tw = tip.offsetWidth, th = tip.offsetHeight, gap = 14;
    var y = top + h + gap, x = Math.min(Math.max(8, r.left), innerWidth - tw - 8);
    if (y + th > innerHeight - 8) y = top - th - gap;
    if (y < 8) {
      // no room above or below: try beside the target, else overlay inside it
      y = Math.min(innerHeight - th - 8, Math.max(8, top + 12));
      if (R + gap + tw < innerWidth - 8) x = R + gap;
      else if (L - gap - tw > 8) x = L - gap - tw;
    }
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }

  function show(n) {
    i = Math.max(0, Math.min(steps.length - 1, n));
    var st = steps[i];
    $("#toast").className = "toast";
    if (st.before) st.before();
    $("#tourStep").textContent = "Step " + (i + 1) + " of " + steps.length;
    $("#tourTitle").textContent = st.title;
    $("#tourText").textContent = st.text;
    $("#tourBack").disabled = i === 0;
    $("#tourNext").textContent = st.next || (i === steps.length - 1 ? "Finish" : "Next");
    requestAnimationFrame(function () {
      var el = target(st);
      if (el) el.scrollIntoView({ block: "center", behavior: "auto" });
      requestAnimationFrame(place);
    });
  }

  function start() { tour.hidden = false; show(0); }
  function end() { tour.hidden = true; ui.closeModal(); ui.go("inbox"); ui.toast("Tour closed. Explore freely, or click Restart tour."); }

  $("#tourNext").addEventListener("click", function () {
    var st = steps[i];
    if (st.onNext) st.onNext();
    if (i === steps.length - 1) { if (!st.onNext) end(); return; }
    show(i + 1);
  });
  $("#tourBack").addEventListener("click", function () { show(i - 1); });
  $("#tourSkip").addEventListener("click", end);
  addEventListener("resize", function () { if (!tour.hidden) place(); });
  addEventListener("scroll", function () { if (!tour.hidden) place(); }, true);
  document.addEventListener("keydown", function (e) {
    if (tour.hidden) return;
    if (e.key === "Escape") end();
    if (e.key === "ArrowRight") $("#tourNext").click();
    if (e.key === "ArrowLeft" && i > 0) show(i - 1);
  });

  HR.tour = { start: start, steps: steps };
  if (ui.MODE === "demo") setTimeout(start, 300);
})(window.HR = window.HR || {});
