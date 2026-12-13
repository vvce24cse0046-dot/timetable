const express = require('express');
const Settings = require('../models/Settings');
const { getSettings } = require('../utils/data');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try { res.json(await getSettings()); } catch (e) { next(e); }
});

router.put('/', async (req, res, next) => {
  try {
    const { days, startTime, endTime, shortBreak, lunchBreak } = req.body;
    const set = {};
    if (days) set.days = days;
    if (startTime) set.startTime = startTime;
    if (endTime) set.endTime = endTime;
    if (shortBreak) set.shortBreak = shortBreak;
    if (lunchBreak) set.lunchBreak = lunchBreak;

    await Settings.findOneAndUpdate(
      { key: 'main' }, { $set: set },
      { upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    res.json(await getSettings());
  } catch (e) { next(e); }
});

module.exports = router;
