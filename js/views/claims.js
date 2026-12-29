/* =========================================================
   Expense claims UI: claim form (My space), approve / reject
   (Home, Payroll › Expense claims, inbox), claim limits.
   ========================================================= */
(function (HR) {
  "use strict";
  var h = HR.h, esc = h.esc, $ = h.$, E = HR.engine, S = HR.service, C = HR.claims;
  var filter = "pending";

  function D() { return h.D(); }
  function claims() { return D().claims || []; }
  function statusTag(c) {
    var cls = c.status === "pending" ? "warn" : c.status === "rejected" ? "bad-tag" : "ok";
    var txt = c.status === "paid" ? "paid · " + c.paidIn : c.status === "approved" ? "approved · next payroll" : c.status;
    return '<span class="tag ' + cls + '">' + esc(txt) + "</span>";
  }
  function checkTags(c) {
    return C.checks(c, D()).map(function (x) { return '<span class="tag ' + (x.level === "warn" ? "warn" : x.level === "ok" ? "ok" : "") + '">' + esc(x.text) + "</span>"; }).join(" ");
  }
  function pendingBadge() { var n = claims().filter(function (c) { return c.status === "pending"; }).length; return n ? " (" + n + ")" : ""; }

  // a compact row used on Home and in lists: who, what, how much, checks, actions
  function row(c, actions) {
    var e = h.emp(c.empId) || { name: "?" }, T = C.rules(D().company)[c.type] || { label: c.type };
    return '<div class="hq-row">' + h.avatar(e.name) + '<div class="hq-main"><b>' + esc(e.name) + '</b> <span class="muted small">' + esc(T.label) + " · " + h.fmtShort(c.date) + "</span>" +
      '<div class="small hq-note">' + esc(c.note) + (c.receipt || c.receiptName ? ' · <button class="link small" data-claim-open="' + c.id + '">📎 receipt</button>' : "") + "</div>" +
      '<div class="hq-tags">' + (c.status === "pending" ? checkTags(c) : statusTag(c)) + "</div></div>" +
      '<div class="hq-amt"><b>' + h.inr(c.amount) + "</b>" + (c.approvedAmount != null && c.approvedAmount !== c.amount && c.status !== "pending" && c.status !== "rejected" ? '<span class="small muted">paid ' + h.inr(c.approvedAmount) + "</span>" : "") + "</div>" +
      (actions && c.status === "pending" ? '<div class="hq-act"><button class="btn btn-primary btn-sm" data-claim-ok="' + c.id + '" title="Approve">✓</button><button class="btn btn-ghost btn-sm" data-claim-no="' + c.id + '" title="Reject">✕</button></div>' : "") + "</div>";
  }

  function claimForm(empId) {
    var d = D(), R = C.rules(d.company), today = HR.att.dkey(new Date());
    h.openModal("Claim an expense",
      '<form id="clf" class="form">' + h.select("type", "What for *", Object.keys(R).map(function (k) { return [k, R[k].label + " · up to " + C.limitText(R[k])]; }), "travel") +
      '<div class="grid2">' + h.field("date", "Date of expense *", today, "date", 'max="' + today + '"') + h.field("amount", "Amount (₹) *", "", "number", 'min="1" step="1" inputmode="decimal"') + "</div>" +
      h.field("note", "What was it for? *", "", "text", 'placeholder="e.g. Cab to client meeting at Hinjewadi"') +
      '<label class="field"><span>Bill / receipt <span class="muted small">(needed above ' + h.inr(C.RECEIPT_ABOVE) + ")</span></span><input type=\"file\" name=\"receipt\" accept=\"image/*,application/pdf\" capture=\"environment\"></label>" +
      '<p class="hint" id="clHint"></p><div id="clErr"></div>' +
      '<div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Submit claim</button></div></form>',
      function (b) {
        var f = $("#clf", b), file = null;
        function hint() {
          var c = { empId: empId, type: f.type.value, date: f.date.value || today, amount: Number(f.amount.value) || 0, id: "_new" }, r = R[c.type], u = C.used(d, c);
          var e = h.emp(empId), ap = e && h.emp(C.approverId(e, d));
          $("#clHint", b).innerHTML = "Limit " + C.limitText(r) + (r.per !== "claim" ? " · already claimed " + h.inr(u) : "") +
            (c.amount && c.amount + u > r.limit ? ' · <span class="warn-text">' + h.inr(c.amount + u - r.limit) + " over the limit; the approver may pay less</span>" : "") +
            " · goes to " + esc(ap ? ap.name : "HR") + " for approval, then paid with your salary.";
        }
        f.addEventListener("input", hint); f.addEventListener("change", hint); hint();
        f.receipt.addEventListener("change", function () {
          var x = f.receipt.files[0]; file = null; if (!x) return;
          if (x.size > 300 * 1024) { file = { name: x.name }; return; } // big files: keep the name, show the paper copy to HR
          var rd = new FileReader(); rd.onload = function () { file = { name: x.name, data: rd.result }; }; rd.readAsDataURL(x);
        });
        f.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var r = S.raiseClaim({ empId: empId, type: f.type.value, date: f.date.value, amount: f.amount.value, note: f.note.value.trim(), receiptName: file ? file.name : "", receipt: file && file.data ? file.data : "" });
          if (!r.ok) { $("#clErr", b).innerHTML = h.errorBox(r.errors); return; }
          h.closeModal(); h.toast("Claim submitted · " + h.inr(r.claim.amount), "ok");
        });
      });
  }

  function decideForm(id, rejecting) {
    var d = D(), c = E.findById(d.claims, id); if (!c) return;
    var e = h.emp(c.empId), T = C.rules(d.company)[c.type], sug = C.suggestedAmount(c, d);
    h.openModal((rejecting ? "Reject" : "Review") + " claim — " + e.name,
      '<div class="detail-row"><span>What for</span><b>' + esc(T.label) + '</b></div><div class="detail-row"><span>Date</span><b>' + HR.docs.fmtDay(c.date) + '</b></div>' +
      '<div class="detail-row"><span>Claimed</span><b>' + h.inr(c.amount) + '</b></div><div class="detail-row"><span>Note</span><b>' + esc(c.note) + "</b></div>" +
      '<div class="detail-row"><span>Receipt</span><b>' + (c.receipt ? (/^data:image/.test(c.receipt) ? '<img class="receipt" src="' + c.receipt + '" alt="Receipt">' : '<a href="' + c.receipt + '" download="' + esc(c.receiptName || "receipt") + '">' + esc(c.receiptName || "Download") + "</a>") : esc(c.receiptName || "none")) + "</b></div>" +
      '<p class="hq-tags">' + checkTags(c) + "</p>" +
      (c.status === "pending" ? '<form id="cdf" class="form">' + (rejecting ? "" : h.field("amount", "Approve amount (₹)", String(sug), "number", 'min="0" max="' + c.amount + '"')) +
        h.field("note", rejecting ? "Reason *" : "Note (needed if you approve less)", sug < c.amount && !rejecting ? "Capped at the " + C.limitText(T) + " limit" : "", "text") + '<div id="cdErr"></div>' +
        '<div class="form-actions"><button type="button" class="btn btn-ghost" id="cdReject">' + (rejecting ? "Reject claim" : "Reject") + "</button>" + (rejecting ? "" : '<button class="btn btn-primary">✓ Approve</button>') + "</div></form>"
        : '<p>' + statusTag(c) + (c.note2 ? ' <span class="muted small">' + esc(c.note2) + "</span>" : "") + '</p><div class="form-actions"><button class="btn btn-primary" data-close>Close</button></div>'),
      function (b) {
        var f = $("#cdf", b); if (!f) return;
        function done(r, msg) { if (!r.ok) { $("#cdErr", b).innerHTML = h.errorBox(r.errors); return; } h.closeModal(); h.toast(msg, "ok"); }
        f.addEventListener("submit", function (ev) { ev.preventDefault(); var r = S.decideClaim(id, true, f.note.value.trim(), f.amount.value); done(r, "Claim approved · " + h.inr(r.amount || 0) + " with the next payroll"); });
        $("#cdReject", b).addEventListener("click", function () {
          if (!rejecting && !f.note.value.trim()) { $("#cdErr", b).innerHTML = h.errorBox(["Add a reason, then press Reject."]); f.note.focus(); return; }
          done(S.decideClaim(id, false, f.note.value.trim()), "Claim rejected");
        });
      });
  }

  // one click: approve in full when it's clean; open the review when there is something to look at
  function quickApprove(id) {
    var d = D(), c = E.findById(d.claims, id); if (!c) return;
    if (C.suggestedAmount(c, d) < c.amount) { decideForm(id); return; }
    var r = S.decideClaim(id, true); h.toast(r.ok ? "Claim approved · paid with the next payroll" : r.errors[0], r.ok ? "ok" : "");
  }

  function myClaims(e) {
    var list = claims().filter(function (c) { return c.empId === e.id; }).sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
    var due = list.filter(function (c) { return c.status === "approved"; }).reduce(function (s, c) { return s + c.approvedAmount; }, 0);
    return '<section class="card"><div class="job-head"><b>Expense claims</b><button class="btn btn-ghost btn-sm" data-claim-new="' + e.id + '">Claim an expense</button></div>' +
      (due ? '<p class="small ok-text">' + h.inr(due) + " approved · comes with your next salary</p>" : "") +
      (list.length ? '<ul class="plain small">' + list.slice(0, 5).map(function (c) {
        return '<li><button class="link" data-claim-open="' + c.id + '">' + esc((C.TYPES[c.type] || {}).label || c.type) + "</button> · " + h.inr(c.amount) + " · " + h.fmtShort(c.date) + " " + statusTag(c) + (c.status === "rejected" && c.note2 ? ' <span class="muted">· ' + esc(c.note2) + "</span>" : "") + "</li>";
      }).join("") + "</ul>" : '<p class="muted small">Cab, travel, meals, phone bills: claim them here with a photo of the bill. Approved claims are paid with your salary.</p>') + "</section>";
  }

  function viewAll() {
    var d = D(), all = claims().slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }), R = C.rules(d.company);
    var sum = function (st, f) { return all.filter(function (c) { return c.status === st; }).reduce(function (s, c) { return s + (f ? c[f] : c.amount); }, 0); };
    var yr = String(new Date().getFullYear()), paidYr = all.filter(function (c) { return c.status === "paid" && (c.paidIn || "").slice(0, 4) === yr; }).reduce(function (s, c) { return s + c.approvedAmount; }, 0);
    var list = all.filter(function (c) { return filter === "all" || c.status === filter; });
    return '<section class="kpis">' +
      '<div class="kpi"><b>' + h.inr(sum("pending")) + "</b><span>Waiting for approval</span><em>" + all.filter(function (c) { return c.status === "pending"; }).length + " claim(s)</em></div>" +
      '<div class="kpi"><b>' + h.inr(sum("approved", "approvedAmount")) + "</b><span>To pay in next payroll</span><em>added to salaries automatically</em></div>" +
      '<div class="kpi"><b>' + h.inr(paidYr) + "</b><span>Paid in " + yr + "</span><em>not taxed (reimbursement)</em></div></section>" +
      '<div class="toolbar"><div class="seg" role="group" aria-label="Show">' + [["pending", "Waiting"], ["approved", "To pay"], ["paid", "Paid"], ["rejected", "Rejected"], ["all", "All"]].map(function (x) { return '<button data-clfilter="' + x[0] + '" aria-pressed="' + (filter === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<button class="btn btn-ghost btn-sm" data-claim-rules="1">Claim limits</button></div>' +
      (list.length ? '<div class="card hq-list">' + list.map(function (c) { return row(c, true); }).join("") + "</div>" : h.empty("Nothing here.", filter === "pending" ? "No claims waiting. Employees claim from My space; managers approve their team's claims." : "No claims in this list.")) +
      '<p class="muted small">Limits: ' + Object.keys(R).map(function (k) { return esc(R[k].label) + " " + C.limitText(R[k]); }).join(" · ") + ". Bills needed above " + h.inr(C.RECEIPT_ABOVE) + ". Claims older than 90 days are not accepted.</p>";
  }

  function rulesForm() {
    var R = C.rules(D().company);
    h.openModal("Claim limits", '<form id="crf" class="form"><table class="lr"><thead><tr><th>Type</th><th>Limit (₹)</th><th>Per</th></tr></thead><tbody>' +
      Object.keys(R).map(function (k) { return "<tr><td>" + esc(R[k].label) + '</td><td><input type="number" class="mid" min="0" name="l_' + k + '" value="' + R[k].limit + '"></td><td><select name="p_' + k + '">' +
        [["claim", "claim"], ["month", "month"], ["year", "year"]].map(function (p) { return '<option value="' + p[0] + '"' + (R[k].per === p[0] ? " selected" : "") + ">" + p[1] + "</option>"; }).join("") + "</select></td></tr>"; }).join("") +
      '</tbody></table><p class="hint">A claim over its limit is still allowed; the approver sees a warning and the suggested amount.</p><div class="form-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save limits</button></div></form>',
      function (b) {
        $("#crf", b).addEventListener("submit", function (ev) {
          ev.preventDefault(); var f = ev.target, out = {};
          Object.keys(R).forEach(function (k) { out[k] = { limit: Math.max(0, Number(f["l_" + k].value) || 0), per: f["p_" + k].value }; });
          var r = S.saveClaimRules(out); h.closeModal(); h.toast(r.ok ? "Claim limits saved" : r.errors[0], r.ok ? "ok" : "");
        });
      });
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-claim-ok],[data-claim-no],[data-claim-open],[data-claim-new],[data-claim-rules],[data-clfilter]"); if (!t) return;
    if (t.dataset.claimOk) quickApprove(t.dataset.claimOk);
    else if (t.dataset.claimNo) decideForm(t.dataset.claimNo, true);
    else if (t.dataset.claimOpen) decideForm(t.dataset.claimOpen);
    else if (t.dataset.claimNew) claimForm(t.dataset.claimNew);
    else if (t.dataset.claimRules) rulesForm();
    else if (t.dataset.clfilter) { filter = t.dataset.clfilter; HR.ui.render(); }
  });

  HR.sgTypes.claim = {
    label: "Claim", cls: "b-offer",
    title: function (s) { var e = h.emp(s.empId); return "Approve " + esc(e ? e.name : "") + "'s expense claim"; },
    change: function (s) { decideForm(s.claimId); }
  };

  HR.claimsUI = { claimForm: claimForm, decideForm: decideForm, quickApprove: quickApprove, row: row, myClaims: myClaims, viewAll: viewAll, pendingBadge: pendingBadge };
})(window.HR = window.HR || {});
