import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { extractText as extractPdfText } from 'unpdf';
import { pool, query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateJson, generateMultimodalJson } from '../services/gemini.js';
import {
  buildOcrPrompt,
  buildRevisionPlanPrompts,
  buildStudyExplanationPrompts,
  buildStudyQuizPrompts,
  buildStudyTopicsPrompts,
  buildVisualMapPrompts,
} from '../services/studyPrompts.js';
import { buildCartoonVideoPrompts } from '../services/videoPrompts.js';
import { cartoonVideoOutputSchema, videoRequestSchema } from '../validators/videoSchemas.js';
import {
  explainTopicSchema,
  generateRevisionSchema,
  generateStudyQuizSchema,
  generateVisualSchema,
  ocrOutputSchema,
  revisionPlanOutputSchema,
  studyExplanationOutputSchema,
  studyQuizOutputSchema,
  studyTopicsOutputSchema,
  submitStudyQuizSchema,
  updateDocumentTextSchema,
  visualMapOutputSchema,
} from '../validators/studySchemas.js';

const router = Router();
router.use(requireAuth);

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many document uploads. Please wait a few minutes and try again.',
      },
    });
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = (file.originalname.split('.').pop() || '').toLowerCase();
    const okExt = ['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(ext);
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !okExt) {
      return cb(
        new AppError(
          400,
          'INVALID_FILE_TYPE',
          'Only PDF, JPG, JPEG, PNG, and WebP files are allowed.'
        )
      );
    }
    cb(null, true);
  },
});

function handleUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError(400, 'FILE_TOO_LARGE', 'File must be 15 MB or smaller.')
      );
    }
    return next(err);
  });
}

function cleanTitleFromFilename(filename) {
  return (
    filename
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'Untitled Study Material'
  );
}

function classifyConceptStatus(mastery) {
  if (mastery >= 0.8) return 'strong';
  if (mastery < 0.6) return 'weak';
  return 'learning';
}

function sanitizeQuizForClient(quizRow) {
  const isSubmitted = Boolean(quizRow.submitted_at);
  const questions = Array.isArray(quizRow.questions) ? quizRow.questions : [];
  return {
    id: quizRow.id,
    document_id: quizRow.document_id,
    topic_id: quizRow.topic_id,
    topic_title: quizRow.topic_title,
    difficulty: quizRow.difficulty,
    total_questions: quizRow.total_questions,
    score: quizRow.score !== null ? Number(quizRow.score) : null,
    correct_count: quizRow.correct_count,
    submitted_at: quizRow.submitted_at,
    created_at: quizRow.created_at,
    answers: isSubmitted ? quizRow.answers : null,
    // Strip correctIndex and explanations until the attempt has been submitted.
    questions: questions.map((q) =>
      isSubmitted
        ? q
        : {
            question: q.question,
            options: q.options,
            concept: q.concept,
          }
    ),
  };
}

