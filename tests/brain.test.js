// v5.34 Brain AI: Four in a Row and Flip Stones searches take wins, block threats, grab corners, and stay fast.
'use strict';
global.window = {};
global.PCMini = { reg: () => {} };
require('../src/games/pack-brain.js');
const AI = window.PCBrainAI;
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
const C = 7;
function board(rows) { const b = []; rows.forEach(r => r.split('').forEach(ch => b.push(+ch))); return b; }
// Four in a Row: Rumble (2) wins at once in column 3
let b = board(['0000000', '0000000', '0000000', '0002000', '0002000', '0112100']);
ok(AI.c4Best(b, 2, 5) === 3, 'connect4 takes the win');
// the player (1) has three stacked in column 5: Rumble must block it
b = board(['0000000', '0000000', '0000000', '0000010', '0000010', '0220010']);
ok(AI.c4Best(b, 2, 5) === 5, 'connect4 blocks the column threat');
b = board(['0000000', '0000000', '0000000', '0000000', '0000000', '2111000']);
ok(AI.c4Best(b, 2, 5) === 4, 'connect4 blocks the row threat');
// against a random player, depth-5 Rumble should win nearly every game
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function c4Game() {
  const g = new Array(42).fill(0); let who = 1;
  for (let ply = 0; ply < 42; ply++) {
    const open = [0, 1, 2, 3, 4, 5, 6].filter(c => !g[c]);
    const col = who === 2 ? AI.c4Best(g, 2, 5) : open[Math.floor(rnd() * open.length)];
    let r = 5; while (g[r * C + col]) r--; g[r * C + col] = who;
    if (AI.c4Won(g, who)) return who; who = 3 - who;
  }
  return 0;
}
let c4w = 0; for (let i = 0; i < 10; i++) if (c4Game() === 2) c4w++;
ok(c4w >= 9, 'connect4 search beats a random player (' + c4w + '/10)');
let t = Date.now(); AI.c4Best(new Array(42).fill(0), 2, 7); const c4ms = Date.now() - t;
ok(c4ms < 1500, 'connect4 depth 7 from empty is quick (' + c4ms + ' ms)');
// Flip Stones: depth-3 Rumble against a random player should win nearly every game
function rvGame() {
  const g = new Array(36).fill(0); g[14] = g[21] = 2; g[15] = g[20] = 1; let who = 1;
  for (let k = 0; k < 80; k++) {
    const ms = AI.rvMoves(g, who), os = AI.rvMoves(g, 3 - who);
    if (!ms.length && !os.length) break;
    if (ms.length) { const m = who === 2 ? AI.rvBest(g, 2, 3) : ms[Math.floor(rnd() * ms.length)]; g[m.i] = who; m.f.forEach(j => { g[j] = who; }); }
    who = 3 - who;
  }
  const a = g.filter(v => v === 2).length, h = g.filter(v => v === 1).length; return a > h ? 2 : a < h ? 1 : 0;
}
let rvw = 0; for (let i = 0; i < 10; i++) if (rvGame() === 2) rvw++;
ok(rvw >= 9, 'flip stones search beats a random player (' + rvw + '/10)');
const start = new Array(36).fill(0); start[14] = start[21] = 2; start[15] = start[20] = 1;
t = Date.now(); const s5 = AI.rvBest(start, 2, 5); const rvms = Date.now() - t;
ok(s5 && AI.rvMoves(start, 2).some(m => m.i === s5.i) && rvms < 1500, 'flip stones depth 5 legal and quick (' + rvms + ' ms)');
// v5.35 Math Mine questions and Word Miner words
const G = window.PCBrainGen;
let qs = 0;
for (let L = 1; L <= 12; L++) for (let i = 0; i < 400; i++) {
  const q = G.mathQ(L, n => Math.floor(rnd() * n)); qs++;
  const expr = q.txt.replace(/ /g, '').replace(/x/g, '*');
  const val = Function('return ' + expr)();     // left to right is also the normal order for a*b+d and a*b-d
  if (!(Number.isInteger(q.ans) && q.ans >= 0 && val === q.ans)) { ok(false, 'math ' + q.txt + ' = ' + q.ans + ' (level ' + L + ')'); break; }
  if (!(q.opts.length === 4 && new Set(q.opts).size === 4 && q.opts.includes(q.ans) && q.opts.every(o => Number.isInteger(o) && o >= 0))) { ok(false, 'options for ' + q.txt + ': ' + q.opts); break; }
  if (!/^[0-9 x+\-/]+$/.test(q.txt) || q.txt.length > 11) { ok(false, 'math text fits the font: ' + q.txt); break; }
}
ok([7, 8, 9].some(L => { for (let i = 0; i < 200; i++) if (G.mathQ(L, n => Math.floor(rnd() * n)).two) return true; return false; }), 'two-step sums appear from level 7');
ok(G.WORDS.every(w => /^[A-Z]+$/.test(w) && w.length <= 11), 'words are capital letters, 11 at most');
for (let L = 1; L <= 12; L++) { const r = G.wordRules(L), n = G.WORDS.filter(w => w.length >= r.lo && w.length <= r.hi).length; ok(n >= 15, 'level ' + L + ' has ' + n + ' words'); ok(r.misses >= 4 && r.misses <= 6, 'misses ' + r.misses); }
ok(G.wordRules(9).misses === 4 && G.wordRules(1).misses === 6, 'fewer misses on hard levels');
console.log(fails ? fails + ' FAILED' : 'brain AI tests passed (' + qs + ' math questions checked; vs random: connect4 ' + c4w + '/10, flip stones ' + rvw + '/10; connect4 depth 7 ' + c4ms + ' ms, flip stones depth 5 ' + rvms + ' ms)'); process.exit(fails ? 1 : 0);
