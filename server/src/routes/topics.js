import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateJson } from '../services/gemini.js';
import { difficultyFor } from '../services/adaptive.js';
import { buildLessonPrompts, buildPracticePrompts } from '../services/prompts.js';
import { buildCartoonVideoPrompts } from '../services/videoPrompts.js';
import {
  checklistPracticeOutputSchema,
  lessonOutputSchema,
  lessonRequestSchema,
  quizPracticeOutputSchema,
} from '../validators/schemas.js';
import { cartoonVideoOutputSchema, videoRequestSchema } from '../validators/videoSchemas.js';

const router = Router();
router.use(requireAuth);

async function loadOwnedTopic(topicId, userId) {
  const { rows } = await query(
    `SELECT t.id, t.chapter_id, t.course_id, t.position, t.title, t.summary,
            t.check_type, t.character, t.is_remedial, t.cartoon_video,
            ch.title AS chapter_title, ch.guide_character,
            c.title AS course_title, c.profile, c.genre, c.language,
            COALESCE(tp.mastery, 0) AS mastery,
            COALESCE(tp.attempts_count, 0) AS attempts_count,
            COALESCE(tp.status, 'not_started') AS progress_status
     FROM topics t
     JOIN chapters ch ON ch.id = t.chapter_id
     JOIN courses c ON c.id = t.course_id
     LEFT JOIN topic_progress tp ON tp.topic_id = t.id AND tp.user_id = $2
     WHERE t.id = $1 AND c.user_id = $2`,
    [topicId, userId]
  );
  return rows[0] || null;
}

function normalizeStyleKey(styleText) {
  if (!styleText || !styleText.trim()) return 'default';
  return styleText
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 120);
}

