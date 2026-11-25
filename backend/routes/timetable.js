const express = require('express');
const Section = require('../models/Section');
const Teacher = require('../models/Teacher');
const Allotment = require('../models/Allotment');
const Timetable = require('../models/Timetable');
const { getSettings } = require('../utils/defaults');
const { generateSchedule } = require('../utils/scheduler');

const router = express.Router();

// Get the saved timetable
router.get('/', async (req, res, next) => {
  try {
    const tt = await Timetable.findOne({ key: 'main' });
    if (!tt) return res.status(404).json({ error: 'No timetable generated yet' });
    res.json(tt);
  } catch (e) { next(e); }
});

// Generate a new timetable from the data stored in MongoDB
router.post('/generate', async (req, res, next) => {
  try {
    const [settings, sections, teachers, allotments] = await Promise.all([
      getSettings(),
      Section.find().then(d => d.map(x => x.toJSON())),
      Teacher.find().then(d => d.map(x => x.toJSON())),
      Allotment.find().then(d => d.map(x => x.toJSON()))
    ]);

    const result = generateSchedule({ settings, sections, teachers, allotments });

    const saved = await Timetable.findOneAndUpdate(
      { key: 'main' }, result, { upsert: true, new: true }
    );
    res.json(saved);
  } catch (e) { next(e); }
});

// Change one cell by hand: { "sectionId": "...", "day": "Mon", "idx": 0, "allotId": "..." or null }
router.put('/cell', async (req, res, next) => {
  try {
    const { sectionId, day, idx, allotId } = req.body;
    const tt = await Timetable.findOne({ key: 'main' });
    if (!tt) return res.status(404).json({ error: 'No timetable generated yet' });
    if (!tt.grids[sectionId] || !tt.grids[sectionId][day])
      return res.status(400).json({ error: 'Unknown section or day' });

    tt.grids[sectionId][day][idx] = allotId || null;
    tt.markModified('grids');
    await tt.save();
    res.json(tt);
  } catch (e) { next(e); }
});

module.exports = router;