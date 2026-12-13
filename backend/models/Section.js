const mongoose = require('mongoose');
const opts = require('./schemaOptions');

const SectionSchema = new mongoose.Schema({
  id:     { type: String, required: true, unique: true },
  year:   { type: Number, required: true },
  label:  { type: String, required: true, trim: true },
  roomId: { type: String, default: '' }          // home classroom
}, opts);

module.exports = mongoose.model('Section', SectionSchema);
