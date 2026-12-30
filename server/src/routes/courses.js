import { Router } from 'express';
import { pool, query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateJson } from '../services/gemini.js';
import {
  buildAnalyzePrompts,
  buildPlanPrompts,
  buildReplanPrompts,
} from '../services/prompts.js';
import {
  analyzeOutputSchema,
  analyzeRequestSchema,
  createCourseSchema,
  planOutputSchema,
  replanOutputSchema,
  updatePlanSchema,
} from '../validators/schemas.js';

const router = Router();
router.use(requireAuth);

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function parseDeadlineDate(deadlineText, startDateStr) {
  if (!deadlineText || typeof deadlineText !== 'string') return null;
  const text = deadlineText.trim().toLowerCase();

  // Direct ISO date match (YYYY-MM-DD)
  const isoMatch = text.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (isoMatch) return isoMatch[1];

  const base = startDateStr ? new Date(`${startDateStr}T00:00:00Z`) : new Date();
  const numMatch = text.match(/(\d+)\s*(day|week|month)/);
  if (!numMatch) return null;

  const qty = Number(numMatch[1]);
  const unit = numMatch[2];
  if (!Number.isFinite(qty) || qty <= 0 || qty > 365) return null;

  const target = new Date(base.getTime());
  if (unit.startsWith('day')) target.setUTCDate(target.getUTCDate() + qty);
  else if (unit.startsWith('week')) target.setUTCDate(target.getUTCDate() + qty * 7);
  else if (unit.startsWith('month')) target.setUTCMonth(target.getUTCMonth() + qty);
  return target.toISOString().slice(0, 10);
}

function daysBetween(fromDate, toDate) {
  const msPerDay = 86_400_000;
  return Math.ceil((toDate.getTime() - fromDate.getTime()) / msPerDay);
}

function findAllergyConflict(allergies, chapters) {
  const cleaned = (allergies || [])
    .map((a) => String(a).trim().toLowerCase())
    .filter((a) => a.length >= 2);
  if (cleaned.length === 0) return null;

  for (const ch of chapters) {
    for (const topic of ch.topics) {
      const hay = `${topic.title} ${topic.summary}`.toLowerCase();
      for (const allergy of cleaned) {
        // Match singular/plural word forms (e.g. peanut / peanuts).
        const stem = allergy.endsWith('s') && allergy.length > 3 ? allergy.slice(0, -1) : allergy;
        if (hay.includes(allergy) || hay.includes(stem)) {
          return { topicTitle: topic.title, allergy };
        }
      }
    }
  }
  return null;
}

function capTopics(chapters, maxTotal = 8) {
  let remaining = maxTotal;
  const result = [];
  for (const ch of chapters) {
    if (remaining <= 0) break;
    const sliced = ch.topics.slice(0, remaining);
    if (sliced.length > 0) {
      result.push({ ...ch, topics: sliced });
      remaining -= sliced.length;
    }
  }
  return result;
}

function mergeAnswersIntoProfile(profile, missingQuestions, answers) {
  if (!answers || typeof answers !== 'object') return profile;
  const next = {
    ...profile,
    equipment: [...(profile.equipment || [])],
    allergies: [...(profile.allergies || [])],
    physicalLimits: [...(profile.physicalLimits || [])],
  };

  for (const q of missingQuestions || []) {
    const raw = answers[q.id];
    if (!raw || !String(raw).trim()) continue;
    const val = String(raw).trim();
    switch (q.field) {
      case 'deadline':
        next.deadline = val;
        break;
      case 'dailyMinutes': {
        const num = Number(val.match(/\d+/)?.[0]);
        if (Number.isFinite(num) && num > 0) next.dailyMinutes = Math.min(num, 600);
        break;
      }
      case 'level': {
        const lower = val.toLowerCase();
        if (lower.includes('adv')) next.level = 'advanced';
        else if (lower.includes('inter')) next.level = 'intermediate';
        else if (lower.includes('beg')) next.level = 'beginner';
        break;
      }
      case 'equipment': {
        const items = val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        next.equipment = Array.from(new Set([...next.equipment, ...items]));
        break;
      }
      case 'allergies': {
        const lower = val.toLowerCase();
        if (!['none', 'no', 'n/a', 'nothing'].includes(lower)) {
          const items = val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          next.allergies = Array.from(new Set([...next.allergies, ...items]));
        }
        break;
      }
      case 'physicalLimits': {
        const lower = val.toLowerCase();
        if (!['none', 'no', 'n/a', 'nothing'].includes(lower)) {
          const items = val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          next.physicalLimits = Array.from(new Set([...next.physicalLimits, ...items]));
        }
        break;
      }
      case 'style':
        next.style = val;
        break;
      default:
        next.notes = next.notes ? `${next.notes}; ${val}` : val;
        break;
    }
  }

  return next;
}

