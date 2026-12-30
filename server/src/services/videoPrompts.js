import { SAFETY_RULES, ORIGINALITY_RULES, languageRule } from './prompts.js';

export function buildCartoonVideoPrompts({
  title,
  characterName,
  characterPersonality,
  sourceContent,
  language = 'en',
  isGroundedDocument = false,
}) {
  const grounding = isGroundedDocument
    ? 'GROUNDING RULE: Base every scene strictly on the uploaded study material below. Do not invent unsupported facts.'
    : 'ACCURACY RULE: Keep every explanation accurate and safe. Include a warning scene BEFORE any risky step (e.g., heat, oil, gas, sharp tools, injury risks).';

  const system = [
    'You are a playful cartoon explainer-video director for SkillSaga. You write crisp, memorable animated storyboard scripts. Return valid JSON only matching the schema exactly.',
    SAFETY_RULES,
    ORIGINALITY_RULES,
    grounding,
    languageRule(language),
  ].join('\n\n');

  const prompt = `Write a short animated cartoon explanation video script (5 scenes, about 35-45 seconds total).

Topic / Title: ${title}
Host character: ${characterName} (${characterPersonality || 'cheerful, curious, clear teacher'})

Content to explain:
"""
${String(sourceContent || '').slice(0, 14_000)}
"""

Return JSON with this exact shape:
{
  "title": string,
  "characterName": string,
  "scenes": [
    {
      "sceneNumber": 1,
      "title": string (short punchy title, max 40 chars),
      "narration": string (natural spoken line for voiceover, 1-2 short sentences),
      "subtitle": string (short caption shown on screen, max 120 chars),
      "badgeText": string (short comic sticker label like "HOOK!", "STEP 1", "WATCH OUT!", "BIG IDEA", "RECAP!"),
      "durationSec": number (between 5 and 10),
      "bgMood": "sunny" | "sky" | "mint" | "sunset" | "night" | "lavender",
      "characterMood": "happy" | "thinking" | "excited" | "warning" | "celebrating",
      "characterEmoji": string (one expressive emoji representing the original host),
      "propEmoji": string (one relevant object emoji for the concept)
    }
  ]
}

Rules:
- Exactly 5 scenes:
  1. Hook / curious question
  2. Core concept explained simply
  3. Story example or visual analogy (if cooking/safety applies, include a clear "warning" scene before risky steps)
  4. Step-by-step demonstration or key mechanism
  5. Quick recap & cheerful sign-off (characterMood: "celebrating")
- Keep narration conversational and lively so it sounds great read aloud!
- Vary bgMood across consecutive scenes so the video feels dynamic and colourful.`;

  return { system, prompt };
}
