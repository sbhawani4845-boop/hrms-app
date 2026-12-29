/* =========================================================
   App shell: helpers, router, sidebar / bottom bar, modal, toast,
   and the shared Suggestions inbox. Each module lives in js/views/*.js
   and registers itself in HR.views.
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine;
  var params = new URLSearchParams(location.search);
  var cfg = HR.config || {}, pm = params.get("mode");
  // demo / try run in the browser with sample data; live signs in to the real database
  var hasDb = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  // demo = guided tour, try = sample company, local = your company saved on this computer, live = database + login
  var MODE = pm === "demo" ? "demo" : pm === "try" ? "try" : hasDb && (pm === "app" || !pm) ? "live" : "local";
  HR.views = {}; HR.sgTypes = {};
  var state = { route: "home", sub: {} };

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function D() { return HR.store.get(); }
  function fmtDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  }
  function fmtShort(k) { if (!k) return "—"; var d = new Date(k); return isNaN(d) ? k : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function fmtAgo(iso) {
    var m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return "just now"; if (m < 60) return m + " min ago";
    var h = Math.round(m / 60); if (h < 24) return h + " h ago";
    var dd = Math.round(h / 24); return dd < 60 ? dd + " d ago" : fmtShort(iso);
  }
  function toast(msg, kind) {
    var t = $("#toast"); t.textContent = msg; t.className = "toast show " + (kind || "");
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = "toast"; }, 3400);
  }
  function errorBox(errs, title) {
    return errs && errs.length ? '<div class="errors" role="alert"><b>' + (title || "Fix before saving") + "</b><ul>" + errs.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul></div>" : "";
  }
  function field(name, label, val, type, extra) {
    return '<label class="field" data-f="' + name + '"><span>' + label + '</span><input name="' + name + '" type="' + (type || "text") + '" value="' + esc(val == null ? "" : val) + '"' +
      (type === "number" ? ' min="0" step="any"' : "") + (extra || "") + "></label>";
  }
  function select(name, label, options, val, extra) {
    return '<label class="field" data-f="' + name + '"><span>' + label + '</span><select name="' + name + '"' + (extra || "") + ">" +
      options.map(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === String(val == null ? "" : val) ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("") + "</select></label>";
  }
  function textarea(name, label, val, rows) { return '<label class="field" data-f="' + name + '"><span>' + label + '</span><textarea name="' + name + '" rows="' + (rows || 4) + '">' + esc(val || "") + "</textarea></label>"; }
  function matchChip(score) {
    if (score == null) return "";
    var cls = score >= 75 ? "hi" : score >= 55 ? "mid" : "lo";
    return '<span class="match ' + cls + '">' + score + "%</span>";
  }
  function bar(pct, cls) { return '<div class="bar ' + (cls || "") + '"><i style="width:' + Math.max(3, Math.min(100, pct)) + '%"></i></div>'; }
  function tabs(id, items, active) {
    return '<div class="subtabs" data-subtabs="' + id + '">' + items.map(function (t) { return '<button data-sub="' + t[0] + '" aria-selected="' + (t[0] === active) + '">' + t[1] + "</button>"; }).join("") + "</div>";
  }
  function avatar(name) {
    var i = String(name || "?").split(" ").map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase();
    var hue = 0; for (var k = 0; k < name.length; k++) hue = (hue * 31 + name.charCodeAt(k)) % 360;
    return '<span class="avatar" style="--h:' + hue + '">' + esc(i) + "</span>";
  }
  function emp(id) { return E.findById(D().employees, id); }
  function role(id) { return E.findById(D().roles, id); }
  function branch(id) { return E.findById(D().branches, id); }
  function empLine(e) { if (!e) return "—"; var r = role(e.roleId); return esc(e.name) + ' <span class="muted small">' + esc(e.code) + (r ? " · " + esc(r.title) : "") + "</span>"; }
  function stars(n) { var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆"; return '<span class="stars">' + s + "</span>"; }
  function empty(title, text, btn) { return '<div class="empty card"><b>' + title + '</b><p class="muted">' + text + "</p>" + (btn || "") + "</div>"; }
  function sub(view, def) { return state.sub[view] || def; }

  HR.h = { $: $, $$: $$, esc: esc, D: D, fmtDate: fmtDate, fmtShort: fmtShort, fmtAgo: fmtAgo, toast: toast, errorBox: errorBox, field: field, select: select, textarea: textarea,
    matchChip: matchChip, bar: bar, tabs: tabs, avatar: avatar, emp: emp, role: role, branch: branch, empLine: empLine, stars: stars, empty: empty, sub: sub,
    inr: HR.docs.inr, lakh: HR.docs.lakh, fmtDay: HR.docs.fmtDay };
  HR.fmtDate = fmtDate;

  /* ---------- modal ---------- */
  var modal = $("#modal");
  function openModal(title, html, onMount, wide) {
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = html;
    $(".modal-box").classList.toggle("wide", !!wide);
    modal.hidden = false;
    document.body.classList.add("no-scroll");
    if (onMount) onMount($("#modalBody"));
    var f = $("#modalBody [data-autofocus]") || $("#modalBody input:not([type=checkbox]):not([type=radio]):not([readonly])");
    if (f && $("#tour").hidden && matchMedia("(pointer:fine)").matches) f.focus();
  }
  function closeModal() { modal.hidden = true; document.body.classList.remove("no-scroll"); }
  modal.addEventListener("click", function (e) { if (e.target === modal || e.target.closest("[data-close]")) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !modal.hidden && $("#tour").hidden) closeModal(); });
  HR.h.openModal = openModal; HR.h.closeModal = closeModal;

  /* ---------- navigation ---------- */
  var NAV = [
    ["home", "Home", "⌂"], ["me", "My space", "☺"], ["org", "Organization", "▦"], ["orgchart", "Org chart", "⧉"], ["people", "People", "👥"], ["manpower", "Manpower plan", "▤"],
    ["hiring", "Hiring", "✚"], ["attendance", "Attendance & leave", "◷"], ["payroll", "Payroll", "₹"], ["performance", "Performance", "◎"],
    ["docs", "Letters & policies", "✉"], ["access", "Users & access", "🔑"], ["audit", "Audit log", "☰"]
  ].filter(function (n) { return n[0] !== "access" || MODE === "live"; });
  var BOTTOM = ["home", "me", "people", "attendance"];
  // Who sees what. HR roles see everything; others get a focused app.
  var ACCESS = { Employee: ["me", "orgchart"], Manager: ["me", "orgchart", "people", "attendance", "performance", "hiring"], Recruiter: ["me", "orgchart", "people", "manpower", "hiring", "docs"] };
  function allowedList() { var u = HR.service.user(), a = u && ACCESS[u.role]; return a || NAV.map(function (n) { return n[0]; }); }
  function allowed(id) { return id === "setup" || allowedList().indexOf(id) > -1; }

  function renderNav() {
    var pend = HR.service.pending(), byMod = {};
    pend.forEach(function (s) { byMod[s.module] = (byMod[s.module] || 0) + 1; });
    var count = function (id) { var n = id === "home" ? pend.length : byMod[id] || 0; return n ? '<span class="count">' + n + "</span>" : ""; };
    var list = allowedList(), bottom = list.length <= 5 ? list : BOTTOM.filter(allowed);
    document.body.classList.toggle("single-app", list.length === 1);
    $("#side").innerHTML = NAV.filter(function (n) { return list.indexOf(n[0]) > -1; }).map(function (n) {
      return '<a href="#/' + n[0] + '" class="nav-item' + (state.route === n[0] ? " on" : "") + '"><span class="ico">' + n[2] + "</span><span>" + n[1] + "</span>" + count(n[0]) + "</a>";
    }).join("");
    $("#bottomNav").innerHTML = bottom.map(function (id) {
      var n = NAV.filter(function (x) { return x[0] === id; })[0];
      return '<a href="#/' + id + '" class="' + (state.route === id ? "on" : "") + '"><span class="ico">' + n[2] + "</span>" + n[1].split(" ")[0] + count(id) + "</a>";
    }).join("") + (bottom.length < list.length ? '<button id="moreNav" class="' + (bottom.indexOf(state.route) === -1 ? "on" : "") + '"><span class="ico">☰</span>More</button>' : "");
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("#moreNav")) { document.body.classList.toggle("side-open"); return; }
    if (e.target.closest("#side a") || e.target.classList.contains("side-scrim")) document.body.classList.remove("side-open");
  });

  function renderHeader() {
    var d = D();
    $("#companyName").textContent = d.company ? d.company.name : "New company";
    $("#userSelect").innerHTML = d.users.map(function (u) { return '<option value="' + u.id + '"' + (u.id === d.currentUser ? " selected" : "") + ">" + esc(u.name) + " · " + esc(u.role) + "</option>"; }).join("");
    $("#modePill").textContent = MODE === "demo" ? "Demo" : MODE === "live" ? "Live" : MODE === "local" ? "Local" : "Try";
    if (MODE === "live") {
      var u = HR.service.user() || {}, st = HR.backend.status();
      $("#modebar").innerHTML = '<span>Signed in as <b>' + esc(u.name || "") + "</b> · " + esc(u.role || "") + ' <span class="save-state s-' + st.state + '" id="saveState">' + saveText(st) + "</span></span>" +
        '<span class="modebar-actions"><button class="btn btn-ghost btn-sm" id="switchCompany">Switch company</button><button class="btn btn-ghost btn-sm" id="signOut">Sign out</button></span>';
      return;
    }
    var backup = '<button class="btn btn-ghost btn-sm" id="exportData">Export backup</button><button class="btn btn-ghost btn-sm" id="importData">Import backup</button>';
    if (MODE === "local") {
      var last = d.lastBackup ? "last backup " + fmtAgo(d.lastBackup) : '<span class="warn-text">no backup yet</span>';
      $("#modebar").innerHTML = "<span><b>Your company</b> · saved on this computer only · " + last + '</span><span class="modebar-actions">' + backup +
        '<a class="btn btn-ghost btn-sm" href="?mode=try" target="_blank" rel="noopener">Sample company</a><button class="btn btn-ghost btn-sm" id="startOver">Start over</button></span>';
      return;
    }
    $("#modebar").innerHTML = MODE === "demo"
      ? '<span><b>Guided demo</b> · sample company, resets every visit</span><span class="modebar-actions"><button class="btn btn-ghost btn-sm" id="restartTour">Restart tour</button><a class="btn btn-primary btn-sm" href="?mode=try">Try it yourself →</a></span>'
      : '<span><b>Test version</b> · saved only in this browser</span><span class="modebar-actions"><a class="btn btn-ghost btn-sm" href="?mode=demo">Watch demo</a><button class="btn btn-ghost btn-sm" id="startFresh">Set up my company</button><button class="btn btn-ghost btn-sm" id="resetData">Reset sample data</button>' + backup + "</span>";
  }
  $("#userSelect").addEventListener("change", function (e) { HR.service.setUser(e.target.value); if (!allowed(state.route)) go(allowedList()[0]); toast("Now acting as " + HR.service.user().name + (ACCESS[HR.service.user().role] ? " · showing what a " + HR.service.user().role.toLowerCase() + " sees" : "")); });
  $("#modebar").addEventListener("click", function (e) {
    if (e.target.id === "resetData") confirmBox("Reset sample data?", "Everything you added or changed in this browser will be replaced with the sample company.", "Reset", function () { HR.store.reset(); toast("Sample data restored"); go("home"); });
    if (e.target.id === "startFresh") confirmBox("Set up your own company?", "This clears the sample company in this browser and opens the 4-step setup. You can bring the sample back with Reset sample data.", "Start setup", function () { HR.store.startFresh(); go("setup"); });
    if (e.target.id === "restartTour" && HR.tour) HR.tour.start();
    if (e.target.id === "exportData") exportBackup();
    if (e.target.id === "importData") importBackup();
    if (e.target.id === "startOver") confirmBox("Start over?", "This deletes your company from this computer and opens the 4-step setup. Export a backup first if you may want it back.", "Delete and start over", function () { HR.store.startFresh(); go("setup"); }, true);
    if (e.target.id === "signOut") HR.auth.signOut();
    if (e.target.id === "switchCompany") HR.auth.switchCompany();
    if (e.target.id === "retrySave") HR.backend.flush().catch(function () {});
  });
  function confirmBox(title, text, okLabel, fn, danger) {
    openModal(title, '<p class="muted">' + esc(text) + '</p><div class="form-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn ' + (danger ? "btn-danger" : "btn-primary") + '" id="okBtn">' + esc(okLabel) + "</button></div>", function (b) {
      $("#okBtn", b).addEventListener("click", function () { closeModal(); fn(); });
    });
  }
  HR.h.confirm = confirmBox;

  /* ---------- backup: one JSON file with everything ---------- */
  function exportBackup() {
    var d = D(), name = (d.company ? d.company.name : "hrms").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
    d.lastBackup = new Date().toISOString(); HR.store.save(true);
    var blob = new Blob([JSON.stringify(d, null, 1)], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name + "-hrms-backup-" + d.lastBackup.slice(0, 10) + ".json";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    renderHeader(); toast("Backup saved to your Downloads folder");
  }
  function importBackup() {
    var inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json";
    inp.addEventListener("change", function () {
      var f = inp.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var d; try { d = JSON.parse(rd.result); } catch (e) { toast("That file is not an HRMS backup.", "bad"); return; }
        var bad = HR.store.check(d); if (bad) { toast(bad, "bad"); return; }
        confirmBox("Load this backup?", (d.company ? d.company.name : "A company") + " · " + d.employees.length + " employee(s). It replaces everything currently in this browser.", "Load backup", function () {
          HR.store.replace(d); toast("Backup loaded"); go(D().company ? "home" : "setup");
        }, true);
      };
      rd.readAsText(f);
    });
    inp.click();
  }

  function setTheme(name) {
    document.documentElement.setAttribute("data-theme", name);
    try { localStorage.setItem("bs-theme", name); } catch (e) {}
    $$("[data-theme-btn]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.themeBtn === name)); });
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#0b0d18";
  }
  $$("[data-theme-btn]").forEach(function (b) { b.addEventListener("click", function () { setTheme(b.dataset.themeBtn); }); });

  /* ---------- router ---------- */
  function go(route, subTab) {
    if (subTab) state.sub[route] = subTab;
    var h = "#/" + route;
    if (location.hash !== h) location.hash = h; else render();
  }
  function fromHash() {
    var r = (location.hash || "").replace(/^#\/?/, "").split("/")[0];
    if (!D().company && r !== "setup") r = "setup";
    state.route = HR.views[r] ? r : "home";
  }
  window.addEventListener("hashchange", function () { fromHash(); render(); window.scrollTo(0, 0); });

  function render() {
    if (!D().company && state.route !== "setup") { state.route = "setup"; history.replaceState(null, "", "#/setup"); }
    if (D().company && !allowed(state.route)) { state.route = allowedList()[0]; history.replaceState(null, "", "#/" + state.route); }
    renderHeader(); renderNav();
    var v = HR.views[state.route], el = $("#view");
    document.body.classList.toggle("setup-mode", state.route === "setup");
    // A fresh inner element each time, so listeners added by mount() never pile up
    el.innerHTML = '<div class="vi">' + v.render() + "</div>";
    if (v.mount) v.mount(el.firstChild);
  }
  // Sub-tab clicks inside any view
  $("#view").addEventListener("click", function (e) {
    var b = e.target.closest("[data-sub]"); if (!b) return;
    var box = b.closest("[data-subtabs]"); state.sub[box.dataset.subtabs] = b.dataset.sub; render();
  });

  HR.ui = { render: render, go: go, MODE: MODE, toast: toast, closeModal: closeModal, openModal: openModal, state: state };

  /* ---------- suggestions (shared inbox) ---------- */
  var MOD_LABEL = { hiring: "Hiring", attendance: "Attendance", payroll: "Payroll", manpower: "Manpower", org: "Organization", people: "People" };
  function suggestionCard(s) {
    var T = HR.sgTypes[s.type]; if (!T) return "";
    var title = T.title(s); if (!title) return "";
    return '<article class="card sg" data-sid="' + s.id + '">' +
      '<div class="sg-head"><span class="badge ' + (T.cls || "") + '">' + T.label + '</span><h3>' + title + '</h3><span class="muted small nowrap">' + fmtAgo(s.createdAt) + "</span></div>" +
      (T.body ? T.body(s) : '<p class="reason">' + esc(s.reason) + "</p>") +
      '<div class="sg-actions"><button class="btn btn-primary btn-sm" data-approve="' + s.id + '">✓ Approve</button>' +
      '<button class="btn btn-ghost btn-sm" data-change="' + s.id + '">Change</button>' +
      '<span class="muted small sg-mod">' + (MOD_LABEL[s.module] || "") + "</span></div></article>";
  }
  function suggestionList(filter) {
    var p = HR.service.pending().filter(function (s) { return !filter || s.module === filter; });
    if (!p.length) return empty("All caught up.", "New suggestions appear here as the system finds work for you.");
    return '<div class="sg-list">' + p.map(suggestionCard).join("") + "</div>";
  }
  HR.h.suggestionList = suggestionList;
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-approve],[data-change]"); if (!t || !t.closest("#view")) return;
    if (t.dataset.approve) {
      var r = HR.service.approve(t.dataset.approve);
      if (r.ok) toast(r.msg || "Approved", "ok");
      else {
        var s = E.findById(D().suggestions, t.dataset.approve), T = s && HR.sgTypes[s.type];
        if (r.goto) { toast("Needs a fix first — opening " + r.goto); go(r.goto); setTimeout(function () { openModal("Can't approve yet", errorBox(r.errors, "Blocking issues") + '<div class="form-actions"><button class="btn btn-primary" data-close>OK</button></div>'); }, 50); }
        else if (T && T.change) T.change(s, r.errors); else if (r.errors) toast(r.errors[0]);
      }
    } else {
      var s2 = E.findById(D().suggestions, t.dataset.change); HR.sgTypes[s2.type].change(s2);
    }
  });

  /* ---------- views that live here ---------- */
  HR.views.home = {
    render: function () {
      var d = D(), A = HR.att, today = A.dkey(new Date());
      var active = d.employees.filter(function (e) { return e.status === "active"; });
      var present = 0, late = 0, onLeave = 0;
      active.forEach(function (e) {
        var ps = d.punches.filter(function (p) { return p.empId === e.id && A.dkey(p.at) === today; }).map(function (p) { return p.at; }).sort();
        var st = A.dayStatus(e, today, ps, d, today);
        if (st.code === "IN" || st.code === "P" || st.code === "L") present++;
        if (ps[0] && A.dayStatus(e, today, [ps[0], ps[0]], d, today).late) late++;
        if (st.code === "LV" || st.code === "LWP") onLeave++;
      });
      var mp = HR.org.manpower(d), gaps = mp.reduce(function (s, m) { return s + m.gap; }, 0), approved = mp.reduce(function (s, m) { return s + m.approved; }, 0);
      var last = d.payruns.filter(function (p) { return p.status === "approved"; }).sort(function (a, b) { return a.month < b.month ? 1 : -1; })[0];
      var off = A.isOff(today, d.company, d.holidays);
      var kp = [
        ["Employees", active.length, "people", approved + " approved positions"],
        ["In today", off ? "—" : present + "/" + active.length, "attendance", off ? off.label : late + " late · " + onLeave + " on leave"],
        ["Open positions", gaps, "manpower", d.jobs.filter(function (j) { return j.status === "open"; }).length + " jobs live"],
        ["Last payroll", last ? HR.docs.lakh(last.totals.net) : "—", "payroll", last ? last.month + " · net" : "not run yet"]
      ];
      var p = HR.service.pending(), mods = {};
      p.forEach(function (s) { mods[s.module] = (mods[s.module] || 0) + 1; });
      var f = sub("home", "all");
      return '<div class="view-head"><div><h2>Good ' + (new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening") + ", " + esc(HR.service.user().name.split(" ")[0]) + '</h2><p class="muted">The system did the routine work. ' + p.length + " item(s) wait for your approval.</p></div>" +
        (p.length > 1 ? '<button class="btn btn-ghost btn-sm" id="approveAll">✓ Approve all (' + p.length + ")</button>" : "") + "</div>" +
        '<section class="kpis" id="kpis">' + kp.map(function (k) { return '<a class="kpi" href="#/' + k[2] + '"><b>' + k[1] + "</b><span>" + k[0] + '</span><em>' + esc(k[3]) + "</em></a>"; }).join("") + "</section>" +
        '<div class="sg-filter" data-subtabs="home"><button data-sub="all" aria-selected="' + (f === "all") + '">All ' + p.length + "</button>" +
        Object.keys(mods).map(function (m) { return '<button data-sub="' + m + '" aria-selected="' + (f === m) + '">' + (MOD_LABEL[m] || m) + " " + mods[m] + "</button>"; }).join("") + "</div>" +
        '<div id="inbox">' + suggestionList(f === "all" ? null : f) + "</div>";
    },
    mount: function (el) {
      var b = $("#approveAll", el);
      if (b) b.addEventListener("click", function () { var r = HR.service.approveAll(); toast(r.done + " approved" + (r.failed ? " · " + r.failed + " need your input" : ""), "ok"); });
    }
  };

  HR.views.audit = {
    render: function () {
      var d = D();
      return '<div class="view-head"><div><h2>Audit log</h2><p class="muted">Every approval and change, with who did it and when.</p></div></div>' +
        '<div class="card table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>' +
        d.audit.slice(0, 300).map(function (a) { return '<tr><td class="nowrap small">' + esc(fmtAgo(a.at)) + '</td><td class="nowrap">' + esc(a.by) + "</td><td><b>" + esc(a.action) + '</b></td><td class="small">' + esc(a.detail) + "</td></tr>"; }).join("") +
        "</tbody></table></div>";
    }
  };

  /* ---------- boot (after all view files have loaded) ---------- */
  function saveText(st) {
    return st.state === "saving" ? "· saving…" : st.state === "error" ? '· not saved: ' + esc(st.error) + ' <button class="link small" id="retrySave">Retry</button>' : "· all changes saved";
  }
  HR.boot = function () {
    setTheme(document.documentElement.getAttribute("data-theme") || "neon");
    document.body.classList.add("mode-" + MODE);
    if (MODE === "live") {
      HR.backend.onStatus(function (st) { var el = $("#saveState"); if (el) { el.className = "save-state s-" + st.state; el.innerHTML = saveText(st); } });
      HR.auth.start(function (data) { HR.store.initWith(data, HR.backend.queue); start(); });
      return;
    }
    HR.store.init(MODE);
    start();
  };
  function start() {
    HR.store.onChange(function () { if (state.route !== "setup" || D().company) render(); });
    var s = params.get("site") || (HR.config && HR.config.websiteUrl);
    if (s && /^https?:\/\//.test(s)) $("#logoLink").href = s;
    fromHash(); render();
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () {});
  };
})(window.HR = window.HR || {});