export async function loadFullCourse(courseId, userId) {
  const { rows: courseRows } = await query(
    `SELECT * FROM courses WHERE id = $1 AND user_id = $2`,
    [courseId, userId]
  );
  if (courseRows.length === 0) return null;
  const course = courseRows[0];

  const { rows: chapterRows } = await query(
    `SELECT ch.*
     FROM chapters ch
     JOIN courses c ON c.id = ch.course_id
     WHERE ch.course_id = $1 AND c.user_id = $2
     ORDER BY ch.position ASC`,
    [courseId, userId]
  );

  const { rows: topicRows } = await query(
    `SELECT t.*,
            COALESCE(tp.mastery, 0) AS mastery,
            COALESCE(tp.attempts_count, 0) AS attempts_count,
            COALESCE(tp.status, 'not_started') AS progress_status,
            tp.last_activity
     FROM topics t
     JOIN courses c ON c.id = t.course_id
     LEFT JOIN topic_progress tp
       ON tp.topic_id = t.id AND tp.user_id = $2
     WHERE t.course_id = $1 AND c.user_id = $2
     ORDER BY t.position ASC`,
    [courseId, userId]
  );

  const topicsByChapter = new Map();
  for (const t of topicRows) {
    const list = topicsByChapter.get(t.chapter_id) || [];
    list.push({
      id: t.id,
      chapter_id: t.chapter_id,
      course_id: t.course_id,
      position: t.position,
      title: t.title,
      summary: t.summary,
      check_type: t.check_type,
      character: t.character,
      is_remedial: t.is_remedial,
      progress: {
        mastery: Number(t.mastery),
        attempts_count: Number(t.attempts_count),
        status: t.progress_status,
        last_activity: t.last_activity,
      },
    });
    topicsByChapter.set(t.chapter_id, list);
  }

  return {
    ...course,
    chapters: chapterRows.map((ch) => ({
      ...ch,
      topics: topicsByChapter.get(ch.id) || [],
    })),
  };
}

// 1. POST /api/courses/analyze
router.post('/analyze', validate(analyzeRequestSchema), async (req, res, next) => {
  try {
    const { request, genre, language } = req.body;
    const { system, prompt } = buildAnalyzePrompts({ request, genre, language });
    const result = await generateJson({
      system,
      prompt,
      schema: analyzeOutputSchema,
      temperature: 0.3,
    });

    if (result.refused) {
      return res.status(422).json({
        error: {
          code: 'REQUEST_REFUSED',
          message:
            result.refusalMessage ||
            'Sorry, I cannot create a plan for that request because it may be unsafe.',
          safeAlternative:
            result.safeAlternative ||
            'Try asking for a safe, legal skill you would like to learn step by step.',
        },
      });
    }

    res.json({
      profile: result.profile,
      missingQuestions: result.missingQuestions,
    });
  } catch (err) {
    next(err);
  }
});

