/* =========================================================
   Sample company. Dates are relative to today and random numbers
   are seeded, so the demo looks the same on every visit.
   ========================================================= */
(function (HR) {
  "use strict";
  var VERSION = 8;
  var WK = [1, 2, 3, 4, 5];
  function avail(days, hours) { var a = {}; days.forEach(function (d) { a[d] = hours.slice(); }); return a; }
  function ago(n) { return new Date(Date.now() - n * 86400000).toISOString(); }
  function dk(offset) { var d = new Date(); d.setDate(d.getDate() + offset); return HR.att.dkey(d); }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  var SAMPLE_CVS = [
    { label: "New candidate", text: "Pooja Iyer\nFrontend Engineer | Bengaluru\npooja.iyer@example.in  ·  +91 98450 12345\n\nSummary\n4 years building web apps with React, TypeScript and Redux.\n\nSkills: React, JavaScript, TypeScript, CSS, Redux, Git, REST API\n\nExperience\nAcme Retail (2022–now) – Frontend Engineer\nPixel Labs (2020–2022) – UI Developer" },
    { label: "Accountant", text: "Name: Farhan Qureshi\nEmail: farhan.q@example.in\nPhone: 9820098200\nLocation: Mumbai\n\n5 yrs experience in Tally, GST filing, TDS returns and bank reconciliation. Advanced Excel." },
    { label: "Duplicate (same email)", text: "Ananya G.\nananya.gupta@example.in\nMobile 9988776655\nReact developer, 3 years, Bengaluru" }
  ];
  var SAMPLE_PEOPLE = "Name, Email, Phone, Role, Branch, CTC\nRitu Saxena, ritu.saxena@example.in, 9811122233, Backend Developer, Pune, 11 L\nGaurav Menon, gaurav.menon@example.in, 9822233344, QA Engineer, Bengaluru, 6.5 L\nAnita Das, anita.das@example.in, 9833344455, Sales Executive, Mumbai, 4.8 L";
  var SAMPLE_DEVICE = function () {
    var y = dk(-1);
    return "No.,Name,Time,Device\n101,Rajesh Kumar," + y + " 09:12:04,ZK-BLR-01\n106,Lakshmi Pillai," + y + " 09:41:55,ZK-BLR-01\n108,Farah Ali," + y + " 18:47:10,ESSL-PUN-01\n999,Unknown," + y + " 10:02:00,ZK-BLR-01";
  };

  var POLICIES = [
    ["Leave policy", "Annual entitlement: 12 casual leave, 12 sick leave and 18 earned leave per calendar year.\nCasual leave: up to 3 days at a time; apply at least 1 day ahead.\nSick leave: more than 2 days needs a doctor's note.\nEarned leave: apply 7 days ahead; up to 30 days carry forward.\nLeave without approval is treated as loss of pay."],
    ["Attendance & punctuality", "Shift: 9:30 am to 6:30 pm, Monday to Friday. Grace time is 15 minutes.\nMark attendance on the biometric machine or the mobile app at entry and exit.\nWorking under 4.5 hours is a half day. More than 3 late marks in a month count as half a day of leave.\nMissing punches must be regularised within 3 days."],
    ["Code of conduct", "Treat colleagues, customers and partners with respect.\nProtect company and customer data; never share passwords.\nDeclare conflicts of interest. Gifts above ₹2,000 must be reported.\nViolations can lead to disciplinary action."],
    ["Prevention of sexual harassment (POSH)", "The company has zero tolerance for sexual harassment.\nAn Internal Committee handles complaints confidentially, as required by the POSH Act, 2013.\nComplaints can be raised with any committee member or by email to the committee."],
    ["Work from home", "Up to 2 days of work from home per week, with your manager's approval.\nBe reachable during core hours (11 am to 5 pm).\nWork-from-home days are marked in the app with location."]
  ];

  function build() {
    var I = HR._internal, O = HR.org, E = HR.engine, A = HR.att;
    var r = rng(20261229);
    var t = O.fromTemplate("IT & Services");
    t.roles.forEach(function (x) { if (x.id === "r-accountant") x.bandwidth.positions = 3; });

    var d = {
      version: VERSION,
      company: { name: "Sunrise Technologies", legalName: "Sunrise Technologies Pvt Ltd", industry: "IT & Services", codePrefix: "SUN", codePattern: "{PREFIX}-{SEQ}",
        weeklyOff: [0, 6], fyStartMonth: 4, setupDone: true, peopleLocked: true },
      branches: [
        { id: "b-blr", name: "Bengaluru HQ", code: "BLR", city: "Bengaluru", state: "Karnataka", address: "Outer Ring Road, Bengaluru 560103" },
        { id: "b-mum", name: "Mumbai", code: "MUM", city: "Mumbai", state: "Maharashtra", address: "Andheri East, Mumbai 400069" },
        { id: "b-pun", name: "Pune", code: "PUN", city: "Pune", state: "Maharashtra", address: "Hinjewadi Phase 1, Pune 411057" }
      ],
      functions: t.functions, departments: t.departments, sections: t.sections, roles: t.roles,
      shifts: [{ id: "sh-gen", name: "General", start: "09:30", end: "18:30", graceMin: 15, halfDayHours: 4.5 }],
      holidays: [["2026-01-26", "Republic Day"], ["2026-03-04", "Holi"], ["2026-05-01", "Labour Day"], ["2026-08-15", "Independence Day"], ["2026-09-14", "Ganesh Chaturthi"],
        ["2026-10-02", "Gandhi Jayanti"], ["2026-10-20", "Dussehra"], ["2026-11-09", "Diwali"], ["2026-12-25", "Christmas"], ["2027-01-01", "New Year"], ["2027-01-26", "Republic Day"]]
        .map(function (h) { return { date: h[0], name: h[1] }; }),
      devices: [
        { id: "dv1", name: "Main gate", model: "ZKTeco K40", sn: "ZK-BLR-01", branchId: "b-blr", lastSync: ago(0.02) },
        { id: "dv2", name: "Reception", model: "eSSL X990", sn: "ESSL-PUN-01", branchId: "b-pun", lastSync: ago(0.03) },
        { id: "dv3", name: "Office entry", model: "ZKTeco MB160", sn: "ZK-MUM-01", branchId: "b-mum", lastSync: ago(1.2) }
      ],
      employees: [], punches: [], leaves: [], payruns: [], letters: [], policies: [], reviews: [],
      users: [
        { id: "u1", name: "Priya Sharma", role: "HR Manager", empId: "e17" },
        { id: "u2", name: "Rahul Verma", role: "Recruiter", empId: "e19" },
        { id: "u3", name: "Asha Menon", role: "Manager", empId: "e2" },
        { id: "u4", name: "Lakshmi Pillai", role: "Employee", empId: "e6" }
      ],
      currentUser: "u1",
      templates: JSON.parse(JSON.stringify(HR.docs.LETTERS)),
      jobs: [], candidates: [], interviews: [], suggestions: [], audit: [], requisitions: [], issues: [], increments: [], claims: []
    };

    // id, name, role, branch, manager, joined, CTC (lakh), gender
    var P = [
      ["e1", "Rajesh Kumar", "chief-executive-officer", "b-blr", "", "2019-04-01", 60, "M"],
      ["e2", "Asha Menon", "engineering-manager", "b-blr", "e1", "2020-06-15", 32, "F"],
      ["e3", "Vikram Rao", "tech-lead", "b-blr", "e2", "2021-01-11", 24, "M"],
      ["e4", "Sameer Shah", "tech-lead", "b-pun", "e2", "2022-03-01", 22, "M"],
      ["e5", "Aditya Joshi", "frontend-developer", "b-blr", "e3", dk(-57), 15, "M"],
      ["e6", "Lakshmi Pillai", "frontend-developer", "b-blr", "e3", "2023-07-17", 11, "F"],
      ["e7", "Nikhil Bose", "backend-developer", "b-pun", "e4", "2022-09-05", 13, "M"],
      ["e8", "Farah Ali", "backend-developer", "b-pun", "e4", "2024-02-12", 10, "F"],
      ["e9", "Arun Prakash", "qa-engineer", "b-blr", "e3", "2023-01-09", 7, "M"],
      ["e10", "Meghna Rao", "product-manager", "b-blr", "e1", "2022-05-02", 26, "F"],
      ["e11", "Kavita Iyer", "finance-controller", "b-mum", "e1", "2020-11-02", 22, "F"],
      ["e12", "Suresh Patil", "accountant", "b-mum", "e11", "2021-08-16", 5.2, "M"],
      ["e13", "Pooja Deshmukh", "accountant", "b-mum", "e11", "2025-06-02", 2.52, "F"],
      ["e14", "Manoj Tiwari", "sales-head", "b-mum", "e1", "2021-04-05", 24, "M"],
      ["e15", "Sneha Kulkarni", "sales-executive", "b-pun", "e14", "2024-10-01", 4.8, "F"],
      ["e16", "Rohit Jain", "sales-executive", "b-mum", "e14", "2025-01-06", 4.5, "M"],
      ["e17", "Priya Sharma", "hr-manager", "b-blr", "e1", "2020-02-03", 16, "F"],
      ["e18", "Neha Kapoor", "hr-executive", "b-blr", "e17", "2022-07-11", 5.5, "F"],
      ["e19", "Rahul Verma", "recruiter", "b-blr", "e17", "2023-03-20", 6, "M"]
    ];
    var L = "ABCDEFGHJKLMNPRSTUVWXYZ";
    P.forEach(function (p, i) {
      var first = p[1].split(" ")[0].toLowerCase(), last = p[1].split(" ")[1].toLowerCase();
      d.employees.push({ id: p[0], code: "SUN-" + String(i + 1).padStart(4, "0"), name: p[1], email: first + "." + last + "@sunrise.example", phone: "9" + String(800000001 + i * 7919).slice(0, 9),
        roleId: "r-" + p[2], branchId: p[3], managerId: p[4], doj: p[5], ctc: Math.round(p[6] * 100000), gender: p[7], status: "active", shiftId: "sh-gen", deviceId: String(101 + i),
        pan: L[i] + L[(i * 3) % 23] + L[(i * 7) % 23] + "P" + last[0].toUpperCase() + String(1000 + i * 37).slice(-4) + L[(i * 5) % 23],
        uan: "1009" + String(48000000 + i * 1931), bank: { acc: "5010" + String(20000000 + i * 4111), ifsc: ["HDFC0001234", "ICIC0000456", "SBIN0007788"][i % 3] },
        leave: { CL: 4 + (i % 5), SL: 6 + (i % 4), EL: 8 + (i % 9) } });
    });
    var emp = function (id) { return E.findById(d.employees, id); };
    emp("e16").bank = { acc: "", ifsc: "" }; // shows the "bank account missing" block in payroll
    emp("e2").availability = avail(WK, [10, 11, 12, 15, 16]);
    emp("e3").availability = { 1: [11, 12, 15], 2: [16, 17], 3: [11, 12, 15], 4: [16, 17], 5: [11, 12, 15] };
    emp("e18").availability = avail(WK, [10, 11, 14, 15, 16, 17]);
    emp("e11").availability = avail([1, 3, 5], [10, 11, 14, 15]);

    I.setData(d);

    // Leaves: one approved last week, one pending for next week
    var lastWeek = [-8, -7].map(dk).filter(function (k) { return !A.isOff(k, d.company, d.holidays); });
    if (lastWeek.length) d.leaves.push({ id: "lv1", empId: "e6", type: "CL", from: lastWeek[0], to: lastWeek[lastWeek.length - 1], days: lastWeek.length, reason: "Family function", status: "approved", createdAt: ago(10) });

    // Machine punches from the 1st of last month (so last month's payroll has full data)
    var now = new Date(), today = A.dkey(now), yest = null;
    var startOff = -Math.round((now - new Date(now.getFullYear(), now.getMonth() - 1, 1)) / 86400000);
    for (var off = startOff; off <= 0; off++) {
      var k = dk(off);
      if (A.isOff(k, d.company, d.holidays)) continue;
      if (off < 0) yest = k;
      d.employees.forEach(function (e) {
        if (k < e.doj) return;
        if (d.leaves.some(function (l) { return l.empId === e.id && l.from <= k && l.to >= k; })) return;
        var x = r();
        if (x < 0.02) return; // absent
        var base = A.parseKey(k), inM = x < 0.12 ? 9 * 60 + 46 + Math.floor(r() * 30) : 9 * 60 + 2 + Math.floor(r() * 42);
        var inAt = new Date(base); inAt.setHours(0, inM, Math.floor(r() * 60));
        var outM = r() < 0.03 ? 13 * 60 + 30 : 18 * 60 + 5 + Math.floor(r() * 90);
        var outAt = new Date(base); outAt.setHours(0, outM, Math.floor(r() * 60));
        var dev = e.branchId === "b-blr" ? "ZK-BLR-01" : e.branchId === "b-pun" ? "ESSL-PUN-01" : "ZK-MUM-01";
        if (k === today) { if (inAt < now) d.punches.push({ empId: e.id, at: inAt.toISOString(), src: dev }); return; }
        d.punches.push({ empId: e.id, at: inAt.toISOString(), src: dev });
        d.punches.push({ empId: e.id, at: outAt.toISOString(), src: dev });
      });
    }
    // Farah forgot to punch out on the last working day
    if (yest) d.punches = d.punches.filter(function (p) { return !(p.empId === "e8" && A.dkey(p.at) === yest && new Date(p.at).getHours() >= 13); });

    // Last month's payroll, already approved
    var pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    var prev = HR.pay.computeRun(pm.getFullYear(), pm.getMonth(), d);
    prev.lines.forEach(function (l) { if (l.errors.length) l.hold = true; });
    d.payruns.push({ id: "pr1", month: prev.month, status: "approved", lines: prev.lines, totals: HR.pay.totals(prev.lines), approvedBy: "Priya Sharma", approvedAt: ago(now.getDate() + 1) });

    // Policies with acknowledgements
    POLICIES.forEach(function (p, i) {
      d.policies.push({ id: "pol" + (i + 1), title: p[0], body: p[1], version: 1, updatedAt: ago(60 + i * 5),
        acks: d.employees.filter(function () { return r() < 0.75; }).map(function (e) { return e.id; }) });
    });

    // KPI actuals for this quarter
    var q = HR.docs.quarterOf();
    d.employees.forEach(function (e, i) {
      if (i % 3 === 2) return;
      var role = E.findById(d.roles, e.roleId), act = {};
      role.kras.forEach(function (k) { k.kpis.forEach(function (p) { var f = 0.7 + r() * 0.5; act[p.id] = p.dir === "down" ? Math.round(p.target * (1.6 - f) * 10) / 10 : Math.round(p.target * f * 10) / 10; }); });
      d.reviews.push({ id: "rv" + e.id, empId: e.id, period: q, actuals: act, status: "draft" });
    });

    // Hiring
    d.jobs = [
      { id: "j1", title: "Frontend Developer", roleId: "r-frontend-developer", branchId: "b-blr", skills: ["React", "JavaScript", "TypeScript", "CSS", "REST API"], location: "Bengaluru", minExp: 2, panel: ["e2", "e3"], status: "open", createdAt: ago(12) },
      { id: "j2", title: "Accountant", roleId: "r-accountant", branchId: "b-mum", skills: ["Tally", "GST", "TDS", "Excel", "Reconciliation"], location: "Mumbai", minExp: 3, panel: ["e11", "e18"], status: "open", createdAt: ago(9) },
      { id: "j3", title: "Sales Executive", roleId: "r-sales-executive", branchId: "b-pun", skills: ["B2B Sales", "CRM", "Negotiation", "Lead Generation", "Communication"], location: "Pune", minExp: 1, panel: ["e18"], status: "open", createdAt: ago(6) }
    ];
    d.candidates = [
      { id: "c4", name: "Karan Mehta", email: "karan.mehta@example.in", phone: "9876501234", skills: ["React", "JavaScript", "REST API", "Node.js"], exp: 2, location: "Bengaluru", jobId: "j1", stage: "Interview", createdAt: ago(8) },
      { id: "c5", name: "Sneha Patil", email: "sneha.patil@example.in", phone: "9822011122", skills: ["B2B Sales", "CRM", "Negotiation", "Communication"], exp: 2, location: "Pune", jobId: "j3", stage: "Offer", createdAt: ago(6), offer: { ctc: 500000, doj: dk(14) } },
      { id: "c7", name: "Divya Reddy", email: "divya.reddy@example.in", phone: "9000012345", skills: ["Excel", "Reconciliation"], exp: 1, location: "Hyderabad", jobId: "j2", stage: "Rejected", createdAt: ago(7) },
      { id: "c3", name: "Meera Nair", email: "meera.nair@example.in", phone: "9819012345", skills: ["Tally", "GST", "TDS", "Excel"], exp: 4, location: "Mumbai", jobId: "j2", stage: "Shortlisted", createdAt: ago(3) },
      { id: "c6", name: "Imran Khan", email: "imran.khan@example.in", phone: "9765432109", skills: ["Lead Generation", "Communication", "Cold Calling", "CRM"], exp: 1, location: "Pune", jobId: "j3", stage: "Applied", createdAt: ago(1) },
      { id: "c2", name: "Rohan Das", email: "rohan.das@example.in", phone: "9831012345", skills: ["HTML", "CSS", "jQuery"], exp: 1, location: "Kolkata", jobId: "j1", stage: "Applied", createdAt: ago(1) },
      { id: "c1", name: "Ananya Gupta", email: "ananya.gupta@example.in", phone: "9988776655", skills: ["React", "JavaScript", "TypeScript", "CSS"], exp: 3, location: "Bengaluru", jobId: "j1", stage: "Applied", createdAt: ago(0),
        cvText: "Ananya Gupta\nananya.gupta@example.in | 99887 76655\nBengaluru\n3 years React, JavaScript, TypeScript, CSS" }
    ];
    d.candidates.forEach(function (c) { var s = E.score(c, E.findById(d.jobs, c.jobId)); c.match = { score: s.score, reason: s.reason }; });
    var ks = E.freeSlots("c4", ["e2", "e3"], d, { limit: 1 });
    if (ks[0]) d.interviews.push({ id: "i1", candidateId: "c4", jobId: "j1", panel: ["e2", "e3"], start: ks[0], status: "scheduled", createdAt: ago(2) });

    // Appointment letter already issued to the newest joiner
    var ap = HR.docs.render(d.templates.appointment.body, HR.docs.varsForEmployee(emp("e5"), d));
    d.letters.push({ id: "lt1", type: "appointment", empId: "e5", title: "Appointment letter — Aditya Joshi", text: ap.text, status: "issued", createdAt: ago(57), by: "Priya Sharma" });

    // Items issued: everyone has their kit except the newest joiner; one box of visiting cards is due
    d.employees.forEach(function (e) {
      if (e.id === "e5") return;
      var role = E.findById(d.roles, e.roleId); (role.kit || []).forEach(function (k) {
        var on = e.doj, n = HR.pol.monthsBetween(e.doj, A.dkey(now));
        if (k.every) on = HR.pol.addMonths(e.doj, k.every * Math.floor(n / k.every));
        if (e.id === "e15" && k.every === 6) on = dk(-215);
        d.issues.push({ id: "is-" + e.id + "-" + k.id, empId: e.id, item: k.item, qty: k.qty, returnable: k.returnable, issuedOn: on, by: "Priya Sharma" });
      });
    });
    // A manager asked for one more QA engineer
    d.requisitions.push({ id: "rq1", roleId: "r-qa-engineer", branchId: "b-blr", count: 1, reason: "new", replacesId: "", justification: "Release testing is slipping; the web team needs a second QA.", neededBy: dk(30),
      empId: "e2", raisedByName: "Asha Menon", status: "pending", createdAt: ago(1) });
    // Last year's increment for the finance controller
    d.increments.push({ id: "inc1", empId: "e11", cycle: "Annual increment " + (now.getFullYear() - (now.getMonth() >= 3 ? 0 : 1)), oldCtc: 2000000, newCtc: 2200000, pct: 10, stars: 4,
      effective: (now.getFullYear() - (now.getMonth() >= 3 ? 0 : 1)) + "-04-01", status: "applied", by: "Priya Sharma", at: ago(250) });

    // Pending suggestions across modules
    if (yest) I.suggest({ type: "regularize", module: "attendance", empId: "e8", date: yest, title: "Regularise Farah Ali's missing punch",
      reason: "Punched in on " + HR.docs.fmtDay(yest) + " but no punch-out. Usual exit time is about 6:45 pm. Mark as present?" });
    var nl = [3, 4, 5, 6, 7].map(dk).filter(function (k) { return !A.isOff(k, d.company, d.holidays); })[0];
    if (nl) {
      d.leaves.push({ id: "lv2", empId: "e15", type: "SL", from: nl, to: nl, days: 1, reason: "Medical appointment", status: "pending", createdAt: ago(0.2) });
      I.suggest({ type: "leave", module: "attendance", leaveId: "lv2", empId: "e15", title: "Approve Sneha Kulkarni's sick leave", reason: "1 day on " + HR.docs.fmtDay(nl) + " · balance " + emp("e15").leave.SL + " SL · no clash with team leave" });
    }
    I.suggestSchedule(E.findById(d.candidates, "c3"));
    ["c6", "c2", "c1"].forEach(function (id) { I.suggestDecision(E.findById(d.candidates, id)); });
    I.suggestOffer(E.findById(d.candidates, "c5"));
    // Expense claims: two waiting (one over the limit), one approved for this month's payroll, one paid last month
    var wd = function (back) { for (var i = back; i < back + 7; i++) { var k = dk(-i); if (!A.isOff(k, d.company, d.holidays)) return k; } return dk(-back); };
    var lastMon = (function () { var x = new Date(now.getFullYear(), now.getMonth() - 1, 1); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0"); })();
    d.claims.push(
      { id: "cl1", empId: "e14", type: "travel", date: wd(3), amount: 2380, note: "Cab to client site and back (Infosys, Hinjewadi)", receiptName: "uber-receipt.pdf", status: "pending", createdAt: ago(0.5), approverId: "e13" },
      { id: "cl2", empId: "e15", type: "meals", date: wd(2), amount: 1840, note: "Lunch with Pune distributor team", receiptName: "bill.jpg", status: "pending", createdAt: ago(0.3), approverId: "e13" },
      { id: "cl3", empId: "e6", type: "phone", date: wd(8), amount: 799, note: "Mobile bill (work number)", receiptName: "airtel-bill.pdf", status: "approved", approvedAmount: 799, decidedBy: "Vikram Rao", decidedAt: ago(5), createdAt: ago(7), approverId: "e3" },
      { id: "cl4", empId: "e9", type: "conveyance", date: lastMon + "-12", amount: 1250, note: "Fuel for site visits", receiptName: "fuel.jpg", status: "paid", approvedAmount: 1250, paidIn: lastMon, decidedBy: "Vikram Rao", decidedAt: ago(40), createdAt: ago(42), approverId: "e3" });
    d.claims.forEach(function (c) { c.approverId = HR.claims.approverId(emp(c.empId), d); if (c.decidedBy) { var a = emp(c.approverId); c.decidedBy = a ? a.name : "Priya Sharma"; } });
    ["cl1", "cl2"].forEach(function (id) {
      var c = E.findById(d.claims, id), ck = HR.claims.checks(c, d).filter(function (x) { return x.level !== "ok"; }).map(function (x) { return "⚠ " + x.text; });
      I.suggest({ type: "claim", module: "claims", claimId: id, empId: c.empId, reason: HR.docs.inr(c.amount) + " · " + HR.claims.TYPES[c.type].label + " · " + HR.docs.fmtDay(c.date) + " · “" + c.note + "”" + (ck.length ? " · " + ck.join(" · ") : " · within limit") });
    });
    I.refreshRequests(); I.refreshKit();
    I.refreshManpower();
    I.refreshPayroll();

    d.audit = [
      { id: "a4", at: ago(2), by: "Rahul Verma", action: "Approved suggestion: interview", detail: "Karan Mehta · panel: Asha Menon, Vikram Rao" },
      { id: "a3", at: ago(10), by: "Asha Menon", action: "Approved leave", detail: "Lakshmi Pillai · CL" },
      { id: "a2", at: ago(57), by: "Priya Sharma", action: "Created employee", detail: "SUN-0005 Aditya Joshi · Frontend Developer" },
      { id: "a1", at: ago(90), by: "Priya Sharma", action: "Company set up", detail: "Sunrise Technologies · IT & Services template · 3 branches" }
    ];
    return d;
  }

  // Empty company for "Start fresh"
  function blank() {
    return { version: VERSION, company: null, branches: [], functions: [], departments: [], sections: [], roles: [],
      shifts: [{ id: "sh-gen", name: "General", start: "09:30", end: "18:30", graceMin: 15, halfDayHours: 4.5 }], holidays: [], devices: [],
      employees: [], punches: [], leaves: [], payruns: [], letters: [], policies: POLICIES.map(function (p, i) { return { id: "pol" + (i + 1), title: p[0], body: p[1], version: 1, updatedAt: new Date().toISOString(), acks: [] }; }),
      reviews: [], users: [{ id: "u1", name: "You", role: "HR Admin", empId: "" }], currentUser: "u1",
      templates: JSON.parse(JSON.stringify(HR.docs.LETTERS)), jobs: [], candidates: [], interviews: [], suggestions: [], audit: [], requisitions: [], issues: [], increments: [], claims: [] };
  }

  HR.seed = { VERSION: VERSION, build: build, blank: blank, SAMPLE_CVS: SAMPLE_CVS, SAMPLE_PEOPLE: SAMPLE_PEOPLE, SAMPLE_DEVICE: SAMPLE_DEVICE };
})(window.HR = window.HR || {});
