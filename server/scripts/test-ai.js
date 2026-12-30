import { z } from 'zod';
import { generateJson } from '../src/services/gemini.js';
import { ORIGINALITY_RULES, SAFETY_RULES } from '../src/services/prompts.js';

const testSchema = z.object({
  greeting: z.string(),
  funFact: z.string(),
  ready: z.boolean(),
});

async function main() {
  const result = await generateJson({
    system: `${SAFETY_RULES}\n\n${ORIGINALITY_RULES}\n\nReturn JSON only.`,
    prompt:
      'Return a tiny JSON object with: greeting (string), funFact (one short verified science fact, string), ready (true).',
    schema: testSchema,
    temperature: 0.4,
  });

  console.log('AI test succeeded! Valid JSON received:');
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('AI test failed:', err.message);
  if (err.code) console.error('Code:', err.code);
  console.error('If the model name is rejected, try setting GEMINI_MODEL=gemini-3.5-flash-lite in server/.env');
  process.exit(1);
});
