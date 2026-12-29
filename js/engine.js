/* =========================================================
   HRMS engine — pure business rules, no DOM, no storage.
   Everything here can move to a backend service unchanged.
   ========================================================= */
(function (HR) {
  "use strict";

  var SKILLS = [
    "JavaScript", "TypeScript", "React", "Angular", "Vue", "Node.js", "HTML", "CSS", "jQuery", "Redux",
    "REST API", "GraphQL", "Python", "Java", "SQL", "AWS", "Docker", "Git", "Figma",
    "Tally", "GST", "TDS", "Excel", "Reconciliation", "Payroll", "Auditing", "SAP",
    "B2B Sales", "CRM", "Negotiation", "Lead Generation", "Communication", "Cold Calling", "Marketing",
    "Recruitment", "Onboarding", "Customer Support"
  ];

  var CITIES = ["Bengaluru", "Bangalore", "Mumbai", "Pune", "Delhi", "New Delhi", "Gurugram", "Noida",
    "Hyderabad", "Chennai", "Kolkata", "Ahmedabad", "Jaipur", "Kochi", "Indore", "Remote"];

  // Role title keyword -> skills the system suggests for a new job
  var ROLE_SKILLS = [
    [/front ?end|react|ui dev/i, ["React", "JavaScript", "TypeScript", "CSS", "REST API"]],
    [/back ?end|node|api/i, ["Node.js", "SQL", "REST API", "Docker", "Git"]],
    [/full ?stack/i, ["React", "Node.js", "JavaScript", "SQL", "REST API"]],
    [/data|analyst/i, ["SQL", "Python", "Excel"]],
    [/account|finance|ca\b/i, ["Tally", "GST", "TDS", "Excel", "Reconciliation"]],
    [/sales|business dev/i, ["B2B Sales", "CRM", "Negotiation", "Lead Generation", "Communication"]],
    [/hr|recruit|talent/i, ["Recruitment", "Onboarding", "Payroll", "Communication"]],
    [/support|service/i, ["Customer Support", "Communication", "CRM"]],
    [/design/i, ["Figma", "CSS", "HTML"]],
    [/\bqa\b|quality assurance|test/i, ["Manual Testing", "Test Automation", "Selenium", "Bug Tracking", "SQL"]],
    [/tech lead|engineering manager/i, ["System Design", "Code Review", "Team Leadership", "Agile", "Git"]],
    [/product manager/i, ["Product Roadmap", "User Research", "Agile", "Analytics", "Communication"]],
    [/operator|technician|maintenance/i, ["Machine Operation", "Safety", "5S", "Preventive Maintenance"]],
    [/supervisor|production/i, ["Shift Planning", "Production Planning", "Safety", "5S", "Team Leadership"]],
    [/quality inspector|quality control/i, ["Quality Inspection", "ISO 9001", "Measuring Instruments", "Documentation"]],
    [/store ?keeper|warehouse|logistic|dispatch/i, ["Inventory", "Stock Register", "Dispatch", "Tally", "Excel"]],
    [/purchase|procure/i, ["Vendor Management", "Negotiation", "Purchase Orders", "Excel"]],
    [/retail|cashier|store manager|associate/i, ["Customer Service", "Billing", "POS", "Visual Merchandising", "Communication"]],
    [/chief|ceo|head|director|managing/i, ["Leadership", "Strategy", "P&L Management", "Stakeholder Management"]]
  ];

  var SLOT_MIN = 60;

  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function lc(s) { return String(s || "").toLowerCase().trim(); }
  function normPhone(p) { var d = String(p || "").replace(/\D/g, ""); return d.length > 10 ? d.slice(-10) : d; }
  function normEmail(e) { return lc(e); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function canonCity(c) { return c === "Bangalore" ? "Bengaluru" : c === "New Delhi" ? "Delhi" : c; }

  function knownSkills(jobs) {
    var all = SKILLS.slice();
    (jobs || []).forEach(function (j) { all = all.concat(j.skills || []); });
    return uniq(all);
  }

  /* ---------- CV text -> fields ---------- */
  function parseCV(text, jobs) {
    var t = String(text || "");
    var out = { name: "", email: "", phone: "", skills: [], exp: "", location: "", auto: {} };
    if (!t.trim()) return out;

    var m = t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    if (m) { out.email = m[0]; out.auto.email = true; }

    m = t.match(/(?:\+?91[\s-]?)?(?:\(?0?\)?[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/);
    if (m) { out.phone = normPhone(m[0]); out.auto.phone = true; }

    m = t.match(/name\s*[:\-]\s*([A-Za-z][A-Za-z .']{1,60})/i);
    if (m) { out.name = m[1].trim(); }
    else {
      var lines = t.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      for (var i = 0; i < Math.min(lines.length, 5); i++) {
        var l = lines[i];
        if (/@|\d|curriculum|resume|cv\b|profile|summary/i.test(l)) continue;
        if (/^[A-Za-z][A-Za-z.']*(\s+[A-Za-z][A-Za-z.']*){1,3}$/.test(l)) { out.name = l; break; }
      }
    }
    if (out.name) {
      out.name = out.name.replace(/\s+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      out.auto.name = true;
    }

    knownSkills(jobs).forEach(function (s) {
      var re = new RegExp("(^|[^A-Za-z0-9])" + escRe(s) + "(?![A-Za-z0-9])", "i");
      if (re.test(t)) out.skills.push(s);
    });
    if (out.skills.length) out.auto.skills = true;

    m = t.match(/(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)/i);
    if (m) { out.exp = parseFloat(m[1]); out.auto.exp = true; }

    for (var c = 0; c < CITIES.length; c++) {
      if (new RegExp("\\b" + escRe(CITIES[c]) + "\\b", "i").test(t)) { out.location = canonCity(CITIES[c]); out.auto.location = true; break; }
    }
    return out;
  }

  /* ---------- candidate vs job ---------- */
  function score(c, job) {
    if (!c || !job) return { score: 0, matched: [], missing: [], reason: "No job selected" };
    var have = (c.skills || []).map(lc);
    var need = job.skills || [];
    var matched = need.filter(function (s) { return have.indexOf(lc(s)) > -1; });
    var missing = need.filter(function (s) { return have.indexOf(lc(s)) === -1; });
    var skillPts = need.length ? (matched.length / need.length) * 60 : 60;
    var exp = parseFloat(c.exp) || 0, minE = parseFloat(job.minExp) || 0;
    var expPts = minE === 0 ? 30 : Math.min(1, exp / minE) * 30;
    var sameCity = lc(job.location) === "remote" || lc(canonCity(c.location)) === lc(canonCity(job.location));
    var locPts = sameCity ? 10 : 0;
    var total = Math.round(skillPts + expPts + locPts);

    var parts = [matched.length + "/" + need.length + " skills"];
    parts.push(exp + " yrs vs " + minE + "+ needed");
    if (missing.length) parts.push("missing " + missing.slice(0, 3).join(", "));
    if (!sameCity && c.location) parts.push("based in " + c.location);
    return { score: total, matched: matched, missing: missing, reason: parts.join(" · ") };
  }

  function decide(s) { return s >= 55 ? "shortlist" : "reject"; }

  function bestJob(c, jobs) {
    var best = null;
    (jobs || []).filter(function (j) { return j.status !== "closed"; }).forEach(function (j) {
      var r = score(c, j);
      if (!best || r.score > best.result.score) best = { job: j, result: r };
    });
    return best;
  }

  /* ---------- validation ---------- */
  function validateCandidate(c, candidates) {
    var errs = [];
    if (!String(c.name || "").trim()) errs.push("Name is required.");
    if (!String(c.email || "").trim()) errs.push("Email is required.");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) errs.push("Email looks invalid.");
    if (!String(c.phone || "").trim()) errs.push("Phone is required.");
    else if (!/^[6-9]\d{9}$/.test(normPhone(c.phone))) errs.push("Phone must be a 10-digit Indian mobile number.");
    if (!c.jobId) errs.push("Pick the job this candidate applied for.");
    (candidates || []).forEach(function (o) {
      if (o.id === c.id) return;
      if (c.email && normEmail(o.email) === normEmail(c.email)) errs.push("Duplicate: " + o.name + " already uses this email.");
      if (c.phone && normPhone(o.phone) === normPhone(c.phone)) errs.push("Duplicate: " + o.name + " already uses this phone.");
    });
    return errs;
  }

  function validateJob(j, jobs) {
    var errs = [];
    if (!String(j.title || "").trim()) errs.push("Role is required.");
    if (!(j.skills || []).length) errs.push("Add at least one skill.");
    if (!String(j.location || "").trim()) errs.push("Location is required.");
    if (j.minExp === "" || j.minExp == null || isNaN(j.minExp) || j.minExp < 0) errs.push("Experience must be 0 or more years.");
    if (!(j.panel || []).length) errs.push("Pick at least one interview panel member.");
    (jobs || []).forEach(function (o) {
      if (o.id !== j.id && o.status !== "closed" && lc(o.title) === lc(j.title) && lc(o.location) === lc(j.location))
        errs.push("Duplicate: an opening for " + o.title + " in " + o.location + " already exists.");
    });
    return errs;
  }

  /* ---------- scheduling ---------- */
  function overlaps(aStart, bStart) {
    var a = new Date(aStart).getTime(), b = new Date(bStart).getTime();
    return a < b + SLOT_MIN * 60000 && b < a + SLOT_MIN * 60000;
  }

  function memberAvailable(member, d) {
    // No calendar set: assume weekdays 10 am – 5 pm
    var av = member.availability || { 1: [10, 11, 12, 14, 15, 16], 2: [10, 11, 12, 14, 15, 16], 3: [10, 11, 12, 14, 15, 16], 4: [10, 11, 12, 14, 15, 16], 5: [10, 11, 12, 14, 15, 16] };
    var hours = av[d.getDay()] || [];
    return d.getMinutes() === 0 && hours.indexOf(d.getHours()) > -1;
  }

  // Returns a list of problems for a proposed interview (empty = OK)
  function validateInterview(iv, data, now) {
    var errs = [];
    now = now || new Date();
    if (!iv.start || isNaN(new Date(iv.start))) { errs.push("Pick a date and time."); return errs; }
    var d = new Date(iv.start);
    if (d.getTime() <= now.getTime()) errs.push("That time is in the past.");
    if (!(iv.panel || []).length) errs.push("Pick at least one panel member.");
    var active = (data.interviews || []).filter(function (o) { return o.status === "scheduled" && o.id !== iv.id; });
    active.forEach(function (o) {
      if (!overlaps(o.start, iv.start)) return;
      if (o.candidateId === iv.candidateId) errs.push("Candidate already has an interview at that time.");
      (iv.panel || []).forEach(function (pid) {
        if ((o.panel || []).indexOf(pid) > -1) {
          var p = findById(data.employees,pid);
          errs.push((p ? p.name : "A panel member") + " is already booked at that time.");
        }
      });
    });
    (iv.panel || []).forEach(function (pid) {
      var p = findById(data.employees,pid);
      if (p && !memberAvailable(p, d)) errs.push(p.name + " is not available at that time.");
    });
    return uniq(errs);
  }

  // Next free one-hour slots where the candidate and every panel member are free
  function freeSlots(candidateId, panelIds, data, opts) {
    opts = opts || {};
    var now = opts.now || new Date();
    var limit = opts.limit || 6, days = opts.days || 14, out = [];
    var start = new Date(now.getTime() + 2 * 3600000); // at least 2 hours' notice
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    var members = (panelIds || []).map(function (id) { return findById(data.employees,id); }).filter(Boolean);
    if (!members.length) return out;
    var end = new Date(now.getTime() + days * 86400000);
    for (var d = new Date(start); d < end && out.length < limit; d = new Date(d.getTime() + 3600000)) {
      if (d.getHours() < 9 || d.getHours() > 18) continue;
      var iv = { candidateId: candidateId, panel: panelIds, start: d.toISOString() };
      if (validateInterview(iv, data, now).length === 0) out.push(d.toISOString());
    }
    return out;
  }

  function slotReason(slots, panelIds, data) {
    var names = panelIds.map(function (id) { var p = findById(data.employees,id); return p ? p.name.split(" ")[0] : ""; }).filter(Boolean);
    return "Earliest time " + (names.length > 1 ? "all of " + names.join(", ") : names[0]) + " and the candidate are free" +
      (slots.length > 1 ? " · " + (slots.length - 1) + " more options" : "");
  }

  function findById(list, id) { for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i]; return null; }

  function suggestSkillsForRole(title) {
    var out = [];
    ROLE_SKILLS.forEach(function (r) { if (r[0].test(title || "")) out = out.concat(r[1]); });
    return out.length ? uniq(out).slice(0, 6) : ["Communication", "Teamwork", "MS Office"];
  }

  HR.engine = {
    SKILLS: SKILLS, CITIES: CITIES, SLOT_MIN: SLOT_MIN,
    parseCV: parseCV, score: score, decide: decide, bestJob: bestJob,
    validateCandidate: validateCandidate, validateJob: validateJob, validateInterview: validateInterview,
    freeSlots: freeSlots, slotReason: slotReason, suggestSkillsForRole: suggestSkillsForRole,
    normPhone: normPhone, findById: findById, knownSkills: knownSkills
  };
})(window.HR = window.HR || {});
