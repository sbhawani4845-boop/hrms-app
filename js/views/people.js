/* =========================================================
   People directory, employee form (auto code + manager), bulk add,
   profile, exit — and the Manpower plan.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$, E = HR.engine, S = HR.service;
  var q = { text: "", branch: "", dept: "", status: "active" };

  function deptOf(e) { var p = HR.org.rolePath(h.role(e.roleId), h.D()); return p.department; }
  function roleOptions() {
    var d = h.D();
    return [["", "Select…"]].concat(d.roles.map(function (r) { var p = HR.org.rolePath(r, d); return [r.id, r.title + (p.department ? " — " + p.department.name : "")]; }));
  }

  function viewDirectory() {
    var d = h.D();
    var list = d.employees.filter(function (e) {
      if (q.status && e.status !== q.status) return false;
      if (q.branch && e.branchId !== q.branch) return false;
      if (q.dept) { var dp = deptOf(e); if (!dp || dp.id !== q.dept) return false; }
      if (q.text) { var s = (e.name + " " + e.code + " " + e.email + " " + ((h.role(e.roleId) || {}).title || "")).toLowerCase(); if (s.indexOf(q.text.toLowerCase()) === -1) return false; }
      return true;
    });
    return '<div class="toolbar"><input id="pSearch" type="search" placeholder="Search name, code, role…" value="' + esc(q.text) + '">' +
      '<select id="pBranch"><option value="">All branches</option>' + d.branches.map(function (b) { return '<option value="' + b.id + '"' + (q.branch === b.id ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") + "</select>" +
      '<select id="pDept"><option value="">All departments</option>' + d.departments.map(function (x) { return '<option value="' + x.id + '"' + (q.dept === x.id ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select>" +
      '<select id="pStatus"><option value="active"' + (q.status === "active" ? " selected" : "") + '>Active</option><option value="exited"' + (q.status === "exited" ? " selected" : "") + '>Exited</option><option value=""' + (!q.status ? " selected" : "") + ">All</option></select>" +
      '<button class="btn btn-ghost btn-sm" id="pExport">Export CSV</button></div>' +
      '<div class="card table-wrap"><table class="rows"><thead><tr><th>Employee</th><th>Role</th><th>Department</th><th>Branch</th><th>Manager</th><th>Joined</th></tr></thead><tbody>' +
      (list.length ? list.map(function (e) {
        var r = h.role(e.roleId), dp = deptOf(e), b = h.branch(e.branchId), m = h.emp(e.managerId);
        return '<tr data-emp="' + e.id + '" tabindex="0"><td><div class="who">' + h.avatar(e.name) + "<div><b>" + esc(e.name) + '</b><span class="muted small">' + esc(e.code) + "</span></div></div></td><td>" + esc(r ? r.title : "—") +
          '</td><td class="small">' + esc(dp ? dp.name : "—") + '</td><td class="small">' + esc(b ? b.name : "—") + '</td><td class="small">' + esc(m ? m.name : "—") + '</td><td class="small nowrap">' + esc(h.fmtShort(e.doj)) + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="muted">No one matches.</td></tr>') + "</tbody></table></div>" +
      '<p class="muted small">' + list.length + " shown</p>";
  }

  /* ---------- employee form ---------- */
  function employeeForm(id) {
    var d = h.D(), e0 = id ? h.emp(id) : null, v = e0 || { doj: HR.att.dkey(new Date()), branchId: d.branches[0] && d.branches[0].id, bank: {} };
    var mgrs = [["", "No manager"]].concat(d.employees.filter(function (x) { return x.status !== "exited" && x.id !== id; }).map(function (x) { return [x.id, x.name + " — " + ((h.role(x.roleId) || {}).title || "")]; }));
    var html = '<form id="ef" novalidate><p class="hint">Employee code: <b id="codePrev">' + esc(e0 ? e0.code : S.previewCode(v.branchId, v.doj)) + "</b>" + (e0 ? "" : " (made for you)") + "</p>" +
      '<div class="grid2">' + h.field("name", "Full name *", v.name) + h.field("email", "Work email *", v.email, "email") + h.field("phone", "Mobile", v.phone, "tel") +
      h.select("roleId", "Role *", roleOptions(), v.roleId) + h.select("branchId", "Branch *", d.branches.map(function (b) { return [b.id, b.name]; }), v.branchId) +
      h.select("managerId", "Reports to", mgrs, v.managerId) + h.field("doj", "Date of joining *", v.doj, "date") + h.field("ctc", "Annual CTC (₹)", v.ctc || "", "number") + "</div>" +
      '<div id="salPrev" class="hint"></div><details' + (e0 ? "" : "") + '><summary>Statutory, bank & attendance details</summary><div class="grid2">' + h.field("pan", "PAN", v.pan) + h.field("uan", "UAN (PF)", v.uan) +
      h.field("acc", "Bank account no.", (v.bank || {}).acc) + h.field("ifsc", "IFSC", (v.bank || {}).ifsc) + h.field("deviceId", "Attendance machine ID", v.deviceId, "text", ' placeholder="auto"') +
      h.select("gender", "Gender", [["", "—"], ["F", "Female"], ["M", "Male"], ["O", "Other"]], v.gender) + "</div></details>" +
      '<div id="efHint" class="hint"></div><div id="efErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">' + (e0 ? "Save" : "Add employee") + "</button></div></form>";
    h.openModal(e0 ? "Edit " + e0.name : "Add employee", html, function (b) {
      var f = $("#ef", b).elements;
      function sal() {
        var c = Number(f.ctc.value), br = h.branch(f.branchId.value), r = h.role(f.roleId.value);
        if (!c) { $("#salPrev", b).innerHTML = r && r.ctcMin ? "Role band: " + h.lakh(r.ctcMin) + "–" + h.lakh(r.ctcMax) : ""; return; }
        var s = HR.pay.structure(c, br && br.city);
        var warn = r && r.ctcMin && (c < r.ctcMin || c > r.ctcMax) ? ' <span class="warn-text">· outside role band ' + h.lakh(r.ctcMin) + "–" + h.lakh(r.ctcMax) + "</span>" : "";
        $("#salPrev", b).innerHTML = "Monthly: Basic " + h.inr(s.basic) + " · HRA " + h.inr(s.hra) + " · Special " + h.inr(s.special) + " · <b>Gross " + h.inr(s.gross) + "</b>" + warn;
      }
      function mgrHint() {
        if (e0 && f.managerId.value) return;
        var m = HR.org.suggestManager(f.roleId.value, f.branchId.value, h.D(), id);
        if (m && !f.managerId.value) { f.managerId.value = m.id; $("#efHint", b).innerHTML = "✨ Manager suggested: <b>" + esc(m.name) + "</b> (same team). Change it if needed."; }
      }
      function code() { if (!e0) $("#codePrev", b).textContent = S.previewCode(f.branchId.value, f.doj.value); }
      $("#ef", b).addEventListener("change", function (ev) {
        var n = ev.target.name;
        if (n === "roleId") { mgrHint(); var r = h.role(f.roleId.value); if (r && !f.ctc.value && r.ctcMin) { f.ctc.value = Math.round((r.ctcMin + r.ctcMax) / 2 / 10000) * 10000; $("#efHint", b).innerHTML += " CTC set to the middle of the role band."; } }
        if (n === "branchId" || n === "doj") code();
        sal();
      });
      f.ctc.addEventListener("input", sal);
      sal();
      $("#ef", b).addEventListener("submit", function (ev) {
        ev.preventDefault();
        var o = { id: e0 && e0.id, name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), roleId: f.roleId.value, branchId: f.branchId.value, managerId: f.managerId.value,
          doj: f.doj.value, ctc: f.ctc.value, pan: f.pan.value.trim(), uan: f.uan.value.trim(), bank: { acc: f.acc.value.trim(), ifsc: f.ifsc.value.trim() }, deviceId: f.deviceId.value.trim(), gender: f.gender.value };
        var r = S.saveEmployee(o);
        if (!r.ok) { $("#efErr", b).innerHTML = h.errorBox(r.errors); return; }
        h.closeModal(); h.toast((e0 ? "Saved " : "Added ") + r.employee.code + " " + r.employee.name, "ok");
      });
    }, true);
  }

  function bulkForm() {
    var html = '<p class="hint">Paste rows from Excel or type one person per line. The system matches roles and branches, creates codes and picks managers.</p>' +
      '<label class="field"><span>name, email, phone, role, branch, CTC</span><textarea id="bulkText" rows="6" data-autofocus></textarea></label><button class="link small" type="button" id="bulkSample">Use sample list</button>' +
      '<div id="bulkPrev"></div><div id="bulkErr"></div><div class="form-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="bulkGo">Add all</button></div>';
    h.openModal("Bulk add people", html, function (b) {
      var rows = [];
      function prev() {
        rows = HR.org.parsePeopleList($("#bulkText", b).value, h.D());
        $("#bulkPrev", b).innerHTML = rows.length ? '<table class="mini"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Branch</th><th>CTC</th></tr></thead><tbody>' + rows.map(function (r) {
          var ro = h.role(r.roleId), br = h.branch(r.branchId);
          return "<tr><td>" + esc(r.name || "—") + '</td><td class="small">' + esc(r.email || "—") + "</td><td>" + (ro ? esc(ro.title) : '<span class="bad">not matched</span>') + "</td><td>" + esc(br ? br.name : "—") + "</td><td>" + (r.ctc ? h.lakh(r.ctc) : "—") + "</td></tr>";
        }).join("") + "</tbody></table>" : "";
      }
      $("#bulkText", b).addEventListener("input", prev);
      $("#bulkSample", b).addEventListener("click", function () { $("#bulkText", b).value = HR.seed.SAMPLE_PEOPLE; prev(); });
      $("#bulkGo", b).addEventListener("click", function () {
        prev(); if (!rows.length) return;
        var r = S.bulkAdd(rows);
        if (r.failed.length) {
          $("#bulkErr", b).innerHTML = h.errorBox(r.failed.map(function (f) { return (f.row.name || "A row") + ": " + f.errors.join(" "); }), r.added.length + " added. These need fixing:");
          $("#bulkText", b).value = r.failed.map(function (f) { var x = f.row; return [x.name, x.email, x.phone, (h.role(x.roleId) || {}).title || "", (h.branch(x.branchId) || {}).name || "", x.ctc].join(", "); }).join("\n"); prev();
        } else { h.closeModal(); h.toast(r.added.length + " people added with codes " + r.added.map(function (e) { return e.code; }).join(", "), "ok"); }
      });
    }, true);
  }

  /* ---------- profile ---------- */
  function profile(id) {
    var d = h.D(), e = h.emp(id), r = h.role(e.roleId), p = HR.org.rolePath(r, d), b = h.branch(e.branchId), m = h.emp(e.managerId);
    var reports = d.employees.filter(function (x) { return x.managerId === id && x.status !== "exited"; });
    var now = new Date(), att = HR.att.monthSummary(e, now.getFullYear(), now.getMonth(), d);
    var s = HR.pay.structure(e.ctc, b && b.city);
    var rev = d.reviews.filter(function (x) { return x.empId === id && x.period === HR.docs.quarterOf(); })[0];
    var sc = HR.docs.scorecard(r, rev ? rev.actuals : {});
    var letters = d.letters.filter(function (l) { return l.empId === id || (e.fromCandidate && l.candidateId === e.fromCandidate); }), hr = isHR();
    var items = d.issues.filter(function (x) { return x.empId === id && (!x.returnable || !x.returnedOn); }), incs = d.increments.filter(function (x) { return x.empId === id; }).sort(function (a, b) { return a.effective < b.effective ? 1 : -1; });
    var strip = att.days.map(function (x) { return '<i class="d d-' + x.code + '" title="' + x.key + ": " + (HR.att.CODES[x.code] || "") + '"></i>'; }).join("");
    var html = '<div class="prof-head">' + h.avatar(e.name) + '<div><h3>' + esc(e.name) + '</h3><span class="muted">' + esc(e.code) + " · " + esc(r ? r.title : "") + " · " + esc(b ? b.name : "") + "</span>" +
      (e.status === "exited" ? ' <span class="badge b-reject">Exited ' + esc(e.lwd || "") + "</span>" : "") + "</div></div>" +
      '<div class="prof-grid"><section><h4>Job</h4>' +
      row("Department", p.text) + row("Reports to", m ? m.name : "—") + row("Team", reports.length ? reports.length + " direct report(s)" : "—") + row("Joined", h.fmtShort(e.doj)) +
      row("Contact", (e.email || "") + (e.phone ? " · " + e.phone : "")) + row("Machine ID", e.deviceId || "—") + "</section>" +
      (!hr ? "" : "<section><h4>Pay</h4>" + row("Annual CTC", h.inr(e.ctc)) + row("Monthly gross", h.inr(s.gross)) + row("Basic / HRA", h.inr(s.basic) + " / " + h.inr(s.hra)) +
      row("PAN / UAN", (e.pan || '<span class="bad">missing</span>') + " / " + (e.uan || "—"), true) + row("Bank", e.bank && e.bank.acc ? "••••" + e.bank.acc.slice(-4) + " · " + e.bank.ifsc : '<span class="bad">missing</span>', true) +
        row("Increments", incs.length ? incs.map(function (x) { return h.lakh(x.oldCtc) + " → " + h.lakh(x.newCtc) + " (" + x.pct + "%) " + (x.status === "scheduled" ? "from " : "") + h.fmtShort(x.effective); }).join("<br>") : "—", true) + "</section>") +
      "<section><h4>Attendance — this month</h4><div class=\"strip\">" + strip + '</div><p class="small">' + att.present + " present · " + att.late + " late · " + att.absent + " absent · " + att.leave + " leave" + (att.missing ? " · " + att.missing + " missing punch" : "") + "</p>" +
      '<p class="small">Leave balance: CL ' + (e.leave.CL || 0) + " · SL " + (e.leave.SL || 0) + " · EL " + (e.leave.EL || 0) + "</p>" +
      (items.length ? '<p class="small">Items with them: ' + items.map(function (x) { return esc(x.item) + (x.qty > 1 ? " ×" + x.qty : "") + (x.returnable ? " ↩" : ""); }).join(", ") + "</p>" : "") + "</section>" +
      "<section><h4>Performance — " + HR.docs.quarterOf() + "</h4>" + (sc.overall != null ? '<p><b class="big">' + sc.overall + "</b> " + h.stars(sc.rating.stars) + ' <span class="small muted">' + sc.rating.label + "</span></p>" : '<p class="muted small">No KPI data yet.</p>') +
      '<p class="small muted">' + (r ? r.kras.map(function (k) { return esc(k.title) + " " + k.weight + "%"; }).join(" · ") : "") + "</p></section></div>" +
      (letters.length ? "<h4>Letters</h4><ul class=\"plain\">" + letters.map(function (l) { return '<li><button class="link" data-letter="' + l.id + '">' + esc(l.title) + '</button> <span class="muted small">' + h.fmtShort(l.createdAt) + "</span></li>"; }).join("") + "</ul>" : "") +
      (hr ? '<div class="form-actions">' + (e.status !== "exited" ? '<button class="btn btn-ghost danger-text" id="pExit">Exit employee</button>' : "") +
      '<button class="btn btn-ghost" id="pLetter">Generate letter</button><button class="btn btn-primary" id="pEdit">Edit</button></div>' : '<div class="form-actions"><button class="btn btn-primary" data-close>Close</button></div>');
    h.openModal(e.name, html, function (bx) {
      if (!hr) return;
      $("#pEdit", bx).addEventListener("click", function () { employeeForm(id); });
      $("#pLetter", bx).addEventListener("click", function () { if (HR.docsUI) HR.docsUI.letterForm({ empId: id, type: e.status === "exited" ? "experience" : "increment" }); });
      var ex = $("#pExit", bx); if (ex) ex.addEventListener("click", function () { exitForm(id); });
      $$("[data-letter]", bx).forEach(function (a) { a.addEventListener("click", function () { HR.docsUI.viewLetter(a.dataset.letter); }); });
    }, true);
  }
  function row(k, v, raw) { return '<div class="detail-row"><span>' + k + "</span><b>" + (raw ? v : esc(v)) + "</b></div>"; }

  function exitForm(id) {
    var e = h.emp(id), d = new Date(), back = HR.pol.toReturn(h.D(), id); d.setDate(d.getDate() + 30);
    h.openModal("Exit " + e.name, '<form id="xf">' + h.field("lwd", "Last working day *", HR.att.dkey(d), "date") + h.select("reason", "Reason", ["Resignation", "Retirement", "Termination", "End of contract"], "Resignation") +
      (back.length ? '<div class="warn">To collect before the last day: ' + back.map(function (x) { return "<b>" + esc(x.item) + "</b>" + (x.qty > 1 ? " ×" + x.qty : ""); }).join(", ") + ". Mark them returned in People › Items issued.</div>" : "") +
      '<p class="hint">After saving, generate the relieving and experience letters from Letters & policies.</p><div id="xfErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-danger">Confirm exit</button></div></form>', function (b) {
      $("#xf", b).addEventListener("submit", function (ev) {
        ev.preventDefault(); var f = ev.target.elements;
        var r = S.exitEmployee(id, f.lwd.value, f.reason.value);
        if (!r.ok) { $("#xfErr", b).innerHTML = h.errorBox(r.errors, "Can't exit yet"); return; }
        h.closeModal(); h.toast(e.name + " marked as exited · position is open again in Manpower plan");
      });
    });
  }

  function exportCsv() {
    var d = h.D(), rows = [["Code", "Name", "Email", "Phone", "Role", "Department", "Branch", "Manager", "Joined", "CTC", "Status"]];
    d.employees.forEach(function (e) { var dp = deptOf(e), m = h.emp(e.managerId); rows.push([e.code, e.name, e.email, e.phone, (h.role(e.roleId) || {}).title, dp && dp.name, (h.branch(e.branchId) || {}).name, m && m.name, e.doj, e.ctc, e.status]); });
    var csv = rows.map(function (r) { return r.map(function (x) { x = x == null ? "" : String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(","); }).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "employees.csv"; a.click();
  }

  function isHR() { var r = (S.user() || {}).role; return r === "HR Manager" || r === "HR Admin"; }

  /* ---------- items issued ---------- */
  var iq = { text: "" };
  function viewItems() {
    var d = h.D(), due = HR.pol.dueItems(d), noKit = d.roles.filter(function (r) { return !(r.kit || []).length; });
    var gone = d.employees.filter(function (e) { return e.status === "exited" && HR.pol.toReturn(d, e.id).length; });
    var reg = d.issues.slice().sort(function (a, b) { return a.issuedOn < b.issuedOn ? 1 : -1; }).filter(function (x) {
      var e = h.emp(x.empId); return !iq.text || ((e ? e.name + " " + e.code : "") + " " + x.item).toLowerCase().indexOf(iq.text.toLowerCase()) > -1;
    });
    function nextDue(x) { var e = h.emp(x.empId), r = e && h.role(e.roleId), k = r && (r.kit || []).filter(function (y) { return y.item === x.item; })[0]; return k && k.every ? HR.pol.addMonths(x.issuedOn, k.every) : ""; }
    return '<p class="muted">Each role lists what it gets and how often (Organization › Roles). The system works out who is due: joining kits, re-issues, and what to collect when someone leaves.</p>' +
      (noKit.length ? '<div class="card info-card small">' + noKit.length + " role(s) have no items set: " + noKit.slice(0, 6).map(function (r) { return esc(r.title); }).join(", ") + (noKit.length > 6 ? "…" : "") +
        ' <button class="btn btn-ghost btn-sm" id="kitFill">Fill suggested items</button></div>' : "") +
      (gone.length ? '<div class="warn card">⚠ To collect from people who left: ' + gone.map(function (e) { return "<b>" + esc(e.name) + "</b> (" + HR.pol.toReturn(d, e.id).map(function (x) { return esc(x.item); }).join(", ") + ")"; }).join(" · ") + "</div>" : "") +
      '<h3 class="sub">Due now (' + due.length + ')</h3>' +
      (due.length ? '<div class="card table-wrap"><table><thead><tr><th><input type="checkbox" id="dueAll" checked aria-label="Select all"></th><th>Employee</th><th>Item</th><th>Qty</th><th>Why</th></tr></thead><tbody>' +
        due.map(function (x, i) { var e = h.emp(x.empId); return '<tr><td><input type="checkbox" data-due="' + i + '" checked aria-label="Issue"></td><td>' + h.empLine(e) + "</td><td>" + esc(x.item) + "</td><td>" + x.qty + '</td><td class="small muted">' + (x.last ? HR.pol.everyLabel(x.every) + " · last " + h.fmtShort(x.last) : "Joining kit · joined " + h.fmtShort(e.doj)) + "</td></tr>"; }).join("") +
        '</tbody></table></div><div class="form-actions"><button class="btn btn-primary" id="issueDue">Issue selected</button></div>' : h.empty("Nothing due.", "Joining kits and re-issues appear here on their due date.")) +
      '<h3 class="sub">Register</h3><div class="toolbar"><input id="iSearch" type="search" placeholder="Search person or item…" value="' + esc(iq.text) + '"><button class="btn btn-ghost btn-sm" id="issueOne">+ Issue an item</button></div>' +
      '<div class="card table-wrap"><table><thead><tr><th>Employee</th><th>Item</th><th>Qty</th><th>Issued</th><th>Next due</th><th>Returnable</th></tr></thead><tbody>' +
      (reg.length ? reg.slice(0, 200).map(function (x) {
        var e = h.emp(x.empId), nd = nextDue(x);
        return "<tr><td>" + h.empLine(e) + "</td><td>" + esc(x.item) + "</td><td>" + x.qty + '</td><td class="small nowrap">' + h.fmtShort(x.issuedOn) + '</td><td class="small nowrap">' + (nd ? h.fmtShort(nd) : "—") + '</td><td class="small">' +
          (!x.returnable ? "—" : x.returnedOn ? "returned " + h.fmtShort(x.returnedOn) : '<button class="link small" data-ret="' + x.id + '">Mark returned</button>' + (e && e.status === "exited" ? ' <span class="bad">· left</span>' : "")) + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="muted">Nothing issued yet.</td></tr>') + "</tbody></table></div>";
  }
  function issueOneForm() {
    var d = h.D();
    h.openModal("Issue an item", '<form id="io"><div class="grid2">' + h.select("empId", "Employee *", [["", "Select…"]].concat(d.employees.filter(function (e) { return e.status === "active"; }).map(function (e) { return [e.id, e.name + " · " + e.code]; })), "") +
      h.field("item", "Item *", "", "text", ' list="itemList"') + h.field("qty", "Quantity", 1, "number") + h.field("on", "Issued on", HR.att.dkey(new Date()), "date") + "</div>" +
      '<label class="toggle"><input type="checkbox" name="ret"> Returnable (collect at exit)</label><datalist id="itemList">' + Object.keys(d.roles.reduce(function (o, r) { (r.kit || []).forEach(function (k) { o[k.item] = 1; }); return o; }, {})).map(function (k) { return "<option>" + esc(k) + "</option>"; }).join("") + "</datalist>" +
      '<div id="ioErr"></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Issue</button></div></form>', function (b) {
      var f = $("#io", b).elements;
      f.empId.addEventListener("change", function () { var e = h.emp(f.empId.value), r = e && h.role(e.roleId); if (r && r.kit && r.kit[0] && !f.item.value) { f.item.value = r.kit[0].item; f.qty.value = r.kit[0].qty; f.ret.checked = r.kit[0].returnable; } });
      f.item.addEventListener("change", function () { var e = h.emp(f.empId.value), r = e && h.role(e.roleId), k = r && (r.kit || []).filter(function (x) { return x.item.toLowerCase() === f.item.value.trim().toLowerCase(); })[0]; if (k) { f.qty.value = k.qty; f.ret.checked = k.returnable; } });
      $("#io", b).addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (!f.empId.value || !f.item.value.trim()) { $("#ioErr", b).innerHTML = h.errorBox(["Pick the employee and the item."]); return; }
        S.issueItems([{ empId: f.empId.value, item: f.item.value.trim(), qty: f.qty.value, returnable: f.ret.checked }], f.on.value); h.closeModal(); h.toast("Issued", "ok");
      });
    });
  }

  HR.views.people = {
    render: function () {
      var d = h.D(), hr = isHR(), locked = d.company.peopleLocked, t = hr ? h.sub("people", "dir") : "dir";
      return '<div class="view-head"><div><h2>People</h2><p class="muted">' + d.employees.filter(function (e) { return e.status === "active"; }).length + " active employees. Codes, managers and salary splits are filled in for you.</p></div>" +
        '<div class="btn-row">' + (hr && !locked ? '<button class="btn btn-ghost btn-sm" id="bulkAdd">Bulk add</button><button class="btn btn-primary btn-sm" id="addEmp">+ Employee</button>' : '<button class="btn btn-primary btn-sm" id="reqHire">Request a hire</button>') + "</div></div>" +
        (hr && !locked ? '<div class="card info-card small">📥 <b>Loading your existing team.</b> Add people directly or in bulk. When everyone is in, <button class="link" id="lockNow">close direct adding</button>: from then on, new people join only through an approved hiring request → job → offer → onboarding.</div>' : "") +
        (hr ? h.tabs("people", [["dir", "Directory"], ["items", "Items issued"]], t) : "") + (t === "items" ? viewItems() : viewDirectory());
    },
    mount: function (el) {
      var on = function (id, fn) { var x = $("#" + id, el); if (x) x.addEventListener("click", fn); };
      on("addEmp", function () { employeeForm(); });
      on("bulkAdd", bulkForm);
      on("reqHire", function () { if (HR.hiringUI) HR.hiringUI.requestForm(); });
      on("lockNow", function () { h.confirm("Close direct adding?", "New people will join only through approved hiring requests. HR can reopen it in Organization › Settings.", "Close it", function () { S.lockPeople(true); h.toast("Done · new people now come through hiring requests", "ok"); }); });
      on("pExport", exportCsv);
      on("kitFill", function () { var n = 0; h.D().roles.forEach(function (r) { if (!(r.kit || []).length) { var x = S.saveRole(Object.assign({}, r, { kit: HR.pol.guessKit(r.title) })); if (x.ok) n++; } }); h.toast("Suggested items set for " + n + " role(s) · edit in Organization › Roles", "ok"); });
      on("issueOne", issueOneForm);
      on("issueDue", function () {
        var due = HR.pol.dueItems(h.D()), pick = Array.prototype.slice.call(el.querySelectorAll("[data-due]")).filter(function (c) { return c.checked; }).map(function (c) { return due[+c.dataset.due]; });
        var r = S.issueItems(pick); h.toast(r.ok ? r.count + " item line(s) issued" : r.errors[0], r.ok ? "ok" : "");
      });
      var all = $("#dueAll", el); if (all) all.addEventListener("change", function () { el.querySelectorAll("[data-due]").forEach(function (c) { c.checked = all.checked; }); });
      var is = $("#iSearch", el); if (is) is.addEventListener("input", function (e) { iq.text = e.target.value; var pos = e.target.selectionStart; HR.ui.render(); var s = $("#iSearch"); s.focus(); s.setSelectionRange(pos, pos); });
      var ps = $("#pSearch", el); if (ps) ps.addEventListener("input", function (e) { q.text = e.target.value; var pos = e.target.selectionStart; HR.ui.render(); var s = $("#pSearch"); s.focus(); s.setSelectionRange(pos, pos); });
      ["pBranch", "pDept", "pStatus"].forEach(function (id) { var x = $("#" + id, el); if (x) x.addEventListener("change", function (e) { q[{ pBranch: "branch", pDept: "dept", pStatus: "status" }[id]] = e.target.value; HR.ui.render(); }); });
      el.addEventListener("click", function (e) {
        var rt = e.target.closest("[data-ret]"); if (rt) { S.returnItem(rt.dataset.ret); h.toast("Marked returned", "ok"); return; }
        var r = e.target.closest("[data-emp]"); if (r) profile(r.dataset.emp);
      });
      el.addEventListener("keydown", function (e) { var r = e.target.closest("[data-emp]"); if (r && e.key === "Enter") profile(r.dataset.emp); });
    }
  };

  /* ---------- Manpower plan ---------- */
  HR.views.manpower = {
    render: function () {
      var d = h.D(), mp = HR.org.manpower(d), issues = HR.org.spanIssues(d);
      var byDept = {};
      mp.forEach(function (m) { var p = HR.org.rolePath(m.role, d), k = p.department ? p.department.name : "Other"; byDept[k] = byDept[k] || { a: 0, f: 0 }; byDept[k].a += m.approved; byDept[k].f += m.filled; });
      var tA = mp.reduce(function (s, m) { return s + m.approved; }, 0), tF = mp.reduce(function (s, m) { return s + m.filled; }, 0);
      var costGap = mp.reduce(function (s, m) { return s + m.gap * ((m.role.ctcMin + m.role.ctcMax) / 2 || 0); }, 0);
      return '<div class="view-head"><div><h2>Manpower plan</h2><p class="muted">Approved positions (bandwidth) vs people in seat. Gaps become job openings in one click.</p></div></div>' +
        '<section class="kpis"><div class="kpi"><b>' + tA + "</b><span>Approved positions</span></div><div class=\"kpi\"><b>" + tF + '</b><span>Filled</span><em>' + (tA ? Math.round(tF / tA * 100) : 0) + "% of plan</em></div>" +
        '<div class="kpi"><b>' + (tA - tF) + '</b><span>Open positions</span></div><div class="kpi"><b>' + h.lakh(costGap) + "</b><span>Yearly cost to fill</span><em>at mid of role bands</em></div></section>" +
        (issues.length ? '<div class="warn card">⚠ Span of control: ' + issues.map(function (i) { return esc(i.manager.name) + " manages " + i.reports + " (role allows " + i.max + ")"; }).join(" · ") + "</div>" : "") +
        '<div class="dept-bars">' + Object.keys(byDept).map(function (k) { var x = byDept[k]; return '<div class="dept-bar"><span>' + esc(k) + "</span>" + h.bar(x.a ? x.f / x.a * 100 : 100, x.f < x.a ? "gap" : "") + '<span class="small">' + x.f + "/" + x.a + "</span></div>"; }).join("") + "</div>" +
        '<div class="card table-wrap"><table><thead><tr><th>Role</th><th>Department</th><th>Approved</th><th>Filled</th><th>Gap</th><th>Jobs / pipeline</th><th></th></tr></thead><tbody>' +
        mp.map(function (m) {
          var p = HR.org.rolePath(m.role, d);
          return "<tr><td><b>" + esc(m.role.title) + '</b></td><td class="small">' + esc(p.department ? p.department.name : "") + "</td><td>" + m.approved + "</td><td>" + m.filled + "</td><td>" +
            (m.gap ? '<span class="warn-text"><b>' + m.gap + "</b></span>" : m.over ? '<span class="bad">+' + m.over + " over</span>" : "✓") + '</td><td class="small">' + (m.openJobs ? m.openJobs + " open · " + m.pipeline + " in pipeline" : "—") +
            '</td><td class="right nowrap">' + (m.gap && !m.openJobs ? '<button class="btn btn-primary btn-sm" data-req="' + m.role.id + '">Open job</button> ' : "") + '<button class="btn btn-ghost btn-sm" data-bw="' + m.role.id + '">Bandwidth</button></td></tr>';
        }).join("") + "</tbody></table></div>";
    },
    mount: function (el) {
      el.addEventListener("click", function (e) {
        var t = e.target.closest("button"); if (!t) return;
        if (t.dataset.bw) HR.orgUI.roleForm(t.dataset.bw);
        if (t.dataset.req) { var j = S.jobFromRole(t.dataset.req); if (HR.hiringUI) HR.hiringUI.jobForm(null, j); }
      });
    }
  };

  HR.sgTypes.requisition = {
    label: "Open job", cls: "b-schedule",
    title: function (s) { var r = h.role(s.roleId); return r ? "Hire " + s.gap + " × " + esc(r.title) : ""; },
    change: function (s) {
      h.openModal("Change suggestion", '<p>' + esc(s.reason) + '</p><div class="form-actions"><button class="btn btn-ghost" id="rqDismiss">Not needed now</button><button class="btn btn-ghost" id="rqBw">Edit approved positions</button><button class="btn btn-primary" id="rqJob">Review job first</button></div>', function (b) {
        $("#rqDismiss", b).addEventListener("click", function () { S.dismiss(s.id, "requisition not needed now"); h.closeModal(); h.toast("Dismissed · logged"); });
        $("#rqBw", b).addEventListener("click", function () { HR.orgUI.roleForm(s.roleId); });
        $("#rqJob", b).addEventListener("click", function () { HR.hiringUI.jobForm(null, S.jobFromRole(s.roleId)); });
      });
    }
  };

  HR.sgTypes.kit = {
    label: "Items", cls: "b-short",
    title: function (s) { return "Issue items that are due (" + s.count + ")"; },
    change: function () { HR.ui.go("people", "items"); }
  };

  HR.people = { profile: profile, employeeForm: employeeForm };
})(window.HR = window.HR || {});