async function logActivity(userId, documentId, action, label, meta = {}) {
  try {
    await query(
      `INSERT INTO study_activity (user_id, document_id, action, label, meta)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [userId, documentId, action, label, JSON.stringify(meta)]
    );
  } catch (err) {
    console.error('Failed to log study activity:', err.message);
  }
}

async function loadOwnedDocument(documentId, userId) {
  const { rows } = await query(
    `SELECT * FROM study_documents WHERE id = $1 AND user_id = $2`,
    [documentId, userId]
  );
  return rows[0] || null;
}

// ------------------------------------------------------------
// GET /api/documents/summary/dashboard  (must stay above /:id)
// ------------------------------------------------------------
router.get('/summary/dashboard', async (req, res, next) => {
  try {
    const userId = req.user.id;

    const { rows: docs } = await query(
      `SELECT id, title, original_filename, file_type, page_count, is_unreadable,
              topics, revision_plan, last_accessed_at, created_at
       FROM study_documents
       WHERE user_id = $1
       ORDER BY COALESCE(last_accessed_at, created_at) DESC
       LIMIT 10`,
      [userId]
    );

    const { rows: countRows } = await query(
      `SELECT COUNT(*)::int AS total_docs FROM study_documents WHERE user_id = $1`,
      [userId]
    );

    const { rows: quizRows } = await query(
      `SELECT q.id, q.document_id, q.topic_title, q.difficulty, q.score,
              q.correct_count, q.total_questions, q.submitted_at, d.title AS document_title
       FROM study_quizzes q
       JOIN study_documents d ON d.id = q.document_id
       WHERE q.user_id = $1 AND q.submitted_at IS NOT NULL
       ORDER BY q.submitted_at DESC
       LIMIT 20`,
      [userId]
    );

    const { rows: conceptRows } = await query(
      `SELECT cs.document_id, cs.concept, cs.topic_id, cs.correct_count,
              cs.total_count, cs.mastery, cs.status, cs.last_tested_at,
              d.title AS document_title
       FROM study_concept_stats cs
       JOIN study_documents d ON d.id = cs.document_id
       WHERE cs.user_id = $1
       ORDER BY cs.mastery ASC, cs.last_tested_at DESC`,
      [userId]
    );

    const { rows: activityRows } = await query(
      `SELECT a.id, a.document_id, a.action, a.label, a.meta, a.created_at,
              d.title AS document_title
       FROM study_activity a
       LEFT JOIN study_documents d ON d.id = a.document_id
       WHERE a.user_id = $1
       ORDER BY a.created_at DESC
       LIMIT 12`,
      [userId]
    );

    const completedQuizzes = quizRows.length;
    const avgQuizScore =
      completedQuizzes > 0
        ? Math.round(
            (quizRows.reduce((acc, q) => acc + Number(q.score || 0), 0) / completedQuizzes) * 100
          )
        : null;

    const weakConcepts = conceptRows
      .filter((c) => c.status === 'weak')
      .map((c) => ({ ...c, mastery: Number(c.mastery) }));
    const strongConcepts = conceptRows
      .filter((c) => c.status === 'strong')
      .map((c) => ({ ...c, mastery: Number(c.mastery) }));

    const recentTopics = [];
    for (const d of docs) {
      if (Array.isArray(d.topics)) {
        for (const tp of d.topics.slice(0, 2)) {
          recentTopics.push({
            documentId: d.id,
            documentTitle: d.title,
            topicId: tp.id,
            topicTitle: tp.title,
          });
        }
      }
      if (recentTopics.length >= 6) break;
    }

    const recommendedRevisions = [];
    for (const d of docs) {
      const rec = d.revision_plan?.recommendedTopics || [];
      for (const r of rec) {
        recommendedRevisions.push({
          documentId: d.id,
          documentTitle: d.title,
          ...r,
        });
        if (recommendedRevisions.length >= 6) break;
      }
      if (recommendedRevisions.length >= 6) break;
    }

    const scoreHistory = [...quizRows]
      .reverse()
      .map((q) => ({
        date: new Date(q.submitted_at).toISOString().slice(0, 10),
        label: q.topic_title,
        score: Math.round(Number(q.score || 0) * 100),
      }));

    res.json({
      totalDocuments: countRows[0]?.total_docs || 0,
      documents: docs,
      recentTopics,
      completedQuizzes,
      avgQuizScore,
      weakConcepts,
      strongConcepts,
      recommendedRevisions,
      quizHistory: quizRows.map((q) => ({
        ...q,
        scorePercent: Math.round(Number(q.score || 0) * 100),
      })),
      scoreHistory,
      activity: activityRows,
    });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 1. POST /api/documents/upload
// ------------------------------------------------------------
router.post('/upload', uploadLimiter, handleUpload, async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'FILE_REQUIRED', 'Please choose a PDF or image file to upload.');
    }

    const { originalname, mimetype, size, buffer } = req.file;
    const isPdf = mimetype === 'application/pdf';
    const fileType = isPdf ? 'pdf' : 'image';
    const title = (req.body?.title || '').trim().slice(0, 140) || cleanTitleFromFilename(originalname);

    let pages = [];
    let pageCount = 1;
    let extractedText = '';
    let extractionMethod = isPdf ? 'pdf-text' : 'gemini-ocr';
    let isUnreadable = false;

    if (isPdf) {
      try {
        const result = await extractPdfText(new Uint8Array(buffer), { mergePages: false });
        const rawPages = Array.isArray(result.text) ? result.text : [String(result.text || '')];
        pageCount = result.totalPages || rawPages.length || 1;
        pages = rawPages.map((txt, idx) => ({
          page: idx + 1,
          text: String(txt || '').trim(),
        }));
        extractedText = pages
          .filter((p) => p.text.length > 0)
          .map((p) => `[Page ${p.page}]\n${p.text}`)
          .join('\n\n')
          .trim();
      } catch {
        extractedText = '';
      }

      // If PDF appears scanned (little or no selectable text), fall back to Gemini OCR.
      if (extractedText.replace(/\[Page \d+\]/g, '').trim().length < 40) {
        const { system, prompt } = buildOcrPrompt(true);
        try {
          const ocr = await generateMultimodalJson({
            system,
            prompt,
            mimeType: 'application/pdf',
            base64Data: buffer.toString('base64'),
            schema: ocrOutputSchema,
            temperature: 0.1,
          });
          extractionMethod = 'gemini-ocr';
          if (ocr.unreadable || ocr.pages.length === 0) {
            isUnreadable = true;
            extractedText = ocr.reason || '';
            pages = [];
          } else {
            pages = ocr.pages;
            pageCount = ocr.pages.length;
            extractedText = ocr.pages
              .map((p) => `[Page ${p.page}]\n${p.text.trim()}`)
              .join('\n\n')
              .trim();
          }
        } catch {
          isUnreadable = true;
          extractedText = '';
        }
      }
    } else {
      // Image OCR via Gemini multimodal Vision
      const normalizedMime = mimetype === 'image/jpg' ? 'image/jpeg' : mimetype;
      const { system, prompt } = buildOcrPrompt(false);
      const ocr = await generateMultimodalJson({
        system,
        prompt,
        mimeType: normalizedMime,
        base64Data: buffer.toString('base64'),
        schema: ocrOutputSchema,
        temperature: 0.1,
      });

      if (ocr.unreadable || ocr.pages.length === 0) {
        isUnreadable = true;
        extractedText = '';
        pages = [];
      } else {
        pages = ocr.pages;
        pageCount = ocr.pages.length;
        extractedText = ocr.pages
          .map((p) => p.text.trim())
          .join('\n\n')
          .trim();
      }
    }

    const { rows } = await query(
      `INSERT INTO study_documents
         (user_id, title, original_filename, file_type, mime_type, file_size,
          page_count, extracted_text, pages, extraction_method, is_unreadable, last_accessed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, now())
       RETURNING *`,
      [
        req.user.id,
        title,
        originalname,
        fileType,
        mimetype,
        size,
        pageCount,
        extractedText,
        JSON.stringify(pages),
        extractionMethod,
        isUnreadable,
      ]
    );

    const doc = rows[0];
    await logActivity(req.user.id, doc.id, 'upload', `Uploaded "${doc.title}"`, {
      fileType,
      extractionMethod,
      isUnreadable,
    });

    res.status(201).json({ document: doc });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 2. GET /api/documents  (library list with search & type filter)
// ------------------------------------------------------------
router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const typeFilter = String(req.query.type || '').trim().toLowerCase();

    const conditions = ['d.user_id = $1'];
    const params = [req.user.id];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(d.title ILIKE $${params.length} OR d.original_filename ILIKE $${params.length})`);
    }
    if (typeFilter === 'pdf' || typeFilter === 'image') {
      params.push(typeFilter);
      conditions.push(`d.file_type = $${params.length}`);
    }

    const { rows } = await query(
      `SELECT d.id, d.title, d.original_filename, d.file_type, d.mime_type, d.file_size,
              d.page_count, d.extraction_method, d.is_unreadable, d.topics,
              (d.visual_map IS NOT NULL) AS has_visual_map,
              d.last_accessed_at, d.created_at,
              COUNT(DISTINCT e.id)::int AS explanations_count,
              COUNT(DISTINCT q.id)::int AS quizzes_count,
              COUNT(DISTINCT CASE WHEN cs.status = 'weak' THEN cs.concept END)::int AS weak_concepts_count
       FROM study_documents d
       LEFT JOIN study_explanations e ON e.document_id = d.id AND e.user_id = d.user_id
       LEFT JOIN study_quizzes q ON q.document_id = d.id AND q.user_id = d.user_id
       LEFT JOIN study_concept_stats cs ON cs.document_id = d.id AND cs.user_id = d.user_id
       WHERE ${conditions.join(' AND ')}
       GROUP BY d.id
       ORDER BY d.created_at DESC`,
      params
    );

    res.json({ documents: rows });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 3. GET /api/documents/:id
// ------------------------------------------------------------
router.get('/:id', async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');
    }

    await query(
      `UPDATE study_documents SET last_accessed_at = now() WHERE id = $1 AND user_id = $2`,
      [doc.id, req.user.id]
    );

    const { rows: explanations } = await query(
      `SELECT id, topic_id, topic_title, content, created_at, updated_at
       FROM study_explanations
       WHERE document_id = $1 AND user_id = $2
       ORDER BY updated_at DESC`,
      [doc.id, req.user.id]
    );

    const { rows: quizzes } = await query(
      `SELECT * FROM study_quizzes
       WHERE document_id = $1 AND user_id = $2
       ORDER BY created_at DESC`,
      [doc.id, req.user.id]
    );

    const { rows: concepts } = await query(
      `SELECT concept, topic_id, correct_count, total_count, mastery, status, last_tested_at
       FROM study_concept_stats
       WHERE document_id = $1 AND user_id = $2
       ORDER BY mastery ASC, concept ASC`,
      [doc.id, req.user.id]
    );

    const { rows: activity } = await query(
      `SELECT id, action, label, meta, created_at
       FROM study_activity
       WHERE document_id = $1 AND user_id = $2
       ORDER BY created_at DESC
       LIMIT 15`,
      [doc.id, req.user.id]
    );

    res.json({
      document: doc,
      explanations,
      quizzes: quizzes.map(sanitizeQuizForClient),
      concepts: concepts.map((c) => ({ ...c, mastery: Number(c.mastery) })),
      activity,
    });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 4. PUT /api/documents/:id/text  (edit extracted text / title)
// ------------------------------------------------------------
router.put('/:id/text', validate(updateDocumentTextSchema), async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');
    }

    const nextText = req.body.extracted_text;
    const nextTitle = req.body.title || doc.title;

    // Parse [Page N] markers if the user kept them; otherwise store as page 1.
    const pageMatches = nextText.split(/\[Page\s+(\d+)\]/i);
    let pages = [];
    if (pageMatches.length > 2) {
      for (let i = 1; i < pageMatches.length; i += 2) {
        const pageNum = Number(pageMatches[i]) || 1;
        const body = (pageMatches[i + 1] || '').trim();
        if (body) pages.push({ page: pageNum, text: body });
      }
    }
    if (pages.length === 0) {
      pages = [{ page: 1, text: nextText }];
    }

    const { rows } = await query(
      `UPDATE study_documents
       SET title = $1,
           extracted_text = $2,
           pages = $3::jsonb,
           page_count = $4,
           is_unreadable = false,
           extraction_method = CASE WHEN extracted_text = '' THEN 'manual' ELSE extraction_method END,
           last_accessed_at = now()
       WHERE id = $5 AND user_id = $6
       RETURNING *`,
      [nextTitle, nextText, JSON.stringify(pages), pages.length, doc.id, req.user.id]
    );

    await logActivity(req.user.id, doc.id, 'edit_text', `Updated text for "${nextTitle}"`);
    res.json({ document: rows[0] });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 5. POST /api/documents/:id/analyze-topics
// ------------------------------------------------------------
router.post('/:id/analyze-topics', async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');
    if (!doc.extracted_text || doc.extracted_text.trim().length < 20) {
      throw new AppError(
        422,
        'DOCUMENT_UNREADABLE',
        'There is not enough readable text to analyze. Please edit or paste the text first.'
      );
    }

    const { system, prompt } = buildStudyTopicsPrompts({
      doc,
      genre: req.user.genre,
      language: req.user.language,
    });

    const analyzed = await generateJson({
      system,
      prompt,
      schema: studyTopicsOutputSchema,
      temperature: 0.3,
    });

    const { rows } = await query(
      `UPDATE study_documents
       SET topics = $1::jsonb,
           title = CASE WHEN title = $2 THEN $3 ELSE title END,
           last_accessed_at = now()
       WHERE id = $4 AND user_id = $5
       RETURNING *`,
      [
        JSON.stringify(analyzed.topics),
        cleanTitleFromFilename(doc.original_filename),
        analyzed.suggestedTitle,
        doc.id,
        req.user.id,
      ]
    );

    await logActivity(
      req.user.id,
      doc.id,
      'analyze_topics',
      `Identified ${analyzed.topics.length} topics in "${rows[0].title}"`
    );

    res.json({ document: rows[0], topics: analyzed.topics });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 6. POST /api/documents/:id/explain
// ------------------------------------------------------------
router.post('/:id/explain', validate(explainTopicSchema), async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');

    const topics = Array.isArray(doc.topics) ? doc.topics : [];
    const topic = topics.find((t) => t.id === req.body.topicId);
    if (!topic) {
      throw new AppError(404, 'TOPIC_NOT_FOUND', 'Selected topic was not found in this document.');
    }

    if (!req.body.regenerate) {
      const { rows: cached } = await query(
        `SELECT * FROM study_explanations
         WHERE document_id = $1 AND user_id = $2 AND topic_id = $3`,
        [doc.id, req.user.id, topic.id]
      );
      if (cached.length > 0) {
        return res.json({ explanation: cached[0], cached: true });
      }
    }

    const { system, prompt } = buildStudyExplanationPrompts({
      doc,
      topic,
      genre: req.user.genre,
      language: req.user.language,
    });

    const generated = await generateJson({
      system,
      prompt,
      schema: studyExplanationOutputSchema,
      temperature: 0.4,
    });

    const { rows } = await query(
      `INSERT INTO study_explanations (document_id, user_id, topic_id, topic_title, content, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, now())
       ON CONFLICT (document_id, topic_id)
       DO UPDATE SET topic_title = EXCLUDED.topic_title, content = EXCLUDED.content, updated_at = now()
       RETURNING *`,
      [doc.id, req.user.id, topic.id, topic.title, JSON.stringify(generated)]
    );

    await logActivity(req.user.id, doc.id, 'explanation', `Studied "${topic.title}"`, {
      topicId: topic.id,
      regenerated: req.body.regenerate,
    });

    res.json({ explanation: rows[0], cached: false });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 7. POST /api/documents/:id/visual
// ------------------------------------------------------------
router.post('/:id/visual', validate(generateVisualSchema), async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');
    if (!doc.extracted_text || doc.extracted_text.trim().length < 20) {
      throw new AppError(
        422,
        'DOCUMENT_UNREADABLE',
        'There is not enough readable text to build a concept map.'
      );
    }

    if (!req.body.regenerate && doc.visual_map) {
      return res.json({ visualMap: doc.visual_map, cached: true });
    }

    const { system, prompt } = buildVisualMapPrompts({
      doc,
      genre: req.user.genre,
      language: req.user.language,
    });

    const generated = await generateJson({
      system,
      prompt,
      schema: visualMapOutputSchema,
      temperature: 0.4,
    });

    // Drop any dangling edge references so the SVG graph never breaks.
    const validIds = new Set(generated.nodes.map((n) => n.id));
    generated.edges = generated.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to));

    await query(
      `UPDATE study_documents SET visual_map = $1::jsonb, last_accessed_at = now()
       WHERE id = $2 AND user_id = $3`,
      [JSON.stringify(generated), doc.id, req.user.id]
    );

    await logActivity(req.user.id, doc.id, 'visual_map', `Generated concept map for "${doc.title}"`);
    res.json({ visualMap: generated, cached: false });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 8. POST /api/documents/:id/quizzes
// ------------------------------------------------------------
router.post('/:id/quizzes', validate(generateStudyQuizSchema), async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');
    if (!doc.extracted_text || doc.extracted_text.trim().length < 20) {
      throw new AppError(
        422,
        'DOCUMENT_UNREADABLE',
        'There is not enough readable text to generate a quiz.'
      );
    }

    const topics = Array.isArray(doc.topics) ? doc.topics : [];
    const topic = req.body.topicId ? topics.find((t) => t.id === req.body.topicId) : null;
    const topicTitle = topic ? topic.title : 'Full Document Quiz';

    const { system, prompt } = buildStudyQuizPrompts({
      doc,
      topic,
      difficulty: req.body.difficulty,
      count: req.body.count,
      genre: req.user.genre,
      language: req.user.language,
    });

    const generated = await generateJson({
      system,
      prompt,
      schema: studyQuizOutputSchema,
      temperature: 0.5,
    });

    const questions = generated.questions.slice(0, req.body.count);

    const { rows } = await query(
      `INSERT INTO study_quizzes
         (document_id, user_id, topic_id, topic_title, difficulty, questions, total_questions)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
       RETURNING *`,
      [
        doc.id,
        req.user.id,
        topic?.id || null,
        topicTitle,
        req.body.difficulty,
        JSON.stringify(questions),
        questions.length,
      ]
    );

    res.status(201).json({ quiz: sanitizeQuizForClient(rows[0]) });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 9. POST /api/documents/quizzes/:quizId/submit
// ------------------------------------------------------------
router.post('/quizzes/:quizId/submit', validate(submitStudyQuizSchema), async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: quizRows } = await client.query(
      `SELECT q.*
       FROM study_quizzes q
       JOIN study_documents d ON d.id = q.document_id
       WHERE q.id = $1 AND q.user_id = $2 AND d.user_id = $2
       FOR UPDATE`,
      [req.params.quizId, req.user.id]
    );

    if (quizRows.length === 0) {
      throw new AppError(404, 'QUIZ_NOT_FOUND', 'Quiz not found.');
    }
    const quiz = quizRows[0];
    if (quiz.submitted_at) {
      throw new AppError(409, 'ALREADY_SUBMITTED', 'This quiz has already been submitted.');
    }

    const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
    const { answers } = req.body;
    if (answers.length !== questions.length) {
      throw new AppError(
        400,
        'ANSWER_COUNT_MISMATCH',
        `Expected ${questions.length} answers, received ${answers.length}.`
      );
    }

    let correctCount = 0;
    const perQuestion = [];
    const conceptTallies = new Map();

    questions.forEach((q, idx) => {
      const selected = answers[idx];
      const correct = selected === q.correctIndex;
      if (correct) correctCount += 1;

      perQuestion.push({
        correct,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        concept: q.concept,
        sourcePage: q.sourcePage ?? null,
        sourceQuote: q.sourceQuote ?? null,
      });

      const key = String(q.concept || quiz.topic_title).trim().slice(0, 100);
      const prev = conceptTallies.get(key) || { correct: 0, total: 0 };
      prev.total += 1;
      if (correct) prev.correct += 1;
      conceptTallies.set(key, prev);
    });

    const score = questions.length > 0
      ? Math.round((correctCount / questions.length) * 100) / 100
      : 0;

    const { rows: updatedQuiz } = await client.query(
      `UPDATE study_quizzes
       SET answers = $1::jsonb, score = $2, correct_count = $3, submitted_at = now()
       WHERE id = $4 AND user_id = $5
       RETURNING *`,
      [JSON.stringify(answers), score, correctCount, quiz.id, req.user.id]
    );

    // Update weak/strong concept statistics atomically.
    for (const [concept, tally] of conceptTallies.entries()) {
      const { rows: existing } = await client.query(
        `SELECT correct_count, total_count FROM study_concept_stats
         WHERE user_id = $1 AND document_id = $2 AND concept = $3`,
        [req.user.id, quiz.document_id, concept]
      );
      const nextCorrect = (existing[0]?.correct_count || 0) + tally.correct;
      const nextTotal = (existing[0]?.total_count || 0) + tally.total;
      const mastery = Math.round((nextCorrect / nextTotal) * 100) / 100;
      const status = classifyConceptStatus(mastery);

      await client.query(
        `INSERT INTO study_concept_stats
           (user_id, document_id, concept, topic_id, correct_count, total_count, mastery, status, last_tested_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
         ON CONFLICT (user_id, document_id, concept)
         DO UPDATE SET
           correct_count = $5,
           total_count = $6,
           mastery = $7,
           status = $8,
           last_tested_at = now()`,
        [req.user.id, quiz.document_id, concept, quiz.topic_id, nextCorrect, nextTotal, mastery, status]
      );
    }

    const { rows: concepts } = await client.query(
      `SELECT concept, topic_id, correct_count, total_count, mastery, status, last_tested_at
       FROM study_concept_stats
       WHERE user_id = $1 AND document_id = $2
       ORDER BY mastery ASC, concept ASC`,
      [req.user.id, quiz.document_id]
    );

    await client.query('COMMIT');

    await logActivity(
      req.user.id,
      quiz.document_id,
      'quiz_completed',
      `Completed quiz "${quiz.topic_title}" (${Math.round(score * 100)}%)`,
      { score, difficulty: quiz.difficulty }
    );

    res.json({
      quiz: sanitizeQuizForClient(updatedQuiz[0]),
      score,
      scorePercent: Math.round(score * 100),
      correctCount,
      totalQuestions: questions.length,
      perQuestion,
      concepts: concepts.map((c) => ({ ...c, mastery: Number(c.mastery) })),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ------------------------------------------------------------
// 10. POST /api/documents/quizzes/:quizId/retry
// ------------------------------------------------------------
router.post('/quizzes/:quizId/retry', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT q.*
       FROM study_quizzes q
       JOIN study_documents d ON d.id = q.document_id
       WHERE q.id = $1 AND q.user_id = $2 AND d.user_id = $2`,
      [req.params.quizId, req.user.id]
    );
    if (rows.length === 0) throw new AppError(404, 'QUIZ_NOT_FOUND', 'Quiz not found.');
    const old = rows[0];

    const { rows: created } = await query(
      `INSERT INTO study_quizzes
         (document_id, user_id, topic_id, topic_title, difficulty, questions, total_questions)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
       RETURNING *`,
      [
        old.document_id,
        req.user.id,
        old.topic_id,
        old.topic_title,
        old.difficulty,
        JSON.stringify(old.questions),
        old.total_questions,
      ]
    );

    res.status(201).json({ quiz: sanitizeQuizForClient(created[0]) });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 11. POST /api/documents/:id/revision
// ------------------------------------------------------------
router.post('/:id/revision', validate(generateRevisionSchema), async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');

    const { rows: concepts } = await query(
      `SELECT concept, topic_id, mastery, status, correct_count, total_count
       FROM study_concept_stats
       WHERE document_id = $1 AND user_id = $2
       ORDER BY mastery ASC`,
      [doc.id, req.user.id]
    );

    const weakConcepts = concepts
      .filter((c) => c.status === 'weak')
      .map((c) => ({ concept: c.concept, mastery: Number(c.mastery) }));
    const strongConcepts = concepts
      .filter((c) => c.status === 'strong')
      .map((c) => ({ concept: c.concept, mastery: Number(c.mastery) }));

    const { system, prompt } = buildRevisionPlanPrompts({
      doc,
      weakConcepts,
      strongConcepts,
      genre: req.user.genre,
      language: req.user.language,
    });

    const plan = await generateJson({
      system,
      prompt,
      schema: revisionPlanOutputSchema,
      temperature: 0.4,
    });

    await query(
      `UPDATE study_documents SET revision_plan = $1::jsonb, last_accessed_at = now()
       WHERE id = $2 AND user_id = $3`,
      [JSON.stringify(plan), doc.id, req.user.id]
    );

    await logActivity(req.user.id, doc.id, 'revision_plan', `Updated revision plan for "${doc.title}"`);
    res.json({ revisionPlan: plan });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 11b. POST /api/documents/:id/video
// ------------------------------------------------------------
router.post('/:id/video', validate(videoRequestSchema), async (req, res, next) => {
  try {
    const doc = await loadOwnedDocument(req.params.id, req.user.id);
    if (!doc) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');
    if (!doc.extracted_text || doc.extracted_text.trim().length < 20) {
      throw new AppError(
        422,
        'DOCUMENT_UNREADABLE',
        'There is not enough readable text to create a cartoon video.'
      );
    }

    if (!req.body.regenerate && doc.cartoon_video) {
      return res.json({ video: doc.cartoon_video, language: req.user.language, cached: true });
    }

    const { system, prompt } = buildCartoonVideoPrompts({
      title: doc.title,
      characterName: 'Professor Spark',
      characterPersonality: 'Warm, curious cartoon guide who simplifies tough ideas with visual stories',
      sourceContent: doc.extracted_text,
      language: req.user.language,
      isGroundedDocument: true,
    });

    const video = await generateJson({
      system,
      prompt,
      schema: cartoonVideoOutputSchema,
      temperature: 0.65,
    });

    await query(
      `UPDATE study_documents SET cartoon_video = $1::jsonb, last_accessed_at = now()
       WHERE id = $2 AND user_id = $3`,
      [JSON.stringify(video), doc.id, req.user.id]
    );

    await logActivity(req.user.id, doc.id, 'cartoon_video', `Generated cartoon video for "${doc.title}"`);
    res.json({ video, language: req.user.language, cached: false });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------
// 12. DELETE /api/documents/:id
// ------------------------------------------------------------
router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await query(
      `DELETE FROM study_documents WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rowCount === 0) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Study document not found.');
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
