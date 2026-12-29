var express = require('express');
var logger = require('morgan');
var mongoose = require('mongoose');

var newsRouter = require('./routes/news');
var authRouter = require('./routes/auth');
var projectsRouter = require('./routes/projects');
var publicationsRouter = require('./routes/publications');
var professorsRouter = require('./routes/professors');
var educationRouter = require('./routes/education');
var schedulesRouter = require('./routes/schedules');

var User = require('./models/User');
var Student = require('./models/Student');
var Admin = require('./models/Admin');
var Schedule = require('./models/Schedule');

var app = express();

mongoose.connect('mongodb://localhost:27017/Catedra_University')
  .then(async () => {
    console.log('Connected to MongoDB');
    // Drop legacy non-partial unique indexes so accounts without an email (faculty-number-only students) do not collide.
    const existingIndexes = await User.collection.indexes();
    for (const name of ['email_1', 'facultyNumber_1']) {
      const legacy = existingIndexes.find(index => index.name === name && !index.partialFilterExpression);
      if (legacy) await User.collection.dropIndex(legacy.name);
    }
    await User.createIndexes();
    await Student.createIndexes();
    await Admin.createIndexes();
    await Schedule.createIndexes();

    // Move legacy admin accounts from `users` into the dedicated `admin` collection.
    // Uses the raw collection driver so existing password hashes and _id values are preserved.
    const legacyAdmins = await User.collection.find({ role: { $in: ['admin', 'systemAdmin'] } }).toArray();
    if (legacyAdmins.length) {
      await Admin.collection.bulkWrite(
        legacyAdmins.map(doc => ({
          replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
        })),
      );
      await User.collection.deleteMany({ _id: { $in: legacyAdmins.map(doc => doc._id) } });
      console.log(`Migrated ${legacyAdmins.length} admin account(s) to the "admin" collection`);
    }
  })
  .catch(err => console.error('MongoDB connection error:', err));

app.use(logger('dev'));
app.use(express.json());

app.use('/news', newsRouter);
app.use('/auth', authRouter);
app.use('/research/projects', projectsRouter);
app.use('/research/publications', publicationsRouter);
app.use('/professors', professorsRouter);
app.use('/education', educationRouter);
app.use('/schedules', schedulesRouter);

module.exports = app;
