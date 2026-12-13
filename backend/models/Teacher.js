const mongoose = require('mongoose');
const opts = require('./schemaOptions');

const TeacherSchema = new mongoose.Schema({
  id:   { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true }
}, opts);

module.exports = mongoose.model('Teacher', TeacherSchema);
