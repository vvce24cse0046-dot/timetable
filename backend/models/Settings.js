const mongoose = require('mongoose');
const opts = require('./schemaOptions');

// Only one settings document exists (key = "main").
const SettingsSchema = new mongoose.Schema({
  key:        { type: String, default: 'main', unique: true },
  days:       { type: [String], default: () => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
  startTime:  { type: String, default: '09:00' },
  endTime:    { type: String, default: '16:30' },
  shortBreak: {
    start: { type: String, default: '11:00' },
    end:   { type: String, default: '11:30' }
  },
  lunchBreak: {
    start: { type: String, default: '13:30' },
    end:   { type: String, default: '14:30' }
  }
}, opts);

module.exports = mongoose.model('Settings', SettingsSchema);
