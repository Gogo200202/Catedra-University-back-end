const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const AdminSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, trim: true, default: null },
  password: { type: String, required: true },
  photoUrl: { type: String, default: null },
  role: {
    type: String,
    enum: ['admin', 'systemAdmin'],
    default: 'admin',
  },
}, {
  timestamps: true,
});

AdminSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
);

AdminSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

AdminSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Explicit collection name: MongoDB collection `admin` (lowercase).
module.exports = mongoose.model('Admin', AdminSchema, 'admin');
