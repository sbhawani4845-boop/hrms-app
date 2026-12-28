/* =========================================================
   HRMS store + service layer.
   - store: persistence (localStorage today; swap for fetch() to a backend later)
   - service: every workflow action. The UI only calls HR.service.*
   Each action validates first, writes, then logs to the audit trail.
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine;
  var data = null, key = "bs-hrms-try", listeners = [];

  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function nowIso() { return new Date().toISOString(); }

  var store = {
    init: function (mode) {
      key = mode === "demo" ? "bs-hrms-demo" : "bs-hrms-try";
      var raw = null;
      if (mode !== "demo") { try { raw = JSON.parse(localStorage.getItem(key)); } catch (e) { raw = null; } }
      data = raw && raw.version === HR.seed.VERSION ? raw : HR.seed.build();
      store.save();
    },
    reset: function () { data = HR.seed.build(); store.save(); },
    get: function () { return data; },
    save: function () {
      try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) { /* storage full or blocked: keep in memory */ }
      listeners.forEach(function (fn) { fn(); });
    },
    onChange: function (fn) { listeners.push(fn); }
  };

  function user() { return E.findById(data.users, data.currentUser) || data.users[0]; }
  function log(action, detail) {
    data.audit.unshift({ id: uid("a"), at: nowIso(), by: user().name, action: action, detail: detail });
  }
  function cand(id) { return E.findById(data.candidates, id); }
  function job(id) { return E.findById(data.jobs, id); }
  function closeSuggestions(candidateId, status, exceptId) {
    data.suggestions.forEach(function (s) {
      if (s.candidateId === candidateId && s.status === "pending" && s.id !== exceptId) { s.status = status; s.resolvedAt = nowIso(); s.resolvedBy = user().name; }
    });
  }
  function fmt(iso) { return HR.fmtDate ? HR.fmtDate(iso) : iso; }

  /* ----- suggestion builders (also used by the seed) ----- */
  function suggestDecision(c) {
    var j = job(c.jobId), r = E.score(c, j), d = E.decide(r.score);
    c.match = { score: r.score, reason: r.reason };
    data.suggestions.unshift({ id: uid("s"), type: d, candidateId: c.id, jobId: c.jobId, score: r.score,
      reason: r.reason, status: "pending", createdAt: nowIso() });
  }
  function suggestSchedule(c) {
    var j = job(c.jobId); if (!j) return null;
    var slots = E.freeSlots(c.id, j.panel, data, { limit: 4 });
    if (!slots.length) {
      data.suggestions.unshift({ id: uid("s"), type: "schedule", candidateId: c.id, jobId: c.jobId, start: null, panel: j.panel.slice(),
        reason: "No common free slot in the next 14 days. Pick a time manually.", status: "pending", createdAt: nowIso() });
      return null;
    }
    var s = { id: uid("s"), type: "schedule", candidateId: c.id, jobId: c.jobId, start: slots[0], panel: j.panel.slice(),
      reason: E.slotReason(slots, j.panel, data), status: "pending", createdAt: nowIso() };
    data.suggestions.unshift(s);
    return s;
  }

  var service = {
    setUser: function (id) { data.currentUser = id; store.save(); },

    /* ----- jobs ----- */
    saveJob: function (j) {
      j.skills = (j.skills || []).map(function (s) { return s.trim(); }).filter(Boolean);
      j.minExp = j.minExp === "" ? "" : Number(j.minExp);
      var errs = E.validateJob(j, data.jobs);
      if (errs.length) return { ok: false, errors: errs };
      if (j.id) {
        var cur = job(j.id); Object.assign(cur, j);
        // re-score candidates of this job so match % stays correct
        data.candidates.forEach(function (c) { if (c.jobId === j.id) { var r = E.score(c, cur); c.match = { score: r.score, reason: r.reason }; } });
        log("Edited job", cur.title + " · " + cur.location);
      } else {
        j.id = uid("j"); j.status = "open"; j.createdAt = nowIso(); data.jobs.push(j);
        log("Created job", j.title + " · " + j.location);
      }
      store.save();
      return { ok: true, job: j };
    },

    /* ----- candidates ----- */
    saveCandidate: function (c, auto) {
      c.phone = E.normPhone(c.phone);
      c.exp = c.exp === "" || c.exp == null ? 0 : Number(c.exp);
      var errs = E.validateCandidate(c, data.candidates);
      if (errs.length) return { ok: false, errors: errs };
      if (c.id) {
        var cur = cand(c.id); Object.assign(cur, c);
        var r = E.score(cur, job(cur.jobId)); cur.match = { score: r.score, reason: r.reason };
        log("Edited candidate", cur.name);
        store.save();
        return { ok: true, candidate: cur };
      }
      c.id = uid("c"); c.stage = "Applied"; c.createdAt = nowIso();
      data.candidates.push(c);
      var autoList = Object.keys(auto || {}).filter(function (k) { return auto[k]; });
      log("Added candidate", c.name + " for " + job(c.jobId).title + (autoList.length ? " · auto-filled: " + autoList.join(", ") : ""));
      suggestDecision(c);
      store.save();
      return { ok: true, candidate: c, suggestion: data.suggestions[0] };
    },

    moveStage: function (id, stage, note) {
      var c = cand(id); if (!c || c.stage === stage) return { ok: true };
      var from = c.stage;
      if (stage === "Interview" && !service.nextInterview(id)) return { ok: false, needSchedule: true };
      c.stage = stage;
      closeSuggestions(id, "dismissed");
      if (stage === "Rejected" || stage === "Applied") {
        data.interviews.forEach(function (iv) { if (iv.candidateId === id && iv.status === "scheduled" && new Date(iv.start) > new Date()) iv.status = "cancelled"; });
      }
      log("Moved stage", c.name + ": " + from + " → " + stage + (note ? " · " + note : ""));
      if (stage === "Shortlisted") suggestSchedule(c);
      store.save();
      return { ok: true };
    },

    nextInterview: function (candidateId) {
      return data.interviews.filter(function (iv) { return iv.candidateId === candidateId && iv.status === "scheduled"; })
        .sort(function (a, b) { return new Date(a.start) - new Date(b.start); })[0] || null;
    },

    /* ----- interviews ----- */
    schedule: function (candidateId, start, panel, opts) {
      opts = opts || {};
      var c = cand(candidateId);
      var existing = opts.rescheduleId ? E.findById(data.interviews, opts.rescheduleId) : null;
      var iv = { id: existing ? existing.id : uid("i"), candidateId: candidateId, jobId: c.jobId, panel: panel, start: start, status: "scheduled" };
      var errs = E.validateInterview(iv, data);
      if (errs.length) return { ok: false, errors: errs };
      if (existing) {
        var old = existing.start; existing.start = start; existing.panel = panel;
        log("Rescheduled interview", c.name + ": " + fmt(old) + " → " + fmt(start));
      } else {
        iv.createdAt = nowIso(); data.interviews.push(iv);
        log(opts.via || "Scheduled interview", c.name + " · " + fmt(start) + " · panel: " + panelNames(panel));
      }
      if (c.stage !== "Interview") c.stage = "Interview";
      closeSuggestions(candidateId, opts.changed ? "changed" : "approved", null);
      store.save();
      return { ok: true, interview: existing || iv };
    },

    cancelInterview: function (id) {
      var iv = E.findById(data.interviews, id); if (!iv) return;
      iv.status = "cancelled";
      var c = cand(iv.candidateId);
      log("Cancelled interview", c.name + " · " + fmt(iv.start));
      if (c.stage === "Interview" && !service.nextInterview(c.id)) { c.stage = "Shortlisted"; suggestSchedule(c); }
      store.save();
    },

    /* ----- suggestions ----- */
    pending: function () { return data.suggestions.filter(function (s) { return s.status === "pending"; }); },

    approve: function (sid) {
      var s = E.findById(data.suggestions, sid); if (!s || s.status !== "pending") return { ok: false };
      var c = cand(s.candidateId);
      if (s.type === "schedule") {
        if (!s.start) return { ok: false, errors: ["No slot suggested. Pick a time."] };
        var r = service.schedule(c.id, s.start, s.panel, { via: "Approved suggestion: interview" });
        if (!r.ok) return r;
        return { ok: true, msg: "Interview booked for " + c.name };
      }
      var stage = s.type === "shortlist" ? "Shortlisted" : "Rejected";
      s.status = "approved"; s.resolvedAt = nowIso(); s.resolvedBy = user().name;
      c.stage = stage;
      log("Approved suggestion: " + s.type, c.name + " · " + s.score + "% match");
      if (stage === "Shortlisted") suggestSchedule(c);
      if (stage === "Rejected") closeSuggestions(c.id, "dismissed");
      store.save();
      return { ok: true, msg: c.name + (stage === "Shortlisted" ? " shortlisted · interview slot suggested" : " rejected") };
    },

    // Change a shortlist/reject suggestion to a different decision
    changeDecision: function (sid, stage, note) {
      var s = E.findById(data.suggestions, sid); if (!s) return { ok: false };
      var c = cand(s.candidateId);
      s.status = "changed"; s.resolvedAt = nowIso(); s.resolvedBy = user().name; s.changedTo = stage;
      log("Changed suggestion", c.name + ": suggested " + s.type + " → " + stage + (note ? " · " + note : ""));
      if (stage !== c.stage) {
        c.stage = stage;
        if (stage === "Shortlisted") suggestSchedule(c);
      }
      store.save();
      return { ok: true };
    },

    approveAll: function () {
      var done = 0, failed = 0;
      // decisions first, then schedules (approving a shortlist adds a schedule suggestion we leave for review)
      service.pending().slice().forEach(function (s) { var r = service.approve(s.id); r.ok ? done++ : failed++; });
      return { done: done, failed: failed };
    }
  };

  function panelNames(ids) { return ids.map(function (id) { var p = E.findById(data.panel, id); return p ? p.name : id; }).join(", "); }

  HR.store = store;
  HR.service = service;
  HR._internal = { suggestDecision: suggestDecision, suggestSchedule: suggestSchedule, setData: function (d) { data = d; }, uid: uid, panelNames: panelNames };
})(window.HR = window.HR || {});
