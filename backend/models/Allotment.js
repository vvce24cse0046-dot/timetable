const mongoose = require('mongoose');
const opts = require('./schemaOptions');

// One row = one subject for one section, taught by one teacher.
const AllotmentSchema = new mongoose.Schema({
  id:        { type: String, required: true, unique: true },
  sectionId: { type: String, default: '' },
  teacherId: { type: String, default: '' },
  subject:   { type: String, default: '', trim: true },
  type:      { type: String, enum: ['theory', 'lab'], default: 'theory' },
  hours:     { type: Number, default: 1 }          // hours per week (from the credit)
}, opts);

module.exports = mongoose.model('Allotment', AllotmentSchema);
