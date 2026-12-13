function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, next) {   // eslint-disable-line no-unused-vars
  console.error(err);
  let status = err.status || 500;
  if (err.name === 'ValidationError' || err.name === 'CastError') status = 400;
  if (err.code === 11000) status = 409;           // duplicate id
  res.status(status).json({ error: err.message });
}

module.exports = { notFound, errorHandler };
