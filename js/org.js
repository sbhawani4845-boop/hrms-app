/* =========================================================
   Organization rules: industry templates, employee codes,
   employee checks, manpower gaps, span of control.
   Pure functions: no DOM, no storage.
   ========================================================= */
(function (HR) {
  "use strict";

  // KRA library: key -> [[KRA, weight%, [[KPI, target, unit, "up"|"down"]]]]
  var KRA = {
    ceo: [["Business growth", 50, [["Revenue growth", 20, "%", "up"], ["EBITDA margin", 15, "%", "up"]]], ["People & culture", 50, [["Attrition", 12, "%", "down"], ["Engagement score", 80, "%", "up"]]]],
    head: [["Function delivery", 60, [["Goals achieved", 90, "%", "up"], ["Budget variance", 5, "%", "down"]]], ["Team", 40, [["Team attrition", 10, "%", "down"], ["Open positions closed", 90, "%", "up"]]]],
    mgr: [["Delivery", 60, [["On-time delivery", 90, "%", "up"], ["Escalations", 2, "count", "down"]]], ["Team", 40, [["Team utilisation", 85, "%", "up"], ["Attrition", 10, "%", "down"]]]],
    lead: [["Technical quality", 60, [["Code review turnaround", 24, "hours", "down"], ["Production bugs", 3, "count", "down"]]], ["Mentoring", 40, [["Team velocity", 40, "points", "up"]]]],
    dev: [["Delivery", 70, [["Story points delivered", 30, "points", "up"], ["On-time tasks", 90, "%", "up"]]], ["Quality", 30, [["Bugs reopened", 2, "count", "down"]]]],
    qa: [["Quality", 70, [["Test coverage", 80, "%", "up"], ["Escaped defects", 2, "count", "down"]]], ["Speed", 30, [["Regression cycle", 2, "days", "down"]]]],
    pm: [["Product outcomes", 60, [["Features shipped", 6, "count", "up"], ["Customer NPS", 40, "score", "up"]]], ["Planning", 40, [["Roadmap accuracy", 80, "%", "up"]]]],
    finhead: [["Financial control", 60, [["Books closed by day", 5, "day", "down"], ["Audit observations", 2, "count", "down"]]], ["Cash", 40, [["Collection days (DSO)", 45, "days", "down"]]]],
    acct: [["Accuracy", 60, [["Reconciliation accuracy", 99, "%", "up"], ["GST returns on time", 100, "%", "up"]]], ["Speed", 40, [["Invoices processed", 300, "count", "up"]]]],
    saleshead: [["Revenue", 70, [["Sales target achieved", 100, "%", "up"], ["New accounts", 10, "count", "up"]]], ["Team", 30, [["Reps at target", 70, "%", "up"]]]],
    sales: [["Revenue", 70, [["Sales target achieved", 100, "%", "up"], ["Deals closed", 8, "count", "up"]]], ["Pipeline", 30, [["Qualified leads", 40, "count", "up"]]]],
    hr: [["HR operations", 60, [["Payroll on time", 100, "%", "up"], ["Query resolution time", 2, "days", "down"]]], ["Engagement", 40, [["Policy acknowledgement", 95, "%", "up"]]]],
    recruit: [["Hiring", 100, [["Positions closed", 6, "count", "up"], ["Time to hire", 30, "days", "down"], ["Offer acceptance", 80, "%", "up"]]]],
    prodop: [["Output", 70, [["Units per shift", 400, "units", "up"], ["Rejection rate", 2, "%", "down"]]], ["Safety", 30, [["Safety incidents", 0, "count", "down"]]]],
    prodsup: [["Plant output", 60, [["Plan achievement", 95, "%", "up"], ["OEE", 75, "%", "up"]]], ["Safety", 40, [["Lost-time incidents", 0, "count", "down"]]]],
    quality: [["Quality", 100, [["First-pass yield", 97, "%", "up"], ["Customer complaints", 2, "count", "down"]]]],
    maint: [["Uptime", 100, [["Machine uptime", 95, "%", "up"], ["Mean time to repair", 4, "hours", "down"]]]],
    store: [["Inventory", 100, [["Stock accuracy", 98, "%", "up"], ["Stock-outs", 2, "count", "down"]]]],
    purchase: [["Buying", 100, [["Cost savings", 5, "%", "up"], ["On-time supply", 95, "%", "up"]]]],
    storemgr: [["Store sales", 70, [["Sales vs target", 100, "%", "up"], ["Average bill value", 1200, "₹", "up"]]], ["Operations", 30, [["Shrinkage", 1, "%", "down"]]]],
    retail: [["Sales", 70, [["Personal sales vs target", 100, "%", "up"]]], ["Service", 30, [["Customer rating", 4.5, "score", "up"]]]],
    logistics: [["Delivery", 100, [["On-time deliveries", 95, "%", "up"], ["Damage rate", 1, "%", "down"]]]]
  };

  // [function, department, section, [[role, approved positions, max direct reports, KRA key, CTC min L, CTC max L, grade]]]
  var TEMPLATES = {
    "IT & Services": [
      ["Leadership", "Management", "Executive", [["Chief Executive Officer", 1, 6, "ceo", 40, 80, "E1"]]],
      ["Technology", "Engineering", "Engineering Management", [["Engineering Manager", 1, 10, "mgr", 25, 40, "M2"], ["Tech Lead", 2, 6, "lead", 18, 30, "M1"]]],
      ["Technology", "Engineering", "Frontend", [["Frontend Developer", 4, 0, "dev", 6, 18, "P2"]]],
      ["Technology", "Engineering", "Backend", [["Backend Developer", 4, 0, "dev", 7, 20, "P2"]]],
      ["Technology", "Engineering", "Quality Assurance", [["QA Engineer", 2, 0, "qa", 5, 12, "P1"]]],
      ["Technology", "Product", "Product Management", [["Product Manager", 1, 0, "pm", 18, 35, "M1"]]],
      ["Finance", "Accounts", "Accounts & Tax", [["Finance Controller", 1, 4, "finhead", 18, 30, "M2"], ["Accountant", 2, 0, "acct", 4, 9, "P1"]]],
      ["Sales & Marketing", "Sales", "Sales Team", [["Sales Head", 1, 8, "saleshead", 20, 35, "M2"], ["Sales Executive", 4, 0, "sales", 4, 9, "P1"]]],
      ["People", "Human Resources", "HR Operations", [["HR Manager", 1, 5, "head", 12, 22, "M1"], ["HR Executive", 1, 0, "hr", 4, 8, "P1"]]],
      ["People", "Human Resources", "Talent Acquisition", [["Recruiter", 1, 0, "recruit", 4, 9, "P1"]]]
    ],
    "Manufacturing": [
      ["Leadership", "Management", "Executive", [["Plant Head", 1, 8, "ceo", 25, 50, "E1"]]],
      ["Operations", "Production", "Shop Floor", [["Production Supervisor", 2, 15, "prodsup", 5, 9, "M1"], ["Machine Operator", 20, 0, "prodop", 2.4, 4, "W1"]]],
      ["Operations", "Quality", "Quality Control", [["Quality Inspector", 3, 0, "quality", 3, 6, "P1"]]],
      ["Operations", "Maintenance", "Mechanical & Electrical", [["Maintenance Technician", 3, 0, "maint", 3, 6, "W2"]]],
      ["Supply Chain", "Stores", "Stores", [["Storekeeper", 2, 0, "store", 2.6, 4.5, "W2"]]],
      ["Supply Chain", "Purchase", "Purchase", [["Purchase Executive", 1, 0, "purchase", 4, 8, "P1"]]],
      ["Finance", "Accounts", "Accounts & Tax", [["Accountant", 2, 0, "acct", 3.5, 7, "P1"]]],
      ["People", "Human Resources", "HR & Admin", [["HR Manager", 1, 4, "head", 8, 15, "M1"], ["HR Executive", 1, 0, "hr", 3, 6, "P1"]]]
    ],
    "Retail": [
      ["Leadership", "Management", "Executive", [["Business Head", 1, 8, "ceo", 25, 50, "E1"]]],
      ["Store Operations", "Stores", "Store Management", [["Store Manager", 3, 10, "storemgr", 5, 9, "M1"]]],
      ["Store Operations", "Stores", "Sales Floor", [["Retail Associate", 18, 0, "retail", 2, 3.2, "W1"], ["Cashier", 6, 0, "retail", 2, 3, "W1"]]],
      ["Supply Chain", "Warehouse", "Logistics", [["Logistics Executive", 2, 0, "logistics", 3, 5, "P1"], ["Storekeeper", 2, 0, "store", 2.4, 4, "W2"]]],
      ["Finance", "Accounts", "Accounts & Tax", [["Accountant", 2, 0, "acct", 3.5, 7, "P1"]]],
      ["People", "Human Resources", "HR & Admin", [["HR Manager", 1, 4, "head", 7, 14, "M1"], ["HR Executive", 1, 0, "hr", 3, 5.5, "P1"]]]
    ],
    "Trading & Distribution": [
      ["Leadership", "Management", "Executive", [["Managing Director", 1, 6, "ceo", 25, 60, "E1"]]],
      ["Sales", "Sales", "Field Sales", [["Area Sales Manager", 2, 8, "saleshead", 8, 14, "M1"], ["Sales Executive", 10, 0, "sales", 2.8, 5, "P1"]]],
      ["Supply Chain", "Warehouse", "Dispatch", [["Logistics Executive", 3, 0, "logistics", 2.8, 5, "P1"], ["Storekeeper", 2, 0, "store", 2.4, 4, "W2"]]],
      ["Finance", "Accounts", "Accounts & Tax", [["Accountant", 2, 0, "acct", 3.5, 7, "P1"]]],
      ["People", "Human Resources", "HR & Admin", [["HR Executive", 1, 0, "hr", 3, 6, "P1"]]]
    ]
  };

  var STATES = { "Bengaluru": "Karnataka", "Mumbai": "Maharashtra", "Pune": "Maharashtra", "Delhi": "Delhi", "Gurugram": "Haryana", "Noida": "Uttar Pradesh",
    "Hyderabad": "Telangana", "Chennai": "Tamil Nadu", "Kolkata": "West Bengal", "Ahmedabad": "Gujarat", "Jaipur": "Rajasthan", "Kochi": "Kerala", "Indore": "Madhya Pradesh" };
  var METROS = ["Mumbai", "Delhi", "Kolkata", "Chennai"];

  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function lc(s) { return String(s || "").toLowerCase().trim(); }

  // Build functions/departments/sections/roles from an industry template.
  function fromTemplate(name) {
    var t = TEMPLATES[name] || TEMPLATES["IT & Services"];
    var out = { functions: [], departments: [], sections: [], roles: [] };
    function get(list, key, make) { var f = list.filter(function (x) { return x.id === key; })[0]; if (!f) { f = make(); list.push(f); } return f; }
    t.forEach(function (row) {
      var fn = get(out.functions, "f-" + slug(row[0]), function () { return { id: "f-" + slug(row[0]), name: row[0] }; });
      var dp = get(out.departments, "d-" + slug(row[1]) + "-" + slug(row[0]), function () { return { id: "d-" + slug(row[1]) + "-" + slug(row[0]), name: row[1], functionId: fn.id }; });
      var sc = get(out.sections, "s-" + slug(row[2]) + "-" + dp.id.slice(2), function () { return { id: "s-" + slug(row[2]) + "-" + dp.id.slice(2), name: row[2], departmentId: dp.id }; });
      row[3].forEach(function (r) {
        out.roles.push({ id: "r-" + slug(r[0]), title: r[0], sectionId: sc.id, grade: r[6],
          bandwidth: { positions: r[1], maxReports: r[2], hoursPerWeek: 45 },
          ctcMin: r[4] * 100000, ctcMax: r[5] * 100000, kras: kras(r[3]), kit: HR.pol ? HR.pol.kitFor(r[3]) : [] });
      });
    });
    return out;
  }
  function kras(key) {
    return (KRA[key] || KRA.dev).map(function (k, i) {
      return { id: key + "-k" + i, title: k[0], weight: k[1], kpis: k[2].map(function (p, j) { return { id: key + "-k" + i + "-p" + j, name: p[0], target: p[1], unit: p[2], dir: p[3] }; }) };
    });
  }

  /* ---------- employee code ---------- */
  // Tokens: {PREFIX} {BR} (branch code) {YY} (joining year) {SEQ} (4-digit running number)
  function nextCode(company, employees, branch, doj) {
    var pat = company.codePattern || "{PREFIX}-{SEQ}";
    var seq = (employees || []).reduce(function (m, e) { var n = parseInt(String(e.code || "").replace(/\D/g, "").slice(-4), 10); return isNaN(n) ? m : Math.max(m, n); }, 0);
    var code;
    do {
      seq++;
      code = pat.replace("{PREFIX}", company.codePrefix || "EMP").replace("{BR}", branch ? branch.code : "HQ")
        .replace("{YY}", String(new Date(doj || Date.now()).getFullYear()).slice(-2)).replace("{SEQ}", String(seq).padStart(4, "0"));
    } while ((employees || []).some(function (e) { return e.code === code; }));
    return code;
  }

  /* ---------- employee checks ---------- */
  function validateEmployee(e, data) {
    var errs = [], E = HR.engine;
    if (!String(e.name || "").trim()) errs.push("Name is required.");
    if (!String(e.email || "").trim()) errs.push("Email is required.");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.email)) errs.push("Email looks invalid.");
    if (e.phone && !/^[6-9]\d{9}$/.test(E.normPhone(e.phone))) errs.push("Phone must be a 10-digit Indian mobile number.");
    if (!e.roleId) errs.push("Pick a role.");
    if (!e.branchId) errs.push("Pick a branch.");
    if (!e.doj) errs.push("Date of joining is required.");
    if (e.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(e.pan).toUpperCase())) errs.push("PAN format looks wrong (e.g. ABCDE1234F).");
    if (e.bank && e.bank.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(e.bank.ifsc).toUpperCase())) errs.push("IFSC format looks wrong (e.g. HDFC0001234).");
    if (e.ctc !== "" && e.ctc != null && (isNaN(e.ctc) || Number(e.ctc) < 0)) errs.push("CTC must be a number.");
    (data.employees || []).forEach(function (o) {
      if (o.id === e.id || o.status === "exited") return;
      if (e.email && lc(o.email) === lc(e.email)) errs.push("Duplicate: " + o.name + " (" + o.code + ") already uses this email.");
      if (e.phone && E.normPhone(o.phone) === E.normPhone(e.phone)) errs.push("Duplicate: " + o.name + " (" + o.code + ") already uses this phone.");
      if (e.code && o.code === e.code) errs.push("Employee code " + e.code + " is already taken.");
      if (e.deviceId && String(o.deviceId) === String(e.deviceId)) errs.push("Attendance device ID " + e.deviceId + " already belongs to " + o.name + ".");
    });
    if (e.managerId) {
      if (e.managerId === e.id) errs.push("An employee cannot report to themselves.");
      // walk up the chain to catch loops
      var seen = {}, cur = e.managerId;
      while (cur && !seen[cur]) { seen[cur] = 1; if (cur === e.id) { errs.push("This manager choice creates a reporting loop."); break; } var m = HR.engine.findById(data.employees, cur); cur = m && m.managerId; }
    }
    return errs;
  }

  // Suggest a manager: someone in the same section/department with a role that has reportees.
  function suggestManager(roleId, branchId, data, excludeId) {
    var role = HR.engine.findById(data.roles, roleId); if (!role) return null;
    var sec = HR.engine.findById(data.sections, role.sectionId);
    var active = data.employees.filter(function (e) { return e.status !== "exited" && e.id !== excludeId; });
    function roleOf(e) { return HR.engine.findById(data.roles, e.roleId); }
    function secOf(e) { var r = roleOf(e); return r && HR.engine.findById(data.sections, r.sectionId); }
    var leaders = active.filter(function (e) { var r = roleOf(e); return r && r.bandwidth.maxReports > 0 && r.id !== roleId; });
    var pick = leaders.filter(function (e) { var s = secOf(e); return s && s.id === role.sectionId; })[0] ||
      leaders.filter(function (e) { var s = secOf(e); return s && sec && s.departmentId === sec.departmentId; })[0] ||
      leaders.filter(function (e) { var s = secOf(e), d1 = s && HR.engine.findById(data.departments, s.departmentId), d2 = sec && HR.engine.findById(data.departments, sec.departmentId); return d1 && d2 && d1.functionId === d2.functionId; })[0] ||
      leaders.filter(function (e) { var r = roleOf(e); return r && /chief|head|director|managing/i.test(r.title) && r.bandwidth.maxReports >= 6; })[0];
    return pick || null;
  }

  /* ---------- manpower ---------- */
  function manpower(data) {
    return data.roles.map(function (r) {
      var filled = data.employees.filter(function (e) { return e.roleId === r.id && e.status !== "exited"; }).length;
      var openJobs = (data.jobs || []).filter(function (j) { return j.roleId === r.id && j.status !== "closed"; }).length;
      var pipeline = (data.candidates || []).filter(function (c) { var j = HR.engine.findById(data.jobs, c.jobId); return j && j.roleId === r.id && ["Applied", "Shortlisted", "Interview", "Offer"].indexOf(c.stage) > -1; }).length;
      var gap = Math.max(0, r.bandwidth.positions - filled);
      return { role: r, approved: r.bandwidth.positions, filled: filled, gap: gap, over: Math.max(0, filled - r.bandwidth.positions), openJobs: openJobs, pipeline: pipeline,
        fillPct: r.bandwidth.positions ? Math.round(filled / r.bandwidth.positions * 100) : 100 };
    });
  }

  // Managers with more direct reports than their role allows
  function spanIssues(data) {
    var out = [];
    data.employees.forEach(function (m) {
      if (m.status === "exited") return;
      var r = HR.engine.findById(data.roles, m.roleId); if (!r) return;
      var n = data.employees.filter(function (e) { return e.managerId === m.id && e.status !== "exited"; }).length;
      if (n > (r.bandwidth.maxReports || 0)) out.push({ manager: m, role: r, reports: n, max: r.bandwidth.maxReports });
    });
    return out;
  }

  // Paste "Name, email, phone, role, branch, CTC" lines -> employee drafts (role/branch matched loosely)
  function parsePeopleList(text, data) {
    var rows = [];
    String(text || "").split(/\r?\n/).forEach(function (line) {
      if (!line.trim()) return;
      var p = line.split(/\t|,|;/).map(function (x) { return x.trim(); });
      if (/^name$/i.test(p[0])) return; // header
      var e = { name: "", email: "", phone: "", roleId: "", branchId: "", ctc: "", notes: [] };
      p.forEach(function (v) {
        if (!v) return;
        if (/@/.test(v)) e.email = v;
        else if (/^\+?[\d\s-]{10,14}$/.test(v)) e.phone = HR.engine.normPhone(v);
        else if (/^\d+(\.\d+)?\s*(l|lakh|lpa)?$/i.test(v)) { var n = parseFloat(v); e.ctc = /l/i.test(v) || n < 1000 ? Math.round(n * 100000) : n; }
        else {
          var role = bestMatch(v, data.roles, "title"), br = bestMatch(v, data.branches, "name") || data.branches.filter(function (b) { return lc(b.city) === lc(v); })[0];
          if (!e.roleId && role) e.roleId = role.id;
          else if (!e.branchId && br) e.branchId = br.id;
          else if (!e.name) e.name = v.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
        }
      });
      if (!e.branchId && data.branches[0]) { e.branchId = data.branches[0].id; e.notes.push("branch defaulted"); }
      rows.push(e);
    });
    return rows;
  }
  function bestMatch(v, list, key) {
    var s = lc(v); if (s.length < 3) return null;
    return (list || []).filter(function (x) { return lc(x[key]) === s; })[0] ||
      (list || []).filter(function (x) { return lc(x[key]).indexOf(s) > -1 || s.indexOf(lc(x[key])) > -1; })[0] || null;
  }

  function stateOf(city) { return STATES[city] || ""; }
  function isMetro(city) { return METROS.indexOf(city) > -1; }

  // Full chain names for a role: Function › Department › Section
  function rolePath(role, data) {
    var E = HR.engine, s = role && E.findById(data.sections, role.sectionId), d = s && E.findById(data.departments, s.departmentId), f = d && E.findById(data.functions, d.functionId);
    return { section: s, department: d, fn: f, text: [f && f.name, d && d.name, s && s.name].filter(Boolean).join(" › ") };
  }

  HR.org = { TEMPLATES: TEMPLATES, KRA: KRA, fromTemplate: fromTemplate, nextCode: nextCode, validateEmployee: validateEmployee,
    suggestManager: suggestManager, manpower: manpower, spanIssues: spanIssues, parsePeopleList: parsePeopleList,
    stateOf: stateOf, isMetro: isMetro, rolePath: rolePath, slug: slug };
})(window.HR = window.HR || {});
