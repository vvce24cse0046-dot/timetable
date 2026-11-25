const mongoose = require('mongoose');
const opts = require('./schemaOptions');

const TimetableSchema = new mongoose.Schema({
  key:         { type: String, default: 'main', unique: true },
  grids:       { type: mongoose.Schema.Types.Mixed, default: {} },   // sectionId -> day -> [allotmentId|null]
  unplaced:    { type: mongoose.Schema.Types.Mixed, default: {} },   // allotmentId -> count
  generatedAt: { type: Number, default: () => Date.now() }
}, opts);

module.exports = mongoose.model('Timetable', TimetableSchema);