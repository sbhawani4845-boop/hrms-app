/* =========================================================
   Sign-in screens for the live app: sign in, create account,
   forgot / new password, create company, pick company.
   ========================================================= */
(function (HR) {
  "use strict";
  var B = HR.backend, esc, box, ready = null, recovering = false;

  function $(s) { return box.querySelector(s); }
  function shell(title, sub, body) {
    box.innerHTML = '<div class="auth-card card"><div class="auth-brand"><span class="logo-mark">BS</span><b>Business Solution HRMS</b></div>' +
      "<h2>" + title + "</h2>" + (sub ? '<p class="muted">' + sub + "</p>" : "") + body +
      '<div class="auth-foot small"><a href="?mode=demo">Watch the demo</a> · <a href="?mode=try">Try without an account</a></div></div>';
    box.hidden = false; document.body.classList.add("auth-open");
    var f = box.querySelector("input"); if (f) f.focus();
  }
  function field(name, label, type, extra) { return '<label class="field"><span>' + label + '</span><input name="' + name + '" type="' + (type || "text") + '"' + (extra || "") + "></label>"; }
  function err(text) { var e = $("#authErr"); if (e) e.innerHTML = text ? '<div class="errors" role="alert">' + esc(text) + "</div>" : ""; }
  function busy(btn, on, label) { btn.disabled = on; if (label) btn.textContent = label; }
  function nice(e) {
    var m = (e && e.message) || String(e);
    if (/Invalid login/i.test(m)) return "Wrong email or password.";
    if (/Email not confirmed/i.test(m)) return "Please confirm your email first — open the link we sent you, then sign in.";
    if (/already registered/i.test(m)) return "This email already has an account. Sign in instead.";
    if (/Password should be/i.test(m)) return "Use at least 8 characters for the password.";
    return m;
  }

  function signIn(note) {
    shell("Sign in", note || "Use the email your company invited, or create an account to set up a new company.",
      '<form id="fIn">' + field("email", "Email", "email", ' autocomplete="email" required') + field("password", "Password", "password", ' autocomplete="current-password" required') +
      '<div id="authErr"></div><button class="btn btn-primary auth-btn">Sign in</button></form>' +
      '<p class="small auth-links"><button class="link" id="toUp">Create an account</button> · <button class="link" id="toForgot">Forgot password?</button></p>');
    $("#toUp").onclick = signUp; $("#toForgot").onclick = forgot;
    $("#fIn").onsubmit = function (e) {
      e.preventDefault(); var f = e.target.elements, b = e.target.querySelector("button"); err(""); busy(b, true, "Signing in…");
      B.auth.signIn(f.email.value.trim(), f.password.value).then(afterSignIn, function (x) { busy(b, false, "Sign in"); err(nice(x)); });
    };
  }

  function signUp() {
    shell("Create your account", "Setting up a new company, or joining one that invited you? Both start here.",
      '<form id="fUp">' + field("name", "Your name", "text", ' autocomplete="name" required') + field("email", "Work email", "email", ' autocomplete="email" required') +
      field("password", "Password (8+ characters)", "password", ' autocomplete="new-password" minlength="8" required') +
      '<div id="authErr"></div><button class="btn btn-primary auth-btn">Create account</button></form>' +
      '<p class="small auth-links">Already have an account? <button class="link" id="toIn">Sign in</button></p>');
    $("#toIn").onclick = function () { signIn(); };
    $("#fUp").onsubmit = function (e) {
      e.preventDefault(); var f = e.target.elements, b = e.target.querySelector("button"); err(""); busy(b, true, "Creating…");
      B.auth.signUp(f.name.value.trim(), f.email.value.trim(), f.password.value).then(function (r) {
        if (r.session) return afterSignIn();
        shell("Check your email", "We sent a confirmation link to <b>" + esc(f.email.value.trim()) + "</b>. Open it on this device, then sign in.",
          '<button class="btn btn-primary auth-btn" id="toIn2">Go to sign in</button>');
        $("#toIn2").onclick = function () { signIn(); };
      }, function (x) { busy(b, false, "Create account"); err(nice(x)); });
    };
  }

  function forgot() {
    shell("Reset your password", "We'll email you a link to set a new password.",
      '<form id="fFg">' + field("email", "Email", "email", ' autocomplete="email" required') + '<div id="authErr"></div><button class="btn btn-primary auth-btn">Send reset link</button></form>' +
      '<p class="small auth-links"><button class="link" id="toIn">Back to sign in</button></p>');
    $("#toIn").onclick = function () { signIn(); };
    $("#fFg").onsubmit = function (e) {
      e.preventDefault(); var b = e.target.querySelector("button"); err(""); busy(b, true, "Sending…");
      B.auth.resetPassword(e.target.elements.email.value.trim()).then(function () { signIn("If that email has an account, a reset link is on its way."); }, function (x) { busy(b, false, "Send reset link"); err(nice(x)); });
    };
  }

  function newPassword() {
    recovering = true;
    shell("Set a new password", "", '<form id="fNp">' + field("password", "New password (8+ characters)", "password", ' autocomplete="new-password" minlength="8" required') +
      '<div id="authErr"></div><button class="btn btn-primary auth-btn">Save password</button></form>');
    $("#fNp").onsubmit = function (e) {
      e.preventDefault(); var b = e.target.querySelector("button"); err(""); busy(b, true, "Saving…");
      B.auth.updatePassword(e.target.elements.password.value).then(function () { recovering = false; afterSignIn(); }, function (x) { busy(b, false, "Save password"); err(nice(x)); });
    };
  }

  function createCompany(name) {
    shell("Set up your company", "You'll be its HR Manager. Next, a 4-step setup creates your structure, roles, branches and people.",
      '<form id="fCo">' + field("company", "Company name", "text", ' required placeholder="e.g. Sunrise Technologies"') +
      '<div id="authErr"></div><button class="btn btn-primary auth-btn">Create company</button></form>' +
      '<p class="small muted">Joining an existing company instead? Ask your HR to invite <b>this email</b>, then sign in again.</p>' +
      '<p class="small auth-links"><button class="link" id="out">Sign out</button></p>');
    $("#out").onclick = signOut;
    $("#fCo").onsubmit = function (e) {
      e.preventDefault(); var b = e.target.querySelector("button"); err(""); busy(b, true, "Creating…");
      B.createCompany(e.target.elements.company.value.trim(), name).then(function (cid) { return openCompany(cid); }, function (x) { busy(b, false, "Create company"); err(nice(x)); });
    };
  }

  function pickCompany(list) {
    shell("Choose a company", "", '<div class="pick">' + list.map(function (c) {
      return '<button class="pick-card" data-cid="' + c.company_id + '"><b>' + esc(c.company_name) + '</b><span class="muted small">' + esc(c.role) + "</span></button>";
    }).join("") + '</div><p class="small auth-links"><button class="link" id="out">Sign out</button></p>');
    box.querySelectorAll("[data-cid]").forEach(function (b) { b.onclick = function () { openCompany(b.dataset.cid); }; });
    $("#out").onclick = signOut;
  }

  function loading(text) { shell(text || "Loading…", "", '<div class="auth-spin"></div>'); }

  function afterSignIn() {
    if (recovering) return;
    loading("Signing you in…");
    return B.acceptInvites().catch(function () { return 0; }).then(function () { return B.companies(); }).then(function (list) {
      if (!list.length) return B.auth.user().then(function (u) { createCompany((u.user_metadata && u.user_metadata.name) || ""); });
      var last = null; try { last = localStorage.getItem("bs-hrms-company"); } catch (e) {}
      var pick = list.filter(function (c) { return c.company_id === last; })[0] || (list.length === 1 ? list[0] : null);
      if (!pick) return pickCompany(list);
      return openCompany(pick.company_id);
    }).catch(function (x) { signIn(); err(nice(x)); });
  }

  function openCompany(cid) {
    loading("Opening your company…");
    return B.open(cid).then(function (data) {
      box.hidden = true; box.innerHTML = ""; document.body.classList.remove("auth-open");
      var r = ready; ready = null; if (r) r(data); else HR.store.initWith(data, B.queue);
    }).catch(function (x) { signIn(); err(nice(x)); });
  }

  function signOut() { B.auth.signOut().then(function () { location.href = location.pathname; }); }

  function notConfigured() {
    shell("Backend not connected yet", "This copy of the app has no database settings. Add your Supabase project URL and anon key to <code>js/config.js</code> (see README).",
      '<a class="btn btn-primary auth-btn" href="?mode=try">Use the test version</a>');
  }

  HR.auth = {
    // Show sign-in, then call onReady(data) once a company is open
    start: function (onReady) {
      esc = HR.h.esc;
      box = document.getElementById("auth");
      ready = onReady;
      if (!B.configured()) return notConfigured();
      loading();
      var fromResetLink = /type=recovery/.test(location.hash);
      B.auth.onChange(function (event) { if (event === "PASSWORD_RECOVERY" && !recovering) newPassword(); });
      B.auth.session().then(function (s) {
        if (recovering) return;
        if (s && fromResetLink) return newPassword();
        if (s) afterSignIn(); else signIn();
      }, function (x) { signIn(); err(nice(x)); });
    },
    signOut: signOut,
    switchCompany: function () {
      B.flush().catch(function () {}).then(function () { try { localStorage.removeItem("bs-hrms-company"); } catch (e) {} location.reload(); });
    }
  };
})(window.HR = window.HR || {});
