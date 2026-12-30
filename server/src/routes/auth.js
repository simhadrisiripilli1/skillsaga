import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  loginSchema,
  preferencesSchema,
  registerSchema,
} from '../validators/schemas.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many attempts. Please wait 15 minutes and try again.',
      },
    });
  },
});

function signToken(userId) {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    genre: row.genre,
    language: row.language,
  };
}

router.post('/register', authLimiter, validate(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);

    let user;
    try {
      const { rows } = await query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, name, email, genre, language`,
        [name, email, passwordHash]
      );
      user = rows[0];
    } catch (err) {
      if (err?.code === '23505') {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with that email already exists');
      }
      throw err;
    }

    const token = signToken(user.id);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await query(
      `SELECT id, name, email, password_hash, genre, language
       FROM users
       WHERE email = $1`,
      [email]
    );

    const user = rows[0];
    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const token = signToken(user.id);
    res.json({ token, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.patch(
  '/preferences',
  requireAuth,
  validate(preferencesSchema),
  async (req, res, next) => {
    try {
      const { genre, language } = req.body;
      const { rows } = await query(
        `UPDATE users
         SET genre = COALESCE($1, genre),
             language = COALESCE($2, language)
         WHERE id = $3
         RETURNING id, name, email, genre, language`,
        [genre ?? null, language ?? null, req.user.id]
      );
      res.json({ user: publicUser(rows[0]) });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
