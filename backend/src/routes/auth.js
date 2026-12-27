import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateSignup(body = {}) {
  const { email, password, name } = body;
  if (typeof email !== 'string' || !emailPattern.test(email.trim()) || email.length > 254) {
    return 'A valid email is required';
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters';
  }
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
    return 'Name must be between 1 and 80 characters';
  }
  return null;
}

function validateLogin(body = {}) {
  const { email, password } = body;
  if (typeof email !== 'string' || !emailPattern.test(email.trim()) || email.length > 254) {
    return 'A valid email is required';
  }
  if (typeof password !== 'string' || !password.length || password.length > 72) {
    return 'Password is required';
  }
  return null;
}

function publicUser(user) {
  return { id: String(user._id ?? user.id), name: user.name, email: user.email, role: user.role };
}

export function createAuthRouter({ UserModel, jwtSecret, jwtExpiresIn = '7d' }) {
  const router = Router();

  router.post('/signup', async (req, res, next) => {
    try {
      const validationError = validateSignup(req.body);
      if (validationError) return res.status(400).json({ error: validationError });

      const email = req.body.email.trim().toLowerCase();
      if (await UserModel.findOne({ email })) {
        return res.status(409).json({ error: 'Email is already registered' });
      }

      const passwordHash = await bcrypt.hash(req.body.password, 12);
      const user = await UserModel.create({
        email,
        name: req.body.name.trim(),
        passwordHash,
        role: 'fan',
      });
      const token = jwt.sign({ role: user.role }, jwtSecret, {
        subject: String(user._id ?? user.id),
        expiresIn: jwtExpiresIn,
      });
      return res.status(201).json({ token, user: publicUser(user) });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const validationError = validateLogin(req.body);
      if (validationError) return res.status(400).json({ error: validationError });

      const email = req.body.email.trim().toLowerCase();
      const userQuery = UserModel.findOne({ email });
      const user = await (typeof userQuery.select === 'function'
        ? userQuery.select('+passwordHash')
        : userQuery);
      if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const token = jwt.sign({ role: user.role }, jwtSecret, {
        subject: String(user._id ?? user.id),
        expiresIn: jwtExpiresIn,
      });
      return res.json({ token, user: publicUser(user) });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
