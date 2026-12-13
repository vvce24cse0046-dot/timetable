// Quick self-check of the scheduler, room assignment and lookup tables.
// Needs NO database:   cd backend && npm run test:core
const assert = require('assert');
const core = require('../../frontend/js/core');

const settings = {
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  startTime: '09:00', endTime: '16:30',
  shortBreak: { start: '11:00', end: '11:30' },
  lunchBreak: { start: '13:30', end: '14:30' }
};
const ex = core.exampleData();
const data = { settings, ...ex, timetable: null };

const periods = core.computePeriods(settings).periods;
assert.strictEqual(periods.length, 6, 'expected 6 one-hour periods per day');

for (let run = 0; run < 20; run++) {
  const r = core.generateSchedule(data);
  assert.ok(!r.error, r.error);
  assert.deepStrictEqual(r.unplaced, {}, 'every class should be placed');
  data.timetable = { grids: r.grids, unplaced: r.unplaced };

  // credits -> hours: every subject gets exactly its weekly hours
  const placed = {};
  Object.values(r.grids).forEach(sec => Object.values(sec).forEach(row => row.forEach(id => { if (id) placed[id] = (placed[id] || 0) + 1; })));
  data.allotments.forEach(a => {
    const want = a.type === 'lab' ? Math.ceil(a.hours / 2) * 2 : a.hours;
    assert.strictEqual(placed[a.id], want, `${a.subject}: wanted ${want}h, got ${placed[a.id]}`);
  });

  // a teacher is never in two places at once
  const seen = {};
  const alt = Object.fromEntries(data.allotments.map(a => [a.id, a]));
  Object.entries(r.grids).forEach(([sid, days]) => Object.entries(days).forEach(([day, row]) => row.forEach((id, i) => {
    if (!id) return;
    const k = alt[id].teacherId + '|' + day + '|' + i;
    assert.ok(!seen[k], 'teacher double-booked at ' + k);
    seen[k] = 1;
  })));

  // a room is never used by two classes at once; both hours of a lab use one room
  const roomOf = core.assignRooms(data);
  const usedRoom = {};
  Object.entries(roomOf).forEach(([k, rid]) => {
    assert.ok(rid, 'class without a room: ' + k);
    const [, day, i] = k.split('|');
    const kk = rid + '|' + day + '|' + i;
    assert.ok(!usedRoom[kk], 'room used twice at ' + kk);
    usedRoom[kk] = 1;
  });
  core.buildSessions(data).sessions.filter(s => s.type === 'lab').forEach(s => {
    assert.strictEqual(s.end - s.start, 1, 'a lab should be one 2-hour session');
    assert.strictEqual(roomOf[s.sectionId + '|' + s.day + '|' + s.start], roomOf[s.sectionId + '|' + s.day + '|' + s.end]);
  });
}

const rooms = core.classroomRows(data);
const staff = core.professorRows(data);
assert.ok(rooms.length > 0 && staff.length > 0);
assert.ok(core.classroomRows(data, { search: 'lab 1' }).every(r => JSON.stringify(r).toLowerCase().includes('lab 1')));
assert.ok(core.professorRows(data, { day: 'Mon' }).every(r => r.day === 'Mon'));
const live = core.liveRows(data, 'Mon', 0);
assert.strictEqual(live.classrooms.length, ex.rooms.length);
assert.strictEqual(core.liveRows(data, 'Sun', 0), null);

console.log('All core checks passed.');
console.log('Classroom rows:', rooms.length, '| Professor rows:', staff.length);
console.log('Sample row:', rooms[0]);
