/* =========================================================
   Sample data. Dates are relative to today so the demo never goes stale.
   ========================================================= */
(function (HR) {
  "use strict";
  var WK = [1, 2, 3, 4, 5]; // Mon-Fri
  function avail(days, hours) { var a = {}; days.forEach(function (d) { a[d] = hours.slice(); }); return a; }
  function daysAgo(n) { return new Date(Date.now() - n * 86400000).toISOString(); }

  var SAMPLE_CVS = [
    { label: "New candidate", text:
      "Pooja Iyer\nFrontend Engineer | Bengaluru\npooja.iyer@example.in  ·  +91 98450 12345\n\nSummary\n4 years building web apps with React, TypeScript and Redux.\n\nSkills: React, JavaScript, TypeScript, CSS, Redux, Git, REST API\n\nExperience\nAcme Retail (2022–now) – Frontend Engineer\nPixel Labs (2020–2022) – UI Developer" },
    { label: "Accountant", text:
      "Name: Farhan Qureshi\nEmail: farhan.q@example.in\nPhone: 9820098200\nLocation: Mumbai\n\n5 yrs experience in Tally, GST filing, TDS returns and bank reconciliation. Advanced Excel." },
    { label: "Duplicate (same email)", text:
      "Ananya G.\nananya.gupta@example.in\nMobile 9988776655\nReact developer, 3 years, Bengaluru" }
  ];

  function build() {
    var E = HR.engine, I = HR._internal;
    var d = {
      version: 3,
      currentUser: "u1",
      users: [
        { id: "u1", name: "Priya Sharma", role: "HR Manager" },
        { id: "u2", name: "Rahul Verma", role: "Recruiter" }
      ],
      panel: [
        { id: "p1", name: "Asha Menon", role: "Engineering Manager", availability: avail(WK, [10, 11, 12, 15, 16]) },
        { id: "p2", name: "Vikram Rao", role: "Tech Lead", availability: { 1: [11, 12, 15], 2: [16, 17], 3: [11, 12, 15], 4: [16, 17], 5: [11, 12, 15] } },
        { id: "p3", name: "Neha Kapoor", role: "HR Business Partner", availability: avail(WK, [10, 11, 14, 15, 16, 17]) },
        { id: "p4", name: "Kavita Iyer", role: "Finance Controller", availability: avail([1, 3, 5], [10, 11, 14, 15]) }
      ],
      jobs: [
        { id: "j1", title: "Frontend Developer", skills: ["React", "JavaScript", "TypeScript", "CSS", "REST API"], location: "Bengaluru", minExp: 2, panel: ["p1", "p2"], status: "open", createdAt: daysAgo(12) },
        { id: "j2", title: "Accountant", skills: ["Tally", "GST", "TDS", "Excel", "Reconciliation"], location: "Mumbai", minExp: 3, panel: ["p4", "p3"], status: "open", createdAt: daysAgo(9) },
        { id: "j3", title: "Sales Executive", skills: ["B2B Sales", "CRM", "Negotiation", "Lead Generation", "Communication"], location: "Pune", minExp: 1, panel: ["p3"], status: "open", createdAt: daysAgo(6) }
      ],
      candidates: [
        { id: "c4", name: "Karan Mehta", email: "karan.mehta@example.in", phone: "9876501234", skills: ["React", "JavaScript", "REST API", "Node.js"], exp: 2, location: "Bengaluru", jobId: "j1", stage: "Interview", createdAt: daysAgo(8) },
        { id: "c5", name: "Sneha Patil", email: "sneha.patil@example.in", phone: "9822011122", skills: ["B2B Sales", "CRM", "Negotiation", "Communication"], exp: 2, location: "Pune", jobId: "j3", stage: "Offer", createdAt: daysAgo(6) },
        { id: "c7", name: "Divya Reddy", email: "divya.reddy@example.in", phone: "9000012345", skills: ["Excel", "Reconciliation"], exp: 1, location: "Hyderabad", jobId: "j2", stage: "Rejected", createdAt: daysAgo(7) },
        { id: "c8", name: "Aditya Joshi", email: "aditya.joshi@example.in", phone: "9123456780", skills: ["React", "JavaScript", "TypeScript", "CSS"], exp: 5, location: "Bengaluru", jobId: "j1", stage: "Hired", createdAt: daysAgo(11) },
        { id: "c3", name: "Meera Nair", email: "meera.nair@example.in", phone: "9819012345", skills: ["Tally", "GST", "TDS", "Excel"], exp: 4, location: "Mumbai", jobId: "j2", stage: "Shortlisted", createdAt: daysAgo(3) },
        { id: "c6", name: "Imran Khan", email: "imran.khan@example.in", phone: "9765432109", skills: ["Lead Generation", "Communication", "Cold Calling", "CRM"], exp: 1, location: "Pune", jobId: "j3", stage: "Applied", createdAt: daysAgo(1) },
        { id: "c2", name: "Rohan Das", email: "rohan.das@example.in", phone: "9831012345", skills: ["HTML", "CSS", "jQuery"], exp: 1, location: "Kolkata", jobId: "j1", stage: "Applied", createdAt: daysAgo(1) },
        { id: "c1", name: "Ananya Gupta", email: "ananya.gupta@example.in", phone: "9988776655", skills: ["React", "JavaScript", "TypeScript", "CSS"], exp: 3, location: "Bengaluru", jobId: "j1", stage: "Applied", createdAt: daysAgo(0),
          cvText: "Ananya Gupta\nananya.gupta@example.in | 99887 76655\nBengaluru\n3 years React, JavaScript, TypeScript, CSS" }
      ],
      interviews: [],
      suggestions: [],
      audit: []
    };
    I.setData(d);

    d.candidates.forEach(function (c) { var r = E.score(c, E.findById(d.jobs, c.jobId)); c.match = { score: r.score, reason: r.reason }; });

    // Karan already has an interview booked at the first free slot
    var ks = E.freeSlots("c4", ["p1", "p2"], d, { limit: 1 });
    if (ks[0]) d.interviews.push({ id: "i1", candidateId: "c4", jobId: "j1", panel: ["p1", "p2"], start: ks[0], status: "scheduled", createdAt: daysAgo(2) });

    // Pending suggestions: Meera needs a slot, three new applicants need a decision
    I.suggestSchedule(E.findById(d.candidates, "c3"));
    ["c6", "c2", "c1"].forEach(function (id) { I.suggestDecision(E.findById(d.candidates, id)); });

    d.audit = [
      { id: "a3", at: daysAgo(2), by: "Rahul Verma", action: "Approved suggestion: interview", detail: "Karan Mehta · panel: Asha Menon, Vikram Rao" },
      { id: "a2", at: daysAgo(4), by: "Priya Sharma", action: "Moved stage", detail: "Aditya Joshi: Offer → Hired" },
      { id: "a1", at: daysAgo(5), by: "Priya Sharma", action: "Changed suggestion", detail: "Sneha Patil: suggested reject → Shortlisted · strong referral" }
    ];
    return d;
  }

  HR.seed = { VERSION: 3, build: build, SAMPLE_CVS: SAMPLE_CVS };
})(window.HR = window.HR || {});
