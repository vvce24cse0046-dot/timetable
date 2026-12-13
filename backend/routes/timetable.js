const express = require('express');
const Timetable = require('../models/Timetable');
const core = require('../../frontend/js/core');
const { loadData, saveTimetable } = require('../utils/data');

const router = express.Router();

// Saved timetable
router.get('/', async (req, res, next) => {
  try {
    const tt = await Timetable.findOne({ key: 'main' });
    if (!tt) return res.status(404).json({ error: 'No timetable generated yet. POST /api/timetable/generate first.' });
    res.json(tt);
  } catch (e) { next(e); }
});

// Build a new timetable from the data stored in MongoDB
router.post('/generate', async (req, res, next) => {
  try {
    const data = await loadData();
    const result = core.generateSchedule(data);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(await saveTimetable(result));
  } catch (e) { next(e); }
});

// Change one cell by hand: { "sectionId": "...", "day": "Mon", "idx": 0, "allotId": "..." | null }
router.put('/cell', async (req, res, next) => {
  try {
    const { sectionId, day, idx, allotId } = req.body;
    const tt = await Timetable.findOne({ key: 'main' });
    if (!tt) return res.status(404).json({ error: 'No timetable generated yet.' });
    if (!tt.grids[sectionId] || !tt.grids[sectionId][day] || !Number.isInteger(idx) || idx < 0 || idx >= tt.grids[sectionId][day].length)
      return res.status(400).json({ error: 'Unknown sectionId, day or idx.' });

    tt.grids[sectionId][day][idx] = allotId || null;
    tt.markModified('grids');
    await tt.save();
    res.json(tt);
  } catch (e) { next(e); }
});

// Remove the timetable
router.delete('/', async (req, res, next) => {
  try {
    await Timetable.deleteMany({});
    res.json({ deleted: true });
  } catch (e) { next(e); }
});

module.exports = router;
