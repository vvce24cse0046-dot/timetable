const mongoose = require('mongoose');
const opts = require('./schemaOptions');

const RoomSchema = new mongoose.Schema({
  id:   { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: ['classroom', 'lab'], default: 'classroom' }
}, opts);

module.exports = mongoose.model('Room', RoomSchema);
