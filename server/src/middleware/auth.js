import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { AppError } from './errorHandler.js';

export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET);
    } catch {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token');
    }

    if (!payload?.sub) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid token payload');
    }

    const { rows } = await query(
      `SELECT id, name, email, genre, language, created_at
       FROM users
       WHERE id = $1`,
      [payload.sub]
    );

    if (rows.length === 0) {
      throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
    }

    req.user = rows[0];
    next();
  } catch (err) {
    next(err);
  }
}