// POST /api/topics/:id/lesson
router.post('/:id/lesson', validate(lessonRequestSchema), async (req, res, next) => {
  try {
    const topic = await loadOwnedTopic(req.params.id, req.user.id);
    if (!topic) {
      throw new AppError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
    }

    const requestStyle = req.body.style?.trim() || null;
    const scope = req.body.scope || 'this_topic';

    if (scope === 'from_now_on' && requestStyle) {
      const updatedProfile = { ...(topic.profile || {}), style: requestStyle };
      await query(
        `UPDATE courses SET profile = $1::jsonb WHERE id = $2 AND user_id = $3`,
        [JSON.stringify(updatedProfile), topic.course_id, req.user.id]
      );
      topic.profile = updatedProfile;
    }

    // Effective style = request.style > course.profile.style > genre default.
    const effectiveStyle = requestStyle || topic.profile?.style || null;
    const styleKey = normalizeStyleKey(effectiveStyle);

    // Check lesson cache first.
    const { rows: cachedRows } = await query(
      `SELECT l.content, l.style_key, l.created_at
       FROM lessons l
       JOIN topics t ON t.id = l.topic_id
       JOIN courses c ON c.id = t.course_id
       WHERE l.topic_id = $1
         AND l.genre = $2
         AND l.language = $3
         AND l.style_key = $4
         AND c.user_id = $5`,
      [topic.id, topic.genre, topic.language, styleKey, req.user.id]
    );

    let lessonContent;
    let cached = false;

    if (cachedRows.length > 0) {
      lessonContent = cachedRows[0].content;
      cached = true;
    } else {
      const { system, prompt } = buildLessonPrompts({
        course: {
          title: topic.course_title,
          profile: topic.profile || {},
        },
        chapter: {
          title: topic.chapter_title,
          guide_character: topic.guide_character,
        },
        topic: {
          title: topic.title,
          summary: topic.summary,
          check_type: topic.check_type,
          character: topic.character,
        },
        style: effectiveStyle,
        genre: topic.genre,
        language: topic.language,
      });

      lessonContent = await generateJson({
        system,
        prompt,
        schema: lessonOutputSchema,
        temperature: 0.7,
      });

      await query(
        `INSERT INTO lessons (topic_id, genre, language, style_key, content)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         ON CONFLICT (topic_id, genre, language, style_key)
         DO UPDATE SET content = EXCLUDED.content`,
        [topic.id, topic.genre, topic.language, styleKey, JSON.stringify(lessonContent)]
      );
    }

    // Move status from not_started -> learning and record last_activity.
    await query(
      `INSERT INTO topic_progress (user_id, topic_id, mastery, attempts_count, status, last_activity)
       VALUES ($1, $2, 0, 0, 'learning', now())
       ON CONFLICT (user_id, topic_id)
       DO UPDATE SET
         status = CASE WHEN topic_progress.status = 'not_started' THEN 'learning' ELSE topic_progress.status END,
         last_activity = now()`,
      [req.user.id, topic.id]
    );

    res.json({
      lesson: lessonContent,
      cached,
      effectiveStyle: effectiveStyle || topic.genre,
      styleKey,
      topic: {
        id: topic.id,
        course_id: topic.course_id,
        chapter_id: topic.chapter_id,
        title: topic.title,
        summary: topic.summary,
        check_type: topic.check_type,
        is_remedial: topic.is_remedial,
        genre: topic.genre,
        language: topic.language,
      },
      character: topic.character,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/topics/:id/practice
router.post('/:id/practice', async (req, res, next) => {
  try {
    const topic = await loadOwnedTopic(req.params.id, req.user.id);
    if (!topic) {
      throw new AppError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
    }

    const difficulty = difficultyFor(Number(topic.mastery));
    const { system, prompt } = buildPracticePrompts({
      course: {
        title: topic.course_title,
        profile: topic.profile || {},
      },
      topic: {
        title: topic.title,
        summary: topic.summary,
        check_type: topic.check_type,
      },
      difficulty,
      genre: topic.genre,
      language: topic.language,
    });

    const isChecklist = topic.check_type === 'checklist';
    const generated = await generateJson({
      system,
      prompt,
      schema: isChecklist ? checklistPracticeOutputSchema : quizPracticeOutputSchema,
      temperature: 0.6,
    });

    // Store full questions (including correctIndex & explanation) in attempts table.
    const { rows } = await query(
      `INSERT INTO attempts (user_id, topic_id, difficulty, questions)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING id`,
      [req.user.id, topic.id, difficulty, JSON.stringify(generated.questions)]
    );

    // NEVER send correctIndex or explanations to the browser before submission.
    const safeQuestions = generated.questions.map((q) => ({
      question: q.question,
      options: q.options,
    }));

    res.status(201).json({
      attemptId: rows[0].id,
      difficulty,
      check_type: topic.check_type,
      topic: {
        id: topic.id,
        title: topic.title,
        course_id: topic.course_id,
      },
      steps: isChecklist ? generated.steps : null,
      questions: safeQuestions,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/topics/:id/video
router.post('/:id/video', validate(videoRequestSchema), async (req, res, next) => {
  try {
    const topic = await loadOwnedTopic(req.params.id, req.user.id);
    if (!topic) {
      throw new AppError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
    }

    if (!req.body.regenerate && topic.cartoon_video) {
      return res.json({ video: topic.cartoon_video, language: topic.language, cached: true });
    }

    // Pull latest cached lesson if one exists so the video aligns tightly with the lesson.
    const { rows: lessonRows } = await query(
      `SELECT content FROM lessons WHERE topic_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [topic.id]
    );
    const lessonContent = lessonRows[0]?.content;
    const sourceContent = lessonContent
      ? JSON.stringify({
          explanation: lessonContent.explanation,
          storyExample: lessonContent.storyExample,
          demonstration: lessonContent.demonstration,
          safetyNotes: lessonContent.safetyNotes,
          recap: lessonContent.recap,
        })
      : `${topic.title}: ${topic.summary}. Course: ${topic.course_title}. Allergies: ${(topic.profile?.allergies || []).join(', ') || 'none'}. Equipment: ${(topic.profile?.equipment || []).join(', ') || 'none'}.`;

    const { system, prompt } = buildCartoonVideoPrompts({
      title: topic.title,
      characterName: topic.character?.name || 'Saga Tutor',
      characterPersonality: topic.character?.personality || 'Playful and encouraging',
      sourceContent,
      language: topic.language,
      isGroundedDocument: false,
    });

    const video = await generateJson({
      system,
      prompt,
      schema: cartoonVideoOutputSchema,
      temperature: 0.7,
    });

    await query(
      `UPDATE topics t
       SET cartoon_video = $1::jsonb
       FROM courses c
       WHERE t.id = $2 AND t.course_id = c.id AND c.user_id = $3`,
      [JSON.stringify(video), topic.id, req.user.id]
    );

    res.json({ video, language: topic.language, cached: false });
  } catch (err) {
    next(err);
  }
});

export default router;
