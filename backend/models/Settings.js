const mongoose = require('mongoose');
const opts = require('./schemaOptions');

const TimeRange = { start: String, end: String };

const SettingsSchema = new mongoose.Schema({
  key:        { type: String, default: 'main', unique: true },
  days:       { type: [String], default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
  startTime:  { type: String, default: '09:00' },
  endTime:    { type: String, default: '16:30' },
  shortBreak: { type: TimeRange, default: () => ({ start: '11:00', end: '11:30' }) },
  lunchBreak: { type: TimeRange, default: () => ({ start: '13:30', end: '14:30' }) }
}, opts);

module.exports = mongoose.model('Settings', SettingsSchema);