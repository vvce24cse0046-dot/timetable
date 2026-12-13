// Bulk load / save used by the web page: one call loads or saves everything.
const express = require('express');
const { loadData, saveData } = require('../utils/data');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const data = await loadData();
    res.json({
      settings: data.settings,
      sections: data.sections,
      teachers: data.teachers,
      rooms: data.rooms,
      allotments: data.allotments,
      timetable: data.timetable
        ? { grids: data.timetable.grids, unplaced: data.timetable.unplaced, generatedAt: data.timetable.generatedAt }
        : null
    });
  } catch (e) { next(e); }
});

router.put('/', async (req, res, next) => {
  try {
    await saveData(req.body);
    res.json({ saved: true });
  } catch (e) { next(e); }
});

module.exports = router;
