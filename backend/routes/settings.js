const express = require('express');
const Settings = require('../models/Settings');
const { getSettings } = require('../utils/defaults');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try { res.json(await getSettings()); } catch (e) { next(e); }
});

router.put('/', async (req, res, next) => {
  try {
    const { days, startTime, endTime, shortBreak, lunchBreak } = req.body;
    const update = {};
    if (days) update.days = days;
    if (startTime) update.startTime = startTime;
    if (endTime) update.endTime = endTime;
    if (shortBreak) update.shortBreak = shortBreak;
    if (lunchBreak) update.lunchBreak = lunchBreak;

    const doc = await Settings.findOneAndUpdate(
      { key: 'main' }, update,
      { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    );
    res.json(doc);
  } catch (e) { next(e); }
});

module.exports = router;