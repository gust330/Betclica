// Live Crash v2. Existing fixed-target v1 receipts keep their original rules.
export const CRASH_VERSION = 2;
export const CRASH_MAX = 10000; // hundredths: mandatory automatic cashout at 100x
export const CRASH_START_DELAY = 1200;
export const CRASH_CLOCK_MS = 6000;

export function crashSettings(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => key !== 'auto') ||
      ![0,125,160,200,250,400,500,1000,2000,5000,10000].includes(value.auto ?? 0)) {
    throw new Error('Levantamento automático inválido.');
  }
  return {auto: value.auto ?? 0};
}

export const crashTime = (startedAt, multiplier) =>
  startedAt + Math.ceil(CRASH_CLOCK_MS * Math.log(multiplier / 100));

export function crashMultiplier(startedAt, now) {
  // Correct floating-point boundary noise against the authoritative integer clock.
  let value = Math.min(CRASH_MAX, Math.max(100, Math.floor(100 * Math.exp(Math.max(0, now - startedAt) / CRASH_CLOCK_MS))));
  while (value > 100 && crashTime(startedAt, value) > now) value--;
  while (value < CRASH_MAX && crashTime(startedAt, value + 1) <= now) value++;
  return value;
}

export function drawCrash(integer) {
  // Reaching n requires surviving a fair (n-1)/n step. The product telescopes
  // to P(reach n)=100/n, exactly, for EVERY cent of multiplier, not just presets.
  // Consume the whole ladder even after a failure. A short response must not
  // hint at an early crash before the player chooses whether to cash out.
  let point = CRASH_MAX + 1;
  for (let n = 101; n <= CRASH_MAX; n++) {
    const failed = integer(n) === 0;
    if (failed && point === CRASH_MAX + 1) point = n;
  }
  return {point};
}

export function crashResolution(round, now, manual = false) {
  const target = round.settings.auto || CRASH_MAX;
  const automatic = target < round.outcome.point;
  const dueAt = crashTime(round.startedAt, automatic ? target : round.outcome.point);
  if (now < dueAt && !manual) return null;
  const cashout = now >= dueAt ? (automatic ? target : 0) : crashMultiplier(round.startedAt, now);
  const reason = now >= dueAt ? (automatic ? 'auto' : 'crash') : 'manual';
  return {cashout, reason, decisionAt: now >= dueAt ? dueAt : now,
    num: cashout, den: 100};
}
