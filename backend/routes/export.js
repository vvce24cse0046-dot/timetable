const express = require('express');
const { loadData } = require('../utils/data');
const { buildExcelBuffer } = require('../utils/excel');

const router = express.Router();

// GET /api/export/excel  -> downloads Classroom_and_Professor_Schedule.xlsx
router.get('/excel', async (req, res, next) => {
  try {
    const data = await loadData();
    if (!data.timetable) return res.status(404).json({ error: 'No timetable generated yet. POST /api/timetable/generate first.' });
    const buffer = await buildExcelBuffer(data);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Classroom_and_Professor_Schedule.xlsx"');
    res.send(Buffer.from(buffer));
  } catch (e) { next(e); }
});

module.exports = router;
