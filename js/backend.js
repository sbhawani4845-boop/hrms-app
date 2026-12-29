/* =========================================================
   Backend adapter (Supabase today; swap this one file for AWS later).
   - Sign-in / sign-up / password reset
   - Loads a company's records into the same in-memory shape the app uses
   - Saves only what changed after every action (debounced)
   - Salary, PAN and bank details are stored in a separate HR-only record
   ========================================================= */
(function (HR) {
  "use strict";
  var cfg = HR.config || {};
  var LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
  var HR_ROLES = ["HR Manager", "HR Admin"];
  var SENSITIVE = ["ctc", "pan", "uan", "bank", "dob", "address", "aadhaar"];
  var LISTS = ["branches", "functions", "departments", "sections", "roles", "shifts", "holidays", "devices", "employees", "punches", "leaves",
    "payruns", "letters", "policies", "reviews", "jobs", "candidates", "interviews", "suggestions", "audit", "requisitions", "issues", "increments"];
  // what non-HR roles are allowed to save (the database enforces the same rules)
  var WRITABLE = {
    Manager: ["audit", "punches", "leaves", "acks", "candidates", "interviews", "reviews", "employees", "requisitions"],
    Recruiter: ["audit", "punches", "leaves", "acks", "jobs", "candidates", "interviews", "requisitions"],
    Employee: ["audit", "punches", "leaves", "acks", "requisitions"]
  };

  var sb = null, companyId = null, me = null, snap = {}, timer = null, busy = false, again = false;
  var status = { state: "saved", error: "" }, statusFns = [];

  function configured() { return !!(cfg.supabaseUrl && cfg.supabaseAnonKey); }
  function isHR() { return !!me && HR_ROLES.indexOf(me.role) > -1; }
  function canWrite(coll) { return isHR() || (me && (WRITABLE[me.role] || []).indexOf(coll) > -1); }
  function setStatus(state, error) { status = { state: state, error: error || "" }; statusFns.forEach(function (f) { f(status); }); }
  function msg(e) { return (e && (e.message || e.error_description || e.msg)) || String(e); }
  function check(res) { if (res.error) throw res.error; return res.data; }

  function loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise(function (ok, fail) {
      var s = document.createElement("script"); s.src = LIB; s.onload = ok;
      s.onerror = function () { fail(new Error("Could not load the sign-in library. Check your internet connection.")); };
      document.head.appendChild(s);
    });
  }
  function client() {
    if (sb) return Promise.resolve(sb);
    return loadLib().then(function () {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      return sb;
    });
  }
  function appUrl() { return location.origin + location.pathname; }

  /* ---------- auth ---------- */
  var auth = {
    session: function () { return client().then(function (c) { return c.auth.getSession(); }).then(function (r) { return check(r).session; }); },
    onChange: function (fn) { client().then(function (c) { c.auth.onAuthStateChange(function (event, session) { fn(event, session); }); }); },
    signIn: function (email, password) { return client().then(function (c) { return c.auth.signInWithPassword({ email: email, password: password }); }).then(check); },
    signUp: function (name, email, password) {
      return client().then(function (c) { return c.auth.signUp({ email: email, password: password, options: { data: { name: name }, emailRedirectTo: appUrl() } }); }).then(check);
    },
    resetPassword: function (email) { return client().then(function (c) { return c.auth.resetPasswordForEmail(email, { redirectTo: appUrl() }); }).then(check); },
    updatePassword: function (password) { return client().then(function (c) { return c.auth.updateUser({ password: password }); }).then(check); },
    signOut: function () {
      return flush().catch(function () {}).then(function () { return client(); }).then(function (c) { return c.auth.signOut(); })
        .then(function () { try { localStorage.removeItem("bs-hrms-company"); } catch (e) {} });
    },
    user: function () { return client().then(function (c) { return c.auth.getUser(); }).then(function (r) { return check(r).user; }); }
  };

  /* ---------- companies ---------- */
  function rpc(name, args) { return client().then(function (c) { return c.rpc(name, args || {}); }).then(check); }
  function companies() { return rpc("my_companies"); }
  function acceptInvites() { return rpc("accept_invites"); }
  function createCompany(name, myName) { return rpc("create_company", { company_name: name, my_name: myName || "" }); }

  /* ---------- records <-> app data ---------- */
  function keyOf(coll, x) {
    if (coll === "holidays") return x.date;
    if (coll === "punches") return x.empId + "|" + x.at;
    return x.id;
  }
  function omit(o, keys) { var r = {}; Object.keys(o).forEach(function (k) { if (keys.indexOf(k) === -1) r[k] = o[k]; }); return r; }
  function pick(o, keys) { var r = {}; keys.forEach(function (k) { if (o[k] !== undefined) r[k] = o[k]; }); return r; }

  // The whole app state as database rows: { "coll|id": row }
  function toRows(d) {
    var out = {};
    function put(coll, id, data, empId, managerId) {
      if (id == null || id === "") return;
      out[coll + "\u0001" + id] = { coll: coll, id: String(id), emp_id: empId == null || empId === "" ? null : String(empId), manager_id: managerId ? String(managerId) : null, data: data };
    }
    if (d.company) put("company", "main", d.company);
    Object.keys(d.templates || {}).forEach(function (k) { put("templates", k, d.templates[k]); });
    LISTS.forEach(function (coll) {
      (d[coll] || []).forEach(function (x) {
        var id = keyOf(coll, x);
        if (coll === "employees") {
          put("employees", id, omit(x, SENSITIVE), x.id, x.managerId);
          var priv = pick(x, SENSITIVE);
          if (Object.keys(priv).length) put("employee_private", id, priv, x.id);
        } else if (coll === "policies") {
          put("policies", id, omit(x, ["acks"]));
          (x.acks || []).forEach(function (empId) { put("acks", x.id + ":" + empId, { policyId: x.id, empId: empId }, empId); });
        } else if (coll === "payruns") {
          put("payruns", id, x);
          if (x.status === "approved") (x.lines || []).forEach(function (l) {
            if (!l.hold) put("payslips", x.month + ":" + l.empId, { month: x.month, approvedAt: x.approvedAt, approvedBy: x.approvedBy, line: l }, l.empId);
          });
        } else put(coll, id, x, x.empId);
      });
    });
    return out;
  }

  // Rows from the database back into the app's shape
  function fromRows(rows, members) {
    var d = HR.seed.blank();
    var list = (members || []).filter(function (m) { return m.user_id !== me.user_id; }).concat([me]);
    d.users = list.map(function (m) { return { id: m.user_id, name: m.name || m.email, email: m.email, role: m.role, empId: m.employee_id || "" }; });
    d.currentUser = me.user_id;
    if (!rows.length) return d; // brand-new company: start from the default policies, shift and letter templates
    LISTS.forEach(function (k) { d[k] = []; });
    d.company = null; var tpl = {}, priv = {}, acks = {}, slips = [];
    rows.forEach(function (r) {
      if (r.coll === "company") d.company = r.data;
      else if (r.coll === "templates") tpl[r.id] = r.data;
      else if (r.coll === "employee_private") priv[r.id] = r.data;
      else if (r.coll === "acks") (acks[r.data.policyId] = acks[r.data.policyId] || []).push(r.data.empId);
      else if (r.coll === "payslips") slips.push(r.data);
      else if (d[r.coll]) d[r.coll].push(r.data);
    });
    d.templates = Object.keys(tpl).length ? Object.assign(JSON.parse(JSON.stringify(HR.docs.LETTERS)), tpl) : d.templates;
    d.employees.forEach(function (e) { if (priv[e.id]) Object.assign(e, priv[e.id]); if (!e.leave) e.leave = {}; });
    d.policies.forEach(function (p) { p.acks = acks[p.id] || []; });
    // staff can't read payroll runs; rebuild their own approved months from payslips
    if (!isHR()) {
      var byMonth = {};
      slips.forEach(function (s) { (byMonth[s.month] = byMonth[s.month] || { id: "ps" + s.month, month: s.month, status: "approved", approvedAt: s.approvedAt, approvedBy: s.approvedBy, lines: [], totals: {} }).lines.push(s.line); });
      d.payruns = Object.keys(byMonth).map(function (m) { return byMonth[m]; });
    }
    d.punches.sort(function (a, b) { return a.at < b.at ? -1 : 1; });
    d.audit.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return d;
  }

  function fetchAll(build) {
    var all = [], size = 1000;
    function page(from) {
      return client().then(function (c) { return build(c).range(from, from + size - 1); }).then(check).then(function (rows) {
        all = all.concat(rows); return rows.length === size ? page(from + size) : all;
      });
    }
    return page(0);
  }

  // Open a company: who am I there, and load its data
  function open(cid) {
    var since = new Date(); since.setMonth(since.getMonth() - 2); since.setDate(1); // this month + last two, for payroll
    return companies().then(function (list) {
      var m = list.filter(function (x) { return x.company_id === cid; })[0];
      if (!m) throw new Error("You are not a member of this company.");
      return auth.user().then(function (u) { me = { user_id: u.id, company_id: cid, company_name: m.company_name, role: m.role, employee_id: m.employee_id, name: m.name || (u.user_metadata && u.user_metadata.name) || u.email, email: u.email }; });
    }).then(function () {
      companyId = cid;
      var cols = "coll,id,emp_id,manager_id,data";
      return Promise.all([
        fetchAll(function (c) { return c.from("records").select(cols).eq("company_id", cid).not("coll", "in", "(punches,audit)").order("updated_at"); }),
        fetchAll(function (c) { return c.from("records").select(cols).eq("company_id", cid).eq("coll", "punches").gte("data->>at", since.toISOString()); }),
        client().then(function (c) { return c.from("records").select(cols).eq("company_id", cid).eq("coll", "audit").order("updated_at", { ascending: false }).limit(500); }).then(check),
        isHR() ? members.list() : Promise.resolve(null)
      ]);
    }).then(function (res) {
      var rows = res[0].concat(res[1], res[2]);
      snap = {};
      rows.forEach(function (r) { snap[r.coll + "\u0001" + r.id] = JSON.stringify({ coll: r.coll, id: r.id, emp_id: r.emp_id, manager_id: r.manager_id, data: r.data }); });
      try { localStorage.setItem("bs-hrms-company", cid); } catch (e) {}
      var d = fromRows(rows, res[3]);
      // a new company has no rows yet; forget the defaults so they get saved on the first save
      if (!rows.length) snap = {};
      return d;
    });
  }

  /* ---------- saving ---------- */
  function queue() { if (!companyId) return; setStatus("saving"); clearTimeout(timer); timer = setTimeout(function () { flush().catch(function () {}); }, 500); }

  function flush() {
    clearTimeout(timer);
    if (!companyId || !HR.store.get()) return Promise.resolve();
    if (busy) { again = true; return Promise.resolve(); }
    busy = true; setStatus("saving");
    var want = toRows(HR.store.get()), ups = [], dels = [];
    Object.keys(want).forEach(function (k) {
      if (!canWrite(want[k].coll)) return;
      var s = JSON.stringify(want[k]); if (snap[k] !== s) ups.push({ key: k, row: want[k], json: s, isNew: snap[k] === undefined });
    });
    Object.keys(snap).forEach(function (k) { var coll = k.split("\u0001")[0]; if (!want[k] && canWrite(coll) && coll !== "audit") dels.push(k); });
    return client().then(function (c) {
      var jobs = [];
      if (isHR()) {
        for (var i = 0; i < ups.length; i += 500) (function (part) {
          jobs.push(function () {
            return c.from("records").upsert(part.map(function (u) { return Object.assign({ company_id: companyId }, u.row); })).then(check)
              .then(function () { part.forEach(function (u) { snap[u.key] = u.json; }); });
          });
        })(ups.slice(i, i + 500));
      } else {
        // staff: plain insert or update, so each one is checked against its own rule
        ups.forEach(function (u) {
          jobs.push(function () {
            var row = Object.assign({ company_id: companyId }, u.row);
            var q = u.isNew ? c.from("records").insert(row)
              : c.from("records").update({ data: u.row.data, emp_id: u.row.emp_id, manager_id: u.row.manager_id }).eq("company_id", companyId).eq("coll", u.row.coll).eq("id", u.row.id);
            return q.then(check).then(function () { snap[u.key] = u.json; });
          });
        });
      }
      var byColl = {};
      dels.forEach(function (k) { var p = k.split("\u0001"); (byColl[p[0]] = byColl[p[0]] || []).push(p[1]); });
      Object.keys(byColl).forEach(function (coll) {
        for (var i = 0; i < byColl[coll].length; i += 200) (function (ids) {
          jobs.push(function () {
            return c.from("records").delete().eq("company_id", companyId).eq("coll", coll).in("id", ids).then(check)
              .then(function () { ids.forEach(function (id) { delete snap[coll + "\u0001" + id]; }); });
          });
        })(byColl[coll].slice(i, i + 200));
      });
      return jobs.reduce(function (p, job) { return p.then(job); }, Promise.resolve());
    }).then(function () {
      busy = false; setStatus("saved");
      if (again) { again = false; return flush(); }
    }, function (e) {
      busy = false; again = false; setStatus("error", msg(e)); throw e;
    });
  }

  window.addEventListener("beforeunload", function (e) {
    if (status.state === "saving" || status.state === "error") { flush().catch(function () {}); e.preventDefault(); e.returnValue = ""; }
  });

  /* ---------- users & access (HR) ---------- */
  var members = {
    list: function () { return client().then(function (c) { return c.from("members").select("user_id,email,name,role,employee_id,created_at").eq("company_id", companyId).order("created_at"); }).then(check); },
    invites: function () { return client().then(function (c) { return c.from("invites").select("email,name,role,employee_id,created_at").eq("company_id", companyId).order("created_at"); }).then(check); },
    invite: function (list) {
      var rows = (Array.isArray(list) ? list : [list]).map(function (x) { return { company_id: companyId, email: String(x.email).trim().toLowerCase(), name: x.name || "", role: x.role, employee_id: x.employee_id || null, invited_by: me.user_id }; });
      return client().then(function (c) { return c.from("invites").upsert(rows); }).then(check);
    },
    cancelInvite: function (email) { return client().then(function (c) { return c.from("invites").delete().eq("company_id", companyId).eq("email", email); }).then(check); },
    update: function (userId, patch) { return client().then(function (c) { return c.from("members").update(patch).eq("company_id", companyId).eq("user_id", userId); }).then(check); },
    remove: function (userId) { return client().then(function (c) { return c.from("members").delete().eq("company_id", companyId).eq("user_id", userId); }).then(check); }
  };

  HR.backend = {
    configured: configured, auth: auth, companies: companies, acceptInvites: acceptInvites, createCompany: createCompany, open: open,
    queue: queue, flush: flush, members: members, appUrl: appUrl,
    me: function () { return me; }, isHR: isHR, companyId: function () { return companyId; },
    status: function () { return status; }, onStatus: function (fn) { statusFns.push(fn); },
    _toRows: toRows, _fromRows: fromRows
  };
})(window.HR = window.HR || {});
