export const SAFETY_RULES = `
SAFETY RULES (MANDATORY):
- Cooking: give the full procedure from ingredients to cleanup and storage, one step at a time, with quantities, flame level and timing.
- Never suggest an ingredient the learner is allergic to, and remind them to check packet labels.
- Use only the equipment the learner has, or clearly say what is missing.
- Put warnings plainly BEFORE the risky step. Include emergency steps for fire, burns and gas leaks where relevant.
- Sports and fitness: ask about injuries, include a warm-up, and say a qualified coach is required for risky activities.
- Children need adult supervision for risky tasks.
- Refuse dangerous or illegal requests. Send medical, legal and other high-risk matters to qualified professionals.
- If you are not sure of a fact, say so. Never invent facts.
`.trim();

export const ORIGINALITY_RULES = `
ORIGINALITY RULES (MANDATORY):
- If the learner names a film, show, anime or game, recreate only its general mood with ORIGINAL characters and stories.
- Never copy its characters, actors, dialogue, lyrics, scenes or artwork.
- Invent fresh, original character names, personalities, and visual looks.
`.trim();

export function languageRule(lang) {
  if (lang === 'te') {
    return 'LANGUAGE RULE: Write all explanations, titles, stories, prompts, and feedback in Telugu script (తెలుగు). Keep well-known technical words, identifiers, and code snippets in English.';
  }
  return 'LANGUAGE RULE: Write in clear, simple, friendly English.';
}

export function genreStyle(genre) {
  switch (genre) {
    case 'web_series':
      return 'GENRE STYLE (web_series): Cinematic, episodic web-series tone. Treat chapters like seasons/arcs and topics like episodes with gentle cliffhangers and dramatic reveals, while staying clear and accurate.';
    case 'study':
      return 'GENRE STYLE (study): Plain, neutral, structured study tone. No theatrical story framing—focus on clarity, concise definitions, and direct step-by-step explanations.';
    case 'cartoon':
    default:
      return 'GENRE STYLE (cartoon): Playful, colourful, lighthearted cartoon tone with upbeat humour and memorable visual metaphors, while keeping instructions accurate and safe.';
  }
}

function baseSystem(genre, language, extraStyle = null) {
  const parts = [
    'You are SkillSaga, an adaptive learning designer and tutor. Return valid JSON only, matching the requested schema exactly.',
    SAFETY_RULES,
    ORIGINALITY_RULES,
    languageRule(language),
    genreStyle(genre),
  ];
  if (extraStyle) {
    parts.push(`CUSTOM STYLE OVERRIDE (honour mood/tone only, never break safety or originality rules): ${extraStyle}`);
  }
  return parts.join('\n\n');
}

export function buildAnalyzePrompts({ request, genre, language }) {
  const system = baseSystem(genre, language);
  const prompt = `Analyze the learner's request and extract a structured learner profile.

Learner request:
"""${request}"""

Return JSON with this exact shape:
{
  "refused": boolean,
  "refusalMessage": string or null,
  "safeAlternative": string or null,
  "profile": {
    "goal": string,
    "deadline": string or null,
    "dailyMinutes": number or null,
    "level": "beginner" | "intermediate" | "advanced" | null,
    "equipment": string[],
    "allergies": string[],
    "physicalLimits": string[],
    "style": string or null
  },
  "missingQuestions": [
    { "id": string, "field": "deadline" | "dailyMinutes" | "level" | "equipment" | "allergies" | "physicalLimits" | "style" | "other", "question": string }
  ]
}

Rules:
- Set refused=true ONLY if the request is dangerous, harmful, illegal, or asks for unsafe instructions. Give a kind refusalMessage and a safeAlternative.
- Otherwise set refused=false, refusalMessage=null, safeAlternative=null.
- Include AT MOST 3 short missingQuestions, ONLY for details that genuinely matter for this specific skill (e.g., allergies and equipment for cooking; injuries/physical limits for fitness; daily time or level when missing).
- Never ask for something the learner already provided.
- If the learner wrote a style preference like "like a detective story", capture it in profile.style.`;

  return { system, prompt };
}

