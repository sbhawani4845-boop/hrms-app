/* =========================================================
   Expense claims: rules only (no DOM).
   An employee claims an expense, the manager (or HR) approves,
   the amount is paid with the next payroll as a reimbursement.
   The system checks limits, duplicates, receipts and leave days.
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine;

  // limit: amount; per: "claim" | "month" | "year"
  var TYPES = {
    travel: { label: "Travel (tickets, cab, hotel)", limit: 15000, per: "claim" },
    conveyance: { label: "Local conveyance / fuel", limit: 4000, per: "month" },
    meals: { label: "Business meals", limit: 1500, per: "claim" },
    phone: { label: "Mobile & internet", limit: 1500, per: "month" },
    medical: { label: "Medical", limit: 15000, per: "year" },
    other: { label: "Other", limit: 5000, per: "claim" }
  };
  var RECEIPT_ABOVE = 500, MAX_AGE_DAYS = 90;

  function rules(company) {
    var out = {}, c = (company && company.claimRules) || {};
    Object.keys(TYPES).forEach(function (k) { out[k] = Object.assign({}, TYPES[k], c[k] || {}); });
    return out;
  }
  function inr(n) { return HR.docs.inr(n); }
  function sameWindow(a, b, per) { return per === "month" ? a.slice(0, 7) === b.slice(0, 7) : per === "year" ? a.slice(0, 4) === b.slice(0, 4) : false; }

  // how much of the limit is already used (approved + pending claims, excluding this one)
  function used(data, c) {
    var r = rules(data.company)[c.type]; if (!r || r.per === "claim") return 0;
    return (data.claims || []).filter(function (o) {
      return o.id !== c.id && o.empId === c.empId && o.type === c.type && o.status !== "rejected" && sameWindow(o.date, c.date, r.per);
    }).reduce(function (s, o) { return s + (o.status === "approved" || o.status === "paid" ? o.approvedAmount : o.amount); }, 0);
  }
  function limitText(r) { return inr(r.limit) + (r.per === "claim" ? " a claim" : r.per === "month" ? " a month" : " a year"); }

  // hard errors block the claim; checks are shown to the approver
  function validate(c, data) {
    var errs = [], r = rules(data.company)[c.type], today = HR.att.dkey(new Date());
    if (!r) errs.push("Pick what the expense was for.");
    if (!(Number(c.amount) > 0)) errs.push("Enter the amount.");
    if (!c.date) errs.push("Enter the date of the expense.");
    else if (c.date > today) errs.push("The expense date can't be in the future.");
    else if ((HR.att.parseKey(today) - HR.att.parseKey(c.date)) / 86400000 > MAX_AGE_DAYS) errs.push("Claims must be made within " + MAX_AGE_DAYS + " days of the expense.");
    if (!String(c.note || "").trim()) errs.push("Add a line on what it was for.");
    if (r && Number(c.amount) > RECEIPT_ABOVE && !c.receipt && !c.receiptName) errs.push("Attach the bill or receipt (needed above " + inr(RECEIPT_ABOVE) + ").");
    var dup = (data.claims || []).filter(function (o) { return o.id !== c.id && o.empId === c.empId && o.type === c.type && o.date === c.date && Number(o.amount) === Number(c.amount) && o.status !== "rejected"; })[0];
    if (dup) errs.push("You already claimed " + inr(c.amount) + " for this on " + HR.docs.fmtDay(c.date) + ".");
    return errs;
  }

  function checks(c, data) {
    var out = [], r = rules(data.company)[c.type]; if (!r) return out;
    var u = used(data, c), total = u + Number(c.amount);
    if (total > r.limit) out.push({ level: "warn", text: "Over the limit of " + limitText(r) + (u ? " (" + inr(u) + " already claimed)" : "") + " · suggest approving " + inr(Math.max(0, r.limit - u)) });
    var lv = (data.leaves || []).filter(function (l) { return l.empId === c.empId && l.status === "approved" && l.from <= c.date && l.to >= c.date; })[0];
    if (lv && (c.type === "travel" || c.type === "meals" || c.type === "conveyance")) out.push({ level: "warn", text: "On leave that day (" + lv.type + ")" });
    if (c.date && HR.att.isOff(c.date, data.company, data.holidays) && c.type !== "phone" && c.type !== "medical") out.push({ level: "info", text: "Expense on a weekly off / holiday" });
    if (!out.length) out.push({ level: "ok", text: "Within limit · receipt " + (c.receipt || c.receiptName ? "attached" : "not needed") });
    return out;
  }
  function suggestedAmount(c, data) {
    var r = rules(data.company)[c.type]; if (!r) return Number(c.amount);
    return Math.max(0, Math.min(Number(c.amount), r.limit - used(data, c)));
  }

  // who approves: the employee's manager; HR if there is none
  function approverId(emp, data) {
    var m = emp && E.findById(data.employees, emp.managerId);
    return m && m.status === "active" ? m.id : null;
  }

  // approved, not yet paid, approved on or before the end of the payroll month
  function dueInRun(data, empId, monthKey) {
    var end = monthKey + "-31T23:59:59";
    return (data.claims || []).filter(function (c) { return c.empId === empId && c.status === "approved" && !c.paidIn && (c.decidedAt || "") <= end; });
  }

  HR.claims = { TYPES: TYPES, RECEIPT_ABOVE: RECEIPT_ABOVE, rules: rules, used: used, limitText: limitText, validate: validate, checks: checks,
    suggestedAmount: suggestedAmount, approverId: approverId, dueInRun: dueInRun };
})(window.HR = window.HR || {});
