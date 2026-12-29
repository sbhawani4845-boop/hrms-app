/* =========================================================
   Guided demo (?mode=demo): step-by-step tooltips over sample data.
   Each step can prepare the screen (before) and act on Next (onNext).
   ========================================================= */
(function (HR) {
  "use strict";
  var ui = HR.ui;
  function $(s) { return document.querySelector(s); }
  function pend(type) { return HR.store.get().suggestions.filter(function (s) { return s.type === type && s.status === "pending"; })[0]; }
  function card(s) { return s ? document.querySelector('[data-sid="' + s.id + '"]') : null; }
  function tab(t, sub) { ui.closeModal(); ui.go(t, sub); }
  function inView(sel) { return function () { return document.querySelector("#view " + sel); }; }

  var steps = [
    { title: "Welcome to Business Solution HRMS", text: "Set up a company, then run people, attendance, payroll, hiring, performance and letters — while the system does about 80% of the work. You approve or change. About two minutes.", before: function () { tab("home"); } },
    { el: "#kpis", title: "Your company at a glance", text: "Headcount, who is in today, who is on leave, what is waiting for you, open positions and this month's payroll. Below: attendance today, leave requests, expense claims, hiring, what's coming up and data problems to fix.", before: function () { tab("home"); } },
    { el: ".sg-list", title: "One inbox for every decision", text: "Missing punches, leave, interview slots, offers, hiring needs and the monthly payroll all arrive here as ready-made suggestions.", before: function () { tab("home"); } },
    { el: function () { var s = pend("leave"), b = s && document.querySelector('[data-leave-ok="' + s.leaveId + '"]'); return b ? b.closest(".hq-row") : null; }, title: "Approve leave and claims right from Home", text: "Balance, notice and team overlap are already checked. Press Next and we click ✓ for you — the leave is deducted and logged. Expense claims work the same way, with limits checked.",
      before: function () { tab("home"); }, onNext: function () { var s = pend("leave"); if (s) HR.service.approve(s.id); } },
    { el: inView(".org-tree"), title: "Company → function → department → section → role", text: "Picked from an industry template in setup, then edit anything. Each role shows people in post against its approved bandwidth.", before: function () { tab("org", "structure"); } },
    { el: ".modal-box", title: "Bandwidth, KRAs and KPIs per role", text: "Approved positions, maximum direct reports, salary band, and weighted KRAs with measurable KPIs. Ready KRA sets load in one click.",
      before: function () { tab("org", "roles"); var r = HR.store.get().roles[0]; HR.orgUI.roleForm(r.id); } },
    { el: inView(".oc-wrap"), title: "The whole organization in one snap", text: "Drawn from who reports to whom and fitted to the screen. Dashed boxes are approved positions still open; switch to Departments for headcount vs plan.", before: function () { tab("orgchart"); } },
    { el: inView(".table-wrap"), title: "People with auto employee codes", text: "Codes follow your pattern (SUN-0001…). Adding a person suggests the manager, salary inside the band, and checks PAN, IFSC and duplicates.", before: function () { tab("people"); } },
    { el: inView(".dept-bars") , title: "Manpower plan", text: "Approved vs filled for every role. A gap becomes a suggested job opening in one click.", before: function () { tab("manpower"); } },
    { el: inView(".reg"), title: "Attendance from your machines", text: "Punches from ZKTeco / eSSL machines (file import or sync) and the mobile app turn into present, late, half day and absent — and into loss-of-pay days for payroll.", before: function () { tab("attendance", "register"); } },
    { el: inView(".pay"), title: "Payroll prepared for you", text: "Salary split from CTC, attendance applied, PF, ESI, professional tax and TDS calculated. Missing bank details are blocked; big changes are flagged.", before: function () { tab("payroll", "run"); } },
    { el: ".board", title: "Hiring end to end", text: "Paste a CV and it is scored; shortlisting finds an interview slot; Offer drafts the offer letter; Hired creates the employee and the appointment letter.", before: function () { tab("hiring", "pipeline"); } },
    { el: inView(".rows"), title: "KPI scorecards", text: "Enter actuals; scores are weighted by KRA and a rating is suggested. Change it with a reason and it is logged.", before: function () { tab("performance"); } },
    { el: inView(".cards3"), title: "Policies with acknowledgements", text: "Track who has read each policy and remind the rest. Editing a policy asks everyone again.", before: function () { tab("docs", "policies"); } },
    { el: inView(".me"), title: "Every employee gets a self-service screen", text: "Punch in on the phone, see attendance, apply leave, download payslips and read policies. Install it like an app from the browser.", before: function () { tab("me"); } },
    { title: "Now try it yourself", text: "The test version has the same sample company, saved in your browser — or press “Set up my company” to start from zero in four short steps. No login.", next: "Try it yourself →",
      before: function () { tab("home"); }, onNext: function () { location.href = "?mode=try"; } }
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
  function end() { tour.hidden = true; ui.closeModal(); ui.go("home"); ui.toast("Tour closed. Explore freely, or click Restart tour."); }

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

  HR.tour = { start: start, steps: steps, autostart: function () { if (ui.MODE === "demo") setTimeout(start, 300); } };
})(window.HR = window.HR || {});
