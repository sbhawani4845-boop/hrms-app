/* =========================================================
   Letters (templates with {{fields}}), amounts in words, and
   performance scoring (KRA / KPI). Pure functions.
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine;

  function inr(n) { if (n == null || n === "") return "—"; return "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN"); }
  function lakh(n) { if (n == null || n === "") return "—"; return "₹" + (Math.round((Number(n) || 0) / 10000) / 10).toLocaleString("en-IN") + " L"; }

  var ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  var TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  function two(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""); }
  function three(n) { return (n >= 100 ? ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " : "") : "") + (n % 100 ? two(n % 100) : ""); }
  function inWords(n) {
    n = Math.round(Number(n) || 0); if (!n) return "Zero Rupees";
    var parts = [], cr = Math.floor(n / 10000000), l = Math.floor(n / 100000) % 100, th = Math.floor(n / 1000) % 100, rest = n % 1000;
    if (cr) parts.push(three(cr) + " Crore"); if (l) parts.push(two(l) + " Lakh"); if (th) parts.push(two(th) + " Thousand"); if (rest) parts.push(three(rest));
    return "Rupees " + parts.join(" ") + " Only";
  }

  var LETTERS = {
    offer: { name: "Offer letter", body:
"{{company}}\n{{branchAddress}}\n\nDate: {{date}}\n\nDear {{name}},\n\nSub: Offer of employment — {{role}}\n\nWe are pleased to offer you the position of {{role}} in our {{department}} team at {{branch}}. Your annual cost to company (CTC) will be {{ctc}} ({{ctcWords}}), as detailed in the annexure.\n\nWe would like you to join on or before {{doj}}. This offer is valid until {{validTill}}. Please confirm your acceptance by signing and returning a copy of this letter.\n\nAnnexure — monthly salary\nBasic: {{basic}}\nHRA: {{hra}}\nSpecial allowance: {{special}}\nGross: {{gross}}\nEmployer PF: {{erPF}}\n\nWe look forward to welcoming you.\n\nFor {{company}}\n\n{{signatory}}\n{{signatoryRole}}" },
    appointment: { name: "Appointment letter", body:
"{{company}}\n{{branchAddress}}\n\nDate: {{date}}\n\nDear {{name}},\nEmployee code: {{code}}\n\nSub: Letter of appointment\n\nFurther to your acceptance of our offer, we are pleased to appoint you as {{role}} ({{grade}}) in the {{department}} department, reporting to {{manager}}, at our {{branch}} office, with effect from {{doj}}.\n\n1. Compensation: annual CTC of {{ctc}} ({{ctcWords}}).\n2. Probation: six months from the date of joining.\n3. Working hours: {{shift}}, with weekly off as per company policy.\n4. Leave, attendance and conduct are governed by company policies, which you have received.\n5. Notice period: 30 days during probation, 60 days after confirmation.\n\nPlease sign a copy of this letter as acceptance.\n\nFor {{company}}\n\n{{signatory}}\n{{signatoryRole}}" },
    increment: { name: "Increment letter", body:
"{{company}}\n\nDate: {{date}}\n\nDear {{name}} ({{code}}),\n\nIn recognition of your performance, your annual CTC is revised from {{oldCtc}} to {{ctc}} ({{ctcWords}}), effective {{effective}}.\n\nThank you for your contribution.\n\nFor {{company}}\n\n{{signatory}}\n{{signatoryRole}}" },
    experience: { name: "Experience letter", body:
"{{company}}\n\nDate: {{date}}\n\nTO WHOM IT MAY CONCERN\n\nThis is to certify that {{name}} (Employee code {{code}}) worked with {{company}} as {{role}} from {{doj}} to {{lwd}}.\n\nDuring this period we found their conduct and performance satisfactory. We wish them the very best.\n\nFor {{company}}\n\n{{signatory}}\n{{signatoryRole}}" },
    relieving: { name: "Relieving letter", body:
"{{company}}\n\nDate: {{date}}\n\nDear {{name}} ({{code}}),\n\nWith reference to your resignation, you are relieved from your duties as {{role}} at the close of business on {{lwd}}. Your full and final settlement will be processed as per company policy.\n\nWe thank you for your services.\n\nFor {{company}}\n\n{{signatory}}\n{{signatoryRole}}" }
  };

  function fmtDay(k) { if (!k) return ""; var d = new Date(k); return isNaN(d) ? k : d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }); }

  function render(body, vars) {
    var missing = [];
    var text = String(body || "").replace(/\{\{(\w+)\}\}/g, function (m, k) {
      var v = vars[k];
      if (v == null || v === "") { missing.push(k); return "[" + k + "]"; }
      return String(v);
    });
    return { text: text, missing: missing.filter(function (x, i, a) { return a.indexOf(x) === i; }) };
  }

  function baseVars(data) {
    var c = data.company || {}, hrm = data.employees.filter(function (e) { var r = E.findById(data.roles, e.roleId); return r && /hr manager|hr head/i.test(r.title) && e.status === "active"; })[0];
    return { company: c.legalName || c.name, date: fmtDay(HR.att.dkey(new Date())), signatory: hrm ? hrm.name : "Authorised Signatory", signatoryRole: hrm ? "HR Manager" : "" };
  }

  function salaryVars(ctc, city) {
    var s = HR.pay.structure(ctc, city);
    return { ctc: inr(ctc), ctcWords: inWords(ctc), basic: inr(s.basic), hra: inr(s.hra), special: inr(s.special), gross: inr(s.gross), erPF: inr(s.erPF) };
  }

  function varsForEmployee(emp, data, extra) {
    var role = E.findById(data.roles, emp.roleId), br = E.findById(data.branches, emp.branchId) || {}, path = HR.org.rolePath(role, data);
    var mgr = E.findById(data.employees, emp.managerId), sh = E.findById(data.shifts, emp.shiftId) || data.shifts[0];
    return Object.assign(baseVars(data), salaryVars(emp.ctc, br.city), {
      name: emp.name, code: emp.code, role: role ? role.title : "", grade: role ? role.grade : "", department: path.department ? path.department.name : "",
      branch: br.name, branchAddress: br.address || br.city, manager: mgr ? mgr.name + " (" + (E.findById(data.roles, mgr.roleId) || {}).title + ")" : "",
      doj: fmtDay(emp.doj), lwd: fmtDay(emp.lwd), shift: sh ? sh.start + " to " + sh.end : ""
    }, extra || {});
  }

  function varsForCandidate(c, data, extra) {
    var job = E.findById(data.jobs, c.jobId) || {}, role = E.findById(data.roles, job.roleId), br = E.findById(data.branches, job.branchId) || data.branches[0] || {};
    var path = HR.org.rolePath(role, data), ctc = (c.offer && c.offer.ctc) || 0;
    var d = new Date(); d.setDate(d.getDate() + 7);
    return Object.assign(baseVars(data), salaryVars(ctc, br.city), {
      name: c.name, role: role ? role.title : job.title, department: path.department ? path.department.name : "", branch: br.name, branchAddress: br.address || br.city,
      doj: fmtDay(c.offer && c.offer.doj), validTill: fmtDay(HR.att.dkey(d))
    }, extra || {});
  }

  /* ---------- performance ---------- */
  function kpiScore(kpi, actual) {
    if (actual === "" || actual == null || isNaN(actual)) return null;
    var a = Number(actual), t = Number(kpi.target);
    var s;
    if (kpi.dir === "down") s = a <= t ? 100 + Math.min(20, t ? (t - a) / t * 50 : 20) : Math.max(0, 100 - (t ? (a - t) / t * 100 : a * 25));
    else s = t ? a / t * 100 : 100;
    return Math.max(0, Math.min(120, Math.round(s)));
  }
  function scorecard(role, actuals) {
    var total = 0, wsum = 0;
    var kras = (role ? role.kras : []).map(function (k) {
      var ks = k.kpis.map(function (p) { return { kpi: p, actual: (actuals || {})[p.id], score: kpiScore(p, (actuals || {})[p.id]) }; });
      var done = ks.filter(function (x) { return x.score != null; });
      var score = done.length ? Math.round(done.reduce(function (s, x) { return s + x.score; }, 0) / done.length) : null;
      if (score != null) { total += score * k.weight; wsum += k.weight; }
      return { kra: k, kpis: ks, score: score };
    });
    var overall = wsum ? Math.round(total / wsum) : null;
    return { kras: kras, overall: overall, rating: rating(overall) };
  }
  function rating(s) {
    if (s == null) return { stars: 0, label: "Not rated" };
    if (s >= 105) return { stars: 5, label: "Outstanding" };
    if (s >= 95) return { stars: 4, label: "Exceeds expectations" };
    if (s >= 80) return { stars: 3, label: "Meets expectations" };
    if (s >= 60) return { stars: 2, label: "Needs improvement" };
    return { stars: 1, label: "Below expectations" };
  }
  function quarterOf(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + "-Q" + (Math.floor(d.getMonth() / 3) + 1); }

  HR.docs = { inr: inr, lakh: lakh, inWords: inWords, LETTERS: LETTERS, render: render, fmtDay: fmtDay, varsForEmployee: varsForEmployee, varsForCandidate: varsForCandidate,
    kpiScore: kpiScore, scorecard: scorecard, rating: rating, quarterOf: quarterOf };
})(window.HR = window.HR || {});