// 2. POST /api/courses
router.post('/', validate(createCourseSchema), async (req, res, next) => {
  try {
    const { request, genre, language, answers } = req.body;

    // Step 1: Extract structured profile (and re-check safety).
    const analyzePrompts = buildAnalyzePrompts({ request, genre, language });
    const analysis = await generateJson({
      system: analyzePrompts.system,
      prompt: analyzePrompts.prompt,
      schema: analyzeOutputSchema,
      temperature: 0.3,
    });

    if (analysis.refused) {
      throw new AppError(
        422,
        'REQUEST_REFUSED',
        analysis.refusalMessage ||
          'Sorry, I cannot create a plan for that request because it may be unsafe.',
        { safeAlternative: analysis.safeAlternative }
      );
    }

    const profile = mergeAnswersIntoProfile(
      analysis.profile,
      analysis.missingQuestions,
      answers
    );

    // Also merge any free-key answer not matched by missingQuestions ID.
    if (answers) {
      const knownIds = new Set((analysis.missingQuestions || []).map((q) => q.id));
      for (const [key, val] of Object.entries(answers)) {
        if (knownIds.has(key) || !val?.trim()) continue;
        const lowerKey = key.toLowerCase();
        if (lowerKey.includes('allerg')) {
          const clean = val.trim();
          if (!['none', 'no', 'n/a', 'nothing'].includes(clean.toLowerCase())) {
            profile.allergies = Array.from(
              new Set([
                ...(profile.allergies || []),
                ...clean.split(',').map((s) => s.trim()).filter(Boolean),
              ])
            );
          }
        } else if (lowerKey.includes('equip')) {
          profile.equipment = Array.from(
            new Set([
              ...(profile.equipment || []),
              ...val.split(',').map((s) => s.trim()).filter(Boolean),
            ])
          );
        } else if (lowerKey.includes('deadline')) {
          profile.deadline = val.trim();
        } else if (lowerKey.includes('minute') || lowerKey.includes('time')) {
          const num = Number(val.match(/\d+/)?.[0]);
          if (Number.isFinite(num) && num > 0) profile.dailyMinutes = Math.min(num, 600);
        } else if (lowerKey.includes('level')) {
          const lower = val.toLowerCase();
          if (lower.includes('adv')) profile.level = 'advanced';
          else if (lower.includes('inter')) profile.level = 'intermediate';
          else if (lower.includes('beg')) profile.level = 'beginner';
        }
      }
    }

    // Step 2: Generate the course plan with allergy guard (regenerate once on conflict).
    let planPrompts = buildPlanPrompts({ request, profile, genre, language });
    let plan = await generateJson({
      system: planPrompts.system,
      prompt: planPrompts.prompt,
      schema: planOutputSchema,
      temperature: 0.6,
    });

    const conflict = findAllergyConflict(profile.allergies, plan.chapters);
    if (conflict) {
      planPrompts = buildPlanPrompts({
        request,
        profile,
        genre,
        language,
        rejectedReason: `Topic "${conflict.topicTitle}" mentioned the allergen "${conflict.allergy}". Remove all references to "${conflict.allergy}" and replace with a safe alternative topic.`,
      });
      plan = await generateJson({
        system: planPrompts.system,
        prompt: planPrompts.prompt,
        schema: planOutputSchema,
        temperature: 0.5,
      });

      const secondConflict = findAllergyConflict(profile.allergies, plan.chapters);
      if (secondConflict) {
        throw new AppError(
          422,
          'ALLERGY_GUARD_FAILED',
          `The generated plan still mentioned your allergen (${secondConflict.allergy}). Please try again.`
        );
      }
    }

    const cappedChapters = capTopics(plan.chapters, 8);
    const deadlineDate = parseDeadlineDate(profile.deadline, todayIso());

    // Step 3: Persist course, chapters, and topics atomically.
    const client = await pool.connect();
    let courseId;
    try {
      await client.query('BEGIN');
      const { rows: courseRows } = await client.query(
        `INSERT INTO courses
           (user_id, title, original_request, profile, genre, language, status, feasibility, deadline_date)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, 'draft', $7::jsonb, $8)
         RETURNING id`,
        [
          req.user.id,
          plan.title,
          request,
          JSON.stringify(profile),
          genre,
          language,
          JSON.stringify(plan.feasibility),
          deadlineDate,
        ]
      );
      courseId = courseRows[0].id;

      for (let ci = 0; ci < cappedChapters.length; ci += 1) {
        const ch = cappedChapters[ci];
        const { rows: chRows } = await client.query(
          `INSERT INTO chapters (course_id, position, title, guide_character)
           VALUES ($1, $2, $3, $4::jsonb)
           RETURNING id`,
          [courseId, ci + 1, ch.title, JSON.stringify(ch.guide_character)]
        );
        const chapterId = chRows[0].id;

        for (let ti = 0; ti < ch.topics.length; ti += 1) {
          const topic = ch.topics[ti];
          await client.query(
            `INSERT INTO topics
               (chapter_id, course_id, position, title, summary, check_type, character, is_remedial)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, false)`,
            [
              chapterId,
              courseId,
              ti + 1,
              topic.title,
              topic.summary,
              topic.check_type,
              JSON.stringify(topic.character),
            ]
          );
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const fullCourse = await loadFullCourse(courseId, req.user.id);
    res.status(201).json({ course: fullCourse });
  } catch (err) {
    next(err);
  }
});

// 3. GET /api/courses
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT c.id, c.title, c.original_request, c.genre, c.language, c.status,
              c.feasibility, c.start_date, c.deadline_date, c.created_at,
              COUNT(DISTINCT t.id)::int AS total_topics,
              COUNT(DISTINCT CASE WHEN tp.status = 'mastered' THEN t.id END)::int AS mastered_topics,
              COUNT(DISTINCT CASE WHEN tp.status = 'weak' THEN t.id END)::int AS weak_topics,
              COALESCE(AVG(tp.mastery), 0)::float AS avg_mastery,
              next_t.id AS next_topic_id,
              next_t.title AS next_topic_title,
              next_t.progress_status AS next_topic_status,
              weak_t.id AS weak_topic_id,
              weak_t.title AS weak_topic_title
       FROM courses c
       LEFT JOIN topics t ON t.course_id = c.id
       LEFT JOIN topic_progress tp ON tp.topic_id = t.id AND tp.user_id = c.user_id
       LEFT JOIN LATERAL (
         SELECT t2.id, t2.title, COALESCE(tp2.status, 'not_started') AS progress_status
         FROM topics t2
         JOIN chapters ch2 ON ch2.id = t2.chapter_id
         LEFT JOIN topic_progress tp2 ON tp2.topic_id = t2.id AND tp2.user_id = c.user_id
         WHERE t2.course_id = c.id
           AND COALESCE(tp2.status, 'not_started') <> 'mastered'
         ORDER BY
           CASE COALESCE(tp2.status, 'not_started')
             WHEN 'learning' THEN 0
             WHEN 'weak' THEN 1
             ELSE 2
           END,
           ch2.position ASC,
           t2.position ASC
         LIMIT 1
       ) next_t ON true
       LEFT JOIN LATERAL (
         SELECT t3.id, t3.title
         FROM topics t3
         JOIN chapters ch3 ON ch3.id = t3.chapter_id
         JOIN topic_progress tp3 ON tp3.topic_id = t3.id AND tp3.user_id = c.user_id
         WHERE t3.course_id = c.id
           AND tp3.status = 'weak'
         ORDER BY ch3.position ASC, t3.position ASC
         LIMIT 1
       ) weak_t ON true
       WHERE c.user_id = $1
       GROUP BY c.id, next_t.id, next_t.title, next_t.progress_status, weak_t.id, weak_t.title
       ORDER BY c.created_at DESC`,
      [req.user.id]
    );

    const courses = rows.map((r) => ({
      ...r,
      nextTopic: r.next_topic_id
        ? { id: r.next_topic_id, title: r.next_topic_title, status: r.next_topic_status }
        : null,
      weakTopic: r.weak_topic_id
        ? { id: r.weak_topic_id, title: r.weak_topic_title }
        : null,
      completionPercent:
        r.total_topics > 0 ? Math.round((r.mastered_topics / r.total_topics) * 100) : 0,
    }));

    res.json({ courses });
  } catch (err) {
    next(err);
  }
});

// 3b. GET /api/courses/:id
router.get('/:id', async (req, res, next) => {
  try {
    const course = await loadFullCourse(req.params.id, req.user.id);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found');
    }
    res.json({ course });
  } catch (err) {
    next(err);
  }
});

// 4. PUT /api/courses/:id/plan
router.put('/:id/plan', validate(updatePlanSchema), async (req, res, next) => {
  const courseId = req.params.id;
  const userId = req.user.id;
  const { title, chapters } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: courseRows } = await client.query(
      `SELECT id FROM courses WHERE id = $1 AND user_id = $2`,
      [courseId, userId]
    );
    if (courseRows.length === 0) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found');
    }

    if (title) {
      await client.query(
        `UPDATE courses SET title = $1 WHERE id = $2 AND user_id = $3`,
        [title, courseId, userId]
      );
    }

    const { rows: existingChapters } = await client.query(
      `SELECT ch.id, ch.guide_character
       FROM chapters ch
       JOIN courses c ON c.id = ch.course_id
       WHERE ch.course_id = $1 AND c.user_id = $2`,
      [courseId, userId]
    );
    const existingChapterMap = new Map(existingChapters.map((c) => [c.id, c]));

    const { rows: existingTopics } = await client.query(
      `SELECT t.id, t.character, t.is_remedial
       FROM topics t
       JOIN courses c ON c.id = t.course_id
       WHERE t.course_id = $1 AND c.user_id = $2`,
      [courseId, userId]
    );
    const existingTopicMap = new Map(existingTopics.map((t) => [t.id, t]));

    const keptChapterIds = [];
    const keptTopicIds = [];

    for (let ci = 0; ci < chapters.length; ci += 1) {
      const chInput = chapters[ci];
      let chapterId;

      if (chInput.id && existingChapterMap.has(chInput.id)) {
        chapterId = chInput.id;
        const guide =
          chInput.guide_character || existingChapterMap.get(chInput.id).guide_character || {};
        await client.query(
          `UPDATE chapters
           SET position = $1, title = $2, guide_character = $3::jsonb
           WHERE id = $4 AND course_id = $5`,
          [ci + 1, chInput.title, JSON.stringify(guide), chapterId, courseId]
        );
      } else {
        const defaultGuide = chInput.guide_character || {
          name: 'Chapter Guide',
          personality: 'Warm and organized',
          look: 'Friendly explorer carrying a glowing notebook',
        };
        const { rows: inserted } = await client.query(
          `INSERT INTO chapters (course_id, position, title, guide_character)
           VALUES ($1, $2, $3, $4::jsonb)
           RETURNING id`,
          [courseId, ci + 1, chInput.title, JSON.stringify(defaultGuide)]
        );
        chapterId = inserted[0].id;
      }
      keptChapterIds.push(chapterId);

      for (let ti = 0; ti < chInput.topics.length; ti += 1) {
        const tInput = chInput.topics[ti];
        if (tInput.id && existingTopicMap.has(tInput.id)) {
          const prev = existingTopicMap.get(tInput.id);
          const charObj = tInput.character || prev.character || {};
          await client.query(
            `UPDATE topics
             SET chapter_id = $1, position = $2, title = $3, summary = $4,
                 check_type = $5, character = $6::jsonb, is_remedial = $7
             WHERE id = $8 AND course_id = $9`,
            [
              chapterId,
              ti + 1,
              tInput.title,
              tInput.summary ?? '',
              tInput.check_type,
              JSON.stringify(charObj),
              tInput.is_remedial ?? prev.is_remedial,
              tInput.id,
              courseId,
            ]
          );
          keptTopicIds.push(tInput.id);
        } else {
          const defaultChar = tInput.character || {
            name: 'Saga Tutor',
            personality: 'Encouraging and practical',
            look: 'Curious mentor wearing bright headphones',
          };
          const { rows: insertedTopic } = await client.query(
            `INSERT INTO topics
               (chapter_id, course_id, position, title, summary, check_type, character, is_remedial)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
             RETURNING id`,
            [
              chapterId,
              courseId,
              ti + 1,
              tInput.title,
              tInput.summary ?? '',
              tInput.check_type,
              JSON.stringify(defaultChar),
              Boolean(tInput.is_remedial),
            ]
          );
          keptTopicIds.push(insertedTopic[0].id);
        }
      }
    }

    // Delete removed topics and chapters owned by this course.
    if (keptTopicIds.length > 0) {
      await client.query(
        `DELETE FROM topics
         WHERE course_id = $1 AND NOT (id = ANY($2::uuid[]))`,
        [courseId, keptTopicIds]
      );
    }
    if (keptChapterIds.length > 0) {
      await client.query(
        `DELETE FROM chapters
         WHERE course_id = $1 AND NOT (id = ANY($2::uuid[]))`,
        [courseId, keptChapterIds]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }

  try {
    const course = await loadFullCourse(courseId, userId);
    res.json({ course });
  } catch (err) {
    next(err);
  }
});

// 5. POST /api/courses/:id/approve
router.post('/:id/approve', async (req, res, next) => {
  try {
    const { rows: courseRows } = await query(
      `SELECT id, profile, start_date, deadline_date
       FROM courses
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (courseRows.length === 0) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found');
    }

    const startDate = todayIso();
    const deadlineDate =
      parseDeadlineDate(courseRows[0].profile?.deadline, startDate) ||
      courseRows[0].deadline_date;

    await query(
      `UPDATE courses
       SET status = 'active', start_date = $1, deadline_date = $2
       WHERE id = $3 AND user_id = $4`,
      [startDate, deadlineDate, req.params.id, req.user.id]
    );

    const course = await loadFullCourse(req.params.id, req.user.id);
    res.json({ course });
  } catch (err) {
    next(err);
  }
});