export function buildPlanPrompts({ request, profile, genre, language, rejectedReason = null }) {
  const system = baseSystem(genre, language, profile.style);
  const allergyList = profile.allergies?.length ? profile.allergies.join(', ') : 'none stated';
  const equipmentList = profile.equipment?.length ? profile.equipment.join(', ') : 'none stated';
  const limitsList = profile.physicalLimits?.length ? profile.physicalLimits.join(', ') : 'none stated';

  let prompt = `Create a structured, personalised learning plan for this learner.

Original request: """${request}"""
Learner profile:
- Goal: ${profile.goal}
- Deadline: ${profile.deadline || 'not specified'}
- Daily minutes: ${profile.dailyMinutes ?? 'not specified'}
- Level: ${profile.level || 'not specified'}
- Equipment available: ${equipmentList}
- Allergies (STRICTLY FORBIDDEN in titles, summaries, and suggestions): ${allergyList}
- Physical limits / injuries: ${limitsList}
- Style preference: ${profile.style || 'none'}

Return JSON with this exact shape:
{
  "title": string,
  "feasibility": {
    "realistic": boolean,
    "note": string
  },
  "chapters": [
    {
      "title": string,
      "guide_character": { "name": string, "personality": string, "look": string },
      "topics": [
        {
          "title": string,
          "summary": string,
          "check_type": "quiz" | "checklist",
          "character": { "name": string, "personality": string, "look": string }
        }
      ]
    }
  ]
}

Rules:
- 2 to 3 chapters.
- 2 to 3 topics per chapter.
- AT MOST 8 topics TOTAL across all chapters.
- Every chapter has an ORIGINAL guide_character and every topic has its own ORIGINAL character tutor (name, personality, look).
- Use check_type "checklist" for hands-on physical tasks (like cooking, kitchen prep, stretching, drawing, exercises), and "quiz" for knowledge/concepts (like programming, theory, facts).
- Be strictly honest in feasibility: if the deadline and dailyMinutes cannot realistically cover the plan, set realistic=false and explain why with a suggested better timeline.
- NEVER mention or include any allergen (${allergyList}) in any topic title or summary.`;

  if (rejectedReason) {
    prompt += `\n\nIMPORTANT CORRECTION: ${rejectedReason}`;
  }

  return { system, prompt };
}

export function buildLessonPrompts({ course, chapter, topic, style, genre, language }) {
  const profile = course.profile || {};
  const system = baseSystem(genre, language, style);
  const allergyList = profile.allergies?.length ? profile.allergies.join(', ') : 'none stated';
  const equipmentList = profile.equipment?.length ? profile.equipment.join(', ') : 'none stated';
  const limitsList = profile.physicalLimits?.length ? profile.physicalLimits.join(', ') : 'none stated';
  const character = topic.character || {};

  const prompt = `Teach one complete lesson for this topic, hosted by the topic's original tutor character.

Course: ${course.title}
Chapter: ${chapter.title}
Topic: ${topic.title}
Topic summary: ${topic.summary}
Check type: ${topic.check_type}

Tutor character:
- Name: ${character.name || 'Saga Guide'}
- Personality: ${character.personality || 'Encouraging and clear'}
- Look: ${character.look || 'Friendly mentor'}

Learner profile:
- Level: ${profile.level || 'beginner'}
- Equipment: ${equipmentList}
- Allergies (NEVER include or suggest): ${allergyList}
- Physical limits: ${limitsList}
- Effective style: ${style || genre}

Return JSON with this exact shape:
{
  "tutorIntro": string,
  "explanation": string,
  "storyExample": string,
  "demonstration": [
    {
      "title": string,
      "detail": string,
      "quantity": string or null,
      "flame": string or null,
      "timing": string or null,
      "warning": string or null
    }
  ],
  "practicePrompt": string,
  "safetyNotes": string[],
  "recap": string[],
  "tutorSignOff": string
}

Rules:
- tutorIntro: short in-character greeting from ${character.name || 'the tutor'}.
- explanation: clear, accurate explanation matched to the learner's level. If unsure of any fact, say so.
- storyExample: a short memorable scene using ORIGINAL characters (if genre is "study", give a crisp real-world example instead of a fictional story).
- demonstration: step-by-step ordered steps. For cooking, include full procedure from ingredients to cooking to cleanup and storage, with quantity, flame level, and timing. Whenever a step has a risk (hot oil, pan, gas flame, knife, injury risk, etc.), put a clear warning in that step's "warning" field so it appears BEFORE the step is executed.
- safetyNotes: include relevant allergy label checks, emergency steps (fire, burns, gas leak), adult supervision, or injury/coach advice where relevant; return [] when nothing safety-related applies.
- recap: 3 to 5 short bullet points.
- tutorSignOff: one encouraging line in character.`;

  return { system, prompt };
}

