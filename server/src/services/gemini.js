import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

const MAX_CONCURRENCY = 3;
const TIMEOUT_MS = 40_000;

let activeCount = 0;
const waitQueue = [];

function acquireSlot() {
  if (activeCount < MAX_CONCURRENCY) {
    activeCount += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      activeCount += 1;
      resolve();
    });
  });
}

function releaseSlot() {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) next();
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('AI request timed out');
      err.code = 'AI_TIMEOUT';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function extractJsonText(rawText) {
  const trimmed = (rawText || '').trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function isRateLimitError(err) {
  const status = err?.status || err?.code;
  const msg = String(err?.message || '').toUpperCase();
  return (
    status === 429 ||
    status === 'RESOURCE_EXHAUSTED' ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('RATE LIMIT') ||
    msg.includes('QUOTA')
  );
}

function summarizeValidationError(err) {
  if (err?.issues && Array.isArray(err.issues)) {
    return err.issues
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join('; ');
  }
  return err?.message || 'Invalid JSON format';
}

async function callModelOnce({ system, prompt, temperature, inlineData = null }) {
  const contents = inlineData
    ? [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: inlineData.mimeType, data: inlineData.data } },
            { text: prompt },
          ],
        },
      ]
    : prompt;

  const response = await withTimeout(
    ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: system,
        responseMimeType: 'application/json',
        temperature,
      },
    }),
    TIMEOUT_MS
  );

  return extractJsonText(response.text);
}

export async function generateJson({ system, prompt, schema, temperature = 0.7 }) {
  return generateWithOptionalMedia({ system, prompt, schema, temperature, inlineData: null });
}

export async function generateMultimodalJson({
  system,
  prompt,
  mimeType,
  base64Data,
  schema,
  temperature = 0.2,
}) {
  return generateWithOptionalMedia({
    system,
    prompt,
    schema,
    temperature,
    inlineData: { mimeType, data: base64Data },
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithOptionalMedia({ system, prompt, schema, temperature, inlineData }) {
  const start = Date.now();
  await acquireSlot();

  try {
    let lastError = null;
    let currentPrompt = prompt;

    // Try up to 2 attempts: initial call + 1 retry on transient provider or validation error.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      let rawText;
      try {
        rawText = await callModelOnce({
          system,
          prompt: currentPrompt,
          temperature,
          inlineData,
        });
      } catch (providerErr) {
        const duration = Date.now() - start;
        const rateLimited = isRateLimitError(providerErr);
        const status = providerErr?.status || providerErr?.code || 'unknown';
        console.log(
          `[gemini] failed attempt=${attempt} status=${status} duration_ms=${duration} rate_limit=${rateLimited}`
        );
        if (rateLimited) {
          throw new AppError(429, 'AI_BUSY', 'The AI is busy, try again in a moment');
        }
        // Retry once on transient provider/network errors (not auth/bad-request).
        const isTransient = status === 500 || status === 502 || status === 503 || status === 504 || status === 'AI_TIMEOUT' || status === 'unknown';
        if (attempt === 1 && isTransient) {
          await sleep(900);
          continue;
        }
        throw new AppError(502, 'AI_ERROR', 'The AI could not answer, please try again');
      }

      try {
        const parsedJson = JSON.parse(rawText);
        const validated = schema.parse(parsedJson);
        const duration = Date.now() - start;
        console.log(`[gemini] success attempt=${attempt} duration_ms=${duration}`);
        return validated;
      } catch (validationErr) {
        lastError = validationErr;
        if (attempt === 1) {
          const reason = summarizeValidationError(validationErr);
          currentPrompt = `${prompt}\n\nYour previous JSON was invalid because: ${reason}. Return corrected JSON only.`;
        }
      }
    }

    const duration = Date.now() - start;
    console.log(`[gemini] validation_failed duration_ms=${duration}`);
    void lastError;
    throw new AppError(502, 'AI_ERROR', 'The AI could not answer, please try again');
  } finally {
    releaseSlot();
  }
}
