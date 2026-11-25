const express = require('express');
const Section = require('../models/Section');
const Teacher = require('../models/Teacher');
const Allotment = require('../models/Allotment');
const Settings = require('../models/Settings');
const Timetable = require('../models/Timetable');
const { getSettings } = require('../utils/defaults');

const router = express.Router();

// Load everything
router.get('/', async (req, res, next) => {
  try {
    const [settings, sections, teachers, allotments, tt] = await Promise.all([
      getSettings(),
      Section.find(),
      Teacher.find(),
      Allotment.find(),
      Timetable.findOne({ key: 'main' })
    ]);
    res.json({
      settings,
      sections,
      teachers,
      allotments,
      timetable: tt ? { grids: tt.grids, unplaced: tt.unplaced, generatedAt: tt.generatedAt } : null
    });
  } catch (e) { next(e); }
});

// Save everything (replaces the stored data with what the browser sends)
router.put('/', async (req, res, next) => {
  try {
    const { settings, sections = [], teachers = [], allotments = [], timetable } = req.body;

    await Section.deleteMany({});
    await Teacher.deleteMany({});
    await Allotment.deleteMany({});
    if (sections.length)   await Section.insertMany(sections);
    if (teachers.length)   await Teacher.insertMany(teachers);
    if (allotments.length) await Allotment.insertMany(allotments);

    if (settings) {
      await Settings.findOneAndUpdate(
        { key: 'main' },
        {
          days: settings.days, startTime: settings.startTime, endTime: settings.endTime,
          shortBreak: settings.shortBreak, lunchBreak: settings.lunchBreak
        },
        { upsert: true, setDefaultsOnInsert: true }
      );
    }

    if (timetable) {
      await Timetable.findOneAndUpdate(
        { key: 'main' },
        { grids: timetable.grids || {}, unplaced: timetable.unplaced || {}, generatedAt: timetable.generatedAt || Date.now() },
        { upsert: true }
      );
    } else {
      await Timetable.deleteMany({});
    }

    res.json({ saved: true });
  } catch (e) { next(e); }
});

module.exports = router;