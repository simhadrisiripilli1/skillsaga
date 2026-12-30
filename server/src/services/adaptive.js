// Pure adaptive learning functions (zero I/O, easy to unit test).

function round2(value) {
  return Math.round(value * 100) / 100;
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

export function difficultyFor(mastery) {
  const m = clamp01(mastery);
  if (m < 0.4) return 'easy';
  if (m < 0.75) return 'medium';
  return 'hard';
}

// attemptsCount is the number of prior completed attempts before this one.
export function newMastery(oldMastery, score, attemptsCount) {
  const s = clamp01(score);
  if (!attemptsCount || attemptsCount <= 0) {
    return round2(s);
  }
  const prev = clamp01(oldMastery);
  return round2(0.6 * prev + 0.4 * s);
}

export function statusFor(mastery) {
  const m = clamp01(mastery);
  if (m >= 0.8) return 'mastered';
  if (m < 0.6) return 'weak';
  return 'learning';
}

export function needsReplan({ consecutiveWeak = 0, daysMissed = 0 } = {}) {
  return consecutiveWeak >= 2 || daysMissed >= 2;
}