// 6. POST /api/courses/:id/replan
router.post('/:id/replan', async (req, res, next) => {
  const courseId = req.params.id;
  const userId = req.user.id;

  try {
    const fullCourse = await loadFullCourse(courseId, userId);
    if (!fullCourse) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found');
    }

    const allTopics = fullCourse.chapters.flatMap((ch) => ch.topics);
    const progressByTopic = new Map(allTopics.map((t) => [t.id, t.progress]));

    let lastActivityDate = null;
    for (const t of allTopics) {
      if (t.progress.last_activity) {
        const d = new Date(t.progress.last_activity);
        if (!lastActivityDate || d > lastActivityDate) lastActivityDate = d;
      }
    }

    const daysSinceLastActivity = lastActivityDate
      ? Math.max(0, Math.floor((Date.now() - lastActivityDate.getTime()) / 86_400_000))
      : null;

    const daysLeft = fullCourse.deadline_date
      ? daysBetween(new Date(), new Date(`${String(fullCourse.deadline_date).slice(0, 10)}T23:59:59Z`))
      : null;

    const { system, prompt } = buildReplanPrompts({
      course: fullCourse,
      chapters: fullCourse.chapters,
      topics: allTopics,
      progressByTopic,
      daysSinceLastActivity,
      daysLeft,
      genre: fullCourse.genre,
      language: fullCourse.language,
    });

    const adjustment = await generateJson({
      system,
      prompt,
      schema: replanOutputSchema,
      temperature: 0.5,
    });

    // Apply up to 2 remedial topics safely after their referenced topic.
    const addedTopics = [];
    const topicById = new Map(allTopics.map((t) => [t.id, t]));
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const toInsert = (adjustment.remedialTopics || []).slice(0, 2);
      for (const rem of toInsert) {
        const anchor = topicById.get(rem.afterTopicId);
        if (!anchor) continue;

        // Avoid duplicate remedial titles in the same course.
        const { rows: dup } = await client.query(
          `SELECT id FROM topics WHERE course_id = $1 AND lower(title) = lower($2)`,
          [courseId, rem.title]
        );
        if (dup.length > 0) continue;

        // Shift following topics in the same chapter down by 1.
        await client.query(
          `UPDATE topics
           SET position = position + 1
           WHERE chapter_id = $1 AND course_id = $2 AND position > $3`,
          [anchor.chapter_id, courseId, anchor.position]
        );

        const { rows: inserted } = await client.query(
          `INSERT INTO topics
             (chapter_id, course_id, position, title, summary, check_type, character, is_remedial)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, true)
           RETURNING *`,
          [
            anchor.chapter_id,
            courseId,
            anchor.position + 1,
            rem.title,
            rem.summary,
            rem.check_type,
            JSON.stringify(rem.character),
          ]
        );
        addedTopics.push(inserted[0]);
      }

      await client.query(
        `UPDATE courses SET feasibility = $1::jsonb WHERE id = $2 AND user_id = $3`,
        [JSON.stringify(adjustment.feasibility), courseId, userId]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const updatedCourse = await loadFullCourse(courseId, userId);
    res.json({
      course: updatedCourse,
      addedTopics,
      feasibility: adjustment.feasibility,
      changeSummary: adjustment.changeSummary,
    });
  } catch (err) {
    next(err);
  }
});

