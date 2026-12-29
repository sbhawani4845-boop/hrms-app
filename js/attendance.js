/* =========================================================
   Attendance & leave rules: device file parsing, daily status,
   month summary (for payroll LOP), leave checks.
   ========================================================= */
(function (HR) {
  "use strict";
  var E = HR.engine;

  var CODES = {
    P: "Present", L: "Late", HD: "Half day", A: "Absent", MP: "Missing punch", WO: "Weekly off", H: "Holiday",
    LV: "On leave", LWP: "Leave without pay", IN: "Checked in", NA: "Not joined", "-": ""
  };
  var LEAVE_TYPES = { CL: "Casual leave", SL: "Sick leave", EL: "Earned leave", LWP: "Leave without pay" };

  function pad(n) { return String(n).padStart(2, "0"); }
  function dkey(d) { d = new Date(d); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseKey(k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function mins(hhmm) { var p = String(hhmm).split(":"); return (+p[0]) * 60 + (+p[1] || 0); }
  function hm(d) { d = new Date(d); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }

  function isOff(dateKey, company, holidays) {
    var d = parseKey(dateKey);
    var h = (holidays || []).filter(function (x) { return x.date === dateKey; })[0];
    if (h) return { code: "H", label: h.name };
    if ((company.weeklyOff || [0]).indexOf(d.getDay()) > -1) return { code: "WO", label: "Weekly off" };
    return null;
  }

  function punchesByDay(data, empId) {
    var map = {};
    (data.punches || []).forEach(function (p) { if (p.empId !== empId) return; var k = dkey(p.at); (map[k] = map[k] || []).push(p.at); });
    Object.keys(map).forEach(function (k) { map[k].sort(); });
    return map;
  }

  function dayStatus(emp, dateKey, dayPunches, data, today) {
    today = today || dkey(new Date());
    var shift = E.findById(data.shifts, emp.shiftId) || data.shifts[0];
    if (emp.doj && dateKey < emp.doj) return { code: "NA" };
    var lv = (data.leaves || []).filter(function (l) { return l.empId === emp.id && l.status === "approved" && l.from <= dateKey && l.to >= dateKey; })[0];
    var off = isOff(dateKey, data.company, data.holidays);
    if (lv && !off) return { code: lv.type === "LWP" ? "LWP" : "LV", label: LEAVE_TYPES[lv.type], half: lv.half };
    if (off) return { code: off.code, label: off.label };
    var ps = dayPunches || [];
    if (dateKey > today) return { code: "-" };
    if (!ps.length) return { code: dateKey === today ? "-" : "A" };
    var inAt = ps[0], outAt = ps.length > 1 ? ps[ps.length - 1] : null;
    if (!outAt) return { code: dateKey === today ? "IN" : "MP", inAt: inAt };
    var hours = (new Date(outAt) - new Date(inAt)) / 3600000;
    var late = mins(hm(inAt)) > mins(shift.start) + (shift.graceMin || 0);
    var code = hours < (shift.halfDayHours || 4.5) ? "HD" : late ? "L" : "P";
    return { code: code, inAt: inAt, outAt: outAt, hours: Math.round(hours * 10) / 10, late: late };
  }

  function monthDays(year, month) { return new Date(year, month + 1, 0).getDate(); }

  function monthSummary(emp, year, month, data) {
    var map = punchesByDay(data, emp.id), today = dkey(new Date());
    var s = { days: [], present: 0, late: 0, half: 0, absent: 0, leave: 0, lwp: 0, wo: 0, holiday: 0, missing: 0, notJoined: 0, total: monthDays(year, month) };
    for (var d = 1; d <= s.total; d++) {
      var k = year + "-" + pad(month + 1) + "-" + pad(d);
      var st = dayStatus(emp, k, map[k], data, today);
      st.key = k; s.days.push(st);
      switch (st.code) {
        case "P": case "IN": s.present++; break;
        case "L": s.present++; s.late++; break;
        case "HD": s.half++; break;
        case "A": s.absent++; break;
        case "MP": s.missing++; break;
        case "LV": s.leave++; break;
        case "LWP": s.lwp++; break;
        case "WO": s.wo++; break;
        case "H": s.holiday++; break;
        case "NA": s.notJoined++; break;
      }
    }
    // LOP: absences + half of half-days + leave without pay. Missing punches are flagged, not cut.
    s.lopDays = s.absent + s.half * 0.5 + s.lwp;
    s.paidDays = s.total - s.notJoined - s.lopDays;
    return s;
  }

  /* ---------- device export file ---------- */
  // Accepts most biometric exports (ZKTeco / eSSL / generic): any line with an employee ID and a date-time.
  function parseDeviceFile(text, data) {
    var out = { punches: [], unmatched: {}, bad: 0, lines: 0 };
    var byDevice = {};
    data.employees.forEach(function (e) { if (e.deviceId) byDevice[String(e.deviceId)] = e; byDevice[String(e.code).toUpperCase()] = e; });
    String(text || "").split(/\r?\n/).forEach(function (line) {
      if (!line.trim()) return;
      out.lines++;
      var dt = line.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?/) ||
        line.match(/(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      if (!dt) { if (!/id|name|time|date/i.test(line)) out.bad++; return; }
      var y, mo, da;
      if (dt[1].length === 4) { y = +dt[1]; mo = +dt[2]; da = +dt[3]; } else { da = +dt[1]; mo = +dt[2]; y = +dt[3]; } // dd/mm/yyyy (India)
      var at = new Date(y, mo - 1, da, +dt[4], +dt[5], +(dt[6] || 0));
      var rest = line.replace(dt[0], " ");
      var tokens = rest.split(/[\s,;\t]+/).filter(Boolean);
      var emp = null, raw = "";
      for (var i = 0; i < tokens.length && !emp; i++) { var t = tokens[i].toUpperCase(); if (byDevice[t]) { emp = byDevice[t]; raw = t; } else if (!raw && /\d/.test(t)) raw = t; }
      if (!emp) { out.unmatched[raw || "?"] = (out.unmatched[raw || "?"] || 0) + 1; return; }
      out.punches.push({ empId: emp.id, at: at.toISOString() });
    });
    return out;
  }

  // Drop punches already stored (same employee within 1 minute)
  function newPunches(list, data) {
    var have = {};
    (data.punches || []).forEach(function (p) { have[p.empId + "|" + Math.round(new Date(p.at) / 60000)] = 1; });
    var out = [];
    list.forEach(function (p) { var k = p.empId + "|" + Math.round(new Date(p.at) / 60000); if (!have[k]) { have[k] = 1; out.push(p); } });
    return out;
  }

  /* ---------- leave ---------- */
  function leaveDays(from, to, company, holidays, half) {
    if (!from || !to || from > to) return 0;
    var n = 0;
    for (var d = parseKey(from); dkey(d) <= to; d.setDate(d.getDate() + 1)) if (!isOff(dkey(d), company, holidays)) n++;
    return half && n === 1 ? 0.5 : n;
  }

  function validateLeave(l, data) {
    var errs = [];
    if (!l.empId) errs.push("Pick the employee.");
    if (!l.type) errs.push("Pick a leave type.");
    if (!l.from || !l.to) errs.push("Pick the dates.");
    else if (l.from > l.to) errs.push("End date is before start date.");
    if (errs.length) return errs;
    var days = leaveDays(l.from, l.to, data.company, data.holidays, l.half);
    if (days === 0) errs.push("Those dates are all weekly offs or holidays.");
    var emp = E.findById(data.employees, l.empId), rule = HR.pol && HR.pol.leaveRules(data.company)[l.type];
    if (rule && rule.maxAtOnce && days > rule.maxAtOnce) errs.push(LEAVE_TYPES[l.type] + " can be at most " + rule.maxAtOnce + " day(s) at a time (leave rules). Split it or use Earned leave.");
    if (emp && l.type !== "LWP") {
      var bal = (emp.leave || {})[l.type] || 0;
      var pending = (data.leaves || []).filter(function (o) { return o.empId === l.empId && o.type === l.type && o.status === "pending" && o.id !== l.id; })
        .reduce(function (s, o) { return s + o.days; }, 0);
      if (days > bal - pending) errs.push("Not enough " + LEAVE_TYPES[l.type] + ": " + (bal - pending) + " day(s) left, " + days + " asked. Use Leave without pay for the rest.");
    }
    (data.leaves || []).forEach(function (o) {
      if (o.empId === l.empId && o.id !== l.id && o.status !== "rejected" && o.status !== "cancelled" && o.from <= l.to && o.to >= l.from)
        errs.push("Overlaps an existing " + o.type + " request (" + o.from + " to " + o.to + ").");
    });
    return errs;
  }

  HR.att = { CODES: CODES, LEAVE_TYPES: LEAVE_TYPES, dkey: dkey, parseKey: parseKey, hm: hm, mins: mins, isOff: isOff, punchesByDay: punchesByDay,
    dayStatus: dayStatus, monthSummary: monthSummary, monthDays: monthDays, parseDeviceFile: parseDeviceFile, newPunches: newPunches,
    leaveDays: leaveDays, validateLeave: validateLeave };
})(window.HR = window.HR || {});
