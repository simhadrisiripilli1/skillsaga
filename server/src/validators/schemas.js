import { z } from 'zod';

export const genreEnum = z.enum(['cartoon', 'web_series', 'study']);
export const languageEnum = z.enum(['en', 'te']);
export const checkTypeEnum = z.enum(['quiz', 'checklist']);
export const levelEnum = z.enum(['beginner', 'intermediate', 'advanced']);

// --- Auth request validators ---
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be 2–60 characters').max(60, 'Name must be 2–60 characters'),
  email: z.string().trim().email('Enter a valid email address').transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

export const preferencesSchema = z
  .object({
    genre: genreEnum.optional(),
    language: languageEnum.optional(),
  })
  .refine((data) => data.genre !== undefined || data.language !== undefined, {
    message: 'Provide genre or language to update',
  });

// --- Course / lesson / practice request validators ---
export const analyzeRequestSchema = z.object({
  request: z.string().trim().min(5, 'Describe what you want to learn').max(1500),
  genre: genreEnum,
  language: languageEnum,
});

export const createCourseSchema = z.object({
  request: z.string().trim().min(5, 'Describe what you want to learn').max(1500),
  genre: genreEnum,
  language: languageEnum,
  answers: z.record(z.string().max(100), z.string().max(500)).optional(),
});

const characterSchema = z.object({
  name: z.string().trim().min(1).max(80),
  personality: z.string().trim().min(1).max(300),
  look: z.string().trim().min(1).max(300),
});

export const updatePlanSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  chapters: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        title: z.string().trim().min(1).max(120),
        guide_character: characterSchema.optional(),
        topics: z
          .array(
            z.object({
              id: z.string().uuid().optional(),
              title: z.string().trim().min(1).max(140),
              summary: z.string().trim().max(500).default(''),
              check_type: checkTypeEnum.default('quiz'),
              character: characterSchema.optional(),
              is_remedial: z.boolean().optional(),
            })
          )
          .min(1, 'Each chapter needs at least one topic')
          .max(10),
      })
    )
    .min(1, 'Plan needs at least one chapter')
    .max(5),
});

export const lessonRequestSchema = z.object({
  style: z.string().trim().max(200).optional(),
  scope: z.enum(['this_topic', 'from_now_on']).optional().default('this_topic'),
});

export const submitAttemptSchema = z.object({
  answers: z.array(z.number().int().min(0).max(3)).min(1).max(10),
  checkedSteps: z.array(z.string().max(100)).optional(),
});

// --- Gemini output validators ---
export const analyzeOutputSchema = z.object({
  refused: z.boolean(),
  refusalMessage: z.string().nullable().default(null),
  safeAlternative: z.string().nullable().default(null),
  profile: z.object({
    goal: z.string().min(1),
    deadline: z.string().nullable().default(null),
    dailyMinutes: z.number().positive().max(600).nullable().default(null),
    level: levelEnum.nullable().default(null),
    equipment: z.array(z.string()).default([]),
    allergies: z.array(z.string()).default([]),
    physicalLimits: z.array(z.string()).default([]),
    style: z.string().nullable().default(null),
  }),
  missingQuestions: z
    .array(
      z.object({
        id: z.string().min(1),
        field: z
          .enum([
            'deadline',
            'dailyMinutes',
            'level',
            'equipment',
            'allergies',
            'physicalLimits',
            'style',
            'other',
          ])
          .default('other'),
        question: z.string().min(1),
      })
    )
    .max(3)
    .default([]),
});

export const planOutputSchema = z.object({
  title: z.string().min(1).max(120),
  feasibility: z.object({
    realistic: z.boolean(),
    note: z.string().min(1),
  }),
  chapters: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        guide_character: characterSchema,
        topics: z
          .array(
            z.object({
              title: z.string().min(1).max(140),
              summary: z.string().min(1).max(500),
              check_type: checkTypeEnum,
              character: characterSchema,
            })
          )
          .min(1)
          .max(4),
      })
    )
    .min(1)
    .max(4),
});

export const lessonOutputSchema = z.object({
  tutorIntro: z.string().min(1),
  explanation: z.string().min(1),
  storyExample: z.string().min(1),
  demonstration: z
    .array(
      z.object({
        title: z.string().min(1),
        detail: z.string().min(1),
        quantity: z.string().nullable().optional(),
        flame: z.string().nullable().optional(),
        timing: z.string().nullable().optional(),
        warning: z.string().nullable().optional(),
      })
    )
    .min(1),
  practicePrompt: z.string().min(1),
  safetyNotes: z.array(z.string()).default([]),
  recap: z.array(z.string()).min(1).max(6),
  tutorSignOff: z.string().min(1),
});

const practiceQuestionSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(1),
});

export const quizPracticeOutputSchema = z.object({
  questions: z.array(practiceQuestionSchema).length(4),
});

export const checklistPracticeOutputSchema = z.object({
  steps: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1),
        warning: z.string().nullable().optional(),
      })
    )
    .min(5)
    .max(7),
  questions: z.array(practiceQuestionSchema).length(2),
});

export const replanOutputSchema = z.object({
  remedialTopics: z
    .array(
      z.object({
        afterTopicId: z.string().min(1),
        title: z.string().min(1).max(140),
        summary: z.string().min(1).max(500),
        check_type: checkTypeEnum,
        character: characterSchema,
      })
    )
    .max(2)
    .default([]),
  feasibility: z.object({
    realistic: z.boolean(),
    note: z.string().min(1),
  }),
  changeSummary: z.string().min(1),
});
