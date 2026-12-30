import test from 'node:test';
import assert from 'node:assert/strict';
import {
  difficultyFor,
  needsReplan,
  newMastery,
  statusFor,
} from './adaptive.js';

test('difficultyFor maps mastery thresholds correctly', () => {
  assert.equal(difficultyFor(0), 'easy');
  assert.equal(difficultyFor(0.39), 'easy');
  assert.equal(difficultyFor(0.4), 'medium');
  assert.equal(difficultyFor(0.74), 'medium');
  assert.equal(difficultyFor(0.75), 'hard');
  assert.equal(difficultyFor(1), 'hard');
});

test('newMastery returns score on first attempt and weighted blend afterward', () => {
  assert.equal(newMastery(0, 0.25, 0), 0.25);
  assert.equal(newMastery(0.9, 0.5, 0), 0.5);
  // 0.6 * 0.25 + 0.4 * 1.0 = 0.55
  assert.equal(newMastery(0.25, 1.0, 1), 0.55);
  // 0.6 * 0.55 + 0.4 * 0.8 = 0.65
  assert.equal(newMastery(0.55, 0.8, 2), 0.65);
  // Rounding to 2 decimals: 0.6 * 0.33 + 0.4 * 0.67 = 0.466 -> 0.47
  assert.equal(newMastery(0.33, 0.67, 3), 0.47);
});

test('statusFor classifies weak, learning, and mastered', () => {
  assert.equal(statusFor(0), 'weak');
  assert.equal(statusFor(0.59), 'weak');
  assert.equal(statusFor(0.6), 'learning');
  assert.equal(statusFor(0.79), 'learning');
  assert.equal(statusFor(0.8), 'mastered');
  assert.equal(statusFor(1), 'mastered');
});

test('needsReplan triggers on 2+ consecutive weak topics or 2+ missed days', () => {
  assert.equal(needsReplan({ consecutiveWeak: 0, daysMissed: 0 }), false);
  assert.equal(needsReplan({ consecutiveWeak: 1, daysMissed: 1 }), false);
  assert.equal(needsReplan({ consecutiveWeak: 2, daysMissed: 0 }), true);
  assert.equal(needsReplan({ consecutiveWeak: 0, daysMissed: 2 }), true);
  assert.equal(needsReplan({ consecutiveWeak: 3, daysMissed: 4 }), true);
});
