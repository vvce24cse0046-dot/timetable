require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const makeCrudRouter = require('./routes/crud');

const Section = require('./models/Section');
const Teacher = require('./models/Teacher');
const Room = require('./models/Room');
const Allotment = require('./models/Allotment');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// ---- REST endpoints (use these in Postman) ----
app.use('/api/sections', makeCrudRouter(Section, {
  onDelete: id => Allotment.deleteMany({ sectionId: id })                        // a deleted section loses its subjects
}));
app.use('/api/teachers', makeCrudRouter(Teacher, {
  onDelete: id => Allotment.updateMany({ teacherId: id }, { teacherId: '' })
}));
app.use('/api/rooms', makeCrudRouter(Room, {
  onDelete: id => Section.updateMany({ roomId: id }, { roomId: '' })
}));
app.use('/api/allotments', makeCrudRouter(Allotment));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/timetable', require('./routes/timetable'));
app.use('/api/lookup', require('./routes/lookup'));
app.use('/api/export', require('./routes/export'));
app.use('/api/seed', require('./routes/seed'));

// ---- used by the web page: load / save everything at once ----
app.use('/api/state', require('./routes/state'));

// ---- serve the web page from the same server -> http://localhost:5000 ----
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.use('/api', notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`)))
  .catch(err => {
    console.error('Could not start:', err.message);
    console.error('Is MongoDB running? (check MONGO_URI in backend/.env)');
    process.exit(1);
  });
