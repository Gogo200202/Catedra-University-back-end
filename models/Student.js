const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const StudentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  facultyNumber: { type: String, trim: true, required: true },
  degree: { type: String, enum: ['Bachelor', 'Master', 'Doctorate'], default: null },
  major: { type: String, trim: true, default: null },
  email: { type: String, trim: true, default: null },
  password: { type: String, required: true },
  photoUrl: { type: String, default: null },
  role: {
    type: String,
    enum: ['student'],
    default: 'student',
  },
}, {
  timestamps: true,
});

StudentSchema.index(
  { facultyNumber: 1 },
  { unique: true, partialFilterExpression: { facultyNumber: { $type: 'string' } } },
);
StudentSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
);

StudentSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

StudentSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Explicit collection name: MongoDB collection `Students` (capital S).
module.exports = mongoose.model('Student', StudentSchema, 'Students');
