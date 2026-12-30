import { z } from 'zod';

export const updateDocumentTextSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  extracted_text: z.string().trim().min(1, 'Extracted text cannot be empty').max(120_000),
});

export const explainTopicSchema = z.object({
  topicId: z.string().trim().min(1).max(100),
  regenerate: z.boolean().optional().default(false),
});

export const generateVisualSchema = z.object({
  regenerate: z.boolean().optional().default(false),
});

export const generateStudyQuizSchema = z.object({
  topicId: z.string().trim().max(100).nullable().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  count: z.coerce.number().int().min(2).max(10).default(5),
});

export const submitStudyQuizSchema = z.object({
  answers: z.array(z.number().int().min(0).max(3)).min(1).max(12),
});

export const generateRevisionSchema = z.object({
  regenerate: z.boolean().optional().default(false),
});

// --- Gemini output schemas for study materials ---
export const ocrOutputSchema = z.object({
  unreadable: z.boolean().default(false),
  reason: z.string().nullable().default(null),
  pages: z
    .array(
      z.object({
        page: z.number().int().positive(),
        text: z.string(),
      })
    )
    .default([]),
});

export const studyTopicsOutputSchema = z.object({
  suggestedTitle: z.string().min(1).max(140),
  topics: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        title: z.string().min(1).max(140),
        summary: z.string().min(1).max(500),
        subtopics: z.array(z.string()).default([]),
        pages: z.array(z.number().int().positive()).default([]),
      })
    )
    .min(1)
    .max(10),
});

export const studyExplanationOutputSchema = z.object({
  simpleExplanation: z.string().min(1),
  stepByStep: z
    .array(
      z.object({
        title: z.string().min(1),
        detail: z.string().min(1),
      })
    )
    .min(2)
    .max(8),
  examplesAndAnalogies: z.array(z.string()).min(1).max(5),
  keyTerms: z
    .array(
      z.object({
        term: z.string().min(1),
        meaning: z.string().min(1),
      })
    )
    .default([]),
  sourcePassages: z
    .array(
      z.object({
        page: z.number().int().positive().nullable().optional(),
        quote: z.string().min(1),
      })
    )
    .min(1)
    .max(6),
  unsupportedNotes: z.array(z.string()).default([]),
});

export const visualMapOutputSchema = z.object({
  title: z.string().min(1).max(140),
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        label: z.string().min(1).max(80),
        kind: z.enum(['core', 'topic', 'subtopic', 'example']).default('topic'),
        explanation: z.string().min(1).max(500),
        sourcePage: z.number().int().positive().nullable().optional(),
      })
    )
    .min(3)
    .max(16),
  edges: z
    .array(
      z.object({
        from: z.string().min(1),
        to: z.string().min(1),
        label: z.string().max(60).optional().default(''),
      })
    )
    .default([]),
  flowchart: z
    .array(
      z.object({
        step: z.number().int().positive(),
        title: z.string().min(1).max(90),
        detail: z.string().min(1).max(260),
      })
    )
    .min(2)
    .max(8),
  visualScenes: z
    .array(
      z.object({
        sceneNumber: z.number().int().positive(),
        title: z.string().min(1).max(90),
        caption: z.string().min(1).max(320),
        emoji: z.string().max(8).optional().default('💡'),
      })
    )
    .min(2)
    .max(6),
});

export const studyQuizOutputSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(1),
        options: z.array(z.string().min(1)).length(4),
        correctIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(1),
        concept: z.string().min(1).max(100),
        sourcePage: z.number().int().positive().nullable().optional(),
        sourceQuote: z.string().max(260).nullable().optional(),
      })
    )
    .min(2)
    .max(10),
});

export const revisionPlanOutputSchema = z.object({
  summary: z.string().min(1),
  nextStepAction: z.string().min(1),
  recommendedTopics: z
    .array(
      z.object({
        topicId: z.string().nullable().optional(),
        title: z.string().min(1),
        priority: z.enum(['high', 'medium', 'low']).default('medium'),
        reason: z.string().min(1),
        recommendedMode: z.enum(['explanation', 'visual', 'quiz']).default('explanation'),
      })
    )
    .min(1)
    .max(6),
  focusedPracticePrompts: z.array(z.string()).max(5).default([]),
});