// 7. GET /api/courses/:id/progress
router.get('/:id/progress', async (req, res, next) => {
  try {
    const course = await loadFullCourse(req.params.id, req.user.id);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found');
    }

    const topicRows = [];
    for (const ch of course.chapters) {
      for (const t of ch.topics) {
        topicRows.push({
          id: t.id,
          title: t.title,
          chapterTitle: ch.title,
          check_type: t.check_type,
          is_remedial: t.is_remedial,
          mastery: t.progress.mastery,
          status: t.progress.status,
          attempts: t.progress.attempts_count,
          last_activity: t.progress.last_activity,
        });
      }
    }

    const total = topicRows.length;
    const mastered = topicRows.filter((t) => t.status === 'mastered').length;
    const completionPercent = total > 0 ? Math.round((mastered / total) * 100) : 0;
    const weakTopics = topicRows.filter((t) => t.status === 'weak');

    const { rows: attemptRows } = await query(
      `SELECT a.submitted_at, a.score, t.title AS topic
       FROM attempts a
       JOIN topics t ON t.id = a.topic_id
       JOIN courses c ON c.id = t.course_id
       WHERE c.id = $1 AND c.user_id = $2 AND a.user_id = $2 AND a.submitted_at IS NOT NULL
       ORDER BY a.submitted_at ASC`,
      [course.id, req.user.id]
    );

    const scoreHistory = attemptRows.map((a) => ({
      date: new Date(a.submitted_at).toISOString().slice(0, 10),
      topic: a.topic,
      score: Math.round(Number(a.score) * 100),
    }));

    const daysLeft = course.deadline_date
      ? daysBetween(new Date(), new Date(`${String(course.deadline_date).slice(0, 10)}T23:59:59Z`))
      : null;

    const remainingTopics = total - mastered;
    const baseRealistic = course.feasibility?.realistic ?? true;
    const onTrack =
      baseRealistic &&
      (daysLeft === null || daysLeft > 0 || remainingTopics === 0) &&
      weakTopics.length <= 1;

    res.json({
      courseTitle: course.title,
      status: course.status,
      completionPercent,
      topics: topicRows,
      weakTopics,
      scoreHistory,
      daysLeft,
      onTrack,
      feasibility: course.feasibility || {
        realistic: onTrack,
        note: onTrack ? 'You are on track.' : 'Review weak topics or adjust your timeline.',
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
