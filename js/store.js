/* =========================================================
   HRMS store + service layer.
   - store: persistence (localStorage today; swap for API calls later)
   - service: every action in every module. The UI only calls HR.service.*
   Each action checks first, writes, then logs to the audit trail.
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine;
  var data = null, key = "bs-hrms-try", listeners = [], mode = "try", persist = null;

  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function nowIso() { return new Date().toISOString(); }
  function find(coll, id) { return E.findById(data[coll], id); }

  var store = {
    init: function (m) {
      mode = m; key = m === "demo" ? "bs-hrms-demo" : m === "local" ? "bs-hrms-local" : "bs-hrms-try";
      var raw = null;
      if (m !== "demo") { try { raw = JSON.parse(localStorage.getItem(key)); } catch (e) { raw = null; } }
      // your own company is never thrown away on an update: it is brought up to date instead
      if (m === "local") data = raw && typeof raw === "object" ? migrate(raw) : HR.seed.blank();
      else data = raw && raw.version === HR.seed.VERSION ? raw : HR.seed.build();
      daily();
      store.save(true);
    },
    // Live mode: data comes from the backend and every save is handed to persistFn
    initWith: function (d, persistFn) {
      mode = "live"; data = d; persist = persistFn;
      ["requisitions", "issues", "increments", "claims"].forEach(function (k) { data[k] = data[k] || []; });
      daily();
      store.save(true);
    },
    // backup file checks before loading
    check: function (d) {
      if (!d || typeof d !== "object" || !Array.isArray(d.employees) || !Array.isArray(d.roles) || !("company" in d)) return "That file is not an HRMS backup.";
      return "";
    },
    replace: function (d) { data = migrate(d); daily(); store.save(); },
    reset: function () { data = HR.seed.build(); daily(); store.save(); },
    startFresh: function () { data = HR.seed.blank(); store.save(); },
    get: function () { return data; },
    save: function (silent) {
      if (persist) persist(data);
      else try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) { /* storage full or blocked: keep in memory */ }
      if (!silent) listeners.forEach(function (fn) { fn(); });
    },
    onChange: function (fn) { listeners.push(fn); }
  };

  // add anything a newer version expects, keep everything that is there
  function migrate(d) {
    var b = HR.seed.blank();
    Object.keys(b).forEach(function (k) { if (d[k] == null) d[k] = b[k]; });
    if (!d.users.length) d.users = b.users;
    if (!E.findById(d.users, d.currentUser)) d.currentUser = d.users[0].id;
    d.version = HR.seed.VERSION;
    return d;
  }

  /* ---------- core helpers ---------- */
  function user() { return E.findById(data.users, data.currentUser) || data.users[0]; }
  function log(action, detail) { data.audit.unshift({ id: uid("a"), at: nowIso(), by: user().name, action: action, detail: detail }); }
  function suggest(s) {
    s.id = uid("s"); s.status = "pending"; s.createdAt = nowIso();
    data.suggestions.unshift(s); return s;
  }
  function resolve(s, status) { s.status = status; s.resolvedAt = nowIso(); s.resolvedBy = user().name; }
  function closeSuggestions(match, status) {
    data.suggestions.forEach(function (s) { if (s.status === "pending" && match(s)) resolve(s, status); });
  }
  function cand(id) { return find("candidates", id); }
  function job(id) { return find("jobs", id); }
  function emp(id) { return find("employees", id); }
  function fmt(iso) { return HR.fmtDate ? HR.fmtDate(iso) : iso; }
  function names(ids) { return (ids || []).map(function (id) { var p = emp(id); return p ? p.name : id; }).join(", "); }
  function roleTitle(id) { var r = find("roles", id); return r ? r.title : ""; }

  /* ---------- suggestion builders ---------- */
  function suggestDecision(c) {
    var j = job(c.jobId), r = E.score(c, j), d = E.decide(r.score);
    c.match = { score: r.score, reason: r.reason };
    return suggest({ type: d, module: "hiring", candidateId: c.id, jobId: c.jobId, score: r.score, reason: r.reason });
  }
  function suggestSchedule(c) {
    var j = job(c.jobId); if (!j) return null;
    var slots = E.freeSlots(c.id, j.panel, data, { limit: 4 });
    return suggest({ type: "schedule", module: "hiring", candidateId: c.id, jobId: c.jobId, start: slots[0] || null, panel: j.panel.slice(),
      reason: slots.length ? E.slotReason(slots, j.panel, data) : "No common free slot in the next 14 days. Pick a time manually." });
  }
  function suggestOffer(c) {
    var j = job(c.jobId), role = j && find("roles", j.roleId);
    if (!c.offer) {
      var d = new Date(); d.setDate(d.getDate() + 21);
      var mid = role ? Math.round((role.ctcMin + role.ctcMax) / 2 / 10000) * 10000 : 600000;
      c.offer = { ctc: mid, doj: HR.att.dkey(d) };
    }
    var band = role ? " · role band " + HR.docs.lakh(role.ctcMin) + "–" + HR.docs.lakh(role.ctcMax) : "";
    return suggest({ type: "offer", module: "hiring", candidateId: c.id, jobId: c.jobId,
      reason: "Offer letter drafted: " + HR.docs.lakh(c.offer.ctc) + " CTC, joining " + HR.docs.fmtDay(c.offer.doj) + band });
  }
  function suggestOnboard(c) {
    var j = job(c.jobId); if (!j) return null;
    var br = find("branches", j.branchId) || data.branches[0];
    var mgr = HR.org.suggestManager(j.roleId, br && br.id, data);
    var code = HR.org.nextCode(data.company, data.employees, br, c.offer && c.offer.doj);
    return suggest({ type: "onboard", module: "hiring", candidateId: c.id, jobId: c.jobId,
      payload: { code: code, managerId: mgr ? mgr.id : "", branchId: br ? br.id : "", roleId: j.roleId },
      reason: "Code " + code + " · " + roleTitle(j.roleId) + " · reports to " + (mgr ? mgr.name : "—") + " · appointment letter ready" });
  }
  function refreshManpower() {
    if (!data.company) return;
    HR.org.manpower(data).forEach(function (m) {
      var pend = data.suggestions.filter(function (s) { return s.type === "requisition" && s.status === "pending" && s.roleId === m.role.id; })[0];
      var dismissed = data.suggestions.some(function (s) { return s.type === "requisition" && s.roleId === m.role.id && s.status === "changed" && s.gap === m.gap; });
      var asked = (data.requisitions || []).some(function (q) { return q.roleId === m.role.id && q.status === "pending"; });
      if (pend && asked) resolve(pend, "dismissed");
      if (m.gap > 0 && !m.openJobs && !pend && !dismissed && !asked) {
        suggest({ type: "requisition", module: "manpower", roleId: m.role.id, gap: m.gap,
          reason: m.filled + " of " + m.approved + " approved positions filled · no open job yet. Open a job with skills and interview panel pre-filled?" });
      }
      if (pend && (m.gap === 0 || m.openJobs)) resolve(pend, "dismissed");
    });
  }
  function payrollMonth() {
    var now = new Date(), y = now.getFullYear(), m = now.getMonth();
    var key = function (yy, mm) { return yy + "-" + String(mm + 1).padStart(2, "0"); };
    var prev = new Date(y, m - 1, 1);
    var done = function (k) { return data.payruns.some(function (p) { return p.month === k && p.status === "approved"; }); };
    if (!done(key(prev.getFullYear(), prev.getMonth()))) return { y: prev.getFullYear(), m: prev.getMonth() };
    if (now.getDate() >= 25 && !done(key(y, m))) return { y: y, m: m };
    return null;
  }
  function refreshPayroll() {
    if (!data.company || !data.employees.length) return;
    var pm = payrollMonth(); if (!pm) return;
    var k = pm.y + "-" + String(pm.m + 1).padStart(2, "0");
    if (data.suggestions.some(function (s) { return s.type === "payroll" && s.month === k && s.status === "pending"; })) return;
    var run = HR.pay.computeRun(pm.y, pm.m, data), b = HR.pay.blocking(run), fl = run.lines.filter(function (l) { return l.flags.length; }).length;
    suggest({ type: "payroll", module: "payroll", month: k, year: pm.y, mon: pm.m,
      reason: run.totals.count + " employees · net " + HR.docs.inr(run.totals.net) + " · " + fl + " flagged for review" + (b.length ? " · " + b.length + " blocking issue(s)" : "") });
  }
  function detectMissingPunches() {
    if (!data.employees.length) return;
    var today = HR.att.dkey(new Date());
    data.employees.forEach(function (e) {
      if (e.status !== "active") return;
      var map = HR.att.punchesByDay(data, e.id);
      for (var i = 1; i <= 7; i++) {
        var d = new Date(); d.setDate(d.getDate() - i); var k = HR.att.dkey(d);
        var st = HR.att.dayStatus(e, k, map[k], data, today);
        if (st.code !== "MP") continue;
        if (data.suggestions.some(function (s) { return s.type === "regularize" && s.empId === e.id && s.date === k; })) continue;
        suggest({ type: "regularize", module: "attendance", empId: e.id, date: k, title: "Regularise " + e.name + "'s missing punch",
          reason: "Punched in at " + HR.att.hm(st.inAt) + " on " + HR.docs.fmtDay(k) + " but no punch-out. Mark as present?" });
      }
    });
  }
  function isHRUser() { var r = (user() || {}).role; return r === "HR Manager" || r === "HR Admin"; }
  // background work only HR may save in the live app (in demo/try anyone can)
  function canAutomate() { return mode !== "live" || isHRUser(); }

  // Pending hiring requests reach HR's inbox as suggestions
  function refreshRequests() {
    (data.requisitions || []).forEach(function (q) {
      var open = data.suggestions.filter(function (s) { return s.type === "hirereq" && s.reqId === q.id && s.status === "pending"; })[0];
      if (q.status === "pending" && !open) {
        var p = reqPlan(q.roleId, q.count, q.replacesId, q.id);
        suggest({ type: "hirereq", module: "hiring", reqId: q.id, reason: q.count + " × " + roleTitle(q.roleId) + " · " + (q.raisedByName || "") + " · " + (q.replacesId ? "replacement for " + names([q.replacesId]) : "new position") +
          " · " + (p.beyond ? "⚠ " + p.beyond + " beyond approved plan — approving raises approved positions" : "within approved plan") + (q.justification ? " · “" + q.justification + "”" : "") });
      }
      if (q.status !== "pending" && open) resolve(open, "dismissed");
    });
  }
  // How a request fits the approved plan: free seats = approved − filled − openings already being hired − other pending requests
  function reqPlan(roleId, count, replacesId, exceptId) {
    var role = find("roles", roleId); if (!role) return { free: 0, beyond: count };
    var filled = data.employees.filter(function (e) { return e.roleId === roleId && e.status !== "exited"; }).length;
    var hiring = data.jobs.filter(function (j) { return j.roleId === roleId && j.status !== "closed"; }).reduce(function (s, j) { return s + (Number(j.openings) || 1); }, 0);
    var others = (data.requisitions || []).filter(function (q) { return q.roleId === roleId && q.status === "pending" && q.id !== exceptId && !q.replacesId; }).reduce(function (s, q) { return s + Number(q.count); }, 0);
    var free = role.bandwidth.positions - filled - hiring - others;
    var beyond = replacesId ? 0 : Math.max(0, Number(count) - Math.max(0, free));
    return { approved: role.bandwidth.positions, filled: filled, hiring: hiring, others: others, free: Math.max(0, free), beyond: beyond };
  }
  // One suggestion for all items that are due (joining kit, uniforms every 6 months, …)
  function refreshKit() {
    if (!data.company || !HR.pol) return;
    var due = HR.pol.dueItems(data), open = data.suggestions.filter(function (s) { return s.type === "kit" && s.status === "pending"; })[0];
    if (!due.length) { if (open) resolve(open, "dismissed"); return; }
    var people = {}; due.forEach(function (x) { people[x.empId] = 1; });
    var items = {}; due.forEach(function (x) { items[x.item] = (items[x.item] || 0) + x.qty; });
    var reason = Object.keys(people).length + " people · " + Object.keys(items).map(function (k) { return items[k] + " × " + k; }).join(", ");
    if (open) { open.reason = reason; open.count = due.length; }
    else suggest({ type: "kit", module: "people", count: due.length, reason: reason });
  }
  function applyDueIncrements() {
    var today = HR.att.dkey(new Date());
    (data.increments || []).forEach(function (x) {
      if (x.status !== "scheduled" || x.effective > today) return;
      var e = emp(x.empId); if (!e) return;
      e.ctc = x.newCtc; x.status = "applied";
      log("Increment applied", e.name + " · " + HR.docs.lakh(x.oldCtc) + " → " + HR.docs.lakh(x.newCtc) + " from " + x.effective);
    });
  }
  // Everything the system does by itself when the app opens
  function daily() {
    if (!data.company) return;
    ["requisitions", "issues", "increments", "claims"].forEach(function (k) { data[k] = data[k] || []; });
    if (canAutomate() && HR.pol) {
      var cr = HR.pol.accrue(data);
      if (cr.length) {
        var byType = {}; cr.forEach(function (c) { byType[c.type] = (byType[c.type] || 0) + c.days; });
        var lapsed = cr.reduce(function (s, c) { return s + c.lapsed; }, 0);
        log("Leave credited", Object.keys(byType).map(function (t) { return t + " +" + Math.round(byType[t] * 100) / 100; }).join(" · ") + " across " + Object.keys(cr.reduce(function (o, c) { o[c.empId] = 1; return o; }, {})).length + " people" + (lapsed ? " · " + lapsed + " day(s) lapsed at year end" : ""));
      }
      applyDueIncrements();
    }
    refreshManpower(); refreshPayroll(); detectMissingPunches(); refreshRequests(); refreshKit();
  }
  function after() { refreshManpower(); refreshRequests(); refreshKit(); }

  var service = {
    setUser: function (id) { data.currentUser = id; store.save(); },
    me: function () { return emp(user().empId); },
    user: user,

    /* ===== company & structure ===== */
    setupCompany: function (w) {
      var errs = [];
      if (!String(w.name || "").trim()) errs.push("Company name is required.");
      if (!(w.branches || []).length) errs.push("Add at least one branch.");
      if (errs.length) return { ok: false, errors: errs };
      var t = HR.org.fromTemplate(w.industry);
      var keep = w.roleIds ? t.roles.filter(function (r) { return w.roleIds.indexOf(r.id) > -1; }) : t.roles;
      data.company = { name: w.name.trim(), legalName: w.legalName || w.name.trim(), industry: w.industry, codePrefix: (w.codePrefix || w.name.replace(/[^A-Za-z]/g, "").slice(0, 3)).toUpperCase(),
        codePattern: w.codePattern || "{PREFIX}-{SEQ}", weeklyOff: w.weeklyOff || [0], fyStartMonth: 4, setupDone: true };
      data.functions = t.functions; data.departments = t.departments; data.sections = t.sections; data.roles = keep;
      data.branches = w.branches.map(function (b) { return { id: uid("b"), name: b.name || b.city, code: (b.code || b.city.slice(0, 3)).toUpperCase(), city: b.city, state: HR.org.stateOf(b.city), address: b.city }; });
      log("Company set up", data.company.name + " · " + w.industry + " template · " + data.roles.length + " roles · " + data.branches.length + " branch(es)");
      store.save();
      return { ok: true };
    },
    saveCompany: function (c) {
      if (!String(c.name || "").trim()) return { ok: false, errors: ["Company name is required."] };
      Object.assign(data.company, c); log("Edited company settings", data.company.name); store.save(); return { ok: true };
    },
    saveBranch: function (b) {
      var errs = [];
      if (!String(b.name || "").trim()) errs.push("Branch name is required.");
      if (!String(b.city || "").trim()) errs.push("City is required.");
      if (!String(b.code || "").trim()) errs.push("Short code is required (used in employee codes).");
      data.branches.forEach(function (o) { if (o.id !== b.id && o.code.toUpperCase() === String(b.code).toUpperCase()) errs.push("Code " + o.code + " is already used by " + o.name + "."); });
      if (errs.length) return { ok: false, errors: errs };
      b.code = b.code.toUpperCase(); b.state = b.state || HR.org.stateOf(b.city);
      if (b.id) Object.assign(find("branches", b.id), b); else { b.id = uid("b"); data.branches.push(b); }
      log("Saved branch", b.name + " (" + b.code + ")"); store.save(); return { ok: true };
    },
    // kind: functions | departments | sections
    saveUnit: function (kind, u) {
      var parentKey = { departments: "functionId", sections: "departmentId" }[kind];
      var errs = [];
      if (!String(u.name || "").trim()) errs.push("Name is required.");
      if (parentKey && !u[parentKey]) errs.push("Pick where it belongs.");
      data[kind].forEach(function (o) { if (o.id !== u.id && o.name.toLowerCase() === String(u.name).trim().toLowerCase() && (!parentKey || o[parentKey] === u[parentKey])) errs.push(u.name + " already exists there."); });
      if (errs.length) return { ok: false, errors: errs };
      if (u.id) Object.assign(find(kind, u.id), u); else { u.id = uid(kind[0]); data[kind].push(u); }
      log("Saved " + kind.replace(/s$/, ""), u.name); store.save(); return { ok: true };
    },
    deleteUnit: function (kind, id) {
      var used = kind === "functions" ? data.departments.some(function (d) { return d.functionId === id; }) :
        kind === "departments" ? data.sections.some(function (s) { return s.departmentId === id; }) :
        kind === "sections" ? data.roles.some(function (r) { return r.sectionId === id; }) :
        kind === "roles" ? data.employees.some(function (e) { return e.roleId === id && e.status !== "exited"; }) || data.jobs.some(function (j) { return j.roleId === id && j.status !== "closed"; }) :
        kind === "branches" ? data.employees.some(function (e) { return e.branchId === id && e.status !== "exited"; }) : false;
      if (used) return { ok: false, errors: ["It is still in use. Move what is under it first."] };
      var it = find(kind, id); data[kind] = data[kind].filter(function (x) { return x.id !== id; });
      log("Deleted " + kind.replace(/s$/, ""), it ? (it.name || it.title) : id); store.save(); return { ok: true };
    },
    saveRole: function (r) {
      var errs = [];
      if (!String(r.title || "").trim()) errs.push("Role title is required.");
      if (!r.sectionId) errs.push("Pick the section this role sits in.");
      if (!(r.bandwidth.positions >= 0)) errs.push("Approved positions must be 0 or more.");
      if (r.ctcMin && r.ctcMax && Number(r.ctcMin) > Number(r.ctcMax)) errs.push("CTC band: minimum is above maximum.");
      var w = (r.kras || []).reduce(function (s, k) { return s + Number(k.weight || 0); }, 0);
      if ((r.kras || []).length && w !== 100) errs.push("KRA weights add up to " + w + "%. They must total 100%.");
      r.kit = (r.kit || []).filter(function (k) { return String(k.item || "").trim(); }).map(function (k) { return { id: k.id || uid("kit"), item: k.item.trim(), qty: Math.max(1, Number(k.qty) || 1), every: Number(k.every) || 0, returnable: !!k.returnable }; });
      data.roles.forEach(function (o) { if (o.id !== r.id && o.title.toLowerCase() === String(r.title).trim().toLowerCase()) errs.push("A role called " + o.title + " already exists."); });
      if (errs.length) return { ok: false, errors: errs };
      if (r.id) Object.assign(find("roles", r.id), r); else { r.id = uid("r"); data.roles.push(r); }
      log("Saved role", r.title + " · " + r.bandwidth.positions + " position(s)"); after(); store.save(); return { ok: true, role: r };
    },

    /* ===== people ===== */
    previewCode: function (branchId, doj) { return HR.org.nextCode(data.company, data.employees, find("branches", branchId), doj); },
    saveEmployee: function (e) {
      e.phone = E.normPhone(e.phone); e.pan = String(e.pan || "").toUpperCase(); e.ctc = e.ctc === "" ? 0 : Number(e.ctc);
      if (e.bank) e.bank.ifsc = String(e.bank.ifsc || "").toUpperCase();
      if (!e.id && data.company && data.company.peopleLocked && !e.fromCandidate)
        return { ok: false, locked: true, errors: ["New people join through Hiring now: raise a hiring request, and they become employees when their offer is accepted. (HR can allow direct adding again in Organization › Settings.)"] };
      var errs = HR.org.validateEmployee(e, data);
      if (errs.length) return { ok: false, errors: errs };
      if (e.id) {
        var cur = emp(e.id), oldCtc = cur.ctc; Object.assign(cur, e);
        log("Edited employee", cur.code + " " + cur.name + (oldCtc !== cur.ctc && oldCtc != null ? " · CTC " + HR.docs.lakh(oldCtc) + " → " + HR.docs.lakh(cur.ctc) : "")); store.save(); return { ok: true, employee: cur };
      }
      e.id = uid("e"); e.code = e.code || HR.org.nextCode(data.company, data.employees, find("branches", e.branchId), e.doj);
      e.status = e.status || "active"; e.shiftId = e.shiftId || (data.shifts[0] && data.shifts[0].id); e.leave = e.leave || (HR.pol ? HR.pol.openingLeave(data.company, e.doj) : { CL: 0, SL: 0, EL: 0 });
      e.deviceId = e.deviceId || String(data.employees.reduce(function (m, o) { var n = parseInt(o.deviceId, 10); return isNaN(n) ? m : Math.max(m, n); }, 100) + 1);
      data.employees.push(e);
      log("Created employee", e.code + " " + e.name + " · " + roleTitle(e.roleId));
      after(); store.save();
      return { ok: true, employee: e };
    },
    bulkAdd: function (list) {
      var added = [], failed = [];
      list.forEach(function (row) {
        var e = Object.assign({ doj: HR.att.dkey(new Date()) }, row);
        if (!e.managerId) { var m = HR.org.suggestManager(e.roleId, e.branchId, data); e.managerId = m ? m.id : ""; }
        delete e.notes;
        var r = service.saveEmployee(e);
        if (r.ok) added.push(r.employee); else failed.push({ row: row, errors: r.errors });
      });
      return { added: added, failed: failed };
    },
    exitEmployee: function (id, lwd, reason) {
      var e = emp(id); if (!lwd) return { ok: false, errors: ["Pick the last working day."] };
      var reports = data.employees.filter(function (x) { return x.managerId === id && x.status !== "exited"; });
      if (reports.length) return { ok: false, errors: [e.name + " still has " + reports.length + " direct report(s). Assign them a new manager first."] };
      e.status = "exited"; e.lwd = lwd; e.exitReason = reason || "";
      var back = HR.pol ? HR.pol.toReturn(data, id) : [];
      log("Employee exit", e.code + " " + e.name + " · last day " + lwd + (back.length ? " · to collect: " + back.map(function (x) { return x.item; }).join(", ") : ""));
      after(); store.save(); return { ok: true, toReturn: back };
    },
    lockPeople: function (locked) {
      data.company.peopleLocked = !!locked;
      log(locked ? "Direct adding closed" : "Direct adding opened", locked ? "New people now join only through approved hiring requests" : "HR can add employees directly (for loading existing staff)");
      store.save(); return { ok: true };
    },

    /* ===== hiring requests ===== */
    reqPlan: function (roleId, count, replacesId) { return reqPlan(roleId, Number(count) || 0, replacesId); },
    raiseRequisition: function (q) {
      var errs = [], me = service.me();
      if (!q.roleId) errs.push("Pick the role you need.");
      if (!(Number(q.count) >= 1)) errs.push("How many people? At least 1.");
      if (!q.branchId) errs.push("Pick the branch.");
      if (q.reason === "replacement" && !q.replacesId) errs.push("Pick who is being replaced.");
      if (!String(q.justification || "").trim()) errs.push("Add a line on why this hire is needed.");
      if (!me && mode === "live") errs.push("Your account isn't linked to an employee record yet; ask HR to link it.");
      if (errs.length) return { ok: false, errors: errs };
      var p = reqPlan(q.roleId, Number(q.count), q.replacesId);
      var r = { id: uid("rq"), roleId: q.roleId, branchId: q.branchId, count: Number(q.count), reason: q.reason || "new", replacesId: q.replacesId || "", justification: q.justification.trim(),
        neededBy: q.neededBy || "", empId: me ? me.id : "", raisedByName: me ? me.name : user().name, status: "pending", createdAt: nowIso(), beyondAtRaise: p.beyond };
      data.requisitions.push(r);
      log("Hiring request raised", r.count + " × " + roleTitle(r.roleId) + " · by " + r.raisedByName + (p.beyond ? " · " + p.beyond + " beyond plan" : " · within plan"));
      refreshRequests(); store.save(); return { ok: true, requisition: r, plan: p };
    },
    decideRequisition: function (id, approve, note) {
      var q = find("requisitions", id); if (!q || q.status !== "pending") return { ok: false, errors: ["This request was already decided."] };
      if (!approve) {
        if (!String(note || "").trim()) return { ok: false, errors: ["Add a reason; the person who asked will see it."] };
        q.status = "rejected"; q.note = note.trim(); q.decidedBy = user().name; q.decidedAt = nowIso();
        log("Hiring request rejected", q.count + " × " + roleTitle(q.roleId) + " · " + q.note); refreshRequests(); store.save(); return { ok: true };
      }
      var p = reqPlan(q.roleId, q.count, q.replacesId, q.id), role = find("roles", q.roleId), br = find("branches", q.branchId) || data.branches[0];
      if (!role) return { ok: false, errors: ["That role no longer exists."] };
      if (p.beyond) role.bandwidth.positions += p.beyond;
      // add to an open job for the same role and city, or open a new one
      var j = data.jobs.filter(function (x) { return x.roleId === q.roleId && x.status !== "closed" && String(x.location).toLowerCase() === String(br ? br.city : "").toLowerCase(); })[0];
      if (j) { j.openings = (Number(j.openings) || 1) + q.count; log("Job openings added", j.title + " · " + j.location + " · now " + j.openings); }
      else {
        var nj = service.jobFromRole(q.roleId); nj.branchId = br ? br.id : nj.branchId; nj.location = br ? br.city : nj.location; nj.openings = q.count; nj.requisitionId = q.id;
        var requester = emp(q.empId); if (requester && nj.panel.indexOf(requester.id) === -1 && requester.availability) nj.panel.unshift(requester.id);
        if (!nj.panel.length) { var hr = data.employees.filter(function (e) { return e.status === "active" && /hr|recruit/i.test(roleTitle(e.roleId)); })[0] || requester; if (hr) nj.panel.push(hr.id); }
        var r = service.saveJob(nj); if (!r.ok) { if (p.beyond) role.bandwidth.positions -= p.beyond; return { ok: false, errors: r.errors, openJob: nj }; }
        j = r.job;
      }
      if (p.beyond) log("Approved positions raised", role.title + " → " + role.bandwidth.positions + " (hiring request)");
      q.status = "approved"; q.jobId = j.id; q.note = note || ""; q.decidedBy = user().name; q.decidedAt = nowIso();
      log("Hiring request approved", q.count + " × " + role.title + " · job " + j.title + " (" + j.location + ")" + (p.beyond ? " · plan raised by " + p.beyond : ""));
      after(); store.save(); return { ok: true, job: j };
    },

    /* ===== items issued ===== */
    issueItems: function (list, on) {
      var day = on || HR.att.dkey(new Date()), n = 0;
      (list || []).forEach(function (x) {
        if (!x.empId || !x.item) return;
        data.issues.push({ id: uid("is"), empId: x.empId, item: x.item, qty: Number(x.qty) || 1, returnable: !!x.returnable, issuedOn: day, by: user().name }); n++;
      });
      if (!n) return { ok: false, errors: ["Nothing to issue."] };
      log("Items issued", n + " item line(s) · " + Object.keys(list.reduce(function (o, x) { o[x.empId] = 1; return o; }, {})).length + " people");
      closeSuggestions(function (s) { return s.type === "kit"; }, "approved"); refreshKit(); store.save(); return { ok: true, count: n };
    },
    returnItem: function (issueId) {
      var x = find("issues", issueId); if (!x) return { ok: false };
      x.returnedOn = HR.att.dkey(new Date()); log("Item returned", (emp(x.empId) || {}).name + " · " + x.item); store.save(); return { ok: true };
    },

    /* ===== leave rules ===== */
    saveLeaveRules: function (rules, updatePolicy) {
      var errs = [];
      Object.keys(rules).forEach(function (t) {
        var r = rules[t];
        if (!(r.perYear >= 0 && r.perYear <= 60)) errs.push(HR.att.LEAVE_TYPES[t] + ": days per year must be between 0 and 60.");
        if (!(r.carry >= 0)) errs.push(HR.att.LEAVE_TYPES[t] + ": carry forward can't be negative.");
        if (!HR.pol.CREDIT[r.credit]) errs.push(HR.att.LEAVE_TYPES[t] + ": pick when it is credited.");
      });
      if (errs.length) return { ok: false, errors: errs };
      var old = HR.pol.leaveRules(data.company);
      data.company.leaveRules = rules;
      // a change in credit frequency restarts the schedule from the current period
      data.employees.forEach(function (e) { if (e.leave && e.leave._cr) Object.keys(rules).forEach(function (t) { if (old[t].credit !== rules[t].credit) e.leave._cr[t] = HR.pol.periodOf(new Date(), rules[t].credit); }); });
      var msg = Object.keys(rules).map(function (t) { return t + " " + rules[t].perYear + "/yr " + rules[t].credit + (rules[t].carry ? ", carry " + rules[t].carry : ""); }).join(" · ");
      if (updatePolicy) {
        var p = data.policies.filter(function (x) { return /leave/i.test(x.title); })[0], text = HR.pol.leavePolicyText(data.company);
        if (p && p.body !== text) { p.body = text; p.version++; p.acks = []; p.updatedAt = nowIso(); msg += " · Leave policy updated to v" + p.version; }
        else if (!p) data.policies.push({ id: uid("pol"), title: "Leave policy", body: text, version: 1, acks: [], updatedAt: nowIso() });
      }
      log("Edited leave rules", msg); store.save(); return { ok: true };
    },
    adjustLeave: function (empId, type, days, note) {
      var e = emp(empId); if (!e) return { ok: false };
      if (!String(note || "").trim()) return { ok: false, errors: ["Add a reason for the adjustment."] };
      e.leave[type] = Math.round(((e.leave[type] || 0) + Number(days)) * 100) / 100;
      log("Leave adjusted", e.name + " · " + type + " " + (days > 0 ? "+" : "") + days + " · " + note); store.save(); return { ok: true };
    },

    /* ===== increments ===== */
    // lines: [{empId, newCtc, pct, stars}] · one letter each · applied now or on the effective date
    applyIncrements: function (lines, effective, cycle) {
      var errs = [], today = HR.att.dkey(new Date());
      if (!effective) errs.push("Pick the effective date.");
      lines = (lines || []).filter(function (l) { return Number(l.newCtc) > 0 && Number(l.newCtc) !== Number((emp(l.empId) || {}).ctc); });
      if (!lines.length) errs.push("No changes to apply.");
      lines.forEach(function (l) { if (Number(l.newCtc) < Number(emp(l.empId).ctc)) errs.push(emp(l.empId).name + ": new CTC is lower than current. Use Edit employee for a salary cut."); });
      if (errs.length) return { ok: false, errors: errs };
      var total = 0;
      lines.forEach(function (l) {
        var e = emp(l.empId), old = e.ctc, nc = Math.round(Number(l.newCtc)), applied = effective <= today;
        var rec = { id: uid("inc"), empId: e.id, cycle: cycle || "Increment", oldCtc: old, newCtc: nc, pct: Math.round((nc - old) / old * 1000) / 10, stars: l.stars || null, effective: effective, status: applied ? "applied" : "scheduled", by: user().name, at: nowIso() };
        data.increments.push(rec); total += nc - old;
        var v = HR.docs.varsForEmployee(e, data, { oldCtc: HR.docs.inr(old), ctc: HR.docs.inr(nc), ctcWords: HR.docs.inWords(nc), effective: HR.docs.fmtDay(effective) });
        var txt = l.text || HR.docs.render(data.templates.increment.body, v).text;
        data.letters.unshift({ id: uid("lt"), type: "increment", empId: e.id, title: "Increment letter — " + e.name, text: txt, status: "issued", createdAt: nowIso(), by: user().name });
        if (applied) e.ctc = nc;
      });
      log("Increments approved", (cycle || "Increment") + " · " + lines.length + " people · +" + HR.docs.lakh(total) + " a year · effective " + effective + " · letters issued");
      store.save(); return { ok: true, count: lines.length, total: total };
    },
    saveIncrementRules: function (r) {
      data.company.increment = r; log("Edited increment rules", [5, 4, 3, 2, 1].map(function (s) { return s + "★ " + r.matrix[s] + "%"; }).join(" · ") + " · min " + r.minMonths + " months"); store.save(); return { ok: true };
    },

    /* ===== hiring ===== */
    saveJob: function (j) {
      j.skills = (j.skills || []).map(function (s) { return s.trim(); }).filter(Boolean);
      j.minExp = j.minExp === "" ? "" : Number(j.minExp);
      var errs = E.validateJob(j, data.jobs);
      if (errs.length) return { ok: false, errors: errs };
      if (j.id) {
        var cur = job(j.id); Object.assign(cur, j);
        data.candidates.forEach(function (c) { if (c.jobId === j.id) { var r = E.score(c, cur); c.match = { score: r.score, reason: r.reason }; } });
        log("Edited job", cur.title + " · " + cur.location);
      } else { j.id = uid("j"); j.status = "open"; j.createdAt = nowIso(); data.jobs.push(j); log("Created job", j.title + " · " + j.location); }
      after(); store.save();
      return { ok: true, job: j };
    },
    jobFromRole: function (roleId) {
      var role = find("roles", roleId); if (!role) return null;
      var mgr = HR.org.suggestManager(roleId, null, data);
      var hr = data.employees.filter(function (e) { return e.availability && /hr/i.test(roleTitle(e.roleId)); })[0];
      var br = mgr ? find("branches", mgr.branchId) : data.branches[0];
      var panel = [mgr, hr].filter(Boolean).map(function (x) { return x.id; });
      return { title: role.title, roleId: roleId, branchId: br ? br.id : "", location: br ? br.city : "", skills: E.suggestSkillsForRole(role.title),
        minExp: role.grade && /M|E/.test(role.grade) ? 5 : 2, panel: panel };
    },
    saveCandidate: function (c, auto) {
      c.phone = E.normPhone(c.phone); c.exp = c.exp === "" || c.exp == null ? 0 : Number(c.exp);
      var errs = E.validateCandidate(c, data.candidates);
      if (errs.length) return { ok: false, errors: errs };
      if (c.id) { var cur = cand(c.id); Object.assign(cur, c); var r = E.score(cur, job(cur.jobId)); cur.match = { score: r.score, reason: r.reason }; log("Edited candidate", cur.name); store.save(); return { ok: true, candidate: cur }; }
      c.id = uid("c"); c.stage = "Applied"; c.createdAt = nowIso(); data.candidates.push(c);
      var autoList = Object.keys(auto || {}).filter(function (k) { return auto[k]; });
      log("Added candidate", c.name + " for " + job(c.jobId).title + (autoList.length ? " · auto-filled: " + autoList.join(", ") : ""));
      var s = suggestDecision(c); store.save();
      return { ok: true, candidate: c, suggestion: s };
    },
    moveStage: function (id, stage, note) {
      var c = cand(id); if (!c || c.stage === stage) return { ok: true };
      var from = c.stage;
      if (stage === "Interview" && !service.nextInterview(id)) return { ok: false, needSchedule: true };
      c.stage = stage;
      closeSuggestions(function (s) { return s.candidateId === id; }, "dismissed");
      if (stage === "Rejected" || stage === "Applied") data.interviews.forEach(function (iv) { if (iv.candidateId === id && iv.status === "scheduled" && new Date(iv.start) > new Date()) iv.status = "cancelled"; });
      log("Moved stage", c.name + ": " + from + " → " + stage + (note ? " · " + note : ""));
      if (stage === "Shortlisted") suggestSchedule(c);
      if (stage === "Offer") suggestOffer(c);
      if (stage === "Hired") suggestOnboard(c);
      store.save(); return { ok: true };
    },
    nextInterview: function (candidateId) {
      return data.interviews.filter(function (iv) { return iv.candidateId === candidateId && iv.status === "scheduled"; }).sort(function (a, b) { return new Date(a.start) - new Date(b.start); })[0] || null;
    },
    schedule: function (candidateId, start, panel, opts) {
      opts = opts || {};
      var c = cand(candidateId), existing = opts.rescheduleId ? find("interviews", opts.rescheduleId) : null;
      var iv = { id: existing ? existing.id : uid("i"), candidateId: candidateId, jobId: c.jobId, panel: panel, start: start, status: "scheduled" };
      var errs = E.validateInterview(iv, data);
      if (errs.length) return { ok: false, errors: errs };
      if (existing) { var old = existing.start; existing.start = start; existing.panel = panel; log("Rescheduled interview", c.name + ": " + fmt(old) + " → " + fmt(start)); }
      else { iv.createdAt = nowIso(); data.interviews.push(iv); log(opts.via || "Scheduled interview", c.name + " · " + fmt(start) + " · panel: " + names(panel)); }
      if (c.stage !== "Interview") c.stage = "Interview";
      closeSuggestions(function (s) { return s.candidateId === candidateId; }, opts.changed ? "changed" : "approved");
      store.save(); return { ok: true, interview: existing || iv };
    },
    cancelInterview: function (id) {
      var iv = find("interviews", id); if (!iv) return;
      iv.status = "cancelled"; var c = cand(iv.candidateId);
      log("Cancelled interview", c.name + " · " + fmt(iv.start));
      if (c.stage === "Interview" && !service.nextInterview(c.id)) { c.stage = "Shortlisted"; suggestSchedule(c); }
      store.save();
    },
    offerLetter: function (c) { return HR.docs.render(data.templates.offer.body, HR.docs.varsForCandidate(c, data)); },
    issueOffer: function (candidateId, offer, text) {
      var c = cand(candidateId), errs = [];
      if (!(Number(offer.ctc) > 0)) errs.push("Enter the offered CTC.");
      if (!offer.doj) errs.push("Pick the joining date.");
      else if (offer.doj < HR.att.dkey(new Date())) errs.push("Joining date is in the past.");
      if (errs.length) return { ok: false, errors: errs };
      c.offer = { ctc: Number(offer.ctc), doj: offer.doj };
      var letter = { id: uid("lt"), type: "offer", candidateId: c.id, title: "Offer letter — " + c.name, text: text || service.offerLetter(c).text, status: "issued", createdAt: nowIso(), by: user().name };
      data.letters.unshift(letter); c.offer.letterId = letter.id;
      closeSuggestions(function (s) { return s.type === "offer" && s.candidateId === c.id; }, offer.changed ? "changed" : "approved");
      log("Issued offer letter", c.name + " · " + HR.docs.lakh(c.offer.ctc) + " · joining " + c.offer.doj);
      store.save(); return { ok: true, letter: letter };
    },
    acceptOffer: function (candidateId) {
      var c = cand(candidateId); if (!c.offer || !c.offer.letterId) return { ok: false, errors: ["Issue the offer letter first."] };
      c.stage = "Hired"; log("Offer accepted", c.name); suggestOnboard(c); store.save(); return { ok: true };
    },
    onboard: function (candidateId, payload) {
      var c = cand(candidateId), j = job(c.jobId);
      var r = service.saveEmployee({ name: c.name, email: c.email, phone: c.phone, roleId: payload.roleId || j.roleId, branchId: payload.branchId, managerId: payload.managerId,
        doj: (c.offer && c.offer.doj) || HR.att.dkey(new Date()), ctc: (c.offer && c.offer.ctc) || 0, code: payload.code, status: "active", fromCandidate: c.id, bank: { acc: "", ifsc: "" } });
      if (!r.ok) return r;
      var e = r.employee;
      var ap = HR.docs.render(data.templates.appointment.body, HR.docs.varsForEmployee(e, data));
      data.letters.unshift({ id: uid("lt"), type: "appointment", empId: e.id, title: "Appointment letter — " + e.name, text: ap.text, status: "issued", createdAt: nowIso(), by: user().name });
      c.employeeId = e.id;
      closeSuggestions(function (s) { return s.type === "onboard" && s.candidateId === c.id; }, "approved");
      log("Onboarded", c.name + " → " + e.code + " · appointment letter issued");
      store.save(); return { ok: true, employee: e };
    },

    /* ===== attendance & leave ===== */
    importPunches: function (list, source) {
      var fresh = HR.att.newPunches(list, data);
      fresh.forEach(function (p) { p.src = source || "import"; data.punches.push(p); });
      data.devices.forEach(function (d) { if (!source || source === d.sn) d.lastSync = nowIso(); });
      log("Imported punches", fresh.length + " new punch(es) from " + (source || "file"));
      detectMissingPunches(); store.save(); return { ok: true, added: fresh.length, skipped: list.length - fresh.length };
    },
    syncDevice: function (deviceId) {
      // Demo of a live machine sync: pulls today's missing entries for that branch
      var dv = find("devices", deviceId), now = new Date(), k = HR.att.dkey(now), list = [];
      if (HR.att.isOff(k, data.company, data.holidays)) { dv.lastSync = nowIso(); store.save(); return { ok: true, added: 0 }; }
      data.employees.forEach(function (e) {
        if (e.branchId !== dv.branchId || e.status !== "active") return;
        var has = data.punches.some(function (p) { return p.empId === e.id && HR.att.dkey(p.at) === k; });
        if (!has && now.getHours() >= 10) { var t = new Date(now); t.setHours(9, 20 + (e.code.charCodeAt(e.code.length - 1) % 25), 0, 0); list.push({ empId: e.id, at: t.toISOString() }); }
      });
      var r = service.importPunches(list, dv.sn); return r;
    },
    webPunch: function (empId) {
      var e = emp(empId), now = new Date();
      var today = data.punches.filter(function (p) { return p.empId === empId && HR.att.dkey(p.at) === HR.att.dkey(now); });
      if (today.length && now - new Date(today[today.length - 1].at) < 60000) return { ok: false, errors: ["You just punched. Try again in a minute."] };
      data.punches.push({ empId: empId, at: now.toISOString(), src: "mobile" });
      var kind = today.length % 2 === 0 ? "in" : "out";
      log("Punch " + kind + " (app)", e.name + " · " + HR.att.hm(now)); store.save(); return { ok: true, kind: kind };
    },
    regularize: function (empId, date, outTime) {
      var e = emp(empId), t = HR.att.parseKey(date), p = String(outTime || "18:30").split(":");
      t.setHours(+p[0], +p[1], 0, 0);
      data.punches.push({ empId: empId, at: t.toISOString(), src: "regularised" });
      closeSuggestions(function (s) { return s.type === "regularize" && s.empId === empId && s.date === date; }, outTime && outTime !== "18:30" ? "changed" : "approved");
      log("Regularised attendance", e.name + " · " + date + " · out " + (outTime || "18:30")); store.save(); return { ok: true };
    },
    applyLeave: function (l) {
      l.days = HR.att.leaveDays(l.from, l.to, data.company, data.holidays, l.half);
      var errs = HR.att.validateLeave(l, data);
      if (errs.length) return { ok: false, errors: errs };
      l.id = uid("lv"); l.status = "pending"; l.createdAt = nowIso(); data.leaves.push(l);
      var e = emp(l.empId), bal = l.type === "LWP" ? "" : " · balance " + ((e.leave || {})[l.type] || 0) + " " + l.type;
      var rule = HR.pol && HR.pol.leaveRules(data.company)[l.type], ahead = Math.round((HR.att.parseKey(l.from) - HR.att.parseKey(HR.att.dkey(new Date()))) / 86400000);
      if (rule && rule.notice && ahead < rule.notice) bal += " · ⚠ applied " + Math.max(0, ahead) + " day(s) ahead; rules ask " + rule.notice;
      var clash = data.leaves.filter(function (o) { var oe = emp(o.empId); return o.id !== l.id && o.status === "approved" && oe && oe.managerId === e.managerId && o.from <= l.to && o.to >= l.from; });
      suggest({ type: "leave", module: "attendance", leaveId: l.id, empId: l.empId, title: "Approve " + e.name + "'s " + HR.att.LEAVE_TYPES[l.type].toLowerCase(),
        reason: l.days + " day(s) · " + HR.docs.fmtDay(l.from) + (l.to !== l.from ? " to " + HR.docs.fmtDay(l.to) : "") + bal + (clash.length ? " · ⚠ " + clash.length + " teammate(s) also off" : " · no clash with team leave") });
      log("Leave applied", e.name + " · " + l.type + " · " + l.days + " day(s)"); store.save(); return { ok: true, leave: l };
    },
    decideLeave: function (id, approve, note) {
      var l = find("leaves", id), e = emp(l.empId);
      if (approve && l.type !== "LWP") {
        var errs = HR.att.validateLeave(Object.assign({}, l, { status: "x" }), Object.assign({}, data, { leaves: data.leaves.filter(function (o) { return o.id !== id; }) }));
        if (errs.length) return { ok: false, errors: errs };
        e.leave[l.type] = (e.leave[l.type] || 0) - l.days;
      }
      l.status = approve ? "approved" : "rejected"; l.decidedBy = user().name; l.note = note || "";
      closeSuggestions(function (s) { return s.type === "leave" && s.leaveId === id; }, approve ? "approved" : "changed");
      log(approve ? "Approved leave" : "Rejected leave", e.name + " · " + l.type + " · " + l.days + " day(s)" + (note ? " · " + note : "")); store.save(); return { ok: true };
    },
    /* ===== expense claims ===== */
    raiseClaim: function (c) {
      data.claims = data.claims || [];
      c.amount = Math.round(Number(c.amount) * 100) / 100;
      var errs = HR.claims.validate(c, data);
      if (errs.length) return { ok: false, errors: errs };
      var e = emp(c.empId), T = HR.claims.rules(data.company)[c.type];
      c.id = uid("cl"); c.status = "pending"; c.createdAt = nowIso(); c.approverId = HR.claims.approverId(e, data);
      data.claims.push(c);
      var ck = HR.claims.checks(c, data).filter(function (x) { return x.level !== "ok"; }).map(function (x) { return "⚠ " + x.text; });
      var ap = c.approverId ? emp(c.approverId) : null;
      suggest({ type: "claim", module: "claims", claimId: c.id, empId: c.empId,
        reason: HR.docs.inr(c.amount) + " · " + T.label + " · " + HR.docs.fmtDay(c.date) + " · “" + c.note + "”" + (ap ? " · approver " + ap.name : "") + (ck.length ? " · " + ck.join(" · ") : " · within limit") });
      log("Claim raised", e.name + " · " + T.label + " · " + HR.docs.inr(c.amount)); store.save(); return { ok: true, claim: c };
    },
    saveClaimRules: function (rules) {
      data.company.claimRules = rules;
      log("Claim limits changed", Object.keys(rules).map(function (k) { return k + " " + HR.docs.inr(rules[k].limit) + "/" + rules[k].per; }).join(", ")); store.save(); return { ok: true };
    },
    decideClaim: function (id, approve, note, amount) {
      var c = find("claims", id); if (!c || c.status !== "pending") return { ok: false, errors: ["This claim is no longer waiting for a decision."] };
      var e = emp(c.empId);
      if (!approve && !String(note || "").trim()) return { ok: false, errors: ["Add a reason so " + e.name.split(" ")[0] + " knows why."] };
      var amt = amount == null ? c.amount : Math.round(Number(amount) * 100) / 100;
      if (approve && !(amt > 0)) return { ok: false, errors: ["Approved amount must be more than zero (or reject the claim)."] };
      if (approve && amt > c.amount) return { ok: false, errors: ["You can't approve more than was claimed (" + HR.docs.inr(c.amount) + ")."] };
      if (approve && amt < c.amount && !String(note || "").trim()) return { ok: false, errors: ["Add a reason for approving less than claimed."] };
      c.status = approve ? "approved" : "rejected"; c.approvedAmount = approve ? amt : 0; c.decidedBy = user().name; c.decidedAt = nowIso(); c.note2 = note || "";
      closeSuggestions(function (s) { return s.type === "claim" && s.claimId === id; }, approve && amt === c.amount ? "approved" : "changed");
      log(approve ? "Approved claim" : "Rejected claim", e.name + " · " + HR.docs.inr(approve ? amt : c.amount) + (approve && amt < c.amount ? " of " + HR.docs.inr(c.amount) : "") + (note ? " · " + note : ""));
      store.save(); return { ok: true, amount: amt };
    },

    saveHoliday: function (h) {
      if (!h.date || !String(h.name || "").trim()) return { ok: false, errors: ["Date and name are required."] };
      if (data.holidays.some(function (o) { return o.date === h.date; })) return { ok: false, errors: ["There is already a holiday on that date."] };
      data.holidays.push(h); data.holidays.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      log("Added holiday", h.name + " · " + h.date); store.save(); return { ok: true };
    },
    saveShift: function (s) {
      if (!s.start || !s.end) return { ok: false, errors: ["Start and end time are required."] };
      Object.assign(data.shifts[0], s); log("Edited shift", s.start + "–" + s.end + " · grace " + s.graceMin + " min"); store.save(); return { ok: true };
    },
    saveDevice: function (d) {
      var errs = [];
      if (!String(d.name || "").trim()) errs.push("Name is required.");
      if (!String(d.sn || "").trim()) errs.push("Serial number is required.");
      data.devices.forEach(function (o) { if (o.id !== d.id && o.sn === d.sn) errs.push("Serial " + d.sn + " is already registered."); });
      if (errs.length) return { ok: false, errors: errs };
      if (d.id) Object.assign(find("devices", d.id), d); else { d.id = uid("dv"); d.lastSync = null; data.devices.push(d); }
      log("Saved attendance machine", d.name + " · " + d.sn); store.save(); return { ok: true };
    },

    /* ===== payroll ===== */
    computeRun: function (y, m) { return HR.pay.computeRun(y, m, data); },
    approveRun: function (run) {
      var b = HR.pay.blocking(run);
      if (b.length) return { ok: false, errors: b.map(function (l) { return l.name + ": " + l.errors.join(", ") + " — fix it or hold this salary."; }) };
      run.lines.forEach(function (l) { var rb = Number(l.reimb) || 0; l.net = l.gross + (Number(l.adj) || 0) + rb - l.deductions; l.cost = l.gross + (Number(l.adj) || 0) + rb + l.erPF + l.erESI; });
      run.lines.forEach(function (l) { if (!l.hold) (l.claimIds || []).forEach(function (id) { var c = find("claims", id); if (c) { c.status = "paid"; c.paidIn = run.month; } }); });
      data.payruns = data.payruns.filter(function (p) { return p.month !== run.month; });
      data.payruns.push({ id: uid("pr"), month: run.month, status: "approved", lines: run.lines, totals: HR.pay.totals(run.lines), approvedBy: user().name, approvedAt: nowIso() });
      closeSuggestions(function (s) { return s.type === "payroll" && s.month === run.month; }, "approved");
      var t = HR.pay.totals(run.lines), held = run.lines.filter(function (l) { return l.hold; }).length;
      log("Approved payroll", run.month + " · " + t.count + " paid · net " + HR.docs.inr(t.net) + (held ? " · " + held + " on hold" : ""));
      store.save(); return { ok: true, totals: t };
    },

    /* ===== performance ===== */
    saveActuals: function (empId, period, actuals) {
      var r = data.reviews.filter(function (x) { return x.empId === empId && x.period === period; })[0];
      if (!r) { r = { id: uid("rv"), empId: empId, period: period, actuals: {}, status: "draft" }; data.reviews.push(r); }
      if (r.status === "final") return { ok: false, errors: ["This review is final."] };
      Object.assign(r.actuals, actuals); log("Updated KPIs", emp(empId).name + " · " + period); store.save(); return { ok: true };
    },
    finalizeReview: function (empId, period, override, note) {
      var r = data.reviews.filter(function (x) { return x.empId === empId && x.period === period; })[0];
      var e = emp(empId), role = find("roles", e.roleId), sc = HR.docs.scorecard(role, r ? r.actuals : {});
      if (sc.overall == null) return { ok: false, errors: ["Enter at least one KPI actual first."] };
      if (override && override !== sc.rating.stars && !String(note || "").trim()) return { ok: false, errors: ["Add a reason when you change the system rating."] };
      r.status = "final"; r.score = sc.overall; r.stars = override || sc.rating.stars; r.note = note || "";
      log("Finalised review", e.name + " · " + period + " · score " + sc.overall + (override && override !== sc.rating.stars ? " · rating changed " + sc.rating.stars + "★ → " + override + "★" : " · " + r.stars + "★"));
      store.save(); return { ok: true };
    },

    /* ===== documents ===== */
    saveTemplate: function (type, body) { data.templates[type].body = body; log("Edited letter template", data.templates[type].name); store.save(); return { ok: true }; },
    issueLetter: function (l) {
      if (!l.text || !l.type) return { ok: false, errors: ["Nothing to issue."] };
      var r = HR.docs.render(l.text, {});
      if (/\[\w+\]/.test(l.text)) return { ok: false, errors: ["Fill the highlighted [fields] before issuing."] };
      l.id = uid("lt"); l.status = "issued"; l.createdAt = nowIso(); l.by = user().name; data.letters.unshift(l);
      log("Issued letter", l.title); store.save(); return { ok: true, letter: l, r: r };
    },
    savePolicy: function (p) {
      if (!String(p.title || "").trim() || !String(p.body || "").trim()) return { ok: false, errors: ["Title and text are required."] };
      if (p.id) {
        var cur = find("policies", p.id), changed = cur.body !== p.body;
        cur.title = p.title; cur.body = p.body; cur.updatedAt = nowIso();
        if (changed) { cur.version++; cur.acks = []; }
        log("Edited policy", cur.title + (changed ? " · v" + cur.version + " · acknowledgements reset" : ""));
      } else { p.id = uid("pol"); p.version = 1; p.acks = []; p.updatedAt = nowIso(); data.policies.push(p); log("Added policy", p.title); }
      store.save(); return { ok: true };
    },
    ackPolicy: function (policyId, empId) {
      var p = find("policies", policyId); if (p.acks.indexOf(empId) === -1) p.acks.push(empId);
      log("Acknowledged policy", emp(empId).name + " · " + p.title + " v" + p.version); store.save(); return { ok: true };
    },
    remindPolicy: function (policyId) {
      var p = find("policies", policyId), n = data.employees.filter(function (e) { return e.status === "active" && p.acks.indexOf(e.id) === -1; }).length;
      log("Sent policy reminder", p.title + " · " + n + " pending"); store.save(); return { ok: true, count: n };
    },

    /* ===== suggestions ===== */
    pending: function () { return data.suggestions.filter(function (s) { return s.status === "pending"; }); },
    approve: function (sid) {
      var s = find("suggestions", sid); if (!s || s.status !== "pending") return { ok: false };
      var c = s.candidateId && cand(s.candidateId), r;
      switch (s.type) {
        case "schedule":
          if (!s.start) return { ok: false, errors: ["No slot suggested. Pick a time."] };
          r = service.schedule(c.id, s.start, s.panel, { via: "Approved suggestion: interview" });
          return r.ok ? { ok: true, msg: "Interview booked for " + c.name } : r;
        case "shortlist": case "reject":
          resolve(s, "approved");
          c.stage = s.type === "shortlist" ? "Shortlisted" : "Rejected";
          log("Approved suggestion: " + s.type, c.name + " · " + s.score + "% match");
          if (c.stage === "Shortlisted") suggestSchedule(c); else closeSuggestions(function (x) { return x.candidateId === c.id; }, "dismissed");
          store.save();
          return { ok: true, msg: c.name + (c.stage === "Shortlisted" ? " shortlisted · interview slot suggested" : " rejected") };
        case "offer":
          r = service.issueOffer(c.id, c.offer); return r.ok ? { ok: true, msg: "Offer letter issued to " + c.name } : r;
        case "onboard":
          r = service.onboard(c.id, s.payload); return r.ok ? { ok: true, msg: c.name + " is now employee " + r.employee.code } : r;
        case "requisition":
          var j = service.jobFromRole(s.roleId);
          r = service.saveJob(j);
          if (!r.ok) return r;
          resolve(s, "approved"); log("Approved suggestion: requisition", roleTitle(s.roleId) + " · job opened"); store.save();
          return { ok: true, msg: "Job opened: " + j.title };
        case "regularize":
          r = service.regularize(s.empId, s.date); return { ok: true, msg: "Marked present" };
        case "leave":
          r = service.decideLeave(s.leaveId, true); return r.ok ? { ok: true, msg: "Leave approved" } : r;
        case "claim":
          var cl = find("claims", s.claimId);
          if (cl && HR.claims.suggestedAmount(cl, data) < cl.amount) return { ok: false, errors: ["Over the claim limit: check the amount to approve."] };
          r = service.decideClaim(s.claimId, true); return r.ok ? { ok: true, msg: "Claim approved · paid with the next payroll" } : r;
        case "hirereq":
          r = service.decideRequisition(s.reqId, true);
          return r.ok ? { ok: true, msg: "Request approved · job open: " + r.job.title + " (" + r.job.location + ")" } : r;
        case "kit":
          var due = HR.pol.dueItems(data);
          r = service.issueItems(due); return r.ok ? { ok: true, msg: r.count + " item line(s) issued" } : r;
        case "payroll":
          var run = service.computeRun(s.year, s.mon);
          r = service.approveRun(run); return r.ok ? { ok: true, msg: "Payroll approved · net " + HR.docs.inr(r.totals.net) } : Object.assign(r, { goto: "payroll" });
      }
      return { ok: false };
    },
    dismiss: function (sid, note) {
      var s = find("suggestions", sid); resolve(s, "changed");
      log("Dismissed suggestion", s.type + (note ? " · " + note : "")); store.save();
    },
    changeDecision: function (sid, stage, note) {
      var s = find("suggestions", sid), c = cand(s.candidateId);
      resolve(s, "changed"); s.changedTo = stage;
      log("Changed suggestion", c.name + ": suggested " + s.type + " → " + stage + (note ? " · " + note : ""));
      if (stage !== c.stage) { c.stage = stage; if (stage === "Shortlisted") suggestSchedule(c); }
      store.save(); return { ok: true };
    },
    approveAll: function () {
      var done = 0, failed = 0;
      service.pending().slice().forEach(function (s) { var r = service.approve(s.id); r.ok ? done++ : failed++; });
      return { done: done, failed: failed };
    }
  };

  HR.store = store;
  HR.service = service;
  HR._internal = { suggest: suggest, suggestDecision: suggestDecision, suggestSchedule: suggestSchedule, suggestOffer: suggestOffer, suggestOnboard: suggestOnboard,
    refreshManpower: refreshManpower, refreshPayroll: refreshPayroll, refreshRequests: refreshRequests, refreshKit: refreshKit, setData: function (d) { data = d; }, uid: uid, names: names };
})(window.HR = window.HR || {});
