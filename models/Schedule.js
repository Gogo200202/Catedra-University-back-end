const mongoose = require('mongoose');

// One document per degree programme schedule, stored in the `schedules` MongoDB collection.
const ScheduleSchema = new mongoose.Schema(
  {
    degree: { type: String, required: true, enum: ['Bachelor', 'Master', 'Doctorate'] },
    major: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    abbreviation: { type: String, required: true },
    name: {
      en: { type: String, required: true },
      bg: { type: String, required: true },
    },
    semesters: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  {
    collection: 'schedules',
  },
);

ScheduleSchema.index({ degree: 1, major: 1 }, { unique: true });

module.exports = mongoose.model('Schedule', ScheduleSchema);
