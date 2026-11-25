require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const Section = require('./models/Section');
const Teacher = require('./models/Teacher');
const Allotment = require('./models/Allotment');
const makeCrudRouter = require('./routes/crud');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// REST routes (use these in Postman)
app.use('/api/sections', makeCrudRouter(Section, {
  onDelete: id => Allotment.deleteMany({ sectionId: id })   // deleting a section removes its subjects
}));
app.use('/api/teachers', makeCrudRouter(Teacher, {
  onDelete: id => Allotment.updateMany({ teacherId: id }, { teacherId: '' })
}));
app.use('/api/allotments', makeCrudRouter(Allotment));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/timetable', require('./routes/timetable'));

// Bulk load/save (used by the web page)
app.use('/api/state', require('./routes/state'));

// Serve the frontend from the same server -> open http://localhost:5000
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.use('/api', notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`)))
  .catch(err => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });