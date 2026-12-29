const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Student = require('../models/Student');
const Admin = require('../models/Admin');
const University = require('../models/Education');
const { auth, authorize, JWT_SECRET } = require('../middleware/auth');

const MIN_PASSWORD_LENGTH = 8;
const ADMIN_ACCOUNT_ROLES = ['student', 'teacher', 'admin'];
const DEGREE_LEVELS = ['Bachelor', 'Master', 'Doctorate'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateToken(user, accountType) {
  const claims = { id: user._id, role: user.role };
  if (accountType) claims.accountType = accountType;
  return jwt.sign(claims, JWT_SECRET, { expiresIn: '7d' });
}

function userResponse(user, token) {
  return {
    id: user._id,
    name: user.name,
    email: user.email ?? null,
    facultyNumber: user.facultyNumber ?? null,
    degree: user.degree ?? null,
    major: user.major ?? null,
    professorId: user.professorId ?? null,
    photoUrl: user.photoUrl ?? null,
    role: user.role,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
    jwt: token,
  };
}

function publicAccount(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email ?? null,
    facultyNumber: user.facultyNumber ?? null,
    degree: user.degree ?? null,
    major: user.major ?? null,
    professorId: user.professorId ?? null,
    photoUrl: user.photoUrl ?? null,
    role: user.role,
  };
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, facultyNumber, password } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanFacultyNumber = String(facultyNumber || '').trim();

    if (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail)) {
      return res.status(400).json({ error: 'A valid email address is required' });
    }
    if (!password || String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }

    const duplicateFilters = [];
    if (cleanEmail) duplicateFilters.push({ email: cleanEmail });
    if (cleanFacultyNumber) duplicateFilters.push({ facultyNumber: cleanFacultyNumber });

    const existing = await Student.findOne({ $or: duplicateFilters });
    if (existing) {
      return res.status(400).json({ error: 'Account with these credentials is already registered' });
    }

    const student = await Student.create({
      name,
      email: cleanEmail || null,
      facultyNumber: cleanFacultyNumber || null,
      password: String(password),
      role: 'student',
    });
    const token = generateToken(student, 'student');

    res.status(201).json(userResponse(student, token));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/admin/accounts', auth, authorize('admin', 'systemAdmin'), async (req, res) => {
  try {
    const { name, facultyNumber, email, password, role, degree, major } = req.body;
    const cleanName = String(name || '').trim();
    const cleanFacultyNumber = String(facultyNumber || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanDegree = String(degree || '').trim();
    const cleanMajor = String(major || '').trim();
    const userRole = ADMIN_ACCOUNT_ROLES.includes(role) ? role : 'student';

    if (!cleanName) return res.status(400).json({ error: 'Name is required' });
    if (!password || String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }
    if (userRole === 'student' && !cleanFacultyNumber) {
      return res.status(400).json({ error: 'Faculty number is required for student accounts' });
    }
    if (userRole === 'student' && (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail))) {
      return res.status(400).json({ error: 'A valid email address is required for student accounts' });
    }
    if (userRole === 'student') {
      if (!DEGREE_LEVELS.includes(cleanDegree)) {
        return res.status(400).json({ error: 'Degree is required and must be Bachelor, Master, or Doctorate' });
      }
      if (!cleanMajor) {
        return res.status(400).json({ error: 'Major is required for student accounts' });
      }
      const educationDoc = await University.findOne({});
      const education = educationDoc ? educationDoc.toObject({ flattenMaps: true }) : null;
      const majorsForDegree = education?.[cleanDegree]?.degree;
      if (!majorsForDegree || !Object.prototype.hasOwnProperty.call(majorsForDegree, cleanMajor)) {
        return res.status(400).json({ error: 'Selected major does not belong to the selected degree' });
      }
    }

    const duplicateFilters = [];
    if (cleanFacultyNumber && userRole !== 'admin') duplicateFilters.push({ facultyNumber: cleanFacultyNumber });
    if (cleanEmail) duplicateFilters.push({ email: cleanEmail });

    const Model = userRole === 'student' ? Student : userRole === 'admin' ? Admin : User;

    if (duplicateFilters.length) {
      const existing = await Model.findOne({ $or: duplicateFilters });
      if (existing) {
        if (cleanFacultyNumber && existing.facultyNumber === cleanFacultyNumber) {
          return res.status(400).json({ error: 'Faculty number is already registered' });
        }
        return res.status(400).json({ error: 'Email is already registered' });
      }
    }

    const accountData = {
      name: cleanName,
      email: cleanEmail || null,
      password: String(password),
      role: userRole,
    };
    if (userRole === 'student') {
      accountData.facultyNumber = cleanFacultyNumber;
      accountData.degree = cleanDegree;
      accountData.major = cleanMajor;
    } else if (userRole !== 'admin') {
      accountData.facultyNumber = cleanFacultyNumber || null;
    }

    const account = await Model.create(accountData);

    res.status(201).json(publicAccount(account));
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(400).json({ error: 'Faculty number or email is already registered' });
    }
    res.status(400).json({ error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { identifier, email, password, role } = req.body;
    const loginId = String(identifier || email || '').trim();

    if (!loginId || !password) {
      return res.status(400).json({ error: 'Identifier and password are required' });
    }

    let user = null;
    let accountType;

    if (role === 'student') {
      user = await Student.findOne({
        $or: [{ facultyNumber: loginId }, { email: loginId.toLowerCase() }],
      });
      if (user) {
        accountType = 'student';
      } else {
        // Legacy student records stored in `users` before the Students collection existed.
        user = await User.findOne({
          role: 'student',
          $or: [{ email: loginId }, { facultyNumber: loginId }],
        });
      }
    } else if (role === 'admin') {
      user = await Admin.findOne({
        $or: [{ email: loginId }, { name: loginId }],
      });
      if (user) {
        accountType = 'admin';
      } else {
        // Legacy admin records stored in `users` before the `admin` collection existed.
        user = await User.findOne({
          role: { $in: ['admin', 'systemAdmin'] },
          $or: [{ email: loginId }, { facultyNumber: loginId }, { name: loginId }],
        });
      }
    } else {
      user = await User.findOne({
        $or: [{ email: loginId }, { facultyNumber: loginId }],
      });
      if (!user && !role) {
        user = await Student.findOne({
          $or: [{ facultyNumber: loginId }, { email: loginId.toLowerCase() }],
        });
        if (user) {
          accountType = 'student';
        } else {
          user = await Admin.findOne({
            $or: [{ email: loginId }, { name: loginId }],
          });
          if (user) accountType = 'admin';
        }
      }
    }

    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });

    if (role && user.role !== role) {
      return res.status(403).json({ error: 'The selected account role does not match the authenticated account' });
    }

    const token = generateToken(user, accountType);
    res.json(userResponse(user, token));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/me', auth, async (req, res) => {
  const token = req.headers.authorization.split(' ')[1];
  res.json(userResponse(req.user, token));
});

router.put('/me', auth, async (req, res) => {
  try {
    const { name, email, photoUrl, password } = req.body;
    if (password && String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }

    const user = req.user;
    if (name !== undefined) user.name = String(name).trim() || user.name;
    if (email !== undefined) user.email = String(email).trim().toLowerCase() || null;
    if (photoUrl !== undefined) user.photoUrl = photoUrl;
    if (password) user.password = String(password);
    await user.save();

    const token = req.headers.authorization.split(' ')[1];
    res.json(userResponse(user, token));
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(400).json({ error: 'Email is already registered' });
    }
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
