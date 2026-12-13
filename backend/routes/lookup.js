// Spreadsheet-style answers to "which classroom / professor has what going on?"
const express = require('express');
const core = require('../../frontend/js/core');
const { loadData } = require('../utils/data');

const router = express.Router();

async function withTimetable(res) {
  const data = await loadData();
  if (!data.timetable) {
    res.status(404).json({ error: 'No timetable generated yet. POST /api/timetable/generate first.' });
    return null;
  }
  return data;
}

// GET /api/lookup/classrooms?search=khan&day=Mon
router.get('/classrooms', async (req, res, next) => {
  try {
    const data = await withTimetable(res); if (!data) return;
    const rows = core.classroomRows(data, { search: req.query.search, day: req.query.day });
    res.json({ count: rows.length, rows });
  } catch (e) { next(e); }
});

// GET /api/lookup/professors?search=mehta&day=Tue
router.get('/professors', async (req, res, next) => {
  try {
    const data = await withTimetable(res); if (!data) return;
    const rows = core.professorRows(data, { search: req.query.search, day: req.query.day });
    res.json({ count: rows.length, rows });
  } catch (e) { next(e); }
});

// GET /api/lookup/live?day=Mon&period=1      (period 1 = first teaching hour)
router.get('/live', async (req, res, next) => {
  try {
    const data = await withTimetable(res); if (!data) return;
    const period = Number(req.query.period);
    const result = core.liveRows(data, req.query.day, period - 1, { search: req.query.search });
    if (!result) return res.status(400).json({ error: 'Give a valid ?day=Mon&period=1 (day must be a working day, period a number from 1).' });
    res.json(result);
  } catch (e) { next(e); }
});

module.exports = router;
