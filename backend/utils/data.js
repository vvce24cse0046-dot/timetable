// Loads / saves the whole data set from MongoDB in the shape core.js expects.
const Section = require('../models/Section');
const Teacher = require('../models/Teacher');
const Room = require('../models/Room');
const Allotment = require('../models/Allotment');
const Settings = require('../models/Settings');
const Timetable = require('../models/Timetable');

const json = docs => docs.map(d => d.toJSON());

async function getSettings() {
  const doc = await Settings.findOne({ key: 'main' });
  return doc ? doc.toJSON() : new Settings({ key: 'main' }).toJSON();   // defaults if nothing saved yet
}

async function loadData() {
  const [settings, sections, teachers, rooms, allotments, tt] = await Promise.all([
    getSettings(),
    Section.find().then(json),
    Teacher.find().then(json),
    Room.find().then(json),
    Allotment.find().then(json),
    Timetable.findOne({ key: 'main' })
  ]);
  return { settings, sections, teachers, rooms, allotments, timetable: tt ? tt.toJSON() : null };
}

// Make the collection contain exactly these items (safe to call twice at the same time).
async function replaceAll(Model, items) {
  const ids = items.map(i => i.id);
  await Model.deleteMany({ id: { $nin: ids } });
  if (items.length) {
    await Model.bulkWrite(items.map(i => ({
      replaceOne: { filter: { id: i.id }, replacement: i, upsert: true }
    })));
  }
}

// Clean up whatever the browser / Postman sends so bad values can't break the database.
function clean(data) {
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  return {
    sections: (data.sections || []).map(s => ({
      id: String(s.id), year: num(s.year, 1), label: String(s.label || ''), roomId: String(s.roomId || '')
    })),
    teachers: (data.teachers || []).map(t => ({ id: String(t.id), name: String(t.name || '') })),
    rooms: (data.rooms || []).map(r => ({
      id: String(r.id), name: String(r.name || ''), type: r.type === 'lab' ? 'lab' : 'classroom'
    })),
    allotments: (data.allotments || []).map(a => ({
      id: String(a.id), sectionId: String(a.sectionId || ''), teacherId: String(a.teacherId || ''),
      subject: String(a.subject || ''), type: a.type === 'lab' ? 'lab' : 'theory',
      hours: Math.max(1, num(a.hours, 1))
    }))
  };
}

async function saveData(data) {
  const c = clean(data);
  await Promise.all([
    replaceAll(Section, c.sections),
    replaceAll(Teacher, c.teachers),
    replaceAll(Room, c.rooms),
    replaceAll(Allotment, c.allotments)
  ]);

  if (data.settings) {
    const s = data.settings;
    const set = {};
    ['days', 'startTime', 'endTime', 'shortBreak', 'lunchBreak'].forEach(k => {
      if (s[k] !== undefined && s[k] !== null) set[k] = s[k];
    });
    await Settings.findOneAndUpdate(
      { key: 'main' }, { $set: set },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }

  if (data.timetable && data.timetable.grids) {
    await saveTimetable(data.timetable);
  } else {
    await Timetable.deleteMany({});
  }
}

async function saveTimetable(tt) {
  return Timetable.findOneAndUpdate(
    { key: 'main' },
    { $set: { grids: tt.grids || {}, unplaced: tt.unplaced || {}, generatedAt: tt.generatedAt || Date.now() } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

module.exports = { loadData, saveData, saveTimetable, getSettings };
