const express = require('express');
const Schedule = require('../models/Schedule');

const router = express.Router();

const DEGREE_ORDER = { Bachelor: 1, Master: 2, Doctorate: 3 };
const weekDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

function toProgrammeResponse(doc) {
  return {
    id: doc.id,
    degree: doc.degree,
    major: doc.major,
    abbreviation: doc.abbreviation,
    name: doc.name,
    semesters: doc.semesters,
  };
}

// All programme schedules (optionally filtered by ?degree=Bachelor).
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.degree !== undefined) {
      const degree = String(req.query.degree);
      if (!Object.prototype.hasOwnProperty.call(DEGREE_ORDER, degree)) {
        return res.status(400).json({ error: 'Invalid degree level. Expected Bachelor, Master or Doctorate' });
      }
      filter.degree = degree;
    }

    const docs = await Schedule.find(filter).lean();
    docs.sort((a, b) => (DEGREE_ORDER[a.degree] || 99) - (DEGREE_ORDER[b.degree] || 99) || a.major.localeCompare(b.major));
    res.json(docs.map(toProgrammeResponse));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Programme schedule for a specific degree level and major, e.g. /schedules/programme/Bachelor/Software%20Engineering
router.get('/programme/:degree/:major', async (req, res) => {
  try {
    const degree = String(req.params.degree || '').trim();
    const major = String(req.params.major || '').trim();

    if (!Object.prototype.hasOwnProperty.call(DEGREE_ORDER, degree)) {
      return res.status(400).json({ error: 'Invalid degree level. Expected Bachelor, Master or Doctorate' });
    }
    if (!major) {
      return res.status(400).json({ error: 'Major is required' });
    }

    const doc = await Schedule.findOne({ degree, major }).lean();
    if (!doc) return res.status(404).json({ error: 'Schedule not found for this degree and major' });
    res.json(toProgrammeResponse(doc));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Weekly schedule of a single class (matched by EN or BG name) across all programmes where it is taught.
router.get('/class/:className', async (req, res) => {
  try {
    const query = String(req.params.className || '').trim().toLowerCase();
    if (!query) return res.status(400).json({ error: 'Class name is required' });

    const docs = await Schedule.find({}).lean();
    const schedule = [];
    let meta = null;

    for (const doc of docs) {
      for (const semItem of doc.semesters || []) {
        const days = semItem.schedule?.days || {};
        for (const day of weekDays) {
          for (const entry of days[day] || []) {
            const en = entry.subjectName?.en || '';
            const bg = entry.subjectName?.bg || '';
            if (en.toLowerCase() !== query && bg.toLowerCase() !== query) continue;

            if (!meta) {
              meta = {
                subjectName: entry.subjectName,
                type: entry.type,
                lecturer: entry.lecturer,
                location: entry.location,
              };
            }
            schedule.push({
              degree: doc.degree,
              major: doc.major,
              semester: semItem.semester,
              day,
              hour: entry.hour,
            });
          }
        }
      }
    }

    if (!meta) return res.status(404).json({ error: 'Class schedule not found' });
    res.json({ ...meta, schedule });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
