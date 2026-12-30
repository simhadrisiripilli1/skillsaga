import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  difficultyFor,
  needsReplan,
  newMastery,
  statusFor,
} from '../services/adaptive.js';
import { submitAttemptSchema } from '../validators/schemas.js';

const router = Router();
router.use(requireAuth);

const checkQuestionSchema = z.object({
  index: z.number().int().min(0).max(9),
  answer: z.number().int().min(0).max(3),
});

// POST /api/attempts/:id/check-question
// Grades a single question on the server so the learner gets instant feedback
// without ever receiving answer keys for unanswered questions.
router.post('/:id/check-question', validate(checkQuestionSchema), async (req, res, next) => {
  try {
    const { index, answer } = req.body;
    const { rows } = await pool.query(
      `SELECT a.questions, a.submitted_at
       FROM attempts a
       JOIN topics t ON t.id = a.topic_id
       JOIN courses c ON c.id = t.course_id
       WHERE a.id = $1 AND a.user_id = $2 AND c.user_id = $2`,
      [req.params.id, req.user.id]
    );

    if (rows.length === 0) {
      throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Practice attempt not found');
    }
    if (rows[0].submitted_at) {
      throw new AppError(409, 'ALREADY_SUBMITTED', 'This attempt has already been submitted');
    }

    const questions = Array.isArray(rows[0].questions) ? rows[0].questions : [];
    const q = questions[index];
    if (!q) {
      throw new AppError(400, 'INVALID_QUESTION_INDEX', 'Question index out of range');
    }

    res.json({
      index,
      correct: answer === q.correctIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/attempts/:id/submit
router.post('/:id/submit', validate(submitAttemptSchema), async (req, res, next) => {
  const attemptId = req.params.id;
  const userId = req.user.id;
  const { answers, checkedSteps } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: attemptRows } = await client.query(
      `SELECT a.id, a.topic_id, a.difficulty, a.questions, a.submitted_at,
              t.course_id
       FROM attempts a
       JOIN topics t ON t.id = a.topic_id
       JOIN courses c ON c.id = t.course_id
       WHERE a.id = $1 AND a.user_id = $2 AND c.user_id = $2
       FOR UPDATE`,
      [attemptId, userId]
    );

    if (attemptRows.length === 0) {
      throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Practice attempt not found');
    }

    const attempt = attemptRows[0];
    if (attempt.submitted_at) {
      throw new AppError(409, 'ALREADY_SUBMITTED', 'This attempt has already been submitted');
    }

    const questions = Array.isArray(attempt.questions) ? attempt.questions : [];
    if (answers.length !== questions.length) {
      throw new AppError(
        400,
        'ANSWER_COUNT_MISMATCH',
        `Expected ${questions.length} answers, received ${answers.length}`
      );
    }

    let correctCount = 0;
    const perQuestion = questions.map((q, idx) => {
      const selected = answers[idx];
      const correct = selected === q.correctIndex;
      if (correct) correctCount += 1;
      return {
        correct,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      };
    });

    const score = questions.length > 0
      ? Math.round((correctCount / questions.length) * 100) / 100
      : 0;

    const storedAnswers = checkedSteps
      ? { answers, checkedSteps }
      : answers;

    await client.query(
      `UPDATE attempts
       SET answers = $1::jsonb, score = $2, submitted_at = now()
       WHERE id = $3 AND user_id = $4`,
      [JSON.stringify(storedAnswers), score, attemptId, userId]
    );

    const { rows: progRows } = await client.query(
      `SELECT mastery, attempts_count
       FROM topic_progress
       WHERE user_id = $1 AND topic_id = $2`,
      [userId, attempt.topic_id]
    );

    const oldMastery = progRows.length > 0 ? Number(progRows[0].mastery) : 0;
    const priorAttempts = progRows.length > 0 ? Number(progRows[0].attempts_count) : 0;

    const updatedMastery = newMastery(oldMastery, score, priorAttempts);
    const updatedStatus = statusFor(updatedMastery);
    const nextDifficulty = difficultyFor(updatedMastery);

    await client.query(
      `INSERT INTO topic_progress (user_id, topic_id, mastery, attempts_count, status, last_activity)
       VALUES ($1, $2, $3, 1, $4, now())
       ON CONFLICT (user_id, topic_id)
       DO UPDATE SET
         mastery = $3,
         attempts_count = topic_progress.attempts_count + 1,
         status = $4,
         last_activity = now()`,
      [userId, attempt.topic_id, updatedMastery, updatedStatus]
    );

    // Compute whether replanning should be suggested based on weak topics in a row or missed days.
    const { rows: recentStatuses } = await client.query(
      `SELECT tp.status, tp.last_activity
       FROM topic_progress tp
       JOIN topics t ON t.id = tp.topic_id
       JOIN courses c ON c.id = t.course_id
       WHERE c.id = $1 AND c.user_id = $2 AND tp.user_id = $2 AND tp.attempts_count > 0
       ORDER BY tp.last_activity DESC
       LIMIT 5`,
      [attempt.course_id, userId]
    );

    let consecutiveWeak = 0;
    for (const row of recentStatuses) {
      if (row.status === 'weak') consecutiveWeak += 1;
      else break;
    }

    const { rows: courseRows } = await client.query(
      `SELECT start_date FROM courses WHERE id = $1 AND user_id = $2`,
      [attempt.course_id, userId]
    );
    const daysMissed = courseRows[0]?.start_date && recentStatuses.length > 1
      ? Math.max(
          0,
          Math.floor(
            (Date.now() - new Date(recentStatuses[1].last_activity).getTime()) / 86_400_000
          )
        )
      : 0;

    const suggestReplan = needsReplan({ consecutiveWeak, daysMissed });

    await client.query('COMMIT');

    res.json({
      score,
      correctCount,
      totalQuestions: questions.length,
      oldMastery,
      mastery: updatedMastery,
      status: updatedStatus,
      nextDifficulty,
      perQuestion,
      suggestReplan,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

export default router;
