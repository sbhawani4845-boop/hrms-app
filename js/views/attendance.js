/* =========================================================
   Attendance & leave: today, monthly register, attendance machines
   (file import + sync), leave requests and balances, holidays.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$, E = HR.engine, S = HR.service, A = HR.att;
  var month = null;
  function cur() { if (!month) { var n = new Date(); month = { y: n.getFullYear(), m: n.getMonth() }; } return month; }
  function active() { return h.D().employees.filter(function (e) { return e.status === "active"; }); }
  var CODE_SHORT = { P: "P", L: "L", HD: "½", A: "A", MP: "?", WO: "·", H: "H", LV: "LV", LWP: "LP", IN: "In", NA: "", "-": "" };

  function viewToday() {
    var d = h.D(), today = A.dkey(new Date()), off = A.isOff(today, d.company, d.holidays);
    var rows = active().map(function (e) {
      var ps = d.punches.filter(function (p) { return p.empId === e.id && A.dkey(p.at) === today; }).map(function (p) { return p.at; }).sort();
      var st = A.dayStatus(e, today, ps, d, today), late = ps[0] && A.dayStatus(e, today, [ps[0], ps[0]], d, today).late;
      var label = st.code === "IN" ? (late ? "Late · in " : "In · ") + A.hm(ps[0]) : st.code === "-" ? "Not in yet" : st.code === "P" || st.code === "L" || st.code === "HD" ? "Out · " + A.hm(st.outAt) : A.CODES[st.code];
      var cls = st.code === "IN" || st.code === "P" ? (late ? "warn" : "ok") : st.code === "-" ? "muted" : st.code === "LV" ? "info" : "";
      return { e: e, label: label, cls: cls, src: ps.length ? (d.punches.filter(function (p) { return p.empId === e.id && p.at === ps[ps.length - 1]; })[0] || {}).src : "" };
    });
    var inN = rows.filter(function (r) { return /^In|^Late|^Out/.test(r.label); }).length;
    return (off ? '<div class="card info-card">Today is a ' + esc(off.label.toLowerCase()) + ".</div>" : "") +
      '<p class="muted small">' + inN + " of " + rows.length + " checked in. Punches arrive from the machines and the mobile app.</p>" +
      '<div class="today-grid">' + rows.map(function (r) {
        return '<div class="today-card" data-emp="' + r.e.id + '">' + h.avatar(r.e.name) + "<div><b>" + esc(r.e.name) + '</b><span class="tag ' + r.cls + '">' + esc(r.label) + "</span>" +
          (r.src ? '<span class="muted small">' + esc(r.src === "mobile" ? "📱 app" : r.src) + "</span>" : "") + "</div></div>";
      }).join("") + "</div>";
  }

  function viewRegister() {
    var d = h.D(), c = cur(), days = A.monthDays(c.y, c.m);
    var label = new Date(c.y, c.m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    var head = "<th>Employee</th>";
    for (var i = 1; i <= days; i++) { var wd = new Date(c.y, c.m, i).getDay(); head += '<th class="dcol' + (wd === 0 || wd === 6 ? " we" : "") + '">' + i + "</th>"; }
    head += "<th>P</th><th>Late</th><th>A</th><th>Leave</th><th>LOP</th>";
    var body = active().map(function (e) {
      var s = A.monthSummary(e, c.y, c.m, d);
      return '<tr><td class="nowrap"><b>' + esc(e.name) + '</b> <span class="muted small">' + esc(e.code) + "</span></td>" +
        s.days.map(function (x) { return '<td class="dc c-' + x.code + '" title="' + x.key + ": " + esc(A.CODES[x.code] || "") + (x.inAt ? " · in " + A.hm(x.inAt) : "") + (x.outAt ? " · out " + A.hm(x.outAt) : "") + '"' +
          (x.code === "MP" ? ' data-mp="' + e.id + "|" + x.key + '"' : "") + ">" + CODE_SHORT[x.code] + "</td>"; }).join("") +
        "<td>" + s.present + "</td><td>" + s.late + "</td><td>" + s.absent + "</td><td>" + (s.leave + s.lwp) + '</td><td class="' + (s.lopDays ? "bad" : "") + '">' + s.lopDays + "</td></tr>";
    }).join("");
    return '<div class="toolbar"><button class="btn btn-ghost btn-sm" id="mPrev">‹</button><b>' + label + '</b><button class="btn btn-ghost btn-sm" id="mNext">›</button>' +
      '<span class="legend small"><i class="c-P">P</i> present <i class="c-L">L</i> late <i class="c-HD">½</i> half day <i class="c-A">A</i> absent <i class="c-MP">?</i> missing punch (click to fix) <i class="c-LV">LV</i> leave <i class="c-H">H</i> holiday</span>' +
      '<button class="btn btn-ghost btn-sm" id="regExport">Export CSV</button></div><div class="card table-wrap reg"><table><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table></div>";
  }

  function viewMachines() {
    var d = h.D();
    return '<div class="card info-card"><b>How machines connect</b><p class="small">Today: export the punch log from the machine (USB or its software) and import it here, or press <b>Sync now</b>. With the server version, ZKTeco / eSSL machines push every punch live (ADMS “push” mode) — no file needed. Each employee’s <b>machine ID</b> links their punches.</p></div>' +
      '<div class="toolbar"><button class="btn btn-primary btn-sm" id="importFile">Import punch file</button><button class="btn btn-ghost btn-sm" id="addDevice">+ Machine</button></div>' +
      '<div class="cards3">' + d.devices.map(function (dv) {
        var b = h.branch(dv.branchId), stale = !dv.lastSync || Date.now() - new Date(dv.lastSync) > 12 * 3600000;
        return '<article class="card"><div class="job-head"><h3>' + esc(dv.name) + ' <span class="muted small">' + esc(b ? b.name : "") + '</span></h3><button class="btn btn-ghost btn-sm" data-dev="' + dv.id + '">Edit</button></div>' +
          '<p class="small muted">' + esc(dv.model || "") + " · SN " + esc(dv.sn) + '</p><p class="small">Last sync: <b class="' + (stale ? "warn-text" : "ok-text") + '">' + (dv.lastSync ? h.fmtAgo(dv.lastSync) : "never") + "</b>" + (stale ? " ⚠" : "") + "</p>" +
          '<button class="btn btn-ghost btn-sm" data-sync="' + dv.id + '">⟳ Sync now</button></article>';
      }).join("") + "</div>";
  }

  function importForm() {
    h.openModal("Import punch file", '<p class="hint">Works with most machine exports (ZKTeco, eSSL and others): any line with the machine ID and a date-time. CSV or text.</p>' +
      '<input type="file" id="punchFile" accept=".csv,.txt,.dat,.log"><label class="field"><span>…or paste the file contents</span><textarea id="punchText" rows="7" placeholder="101, 2026-12-28 09:12:04"></textarea></label>' +
      '<button class="link small" id="punchSample" type="button">Use a sample file</button><div id="punchPrev"></div><div class="form-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="punchGo">Import</button></div>', function (b) {
      var parsed = null;
      function prev() {
        parsed = A.parseDeviceFile($("#punchText", b).value, h.D());
        var fresh = A.newPunches(parsed.punches, h.D()), un = Object.keys(parsed.unmatched);
        $("#punchPrev", b).innerHTML = parsed.lines ? '<p class="small">Found <b>' + parsed.punches.length + "</b> punches · <b>" + fresh.length + "</b> new · " + (parsed.punches.length - fresh.length) + " already stored</p>" +
          (un.length ? '<div class="warn">⚠ Unknown machine IDs: ' + un.map(function (k) { return esc(k) + " (" + parsed.unmatched[k] + ")"; }).join(", ") + ". Set these IDs on the employees' profiles, then import again.</div>" : "") : "";
      }
      $("#punchText", b).addEventListener("input", prev);
      $("#punchSample", b).addEventListener("click", function () { $("#punchText", b).value = HR.seed.SAMPLE_DEVICE(); prev(); });
      $("#punchFile", b).addEventListener("change", function (e) { var f = e.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { $("#punchText", b).value = r.result; prev(); }; r.readAsText(f); });
      $("#punchGo", b).addEventListener("click", function () {
        prev(); if (!parsed || !parsed.punches.length) { $("#punchPrev", b).innerHTML += h.errorBox(["No punches found to import."]); return; }
        var r = S.importPunches(parsed.punches, "file"); h.closeModal(); h.toast(r.added + " new punches imported · " + r.skipped + " duplicates skipped", "ok");
      });
    });
  }

  function deviceForm(id) {
    var d = h.D(), dv = id ? E.findById(d.devices, id) : null;
    h.openModal(dv ? "Edit machine" : "Add attendance machine", '<form id="df"><div class="grid2">' + h.field("name", "Name *", dv ? dv.name : "", "text", ' placeholder="Main gate"') + h.field("sn", "Serial number *", dv ? dv.sn : "") +
      h.field("model", "Model", dv ? dv.model : "", "text", ' placeholder="ZKTeco K40"') + h.select("branchId", "Branch", d.branches.map(function (b) { return [b.id, b.name]; }), dv ? dv.branchId : "") + "</div>" +
      '<div id="dfErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>', function (b) {
      $("#df", b).addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target.elements;
        var r = S.saveDevice({ id: dv && dv.id, name: f.name.value.trim(), sn: f.sn.value.trim(), model: f.model.value.trim(), branchId: f.branchId.value });
        if (!r.ok) { $("#dfErr", b).innerHTML = h.errorBox(r.errors); return; } h.closeModal(); h.toast("Machine saved", "ok");
      });
    });
  }

  function viewLeave() {
    var d = h.D(), ls = d.leaves.slice().sort(function (a, b) { return (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || (a.from < b.from ? 1 : -1); });
    return '<div class="toolbar"><button class="btn btn-primary btn-sm" id="applyLeave">+ Apply leave</button><span class="muted small">Balance, overlaps and team clashes are checked automatically.</span></div>' +
      '<div class="card table-wrap"><table><thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>' +
      (ls.length ? ls.map(function (l) {
        var e = h.emp(l.empId);
        return "<tr><td>" + esc(e ? e.name : "") + "</td><td>" + esc(l.type) + '</td><td class="small nowrap">' + esc(h.fmtShort(l.from)) + (l.to !== l.from ? " – " + esc(h.fmtShort(l.to)) : "") + "</td><td>" + l.days + '</td><td class="small">' + esc(l.reason || "") +
          '</td><td><span class="tag ' + (l.status === "approved" ? "ok" : l.status === "pending" ? "warn" : "") + '">' + l.status + '</span></td><td class="right nowrap">' +
          (l.status === "pending" ? '<button class="btn btn-primary btn-sm" data-lapprove="' + l.id + '">Approve</button> <button class="link small" data-lreject="' + l.id + '">Reject</button>' : "") + "</td></tr>";
      }).join("") : '<tr><td colspan="7" class="muted">No leave requests.</td></tr>') + "</tbody></table></div>" +
      '<h3 class="sub">Balances</h3><div class="card table-wrap"><table><thead><tr><th>Employee</th><th>Casual</th><th>Sick</th><th>Earned</th></tr></thead><tbody>' +
      active().map(function (e) { return "<tr><td>" + esc(e.name) + "</td><td>" + (e.leave.CL || 0) + "</td><td>" + (e.leave.SL || 0) + "</td><td>" + (e.leave.EL || 0) + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }

  function leaveForm(empId) {
    var d = h.D(), t = new Date(); t.setDate(t.getDate() + 1); var k = A.dkey(t);
    h.openModal("Apply leave", '<form id="lf">' + (empId ? "" : h.select("empId", "Employee *", [["", "Select…"]].concat(active().map(function (e) { return [e.id, e.name + " · " + e.code]; })), "")) +
      '<div class="grid2">' + h.select("type", "Type *", Object.keys(A.LEAVE_TYPES).map(function (x) { return [x, A.LEAVE_TYPES[x]]; }), "CL") + '<label class="field"><span>Half day</span><select name="half"><option value="">No</option><option value="1">Yes (single day)</option></select></label>' +
      h.field("from", "From *", k, "date") + h.field("to", "To *", k, "date") + "</div>" + h.field("reason", "Reason", "") +
      '<p class="hint" id="lfHint"></p><div id="lfErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Apply</button></div></form>', function (b) {
      var f = $("#lf", b).elements;
      function hint() {
        var id = empId || (f.empId && f.empId.value), e = h.emp(id), n = A.leaveDays(f.from.value, f.to.value, d.company, d.holidays, !!f.half.value);
        var ru = HR.pol.leaveRules(d.company)[f.type.value];
        $("#lfHint", b).textContent = (n ? n + " working day(s)" : "") + (e && f.type.value !== "LWP" ? " · " + f.type.value + " balance " + (e.leave[f.type.value] || 0) : "") +
          (ru && ru.maxAtOnce ? " · max " + ru.maxAtOnce + " at a time" : "") + (ru && ru.notice ? " · apply " + ru.notice + " day(s) ahead" : "");
      }
      f.from.addEventListener("change", function () { if (f.to.value < f.from.value) f.to.value = f.from.value; hint(); });
      $("#lf", b).addEventListener("change", hint); hint();
      $("#lf", b).addEventListener("submit", function (e) {
        e.preventDefault();
        var r = S.applyLeave({ empId: empId || f.empId.value, type: f.type.value, from: f.from.value, to: f.to.value, half: !!f.half.value, reason: f.reason.value.trim() });
        if (!r.ok) { $("#lfErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast("Leave applied · waiting for approval", "ok");
      });
    });
  }

  /* ---------- leave rules: how leave is credited ---------- */
  function viewRules() {
    var d = h.D(), R = HR.pol.leaveRules(d.company), T = HR.pol.TYPES, hr = ["HR Manager", "HR Admin"].indexOf((S.user() || {}).role) > -1;
    var recent = d.audit.filter(function (a) { return a.action === "Leave credited" || a.action === "Edited leave rules" || a.action === "Leave adjusted"; }).slice(0, 6);
    var next = T.map(function (t) { return { t: t, at: HR.pol.nextCreditDate(R[t]), amt: HR.pol.perCredit(R[t]) }; });
    function num(t, k, v, step) { return '<input type="number" min="0" step="' + (step || 1) + '" class="short" data-lr="' + t + ":" + k + '" value="' + v + '"' + (hr ? "" : " disabled") + ">"; }
    return '<div class="card info-card small">Leave is credited automatically when the app opens on or after the credit date: no one has to remember. ' +
      "Next: " + next.map(function (n) { return "<b>+" + n.amt + " " + n.t + "</b> on " + HR.docs.fmtDay(HR.att.dkey(n.at)); }).join(" · ") + " to every active employee.</div>" +
      '<div class="card table-wrap"><table class="lr"><thead><tr><th>Leave</th><th>Days / year</th><th>Credited</th><th>Per credit</th><th>Carry forward (max days)</th><th>Max at a time</th><th>Apply days ahead</th><th>Pro-rata for joiners</th></tr></thead><tbody>' +
      T.map(function (t) {
        var x = R[t];
        return "<tr><td><b>" + HR.att.LEAVE_TYPES[t] + "</b> " + t + "</td><td>" + num(t, "perYear", x.perYear, 0.5) + "</td><td>" +
          '<select data-lr="' + t + ':credit"' + (hr ? "" : " disabled") + ">" + Object.keys(HR.pol.CREDIT).map(function (k) { return '<option value="' + k + '"' + (x.credit === k ? " selected" : "") + ">" + k[0].toUpperCase() + k.slice(1) + "</option>"; }).join("") + "</select>" +
          '<span class="muted small" style="display:block">' + HR.pol.CREDIT[x.credit].label + '</span></td><td class="nowrap">' + HR.pol.perCredit(x) + " day(s)</td><td>" + num(t, "carry", x.carry) + (x.carry ? "" : ' <span class="muted small">lapses 31 Dec</span>') + "</td><td>" + num(t, "maxAtOnce", x.maxAtOnce) + (x.maxAtOnce ? "" : ' <span class="muted small">no limit</span>') + "</td><td>" + num(t, "notice", x.notice) + "</td>" +
          '<td><input type="checkbox" data-lr="' + t + ':proRata"' + (x.proRata ? " checked" : "") + (hr ? "" : " disabled") + "></td></tr>";
      }).join("") + "</tbody></table></div>" +
      (hr ? '<div class="form-actions"><label class="toggle small"><input type="checkbox" id="lrPolicy" checked> Rewrite the Leave policy from these rules (staff re-acknowledge)</label><button class="btn btn-ghost" id="lrAdjust">Adjust a balance</button><button class="btn btn-primary" id="lrSave">Save rules</button></div><div id="lrErr"></div>' : "") +
      '<h3 class="sub">How it works</h3><ul class="plain small"><li>Monthly credit adds 1/12 of the yearly days on the 1st (e.g. 18 EL a year → 1.5 on the 1st of every month).</li><li>On 1 January, anything above the carry-forward limit lapses before the new year\'s first credit.</li><li>Someone joining after the 15th starts earning from the next month; yearly credit is pro-rated to the months left.</li><li>Approved leave is deducted at approval; loss-of-pay days go to payroll automatically.</li></ul>' +
      (recent.length ? '<h3 class="sub">Recent</h3><ul class="plain small">' + recent.map(function (a) { return "<li><b>" + esc(a.action) + "</b> · " + esc(a.detail) + ' <span class="muted">· ' + h.fmtAgo(a.at) + "</span></li>"; }).join("") + "</ul>" : "");
  }
  function adjustForm() {
    h.openModal("Adjust a leave balance", '<form id="adj"><div class="grid2">' + h.select("empId", "Employee *", [["", "Select…"]].concat(active().map(function (e) { return [e.id, e.name + " · " + e.code]; })), "") +
      h.select("type", "Leave *", HR.pol.TYPES.map(function (t) { return [t, HR.att.LEAVE_TYPES[t]]; }), "EL") + h.field("days", "Days (+ to add, − to deduct) *", "", "number", ' step="0.5" min="-60"') + h.field("note", "Reason *", "") + "</div>" +
      '<p class="hint" id="adjHint"></p><div id="adjErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>', function (b) {
      var f = $("#adj", b).elements;
      $("#adj", b).addEventListener("change", function () { var e = h.emp(f.empId.value); $("#adjHint", b).textContent = e ? "Current " + f.type.value + " balance: " + (e.leave[f.type.value] || 0) : ""; });
      $("#adj", b).addEventListener("submit", function (ev) {
        ev.preventDefault(); if (!f.empId.value || !Number(f.days.value)) { $("#adjErr", b).innerHTML = h.errorBox(["Pick the employee and enter the days."]); return; }
        var r = S.adjustLeave(f.empId.value, f.type.value, Number(f.days.value), f.note.value.trim()); if (!r.ok) { $("#adjErr", b).innerHTML = h.errorBox(r.errors); return; } h.closeModal(); h.toast("Balance adjusted · logged", "ok");
      });
    });
  }

  function viewHolidays() {
    var d = h.D(), sh = d.shifts[0], y = String(new Date().getFullYear());
    return '<div class="card info-card small">Shift: <b>' + esc(sh.start) + "–" + esc(sh.end) + "</b> · grace " + sh.graceMin + " min · half day under " + sh.halfDayHours + " h · weekly off: " +
      d.company.weeklyOff.map(function (x) { return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][x]; }).join(", ") + ' — <a href="#/org" data-orgsettings>change</a></div>' +
      '<form id="hf" class="inline-add">' + '<input type="date" name="date" required><input name="name" placeholder="Holiday name" required><button class="btn btn-primary btn-sm">Add holiday</button></form><div id="hfErr"></div>' +
      '<div class="card table-wrap"><table><tbody>' + d.holidays.filter(function (x) { return x.date >= y; }).map(function (x) { return '<tr><td class="nowrap">' + esc(h.fmtShort(x.date)) + "</td><td>" + esc(x.name) + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }

  function regularizeForm(empId, date, sid) {
    var e = h.emp(empId);
    h.openModal("Fix missing punch", "<p>" + esc(e.name) + " · " + esc(HR.docs.fmtDay(date)) + "</p>" + h.field("out", "Punch-out time", "18:30", "time") +
      '<div class="form-actions"><button class="btn btn-ghost" id="rgDismiss">Leave as missing</button><button class="btn btn-primary" id="rgSave">Save</button></div>', function (b) {
      $("#rgSave", b).addEventListener("click", function () { S.regularize(empId, date, $("[name=out]", b).value); h.closeModal(); h.toast("Attendance regularised", "ok"); });
      $("#rgDismiss", b).addEventListener("click", function () { if (sid) S.dismiss(sid, "missing punch left as is"); h.closeModal(); });
    });
  }

  HR.views.attendance = {
    render: function () {
      var t = h.sub("attendance", "today");
      return '<div class="view-head"><div><h2>Attendance & leave</h2><p class="muted">Machine punches become daily status, late marks and loss-of-pay days for payroll — automatically.</p></div></div>' +
        h.tabs("attendance", [["today", "Today"], ["register", "Monthly register"], ["machines", "Machines"], ["leave", "Leave"], ["rules", "Leave rules"], ["holidays", "Holidays & shift"]], t) +
        ({ today: viewToday, register: viewRegister, machines: viewMachines, leave: viewLeave, rules: viewRules, holidays: viewHolidays })[t]();
    },
    mount: function (el) {
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button,[data-emp],[data-mp],[data-orgsettings]"); if (!t) return;
        var c = cur();
        if (t.id === "mPrev") { c.m--; if (c.m < 0) { c.m = 11; c.y--; } HR.ui.render(); }
        if (t.id === "mNext") { c.m++; if (c.m > 11) { c.m = 0; c.y++; } HR.ui.render(); }
        if (t.id === "regExport") exportRegister();
        if (t.id === "importFile") importForm();
        if (t.id === "addDevice") deviceForm();
        if (t.dataset.dev) deviceForm(t.dataset.dev);
        if (t.dataset.sync) { var r = S.syncDevice(t.dataset.sync); h.toast("Synced · " + (r.added || 0) + " new punch(es)", "ok"); }
        if (t.id === "applyLeave") leaveForm();
        if (t.id === "lrAdjust") adjustForm();
        if (t.id === "lrSave") {
          var R = HR.pol.leaveRules(h.D().company);
          el.querySelectorAll("[data-lr]").forEach(function (x) { var k = x.dataset.lr.split(":"); R[k[0]][k[1]] = x.type === "checkbox" ? x.checked : x.tagName === "SELECT" ? x.value : Number(x.value); });
          var r = S.saveLeaveRules(R, $("#lrPolicy", el).checked);
          if (!r.ok) { $("#lrErr", el).innerHTML = h.errorBox(r.errors); return; } h.toast("Leave rules saved", "ok");
        }
        if (t.dataset.lapprove) { var x = S.decideLeave(t.dataset.lapprove, true); h.toast(x.ok ? "Leave approved" : x.errors[0], x.ok ? "ok" : ""); }
        if (t.dataset.lreject) rejectForm(t.dataset.lreject);
        if (t.dataset.mp) { var p = t.dataset.mp.split("|"); regularizeForm(p[0], p[1]); }
        if (t.dataset.emp && HR.people) HR.people.profile(t.dataset.emp);
        if (t.hasAttribute("data-orgsettings")) { e.preventDefault(); HR.ui.go("org", "settings"); }
      });
      var hf = $("#hf", el);
      if (hf) hf.addEventListener("submit", function (e) {
        e.preventDefault(); var r = S.saveHoliday({ date: hf.elements.date.value, name: hf.elements.name.value.trim() });
        if (!r.ok) { $("#hfErr", el).innerHTML = h.errorBox(r.errors); return; } h.toast("Holiday added", "ok");
      });
    }
  };

  function rejectForm(id) {
    h.openModal("Reject leave", h.field("note", "Reason (shared with the employee)", "") + '<div class="form-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-danger" id="lrGo">Reject</button></div>', function (b) {
      $("#lrGo", b).addEventListener("click", function () { S.decideLeave(id, false, $("[name=note]", b).value.trim()); h.closeModal(); h.toast("Leave rejected · logged"); });
    });
  }

  function exportRegister() {
    var d = h.D(), c = cur(), rows = [["Code", "Name"]];
    for (var i = 1; i <= A.monthDays(c.y, c.m); i++) rows[0].push(i);
    rows[0].push("Present", "Late", "Absent", "Leave", "LOP");
    active().forEach(function (e) { var s = A.monthSummary(e, c.y, c.m, d); rows.push([e.code, e.name].concat(s.days.map(function (x) { return CODE_SHORT[x.code]; })).concat([s.present, s.late, s.absent, s.leave + s.lwp, s.lopDays])); });
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.map(function (r) { return r.join(","); }).join("\n")], { type: "text/csv" }));
    a.download = "attendance-" + c.y + "-" + String(c.m + 1).padStart(2, "0") + ".csv"; a.click();
  }

  HR.sgTypes.regularize = {
    label: "Attendance", cls: "b-schedule",
    title: function (s) { return esc(s.title || ""); },
    change: function (s) { regularizeForm(s.empId, s.date, s.id); }
  };
  HR.sgTypes.leave = {
    label: "Leave", cls: "b-short",
    title: function (s) { var l = E.findById(h.D().leaves, s.leaveId); return l && l.status === "pending" ? esc(s.title) : ""; },
    change: function (s, errors) { if (errors) h.toast(errors[0]); rejectForm(s.leaveId); }
  };

  HR.attUI = { leaveForm: leaveForm };
})(window.HR = window.HR || {});
