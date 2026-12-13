const Settings = require('../models/Settings');

// Returns the saved settings, or sensible defaults if none exist yet.
async function getSettings() {
  const doc = await Settings.findOne({ key: 'main' });
  if (doc) return doc.toJSON();
  return new Settings({ key: 'main' }).toJSON();
}

module.exports = { getSettings };