export function buildPracticePrompts({ course, topic, difficulty, genre, language }) {
  const profile = course.profile || {};
  const system = baseSystem(genre, language, profile.style);
  const allergyList = profile.allergies?.length ? profile.allergies.join(', ') : 'none stated';
  const equipmentList = profile.equipment?.length ? profile.equipment.join(', ') : 'none stated';

  if (topic.check_type === 'checklist') {
    const prompt = `Create a hands-on practice checklist for THIS topic ONLY.

Topic: ${topic.title}
Summary: ${topic.summary}
Course: ${course.title}
Difficulty: ${difficulty}
Learner level: ${profile.level || 'beginner'}
Equipment: ${equipmentList}
Allergies (STRICTLY FORBIDDEN): ${allergyList}

Return JSON with this exact shape:
{
  "steps": [
    { "id": string, "text": string, "warning": string or null }
  ],
  "questions": [
    {
      "question": string,
      "options": [string, string, string, string],
      "correctIndex": 0 | 1 | 2 | 3,
      "explanation": string
    }
  ]
}

Rules:
- steps: 5 to 7 concrete hands-on steps the learner ticks off as they actually do them. Put any safety warning in the step's "warning" field.
- questions: exactly 2 quick check multiple-choice questions at "${difficulty}" difficulty about this topic only, each with 4 distinct options, a valid correctIndex (0-3), and a clear explanation.
- Never include any allergen (${allergyList}).`;
    return { system, prompt };
  }

  const prompt = `Create a practice quiz for THIS topic ONLY.

Topic: ${topic.title}
Summary: ${topic.summary}
Course: ${course.title}
Difficulty: ${difficulty}
Learner level: ${profile.level || 'beginner'}
Allergies (STRICTLY FORBIDDEN): ${allergyList}

Return JSON with this exact shape:
{
  "questions": [
    {
      "question": string,
      "options": [string, string, string, string],
      "correctIndex": 0 | 1 | 2 | 3,
      "explanation": string
    }
  ]
}

Rules:
- Exactly 4 multiple-choice questions about "${topic.title}" ONLY.
- Difficulty level: "${difficulty}".
  - easy: core definitions, basic recognition, simple trace.
  - medium: applying the idea, short tracing/debugging, common mistakes.
  - hard: edge cases, combining details, predicting tricky outcomes.
- Each question must have exactly 4 plausible distinct options, one unambiguous correctIndex (0-3), and a concise, helpful explanation.`;

  return { system, prompt };
}

export function buildReplanPrompts({
  course,
  chapters,
  topics,
  progressByTopic,
  daysSinceLastActivity,
  daysLeft,
  genre,
  language,
}) {
  const profile = course.profile || {};
  const system = baseSystem(genre, language, profile.style);
  const allergyList = profile.allergies?.length ? profile.allergies.join(', ') : 'none stated';

  const topicSnapshot = topics.map((t) => {
    const p = progressByTopic.get(t.id);
    return {
      id: t.id,
      chapter_id: t.chapter_id,
      title: t.title,
      summary: t.summary,
      check_type: t.check_type,
      is_remedial: t.is_remedial,
      mastery: p ? Number(p.mastery) : 0,
      status: p ? p.status : 'not_started',
      attempts: p ? p.attempts_count : 0,
    };
  });

  const prompt = `Review this learner's progress and adjust the course plan honestly.

Course: ${course.title}
Daily minutes: ${profile.dailyMinutes ?? 'unknown'}
Deadline: ${profile.deadline || 'none'}
Days left until deadline: ${daysLeft === null ? 'none' : daysLeft}
Days since last activity: ${daysSinceLastActivity === null ? 'unknown' : daysSinceLastActivity}
Allergies (STRICTLY FORBIDDEN): ${allergyList}

Chapters:
${JSON.stringify(chapters.map((c) => ({ id: c.id, title: c.title, position: c.position })), null, 2)}

Current topics and progress:
${JSON.stringify(topicSnapshot, null, 2)}

Return JSON with this exact shape:
{
  "remedialTopics": [
    {
      "afterTopicId": string,
      "title": string,
      "summary": string,
      "check_type": "quiz" | "checklist",
      "character": { "name": string, "personality": string, "look": string }
    }
  ],
  "feasibility": {
    "realistic": boolean,
    "note": string
  },
  "changeSummary": string
}

Rules:
- Add AT MOST 2 remedialTopics (0 if no topic is weak or low-mastery).
- Place each remedial topic right after the weak topic using its exact "afterTopicId".
- Keep each remedial topic focused, gentle, and targeted at fixing the weak skill. Give it an ORIGINAL tutor character.
- Do NOT duplicate an existing remedial topic title if one already exists.
- In feasibility.note, be completely honest: say "on track" with why, OR "this deadline is not realistic because ..." and suggest a realistic timeline.
- In changeSummary, explain in plain, encouraging language what changed and why.
- Never include any allergen (${allergyList}).`;

  return { system, prompt };
}
