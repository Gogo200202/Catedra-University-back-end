const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, trim: true, default: null },
  facultyNumber: { type: String, trim: true, default: null },
  password: { type: String, required: true },
  photoUrl: { type: String, default: null },
  role: {
    type: String,
    enum: ['student', 'teacher', 'departmentHead', 'secretary', 'systemAdmin', 'admin'],
    default: 'student',
  },
}, {
  timestamps: true,
});

// Partial indexes only enforce uniqueness on non-null strings, so accounts
// that only have a faculty number (email === null) do not collide on null.
UserSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
);
UserSchema.index(
  { facultyNumber: 1 },
  { unique: true, partialFilterExpression: { facultyNumber: { $type: 'string' } } },
);

UserSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

UserSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);
