import { SAFETY_RULES, ORIGINALITY_RULES, languageRule, genreStyle } from './prompts.js';

const GROUNDING_RULES = `
STRICT DOCUMENT GROUNDING & RELIABILITY RULES:
- Base EVERY explanation, quote, concept, and quiz question ONLY on the provided study material.
- NEVER invent facts, citations, quotes, or page numbers not supported by the text.
- Whenever possible, cite the exact page number [Page N] and a short verbatim quote from the material.
- If a detail is missing or ambiguous in the uploaded material, clearly state it in unsupportedNotes instead of guessing.
`.trim();

function formatPages(pages, fallbackText, maxChars = 28_000) {
  let out = '';
  if (Array.isArray(pages) && pages.length > 0) {
    out = pages
      .map((p) => `--- [Page ${p.page}] ---\n${p.text || ''}`)
      .join('\n\n');
  } else {
    out = fallbackText || '';
  }
  if (out.length > maxChars) {
    return `${out.slice(0, maxChars)}\n\n[Note: document truncated at ${maxChars} characters for AI context.]`;
  }
  return out;
}

function studySystem(genre = 'study', language = 'en') {
  return [
    'You are SkillSaga, an accurate AI study assistant. Return valid JSON only matching the requested schema.',
    GROUNDING_RULES,
    SAFETY_RULES,
    ORIGINALITY_RULES,
    languageRule(language),
    genreStyle(genre),
  ].join('\n\n');
}

export function buildOcrPrompt(isPdf = false) {
  return {
    system:
      'You are an accurate OCR transcription engine. Extract all visible text faithfully, preserving structure, headings, formulas, and page order. Return valid JSON only.',
    prompt: `Transcribe ALL readable text from this uploaded ${
      isPdf ? 'scanned PDF document' : 'study image'
    }.

Return JSON with this exact shape:
{
  "unreadable": boolean,
  "reason": string or null,
  "pages": [
    { "page": 1, "text": string }
  ]
}

Rules:
- If the image/document is blank, completely blurry, or contains no readable study text, set unreadable=true and give a helpful reason.
- Otherwise set unreadable=false, reason=null, and return one entry per page with faithfully transcribed text. Do not invent text that is not visible.`,
  };
}

export function buildStudyTopicsPrompts({ doc, genre, language }) {
  const material = formatPages(doc.pages, doc.extracted_text);
  return {
    system: studySystem(genre, language),
    prompt: `Analyze the following uploaded study material and identify its core topics and subtopics.

Document filename: ${doc.original_filename}

Study material:
"""
${material}
"""

Return JSON with this exact shape:
{
  "suggestedTitle": string,
  "topics": [
    {
      "id": string (short slug like "t1", "t2"),
      "title": string,
      "summary": string,
      "subtopics": string[],
      "pages": number[]
    }
  ]
}

Rules:
- Identify 2 to 8 clear topics grounded ONLY in the material above.
- Record the real page numbers where each topic appears in "pages".`,
  };
}

export function buildStudyExplanationPrompts({ doc, topic, genre, language }) {
  const material = formatPages(doc.pages, doc.extracted_text);
  return {
    system: studySystem(genre, language),
    prompt: `Create a clear, grounded explanation for the selected topic strictly from the uploaded study material.

Topic: ${topic.title}
Subtopics: ${(topic.subtopics || []).join(', ') || 'none listed'}
Pages: ${(topic.pages || []).join(', ') || 'unknown'}

Study material:
"""
${material}
"""

Return JSON with this exact shape:
{
  "simpleExplanation": string,
  "stepByStep": [
    { "title": string, "detail": string }
  ],
  "examplesAndAnalogies": string[],
  "keyTerms": [
    { "term": string, "meaning": string }
  ],
  "sourcePassages": [
    { "page": number or null, "quote": string }
  ],
  "unsupportedNotes": string[]
}

Rules:
- Keep every factual claim strictly supported by the uploaded text.
- Include 1 to 6 real short quotes in sourcePassages with their matching page number when available.
- Put any detail the document leaves unclear or missing inside unsupportedNotes (return [] if everything is fully covered).
- Convert complex ideas into clear simple language + step-by-step breakdown + relatable examples/analogies.`,
  };
}

