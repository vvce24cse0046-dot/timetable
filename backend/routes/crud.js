const express = require('express');
const crypto = require('crypto');

module.exports = function makeCrudRouter(Model, { onDelete } = {}) {
  const router = express.Router();

  // GET all
  router.get('/', async (req, res, next) => {
    try { res.json(await Model.find()); } catch (e) { next(e); }
  });

  // GET one
  router.get('/:id', async (req, res, next) => {
    try {
      const doc = await Model.findOne({ id: req.params.id });
      if (!doc) return res.status(404).json({ error: 'Not found' });
      res.json(doc);
    } catch (e) { next(e); }
  });

  // CREATE
  router.post('/', async (req, res, next) => {
    try {
      const body = { ...req.body, id: req.body.id || 'id' + crypto.randomUUID().slice(0, 12) };
      res.status(201).json(await Model.create(body));
    } catch (e) { next(e); }
  });

  // UPDATE
  router.put('/:id', async (req, res, next) => {
    try {
      const { id, ...changes } = req.body;
      const doc = await Model.findOneAndUpdate({ id: req.params.id }, changes, { new: true, runValidators: true });
      if (!doc) return res.status(404).json({ error: 'Not found' });
      res.json(doc);
    } catch (e) { next(e); }
  });

  // DELETE
  router.delete('/:id', async (req, res, next) => {
    try {
      const doc = await Model.findOneAndDelete({ id: req.params.id });
      if (!doc) return res.status(404).json({ error: 'Not found' });
      if (onDelete) await onDelete(req.params.id);
      res.json({ deleted: true, id: req.params.id });
    } catch (e) { next(e); }
  });

  return router;
};