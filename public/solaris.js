// Solaris has its own HMAC domain. The v1 reel mapping remains available for earlier receipts.
export const SOLARIS_VERSION = 4;
export const symbols = ['Safira', 'Esmeralda', 'Ametista', 'Topázio', 'Rubi', 'Cálice', 'Coroa', 'Sol alado'];
export const payTenths = [4, 5, 6, 7, 8, 10, 16, 24];
export const waves = [
  [0, 600],
  [1, 250],
  [2, 95],
  [3, 40],
  [4, 10],
  [5, 5],
];
export const multipliers = [
  [1, 730],
  [2, 170],
  [3, 60],
  [5, 25],
  [10, 10],
  [25, 5],
];
export const columns = 6,
  rows = 5;
export const maxReturn = (waves.at(-1)[0] * multipliers.at(-1)[0] * Math.max(...payTenths)) / 10;
export const revealDuration = (record) => 1260 + record.outcome.wins.length * 1140;

function draw(table, integer) {
  let n = integer(1000);
  for (const [value, weight] of table) if ((n -= weight) < 0) return value;
  throw new Error('Distribuição inválida.');
}

// Each frame lists the source cell of each survivor. New symbols enter above their column.
export function gravity(board, symbol) {
  const origins = new Array(columns * rows).fill(-1);
  if (board)
    for (let x = 0; x < columns; x++) {
      let write = (rows - 1) * columns + x;
      for (let i = write; i >= 0; i -= columns)
        if (board[i] !== symbol) {
          origins[write] = i;
          write -= columns;
        }
    }
  return origins;
}

export function resolveSolaris(integer) {
  const count = draw(waves, integer);
  const multiplier = count ? draw(multipliers, integer) : 1;
  const boards = [],
    wins = [];
  let units = 0;
  // Draw wins first. Populate each frame subject to those wins, without creating
  // secondary matches. A clear always frees at least eight cells for the next drop.
  for (let step = 0; step <= count; step++) {
    const prev = boards.at(-1);
    const target = step < count ? integer(symbols.length) : -1;
    const board = gravity(prev, wins.at(-1)).map((i) => (i < 0 ? -1 : prev[i]));
    const totals = symbols.map(() => 0);
    const empty = [];
    board.forEach((v, i) => {
      if (v === -1) empty.push(i);
      else totals[v]++;
    });
    for (let i = empty.length - 1; i > 0; i--) {
      const j = integer(i + 1);
      [empty[i], empty[j]] = [empty[j], empty[i]];
    }
    if (target !== -1) {
      const hits = 8 + integer(Math.min(4, empty.length + totals[target] - 7));
      while (totals[target] < hits) {
        board[empty.pop()] = target;
        totals[target]++;
      }
      units += payTenths[target];
      wins.push(target);
    }
    for (const i of empty) {
      const choices = totals.map((_, k) => k).filter((k) => k !== target && totals[k] < 7);
      const value = choices[integer(choices.length)];
      board[i] = value;
      totals[value]++;
    }
    boards.push(board);
  }
  return { outcome: { boards, wins, multiplier }, num: units * multiplier, den: 10 };
}
