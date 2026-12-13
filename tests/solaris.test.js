import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDemo, execute, snapshot } from '../src/engine.js';
import { upgradeState } from '../src/leagues.js';
import { executeOnce } from '../src/operations.js';
import { casinoRandom } from '../src/casino.js';
import { verifyCasinoRound } from '../public/casino-verify.js';
import {
  resolveSolaris,
  payTenths,
  multipliers,
  waves,
  gravity,
  maxReturn,
  SOLARIS_VERSION,
} from '../public/solaris.js';

test('Solaris weights sum to one and give exact unit expectation before cent rounding', () => {
  const sum = (table) => table.reduce((n, [, w]) => n + w, 0);
  const weighted = (table) => table.reduce((n, [v, w]) => n + w * v, 0);
  assert.equal(sum(multipliers), 1000);
  assert.equal(sum(waves), 1000);
  assert.equal(
    weighted(waves) * weighted(multipliers) * payTenths.reduce((a, b) => a + b),
    1000 * 1000 * 10 * payTenths.length,
  );
  assert.equal(maxReturn, 300);
});

test('All 1,000 cascade buckets preserve survivors and show exactly the paid groups', () => {
  const integer = casinoRandom('a'.repeat(64), 'solar-test', 'b'.repeat(64), SOLARIS_VERSION);
  const frequencies = [0, 0, 0, 0, 0, 0];
  for (let bucket = 0; bucket < 1000; bucket++) {
    let first = true;
    const {
      outcome: { boards, wins, multiplier },
      num,
      den,
    } = resolveSolaris((max) => {
      if (!first) return integer(max);
      first = false;
      assert.equal(max, 1000);
      return bucket;
    });
    frequencies[wins.length]++;
    assert.equal(num, wins.reduce((total, id) => total + payTenths[id], 0) * multiplier);
    assert.equal(den, 10);
    assert.equal(boards.length, wins.length + 1);
    boards.forEach((board, i) => {
      assert.equal(board.length, 30);
      assert(board.every((k) => Number.isInteger(k) && k >= 0 && k < 8));
      const hits = payTenths.flatMap((_, k) => (board.filter((x) => x === k).length >= 8 ? [k] : []));
      assert.deepEqual(hits, i < wins.length ? [wins[i]] : []);
      if (i) {
        const prev = boards[i - 1];
        for (let x = 0; x < 6; x++) {
          const col = (b) => b.filter((_, k) => k % 6 === x);
          const stays = col(prev).filter((n) => n !== wins[i - 1]);
          assert.deepEqual(col(board).slice(5 - stays.length), stays);
        }
        gravity(prev, wins[i - 1]).forEach((from, to) => {
          if (from >= 0) assert.equal(board[to], prev[from]);
        });
      }
    });
  }
  assert.deepEqual(frequencies, [600, 250, 95, 40, 10, 5]);
});

test('Solaris verifies the committed board and pays exactly once, while version 1 stays readable', async () => {
  const state = upgradeState(createDemo());
  for (const version of [4, 1]) {
    const r = execute(state, 'u1', { type: 'casinoPrepare', group: 'g1' });
    const command = {
      type: 'casinoPlay',
      group: 'g1',
      game: 'slots',
      settings: {},
      stake: 103,
      round: r.id,
      commitment: r.commitment,
      clientSeed: 'ba'.repeat(32),
      rulesVersion: version,
      operation: { id: randomUUID(), createdAt: Date.now() },
    };
    const before = state.wallets.g1.u1.cash;
    assert.throws(() => execute(state, 'u1', { ...command, rulesVersion: 77 }));
    assert.throws(() => execute(state, 'u1', { ...command, game: 'coin', rulesVersion: 4 }));
    const record = executeOnce(state, 'u1', command, () => execute(state, 'u1', command));
    assert.equal(record.version, version);
    assert(await verifyCasinoRound(record, r.commitment, command));
    assert.equal(record.payout, Math.floor((record.num * command.stake) / record.den));
    assert.deepEqual(
      executeOnce(state, 'u1', command, () => assert.fail()),
      record,
    );
    assert.equal(snapshot(state, 'u1', 'g1').me.cash, before - command.stake + record.payout);
    if (version === 4) {
      const fake = structuredClone(record);
      fake.outcome.boards[0][0] = (fake.outcome.boards[0][0] + 1) % 8;
      assert(!(await verifyCasinoRound(fake, r.commitment, command)));
      assert(!(await verifyCasinoRound(record, r.commitment, { ...command, rulesVersion: 1 })));
    } else assert.equal(record.outcome.reels.length, 3);
  }
});
