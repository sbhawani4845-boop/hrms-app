/* =========================================================
   Users & access (live app, HR only): invite people, set roles,
   link each account to its employee record.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, $$ = h.$$;
  var ROLES = ["HR Manager", "HR Admin", "Recruiter", "Manager", "Employee"];
  var cache = null; // { members, invites }

  function B() { return HR.backend; }
  function load() {
    return Promise.all([B().members.list(), B().members.invites()]).then(function (r) {
      cache = { members: r[0], invites: r[1] };
      // keep the app's user list (names in the audit log, role checks) in step
      var d = h.D(), meId = B().me().user_id;
      d.users = r[0].map(function (m) { return { id: m.user_id, name: m.name || m.email, email: m.email, role: m.role, empId: m.employee_id || "" }; });
      var mine = r[0].filter(function (m) { return m.user_id === meId; })[0];
      if (mine) { B().me().role = mine.role; B().me().employee_id = mine.employee_id; }
      HR.ui.render();
    }).catch(function (e) { h.toast("Couldn't load users: " + (e.message || e)); });
  }
  function roleFor(e, d) { return d.employees.some(function (x) { return x.managerId === e.id && x.status === "active"; }) ? "Manager" : "Employee"; }
  function empOptions(d, sel) {
    return '<option value="">— not linked —</option>' + d.employees.filter(function (e) { return e.status === "active"; }).map(function (e) {
      return '<option value="' + e.id + '"' + (e.id === sel ? " selected" : "") + ">" + esc(e.name) + " · " + esc(e.code) + "</option>";
    }).join("");
  }
  function roleOptions(sel) { return ROLES.map(function (r) { return '<option' + (r === sel ? " selected" : "") + ">" + r + "</option>"; }).join(""); }
  function uninvited(d) {
    var taken = {};
    cache.members.forEach(function (m) { taken[m.email.toLowerCase()] = 1; if (m.employee_id) taken["e:" + m.employee_id] = 1; });
    cache.invites.forEach(function (i) { taken[i.email.toLowerCase()] = 1; if (i.employee_id) taken["e:" + i.employee_id] = 1; });
    return d.employees.filter(function (e) { return e.status === "active" && e.email && !taken[e.email.toLowerCase()] && !taken["e:" + e.id]; });
  }

  HR.views.access = {
    render: function () {
      var head = '<div class="view-head"><div><h2>Users & access</h2><p class="muted">Invite people by email. They sign up with that email and land in your company with the right role — no codes to send.</p></div></div>';
      if (!cache) { load(); return head + '<div class="card muted">Loading users…</div>'; }
      var d = h.D(), meId = B().me().user_id, todo = uninvited(d);
      return head +
        '<div class="card info-card small">Share this link with the people you invite: <b>' + esc(B().appUrl()) + '</b> <button class="link small" id="copyLink">Copy</button><br>' +
        "HR roles see everything. A Manager sees their team's attendance, leave and reviews; a Recruiter sees hiring; an Employee sees only My space. Salary, PAN and bank details are visible to HR and the person only.</div>" +
        (todo.length ? '<div class="card form-card"><b>' + todo.length + ' employee(s) with an email have no access yet.</b> <span class="muted small">Managers get the Manager role, everyone else Employee.</span> <button class="btn btn-primary btn-sm" id="inviteAll">Invite all ' + todo.length + "</button></div>" : "") +
        '<form id="invForm" class="card form-card"><b>Invite one person</b><div class="grid2">' +
        '<label class="field"><span>Link to employee</span><select name="employee_id">' + empOptions(d, "") + "</select></label>" +
        '<label class="field"><span>Email *</span><input name="email" type="email" required></label>' +
        '<label class="field"><span>Name</span><input name="name"></label>' +
        '<label class="field"><span>Role</span><select name="role">' + roleOptions("Employee") + "</select></label></div>" +
        '<div id="invErr"></div><div class="form-actions"><button class="btn btn-primary">Send invite</button></div></form>' +
        '<h3 class="sub">People with access (' + cache.members.length + ')</h3><div class="card table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Employee record</th><th></th></tr></thead><tbody>' +
        cache.members.map(function (m) {
          var self = m.user_id === meId;
          return "<tr><td><b>" + esc(m.name || "—") + "</b>" + (self ? ' <span class="tag">you</span>' : "") + '</td><td class="small">' + esc(m.email) + "</td>" +
            '<td><select data-mrole="' + m.user_id + '"' + (self ? " disabled title=\"Ask another HR user to change your role\"" : "") + ">" + roleOptions(m.role) + "</select></td>" +
            '<td><select data-memp="' + m.user_id + '">' + empOptions(d, m.employee_id) + "</select></td>" +
            '<td class="right">' + (self ? "" : '<button class="link small danger-text" data-mdel="' + m.user_id + '" data-name="' + esc(m.name || m.email) + '">Remove</button>') + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        (cache.invites.length ? '<h3 class="sub">Invited, not signed up yet (' + cache.invites.length + ')</h3><div class="card table-wrap"><table><tbody>' +
          cache.invites.map(function (i) { var e = h.emp(i.employee_id); return "<tr><td>" + esc(i.name || (e && e.name) || "—") + '</td><td class="small">' + esc(i.email) + "</td><td>" + esc(i.role) + '</td><td class="small muted">' + h.fmtAgo(i.created_at) + '</td><td class="right"><button class="link small" data-icancel="' + esc(i.email) + '">Cancel</button></td></tr>'; }).join("") +
          "</tbody></table></div>" : "");
    },
    mount: function (el) {
      if (!cache) return;
      var d = h.D(), f = $("#invForm", el);
      f.elements.employee_id.addEventListener("change", function () {
        var e = h.emp(f.elements.employee_id.value); if (!e) return;
        if (e.email) f.elements.email.value = e.email; f.elements.name.value = e.name; f.elements.role.value = roleFor(e, d);
      });
      f.addEventListener("submit", function (ev) {
        ev.preventDefault(); var x = f.elements, email = x.email.value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $("#invErr", el).innerHTML = h.errorBox(["Enter a valid email."]); return; }
        if (cache.members.some(function (m) { return m.email.toLowerCase() === email.toLowerCase(); })) { $("#invErr", el).innerHTML = h.errorBox(["This person already has access."]); return; }
        B().members.invite({ email: email, name: x.name.value.trim(), role: x.role.value, employee_id: x.employee_id.value }).then(function () {
          h.toast("Invited " + email + " · ask them to sign up with this email", "ok"); load();
        }, function (e) { $("#invErr", el).innerHTML = h.errorBox([e.message || String(e)]); });
      });
      el.addEventListener("click", function (ev) {
        var t = ev.target.closest("button"); if (!t) return;
        if (t.id === "copyLink") { (navigator.clipboard ? navigator.clipboard.writeText(B().appUrl()) : Promise.reject()).then(function () { h.toast("Link copied", "ok"); }, function () { h.toast(B().appUrl()); }); }
        if (t.id === "inviteAll") {
          var list = uninvited(d).map(function (e) { return { email: e.email, name: e.name, role: roleFor(e, d), employee_id: e.id }; });
          B().members.invite(list).then(function () { h.toast(list.length + " people invited", "ok"); load(); }, function (e) { h.toast("Invite failed: " + (e.message || e)); });
        }
        if (t.dataset.icancel) B().members.cancelInvite(t.dataset.icancel).then(load, function (e) { h.toast(e.message || String(e)); });
        if (t.dataset.mdel) h.confirm("Remove " + t.dataset.name + "?", "They can no longer sign in to this company. Their employee record stays.", "Remove", function () {
          B().members.remove(t.dataset.mdel).then(function () { h.toast("Access removed"); load(); }, function (e) { h.toast(e.message || String(e)); });
        }, true);
      });
      el.addEventListener("change", function (ev) {
        var t = ev.target, id = t.dataset.mrole || t.dataset.memp; if (!id) return;
        var patch = t.dataset.mrole ? { role: t.value } : { employee_id: t.value || null };
        B().members.update(id, patch).then(function () { h.toast("Saved", "ok"); load(); }, function (e) { h.toast("Not saved: " + (e.message || e)); load(); });
      });
    }
  };
})(window.HR = window.HR || {});
