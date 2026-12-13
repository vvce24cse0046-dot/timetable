/* ============================================================
   core.js  —  shared brain of the timetable app
   Runs in the browser (window.TimetableCore) AND in Node
   (require('../../frontend/js/core')), so the scheduler, room
   assignment and lookup tables exist in exactly one place.

   Every function takes a plain "data" object:
   { settings, sections, teachers, rooms, allotments, timetable }
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TimetableCore = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- small helpers ---------- */
  function uid() { return 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function mapById(arr) {
    const m = {};
    (arr || []).forEach(x => { m[x.id] = x; });
    return m;
  }

  function sortedSections(data) {
    return (data.sections || []).slice().sort((a, b) => (a.year - b.year) || a.label.localeCompare(b.label));
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- time / periods ---------- */
  function toMin(hhmm) { const p = String(hhmm).split(':').map(Number); return p[0] * 60 + p[1]; }

  function fmtMin(min) {
    const h = Math.floor(min / 60), m = min % 60;
    const ap = h >= 12 ? 'pm' : 'am';
    let h12 = h % 12; if (h12 === 0) h12 = 12;
    return h12 + ':' + String(m).padStart(2, '0') + ap;
  }

  function overlaps(s1, e1, s2, e2) { return s1 < e2 && e1 > s2; }

  // Splits the college day into 1-hour periods and skips the breaks.
  function computePeriods(settings) {
    const start = toMin(settings.startTime), end = toMin(settings.endTime);
    const breaks = [
      { label: 'Short Break', start: toMin(settings.shortBreak.start), end: toMin(settings.shortBreak.end) },
      { label: 'Lunch', start: toMin(settings.lunchBreak.start), end: toMin(settings.lunchBreak.end) }
    ].filter(b => b.end > b.start).sort((a, b) => a.start - b.start);

    const periods = [];
    const breaksAfter = [];
    let cur = start, guard = 0;
    while (cur + 60 <= end && guard < 100) {
      guard++;
      const hit = breaks.find(b => overlaps(cur, cur + 60, b.start, b.end));
      if (hit) {
        breaksAfter.push({ afterIndex: periods.length - 1, label: hit.label, start: hit.start, end: hit.end });
        cur = hit.end;
        continue;
      }
      periods.push({ start: cur, end: cur + 60 });
      cur += 60;
    }
    return { periods, breaksAfter };
  }

  function buildColumns(periodsInfo) {
    const cols = [];
    periodsInfo.periods.forEach((p, i) => {
      cols.push({ type: 'period', idx: i, start: p.start, end: p.end });
      const brk = periodsInfo.breaksAfter.find(b => b.afterIndex === i);
      if (brk) cols.push({ type: 'break', label: brk.label });
    });
    return cols;
  }

  /* ---------- sample data ---------- */
  function exampleData() {
    const roomDefs = [
      ['Room 101', 'classroom'], ['Room 102', 'classroom'], ['Room 103', 'classroom'],
      ['Room 201', 'classroom'], ['Room 202', 'classroom'], ['Room 203', 'classroom'],
      ['Lab 1', 'lab'], ['Lab 2', 'lab']
    ];
    const rooms = roomDefs.map(([name, type]) => ({ id: uid(), name, type }));
    const roomByName = {}; rooms.forEach(r => { roomByName[r.name] = r.id; });

    const sec = (year, label, room) => ({ id: uid(), year, label, roomId: roomByName[room] });
    const sections = [
      sec(1, '1A', 'Room 101'), sec(1, '1B', 'Room 102'), sec(1, '1C', 'Room 103'),
      sec(2, '2A', 'Room 201'), sec(2, '2B', 'Room 202'), sec(2, '2C', 'Room 203')
    ];
    const teachers = ['Dr. Mehta', 'Prof. Iyer', 'Ms. Rao', 'Mr. Khan'].map(name => ({ id: uid(), name }));
    const byLabel = {}; sections.forEach(s => { byLabel[s.label] = s.id; });
    const byName = {}; teachers.forEach(t => { byName[t.name] = t.id; });
    const allot = (label, subject, type, hours, teacherName) => ({
      id: uid(), sectionId: byLabel[label], subject, type, hours, teacherId: byName[teacherName]
    });
    const allotments = [];
    ['1A', '1B', '1C'].forEach(l => {
      allotments.push(allot(l, 'Design & Algorithms', 'theory', 3, 'Dr. Mehta'));
      allotments.push(allot(l, 'Design & Algorithms Lab', 'lab', 2, 'Dr. Mehta'));
      allotments.push(allot(l, 'Data Structures', 'theory', 4, 'Prof. Iyer'));
      allotments.push(allot(l, 'Communication Skills', 'theory', 2, 'Ms. Rao'));
    });
    ['2A', '2B', '2C'].forEach(l => {
      allotments.push(allot(l, 'Operating Systems', 'theory', 4, 'Mr. Khan'));
      allotments.push(allot(l, 'Operating Systems Lab', 'lab', 2, 'Mr. Khan'));
      allotments.push(allot(l, 'Database Systems', 'theory', 3, 'Prof. Iyer'));
      allotments.push(allot(l, 'Soft Skills', 'theory', 2, 'Ms. Rao'));
    });
    return { sections, teachers, rooms, allotments };
  }

  /* ============================================================
     SCHEDULER
     Theory = 1-hour units, lab = 2-hour blocks.
     Hard rules: no teacher/section double-booking.
     Soft rule (best effort): a teacher gets a gap between classes.
     ============================================================ */
  function buildUnits(allotments) {
    const units = [];
    allotments.forEach(a => {
      if (!a.sectionId || !a.teacherId || !a.subject) return;
      if (a.type === 'lab') {
        const blocks = Math.max(1, Math.ceil((Number(a.hours) || 1) / 2));
        for (let i = 0; i < blocks; i++) units.push({ allotmentId: a.id, sectionId: a.sectionId, teacherId: a.teacherId, length: 2 });
      } else {
        const n = Math.max(1, Number(a.hours) || 1);
        for (let i = 0; i < n; i++) units.push({ allotmentId: a.id, sectionId: a.sectionId, teacherId: a.teacherId, length: 1 });
      }
    });
    return units;
  }

  // Returns { grids, unplaced, generatedAt } or { error }
  function generateSchedule(data) {
    const periods = computePeriods(data.settings).periods;
    const days = data.settings.days;
    const sections = data.sections || [];
    const teachers = data.teachers || [];

    if (periods.length === 0 || days.length === 0)
      return { error: 'No teaching periods fit in the configured hours — check the timing settings.' };

    const adj = i => i >= 0 && i + 1 < periods.length && periods[i].end === periods[i + 1].start;

    const baseUnits = buildUnits(data.allotments || []);
    if (baseUnits.length === 0)
      return { error: 'No complete subject rows yet — each one needs a section, subject name and teacher.' };

    // two DIFFERENT sessions back-to-back for the same teacher = one violation
    function countConsecViolations(tGrid) {
      let n = 0;
      Object.keys(tGrid).forEach(tid => {
        days.forEach(day => {
          const occ = tGrid[tid][day];
          for (let i = 0; i < periods.length - 1; i++)
            if (occ[i] && occ[i + 1] && adj(i) && occ[i] !== occ[i + 1]) n++;
        });
      });
      return n;
    }
    const computeScore = (unplaced, tGrid) => unplaced.length * 1000 + countConsecViolations(tGrid);

    // A lab's own two periods may touch; only the neighbours outside the block are checked.
    function wouldViolateGap(unit, day, start, tGrid) {
      const before = start - 1;
      if (before >= 0 && adj(before) && tGrid[unit.teacherId][day][before] !== null) return true;
      const after = start + unit.length;
      if (after < periods.length && adj(start + unit.length - 1) && tGrid[unit.teacherId][day][after] !== null) return true;
      return false;
    }

    let best = null, bestScore = Infinity;
    const ATTEMPTS = 120;

    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const sectionGrid = {};
      sections.forEach(s => {
        sectionGrid[s.id] = {};
        days.forEach(d => { sectionGrid[s.id][d] = new Array(periods.length).fill(null); });
      });
      const teacherGrid = {};
      teachers.forEach(t => {
        teacherGrid[t.id] = {};
        days.forEach(d => { teacherGrid[t.id][d] = new Array(periods.length).fill(null); });
      });
      const sameDayUsed = {};

      const order = shuffle(baseUnits.filter(u => u.length === 2))
        .concat(shuffle(baseUnits.filter(u => u.length === 1)));
      const unplaced = [];

      order.forEach(unit => {
        if (!sectionGrid[unit.sectionId] || !teacherGrid[unit.teacherId]) { unplaced.push(unit.allotmentId); return; }

        const starts = [];
        days.forEach(day => {
          for (let i = 0; i < periods.length; i++) {
            if (unit.length === 1) starts.push({ day, start: i });
            else if (adj(i)) starts.push({ day, start: i });
          }
        });

        const preferred = [], fallback = [];
        shuffle(starts).forEach(c => {
          const key = unit.sectionId + '|' + c.day + '|' + unit.allotmentId;
          (sameDayUsed[key] ? fallback : preferred).push(c);
        });
        const sortByGap = arr => arr.slice().sort((a, b) =>
          (wouldViolateGap(unit, a.day, a.start, teacherGrid) ? 1 : 0) -
          (wouldViolateGap(unit, b.day, b.start, teacherGrid) ? 1 : 0));
        const tryList = sortByGap(preferred).concat(sortByGap(fallback));

        let placed = false;
        for (const cand of tryList) {
          let ok = true;
          for (let k = 0; k < unit.length; k++) {
            const idx = cand.start + k;
            if (sectionGrid[unit.sectionId][cand.day][idx] !== null) { ok = false; break; }
            if (teacherGrid[unit.teacherId][cand.day][idx] !== null) { ok = false; break; }
          }
          if (!ok) continue;
          for (let k = 0; k < unit.length; k++) {
            const idx = cand.start + k;
            sectionGrid[unit.sectionId][cand.day][idx] = unit.allotmentId;
            teacherGrid[unit.teacherId][cand.day][idx] = unit.allotmentId;
          }
          sameDayUsed[unit.sectionId + '|' + cand.day + '|' + unit.allotmentId] = true;
          placed = true;
          break;
        }
        if (!placed) unplaced.push(unit.allotmentId);
      });

      const score = computeScore(unplaced, teacherGrid);
      if (score < bestScore) { bestScore = score; best = { grids: sectionGrid, unplaced }; }
      if (bestScore === 0) break;
    }

    const unplacedCount = {};
    best.unplaced.forEach(id => { unplacedCount[id] = (unplacedCount[id] || 0) + 1; });
    return { grids: best.grids, unplaced: unplacedCount, generatedAt: Date.now() };
  }

  /* ============================================================
     ROOM ASSIGNMENT  (derived from the timetable, never stored)
     Returns { "sectionId|day|periodIdx": roomId | null }
     ============================================================ */
  function assignRooms(data) {
    const result = {};
    if (!data.timetable || !data.timetable.grids) return result;
    const rooms = data.rooms || [];
    const labRooms = rooms.filter(r => r.type === 'lab');
    const classRooms = rooms.filter(r => r.type !== 'lab');
    const periods = computePeriods(data.settings).periods;
    const allot = mapById(data.allotments);
    const secs = sortedSections(data);

    data.settings.days.forEach(day => {
      for (let idx = 0; idx < periods.length; idx++) {
        const used = new Set();
        const todo = [];

        secs.forEach(s => {
          const g = data.timetable.grids[s.id];
          if (!g || !g[day]) return;
          const aid = g[day][idx];
          if (!aid) return;
          const a = allot[aid];
          if (!a) return;
          const key = s.id + '|' + day + '|' + idx;

          // 2nd hour of a lab keeps the room of the 1st hour
          if (a.type === 'lab' && idx > 0 && g[day][idx - 1] === aid && periods[idx - 1].end === periods[idx].start) {
            const prev = result[s.id + '|' + day + '|' + (idx - 1)];
            if (prev && !used.has(prev)) { result[key] = prev; used.add(prev); return; }
          }
          todo.push({ s, a, key });
        });

        // labs choose first (they are the pickiest)
        todo.sort((x, y) => (y.a.type === 'lab' ? 1 : 0) - (x.a.type === 'lab' ? 1 : 0));

        todo.forEach(({ s, a, key }) => {
          const free = r => !used.has(r.id);
          let pick = null;
          if (a.type === 'lab') {
            pick = labRooms.find(free) || rooms.find(free);
          } else {
            const home = rooms.find(r => r.id === s.roomId);
            pick = (home && free(home) ? home : null) || classRooms.find(free) || rooms.find(free);
          }
          result[key] = pick ? pick.id : null;
          if (pick) used.add(pick.id);
        });
      }
    });
    return result;
  }

  /* ============================================================
     SESSIONS  — one row per class (a 2-hour lab = ONE session)
     ============================================================ */
  function buildSessions(data) {
    const periods = computePeriods(data.settings).periods;
    const days = data.settings.days;
    const roomOf = assignRooms(data);
    const allot = mapById(data.allotments);
    const teachers = mapById(data.teachers);
    const rooms = mapById(data.rooms);
    const sessions = [];

    sortedSections(data).forEach(s => {
      const g = data.timetable && data.timetable.grids ? data.timetable.grids[s.id] : null;
      if (!g) return;
      days.forEach(day => {
        const row = g[day] || [];
        for (let i = 0; i < periods.length; i++) {
          const aid = row[i];
          if (!aid) continue;
          const a = allot[aid];
          if (!a) continue;
          let end = i;
          if (a.type === 'lab' && i + 1 < periods.length && row[i + 1] === aid && periods[i].end === periods[i + 1].start) end = i + 1;
          const roomId = roomOf[s.id + '|' + day + '|' + i] || null;
          sessions.push({
            sectionId: s.id, section: s.label, day, start: i, end,
            time: fmtMin(periods[i].start) + ' - ' + fmtMin(periods[end].end),
            allotId: aid, subject: a.subject, type: a.type,
            teacherId: a.teacherId || '',
            teacher: a.teacherId && teachers[a.teacherId] ? teachers[a.teacherId].name : '—',
            roomId, room: roomId && rooms[roomId] ? rooms[roomId].name : ''
          });
          i = end;
        }
      });
    });

    // per-period lookup maps
    const byRoom = {}, byTeacher = {};
    sessions.forEach(se => {
      for (let i = se.start; i <= se.end; i++) {
        const rid = roomOf[se.sectionId + '|' + se.day + '|' + i] || null;
        const cell = { se, rid };
        if (rid) {
          byRoom[rid] = byRoom[rid] || {};
          byRoom[rid][se.day] = byRoom[rid][se.day] || [];
          byRoom[rid][se.day][i] = cell;
        }
        if (se.teacherId) {
          byTeacher[se.teacherId] = byTeacher[se.teacherId] || {};
          byTeacher[se.teacherId][se.day] = byTeacher[se.teacherId][se.day] || [];
          byTeacher[se.teacherId][se.day][i] = cell;
        }
      }
    });
    return { periods, roomOf, sessions, byRoom, byTeacher };
  }

  function slotAt(map, id, day, idx) {
    return map[id] && map[id][day] && map[id][day][idx] ? map[id][day][idx] : null;
  }

  /* ============================================================
     SPREADSHEET-STYLE ROWS  (used by the Lookup tab AND Excel)
     ============================================================ */
  function filterRows(rows, opts) {
    opts = opts || {};
    const q = String(opts.search || '').trim().toLowerCase();
    return rows.filter(r => {
      if (opts.day && r.day !== opts.day) return false;
      if (q && !Object.keys(r).map(k => r[k]).join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  }

  const typeLabel = t => (t === 'lab' ? 'Lab' : 'Theory');
  const roomTypeLabel = r => (r.type === 'lab' ? 'Lab' : 'Classroom');

  // Which classroom has which class, professor and subject
  function classroomRows(data, opts) {
    const ctx = buildSessions(data);
    const days = data.settings.days;
    const rooms = data.rooms || [];
    const rIdx = id => { const i = rooms.findIndex(r => r.id === id); return i < 0 ? 9999 : i; };
    const roomById = mapById(rooms);
    const rows = [];

    ctx.sessions.slice()
      .sort((a, b) => rIdx(a.roomId) - rIdx(b.roomId) || days.indexOf(a.day) - days.indexOf(b.day) || a.start - b.start)
      .forEach(se => {
        rows.push({
          classroom: se.roomId ? se.room : (rooms.length ? 'No room free' : 'Not assigned'),
          roomType: se.roomId ? roomTypeLabel(roomById[se.roomId]) : '',
          day: se.day, time: se.time, section: se.section, subject: se.subject,
          classType: typeLabel(se.type), professor: se.teacher
        });
      });

    const usedRooms = new Set(ctx.sessions.map(se => se.roomId).filter(Boolean));
    rooms.forEach(r => {
      if (!usedRooms.has(r.id))
        rows.push({ classroom: r.name, roomType: roomTypeLabel(r), day: '-', time: '-', section: '-', subject: '-', classType: '-', professor: 'Not used this week' });
    });
    return filterRows(rows, opts);
  }

  // Which professor teaches where, what and when
  function professorRows(data, opts) {
    const ctx = buildSessions(data);
    const days = data.settings.days;
    const teachers = data.teachers || [];
    const tIdx = id => { const i = teachers.findIndex(t => t.id === id); return i < 0 ? 9999 : i; };
    const rooms = data.rooms || [];
    const rows = [];

    ctx.sessions.slice()
      .sort((a, b) => tIdx(a.teacherId) - tIdx(b.teacherId) || days.indexOf(a.day) - days.indexOf(b.day) || a.start - b.start)
      .forEach(se => {
        rows.push({
          professor: se.teacher, day: se.day, time: se.time, section: se.section, subject: se.subject,
          classType: typeLabel(se.type),
          classroom: se.roomId ? se.room : (rooms.length ? 'No room free' : 'Not assigned')
        });
      });

    const usedT = new Set(ctx.sessions.map(se => se.teacherId).filter(Boolean));
    teachers.forEach(t => {
      if (!usedT.has(t.id))
        rows.push({ professor: t.name, day: '-', time: '-', section: '-', subject: '-', classType: '-', classroom: 'No classes this week' });
    });
    return filterRows(rows, opts);
  }

  // Snapshot for one day + period (periodIdx starts at 0)
  function liveRows(data, day, periodIdx, opts) {
    const ctx = buildSessions(data);
    const p = ctx.periods[periodIdx];
    if (!p || data.settings.days.indexOf(day) < 0) return null;
    const rooms = data.rooms || [];
    const q = String((opts && opts.search) || '').trim().toLowerCase();
    const keep = r => !q || Object.keys(r).map(k => r[k]).join(' ').toLowerCase().includes(q);

    const roomRowsOut = rooms.map(r => {
      const c = slotAt(ctx.byRoom, r.id, day, periodIdx);
      return {
        classroom: r.name, roomType: roomTypeLabel(r), status: c ? 'In use' : 'Free',
        section: c ? c.se.section : '', subject: c ? c.se.subject : '', professor: c ? c.se.teacher : ''
      };
    }).filter(keep);

    const staffRowsOut = (data.teachers || []).map(t => {
      const c = slotAt(ctx.byTeacher, t.id, day, periodIdx);
      return {
        professor: t.name, status: c ? 'Teaching' : 'Free',
        section: c ? c.se.section : '', subject: c ? c.se.subject : '',
        classroom: c ? (c.rid ? (rooms.find(r => r.id === c.rid) || {}).name : 'No room free') : ''
      };
    }).filter(keep);

    return {
      day, period: periodIdx + 1, time: fmtMin(p.start) + ' - ' + fmtMin(p.end),
      classrooms: roomRowsOut, professors: staffRowsOut
    };
  }

  return {
    uid, toMin, fmtMin, computePeriods, buildColumns, sortedSections,
    exampleData, buildUnits, generateSchedule, assignRooms, buildSessions, slotAt,
    classroomRows, professorRows, liveRows, filterRows
  };
}));
