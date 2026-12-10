// v5.36 puzzle boards: Lamp Flip and Slide Tiles boards are always solvable at every size, and never start solved.
'use strict';
global.window = {};
global.PCMini = { reg: () => {}, DX: [1, 0, -1, 0], DY: [0, 1, 0, -1] };
require('../src/games/pack-puzzle2.js');
const G = window.PCPuzzleGen;
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
let seed = 11; const rnd = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
// lights out: can some set of presses turn every lamp on? (Gaussian elimination over GF(2))
function lampSolvable(cells, N) {
  const n = N * N, rows = [];
  for (let i = 0; i < n; i++) {
    const r = new Array(n + 1).fill(0), x = i % N, y = Math.floor(i / N);
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { const nx = x + d[0], ny = y + d[1]; if (nx >= 0 && ny >= 0 && nx < N && ny < N) r[ny * N + nx] = 1; });
    r[n] = cells[i] ? 0 : 1; rows.push(r);
  }
  let row = 0;
  for (let col = 0; col < n && row < n; col++) {
    let p = -1; for (let r = row; r < n; r++) if (rows[r][col]) { p = r; break; }
    if (p < 0) continue; [rows[row], rows[p]] = [rows[p], rows[row]];
    for (let r = 0; r < n; r++) if (r !== row && rows[r][col]) for (let k = col; k <= n; k++) rows[r][k] ^= rows[row][k];
    row++;
  }
  for (let r = row; r < n; r++) if (rows[r][n]) return false;
  return true;
}
function slideSolvable(cells, N) {
  const t = cells.filter(v => v); let inv = 0;
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (t[i] > t[j]) inv++;
  if (N % 2) return inv % 2 === 0;
  const fromBottom = N - Math.floor(cells.indexOf(0) / N);
  return (inv + fromBottom) % 2 === 1;
}
// the checkers themselves must reject a broken board
ok(!slideSolvable([2, 1, 3, 4, 5, 6, 7, 8, 0], 3) && slideSolvable([1, 2, 3, 4, 5, 6, 7, 8, 0], 3), 'slide checker works');
const odd5 = new Array(25).fill(1); odd5[0] = 0;   // a single dark corner on 5x5 cannot be fixed
ok(!lampSolvable(odd5, 5) && lampSolvable(new Array(25).fill(1), 5), 'lamp checker works');
let lamps = 0, slides = 0;
for (let L = 1; L <= 12; L++) {
  const N = G.lampSize(L);
  for (let i = 0; i < 40; i++) { const b = G.lampBoard(N, Math.min(N === 5 ? 12 : N === 6 ? 16 : 20, 2 + L), rnd); lamps++; if (!(b.length === N * N && !b.every(v => v) && lampSolvable(b, N))) { ok(false, 'lamp board level ' + L); break; } }
  const S = G.slideSize(L);
  for (let i = 0; i < 40; i++) { const b = G.slideBoard(S, 14 + L * 10 + (S === 5 ? 60 : 0), rnd), done = b.every((v, k) => k === S * S - 1 ? v === 0 : v === k + 1); slides++; if (!(b.length === S * S && !done && slideSolvable(b, S))) { ok(false, 'slide board level ' + L); break; } }
}
ok(G.lampSize(1) === 5 && G.lampSize(6) === 6 && G.lampSize(9) === 7, 'lamp sizes grow');
ok(G.slideSize(3) === 3 && G.slideSize(4) === 4 && G.slideSize(8) === 5, 'slide sizes grow');
console.log(fails ? fails + ' FAILED' : 'puzzle tests passed (' + lamps + ' lamp boards, ' + slides + ' slide boards solvable)'); process.exit(fails ? 1 : 0);
