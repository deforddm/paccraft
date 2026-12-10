// v5.66 Endgame School: every drill is a legal start, the queen and rook pars are the true fewest moves against
// perfect defence (a small retrograde tablebase below), perfect play beats Rumble's defence within par, and the
// defence takes hanging pieces and dodges a mate in one.
global.window = {};
require('../src/games/pack-v525.js');
require('../src/games/pack-v566.js');
var E = window.PCChess, G = window.PCEndgame, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }

// ---- tablebase for white K + one Q or R vs black K (squares as in the engine: row * 8 + col, row 0 = rank 8) ----
function adj(a, b) { return Math.abs((a >> 3) - (b >> 3)) <= 1 && Math.abs((a & 7) - (b & 7)) <= 1; }
function slides(t, p, s, wk) {   // does piece t on p attack s (only the white king can block)
  if (p === s) return false;
  var dr = (s >> 3) - (p >> 3), dc = (s & 7) - (p & 7), rook = !dr || !dc, bish = Math.abs(dr) === Math.abs(dc);
  if (!(rook || (t === 'Q' && bish))) return false;
  var sr = Math.sign(dr), sc = Math.sign(dc), r = (p >> 3) + sr, c = (p & 7) + sc;
  while (r !== (s >> 3) || c !== (s & 7)) { if (r * 8 + c === wk) return false; r += sr; c += sc; }
  return true;
}
function att(t, s, wk, a, gone) { return adj(s, wk) || (a !== gone && slides(t, a, s, wk)); }
function table(t) {
  var I = function (wk, bk, a) { return (wk * 64 + bk) * 64 + a; }, Wt = new Int8Array(262144).fill(-1), Bt = new Int8Array(262144).fill(-1);
  var ok3 = function (wk, bk, a) { return wk !== bk && a !== wk && a !== bk && !adj(wk, bk); };
  function bmoves(wk, bk, a) {   // black king moves: list of [to, capture]
    var out = [];
    for (var d = 0; d < 9; d++) { if (d === 4) continue; var r = (bk >> 3) + Math.floor(d / 3) - 1, c = (bk & 7) + d % 3 - 1; if (r < 0 || r > 7 || c < 0 || c > 7) continue; var s = r * 8 + c; if (s === wk || adj(s, wk)) continue; var cap = s === a; if (att(t, s, wk, a, cap ? s : -1)) continue; out.push([s, cap]); }
    return out;
  }
  var wk, bk, a;
  for (wk = 0; wk < 64; wk++) for (bk = 0; bk < 64; bk++) for (a = 0; a < 64; a++) if (ok3(wk, bk, a) && !bmoves(wk, bk, a).length && att(t, bk, wk, a, -1)) Bt[I(wk, bk, a)] = 0;
  var dirs = t === 'Q' ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]] : [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (var d = 1; d < 60; d += 2) {
    var ch = 0;
    for (wk = 0; wk < 64; wk++) for (bk = 0; bk < 64; bk++) for (a = 0; a < 64; a++) {
      if (!ok3(wk, bk, a) || Wt[I(wk, bk, a)] >= 0 || att(t, bk, wk, a, -1)) continue;
      var found = false;
      for (var k = 0; k < 9 && !found; k++) { if (k === 4) continue; var r = (wk >> 3) + Math.floor(k / 3) - 1, c = (wk & 7) + k % 3 - 1; if (r < 0 || r > 7 || c < 0 || c > 7) continue; var s = r * 8 + c; if (s === a || s === bk || adj(s, bk)) continue; if (Bt[I(s, bk, a)] === d - 1) found = true; }
      for (k = 0; k < dirs.length && !found; k++) { var rr = (a >> 3) + dirs[k][0], cc = (a & 7) + dirs[k][1]; while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { var q = rr * 8 + cc; if (q === wk || q === bk) break; if (Bt[I(wk, bk, q)] === d - 1) { found = true; break; } rr += dirs[k][0]; cc += dirs[k][1]; } }
      if (found) { Wt[I(wk, bk, a)] = d; ch++; }
    }
    for (wk = 0; wk < 64; wk++) for (bk = 0; bk < 64; bk++) for (a = 0; a < 64; a++) {
      if (!ok3(wk, bk, a) || Bt[I(wk, bk, a)] >= 0) continue;
      var ms = bmoves(wk, bk, a), mx = -1, esc = !ms.length;
      for (var j = 0; j < ms.length && !esc; j++) { if (ms[j][1]) { esc = true; break; } var v = Wt[I(wk, ms[j][0], a)]; if (v < 0) esc = true; else mx = Math.max(mx, v); }
      if (!esc) { Bt[I(wk, bk, a)] = mx + 1; ch++; }
    }
    if (!ch) break;
  }
  var max = 0; for (var i = 0; i < Wt.length; i++) max = Math.max(max, Wt[i]);
  return { dtm: function (st) { var w = st.b.indexOf('K'), b = st.b.indexOf('k'), p = st.b.indexOf(t); return Wt[I(w, b, p)]; }, max: (max + 1) / 2 };
}
var TB = { Q: table('Q'), R: table('R') };
ok(TB.Q.max === 10 && TB.R.max === 16, 'tablebase longest mates are the known 10 (queen) and 16 (rook), got ' + TB.Q.max + ' and ' + TB.R.max);