export function buildVisualMapPrompts({ doc, genre, language }) {
  const material = formatPages(doc.pages, doc.extracted_text, 24_000);
  const topicList = (doc.topics || []).map((t) => t.title).join(', ');
  return {
    system: studySystem(genre, language),
    prompt: `Generate a structured visual learning pack strictly from the uploaded study material.

Document: ${doc.title}
Topics: ${topicList || 'derive from material'}

Study material:
"""
${material}
"""

Return JSON with this exact shape:
{
  "title": string,
  "nodes": [
    {
      "id": string (short id like "n1"),
      "label": string (concise, max 40 chars ideally),
      "kind": "core" | "topic" | "subtopic" | "example",
      "explanation": string,
      "sourcePage": number or null
    }
  ],
  "edges": [
    { "from": string, "to": string, "label": string }
  ],
  "flowchart": [
    { "step": 1, "title": string, "detail": string }
  ],
  "visualScenes": [
    { "sceneNumber": 1, "title": string, "caption": string, "emoji": string }
  ]
}

Rules:
- Create 1 "core" node for the main theme, plus 5 to 12 connected topic/subtopic/example nodes.
- Every edge's "from" and "to" MUST match an existing node "id".
- Create 3 to 6 ordered flowchart steps showing how the concepts connect or happen in sequence.
- Create 3 to 5 vivid step-by-step visualScenes with a fitting emoji.`,
  };
}

export function buildStudyQuizPrompts({ doc, topic, difficulty, count, genre, language }) {
  const material = formatPages(doc.pages, doc.extracted_text, 24_000);
  const scopeText = topic
    ? `ONLY this topic: "${topic.title}" (subtopics: ${(topic.subtopics || []).join(', ') || 'none'}).`
    : 'Across the main concepts of the entire document.';

  return {
    system: studySystem(genre, language),
    prompt: `Generate EXACTLY ${count} multiple-choice quiz questions strictly from the uploaded study material.

Scope: ${scopeText}
Difficulty: ${difficulty}

Study material:
"""
${material}
"""

Return JSON with this exact shape:
{
  "questions": [
    {
      "question": string,
      "options": [string, string, string, string],
      "correctIndex": 0 | 1 | 2 | 3,
      "explanation": string,
      "concept": string (short concept name tested by this question),
      "sourcePage": number or null,
      "sourceQuote": string or null
    }
  ]
}

Rules:
- EXACTLY ${count} questions. Every question must be answerable strictly from the text above.
- 4 distinct plausible options per question, 1 unambiguous correctIndex (0-3).
- Tag each question with a concise "concept" name so weak concepts can be tracked accurately.
- Include sourcePage and a brief supporting sourceQuote where available.`,
  };
}

export function buildRevisionPlanPrompts({ doc, weakConcepts, strongConcepts, genre, language }) {
  const topics = (doc.topics || []).map((t) => ({ id: t.id, title: t.title, summary: t.summary }));
  return {
    system: studySystem(genre, language),
    prompt: `Build a personalized revision plan for this student based on their REAL quiz performance.

Document: ${doc.title}
Topics: ${JSON.stringify(topics)}
Weak concepts (prioritize these first!): ${JSON.stringify(weakConcepts)}
Strong concepts: ${JSON.stringify(strongConcepts)}

Return JSON with this exact shape:
{
  "summary": string,
  "nextStepAction": string,
  "recommendedTopics": [
    {
      "topicId": string or null,
      "title": string,
      "priority": "high" | "medium" | "low",
      "reason": string,
      "recommendedMode": "explanation" | "visual" | "quiz"
    }
  ],
  "focusedPracticePrompts": string[]
}

Rules:
- Prioritize weak concepts with priority="high" and recommend the best mode (explanation, visual map, or focused quiz).
- If there are no weak concepts yet, recommend reviewing key topics and testing harder difficulty.
- Keep recommendations concise, actionable, and strictly grounded in the document topics above.`,
  };
}
