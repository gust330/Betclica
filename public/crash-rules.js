// v3 starts the actual payout at zero; v1/v2 receipts retain their rules.
export const CRASH_VERSION = 3;
export const CRASH_VERSIONS = Object.freeze([2,3]);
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

export const crashTime = (startedAt, multiplier,version=CRASH_VERSION) =>
  startedAt + Math.ceil(CRASH_CLOCK_MS * Math.log(multiplier / 100+(version===3?1:0)));

export function crashMultiplier(startedAt, now,version=CRASH_VERSION) {
  // Correct floating-point boundary noise against the authoritative integer clock.
  const floor=version===3?0:100;
  let value = Math.min(CRASH_MAX, Math.max(floor, Math.floor(100 * (Math.exp(Math.max(0, now - startedAt) / CRASH_CLOCK_MS)-(version===3?1:0)))));
  while (value > floor && crashTime(startedAt, value,version) > now) value--;
  while (value < CRASH_MAX && crashTime(startedAt, value + 1,version) <= now) value++;
  return value;
}

export function drawCrash(integer, {revealed = false} = {}) {
  // Reaching n requires surviving a fair (n-1)/n step. The product telescopes
  // to P(reach n)=100/n, exactly, for EVERY cent of multiplier, not just presets.
  // While the outcome is secret, every draw takes the full number of steps.
  // Receipt verification can stop as soon as it independently finds the crash.
  let point = CRASH_MAX + 1;
  for (let n = 101; n <= CRASH_MAX; n++) {
    const failed = integer(n) === 0;
    if (failed && point === CRASH_MAX + 1) {
      point = n;
      if (revealed) break;
    }
  }
  return {point};
}

export function crashResolution(round, now, manual = false) {
  if(manual&&round.version===3&&now<round.startedAt)return null;
  const target = round.settings.auto || CRASH_MAX;
  const automatic = target < round.outcome.point;
  const dueAt = crashTime(round.startedAt, automatic ? target : round.outcome.point,round.version);
  if (now < dueAt && !manual) return null;
  const cashout = now >= dueAt ? (automatic ? target : 0) : crashMultiplier(round.startedAt, now,round.version);
  const reason = now >= dueAt ? (automatic ? 'auto' : 'crash') : 'manual';
  return {cashout, reason, decisionAt: now >= dueAt ? dueAt : now,
    num: cashout, den: 100};
}
