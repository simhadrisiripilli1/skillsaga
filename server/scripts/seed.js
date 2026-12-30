import bcrypt from 'bcrypt';
import { pool, query } from '../src/db/pool.js';

const DEMO_EMAIL = 'demo@skillsaga.app';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'SkillSaga123';
const DEMO_NAME = 'SkillSaga Demo Learner';

async function seed() {
  try {
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash, genre, language)
       VALUES ($1, $2, $3, 'cartoon', 'en')
       ON CONFLICT (email)
       DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name, email, genre, language`,
      [DEMO_NAME, DEMO_EMAIL, hash]
    );
    console.log('Seed complete. Demo user ready:', rows[0]);
    console.log(`Login email: ${DEMO_EMAIL}`);
    console.log(`Login password: ${DEMO_PASSWORD}`);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

seed();
