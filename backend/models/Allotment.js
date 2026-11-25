const mongoose = require('mongoose');
const opts = require('./schemaOptions');

const AllotmentSchema = new mongoose.Schema({
  id:        { type: String, required: true, unique: true },
  sectionId: { type: String, default: '' },
  teacherId: { type: String, default: '' },
  subject:   { type: String, required: true, trim: true },
  type:      { type: String, enum: ['theory', 'lab'], default: 'theory' },
  hours:     { type: Number, required: true, min: 1 }
}, opts);

module.exports = mongoose.model('Allotment', AllotmentSchema);