G.DRILLS.forEach(function (d, i) {
  var st = E.fromFen(d[1]), pieces = st.b.filter(Boolean).sort().join('');
  ok(st.turn === 'w' && !E.inCheck(st, 'b') && !E.inCheck(st, 'w') && E.status(st) === null, d[0] + ' is a legal start');
  ok(/^[A-Z !.:\/?0-9-]+$/.test(d[3]) && d[3].length <= 50, d[0] + ' tip fits the font');
  if (i) ok(d[2] >= G.DRILLS[i - 1][2], 'pars rise: ' + d[0]);
  var one = pieces === 'KQk' ? 'Q' : pieces === 'KRk' ? 'R' : null;
  if (one) {
    var v = TB[one].dtm(st); ok((v + 1) / 2 === d[2], d[0] + ' par ' + d[2] + ' is the true fewest moves (' + (v + 1) / 2 + ')');
    // perfect play against Rumble's defence: always step to the fastest mate; must mate within par, never lose the piece
    var n = 0, s = st;
    while (E.status(s) !== 'mate' && n < 60) {
      var best = null, bv = 1e9;
      E.legal(s).forEach(function (m) { var a = E.make(s, m); if (E.status(a) === 'mate') { bv = -1; best = m; return; } var b = G.defend(E, a); if (!b || b.cap) return; var w = TB[one].dtm(E.make(a, b)); if (w >= 0 && w < bv) { bv = w; best = m; } });
      s = E.make(s, best); n++;
      if (E.status(s) === 'mate') break;
      var r = G.defend(E, s); ok(!r.cap, d[0] + ' perfect play never loses the piece'); s = E.make(s, r);
    }
    ok(E.status(s) === 'mate' && n <= d[2], d[0] + ' perfect play mates in ' + n + ' (par ' + d[2] + ')');
  } else ok(pieces === 'KRRk' && d[2] >= 1 && d[2] <= 7, d[0] + ' two-rook par within the known longest (7)');
});

// Rumble's defence
var hang = E.fromFen('8/8/8/8/4k3/3R4/8/K7 b - - 0 1');
var cap = G.defend(E, hang); ok(cap && cap.cap === 'R', 'defence takes a hanging rook');
var dodge = E.fromFen('k7/8/1K6/8/8/8/8/7R b - - 0 1');   // Ka7?? allows Rh7#? check it picks a move with no mate in one where one exists
var dm = G.defend(E, dodge), after = E.make(dodge, dm);
var safe = E.legal(dodge).some(function (m) { return !E.mateMoves(E.make(dodge, m)).length; });
ok(!safe || !E.mateMoves(after).length, 'defence dodges a mate in one when it can');
ok(G.defend(E, E.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')) === null, 'no move when stalemated');

// stars and saved bests
ok(G.stars(7, 7) === 3 && G.stars(9, 7) === 3 && G.stars(10, 7) === 2 && G.stars(15, 7) === 2 && G.stars(16, 7) === 1, 'star thresholds');
var sv = {}; ok(G.record(sv, 2, 12, 7) && sv.chessEnd.best[2] === 12 && sv.chessEnd.stars[2] === 2, 'first record');
ok(!G.record(sv, 2, 14, 7) && sv.chessEnd.best[2] === 12, 'worse run keeps the best');
ok(G.record(sv, 2, 8, 7) && sv.chessEnd.best[2] === 8 && sv.chessEnd.stars[2] === 3, 'better run updates best and stars');
ok(G.record(sv, 2, 30, 7) === false && sv.chessEnd.stars[2] === 3, 'stars never drop');

console.log(fails ? fails + ' endgame test(s) failed' : 'endgame tests passed');
process.exit(fails ? 1 : 0);
