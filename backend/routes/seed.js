// POST /api/seed  -> replaces everything with the sample college data (handy for Postman).
// Add ?generate=false if you only want the data without a timetable.
const express = require('express');
const core = require('../../frontend/js/core');
const { loadData, saveData, saveTimetable } = require('../utils/data');

const router = express.Router();

router.post('/', async (req, res, next) => {
  try {
    const ex = core.exampleData();
    const current = await loadData();
    await saveData({ settings: current.settings, ...ex, timetable: null });

    let generated = false;
    if (req.query.generate !== 'false') {
      const data = await loadData();
      const result = core.generateSchedule(data);
      if (!result.error) { await saveTimetable(result); generated = true; }
    }
    res.json({
      seeded: true, timetableGenerated: generated,
      sections: ex.sections.length, teachers: ex.teachers.length,
      rooms: ex.rooms.length, allotments: ex.allotments.length
    });
  } catch (e) { next(e); }
});

module.exports = router;
