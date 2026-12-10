// v5.93 Block Darts: board scoring, Rumble's aim and throws, busts, and records.
global.window = {};
require('../src/games/pack-v593.js');
var D = window.PCDarts, R = D.R, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
function seeded(s) { return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
function at(n, d) { var th = D.ORDER.indexOf(n) * Math.PI / 10; return D.score(Math.sin(th) * d * R, -Math.cos(th) * d * R, R); }
// scoring
ok(D.score(0, 0, R).label === 'BULL' && D.score(0, 0, R).pts === 50, 'centre is the bull');
ok(D.score(0, -0.1 * R, R).pts === 25, 'outer bull');
ok(at(20, 0.54).label === 'T20' && at(20, 0.54).pts === 60, 'treble 20');
ok(at(6, 0.95).label === 'D6' && at(6, 0.95).pts === 12, 'double 6 on the right');
ok(at(3, 0.3).label === '3' && at(3, 0.3).pts === 3, 'single 3 at the bottom');
ok(D.score(0, -1.05 * R, R).label === 'MISS' && D.score(0, -1.05 * R, R).pts === 0, 'off the board misses');
ok(D.score(1.2 * R, 1.2 * R, R).pts === 0, 'far corner misses');
ok(D.score(Math.sin(0.15) * 0.3 * R, -Math.cos(0.15) * 0.3 * R, R).n === 20 && D.score(Math.sin(0.17) * 0.3 * R, -Math.cos(0.17) * 0.3 * R, R).n === 1, 'the 20 / 1 edge sits at 9 degrees');
ok(D.ORDER.length === 20 && D.ORDER.slice().sort(function (a, b) { return a - b; }).join() === Array.from({ length: 20 }, function (_, i) { return i + 1; }).join(), 'every number once');
// every target's middle scores what it should
var allGood = true;
D.ORDER.forEach(function (n) { ['S', 'O', 'T', 'D'].forEach(function (ring) { var p = D.targetPoint(n, ring, R), s = D.score(p.x, p.y, R); if (s.pts !== D.aimValue({ n: n, ring: ring })) allGood = false; }); });
['BULL', '25'].forEach(function (ring) { var p = D.targetPoint(0, ring, R), s = D.score(p.x, p.y, R); if (s.pts !== D.aimValue({ ring: ring })) allGood = false; });
ok(allGood, 'target points score their value');
// Rumble's aim never asks for more than is left, and a perfect Rumble always checks out without a bust
var aimOk = true, perfectOk = true, worst = 0;
for (var rem = 1; rem <= 501; rem++) {
  if (D.aimValue(D.rumbleAim(rem)) > rem) aimOk = false;
  var P = D.newPlayer(rem), darts = 0, res = 'ok';
  while (res !== 'win' && darts < 40) { var a = D.rumbleAim(P.rem), p = D.targetPoint(a.n, a.ring, R); res = D.applyDart(P, D.score(p.x, p.y, R).pts); darts++; if (res === 'bust') perfectOk = false; }
  if (res !== 'win') perfectOk = false; worst = Math.max(worst, darts);
}
ok(aimOk, 'Rumble never aims above what is left');
ok(perfectOk && worst <= 12, 'perfect aim finishes from any score without busting (worst ' + worst + ' darts)');
ok(D.rumbleAim(40).ring === 'D' && D.rumbleAim(40).n === 20 && D.rumbleAim(50).ring === 'BULL' && D.rumbleAim(170).ring === 'T', 'checkout choices');
// busts and wins
var B = D.newPlayer(30); B.start = 30;
ok(D.applyDart(B, 20) === 'ok' && B.rem === 10, 'normal dart');
ok(D.applyDart(B, 12) === 'bust' && B.rem === 30, 'bust goes back to the start of the turn');
ok(D.applyDart(B, 30) === 'win' && B.rem === 0, 'exactly zero wins');
// seeded games: HARD Rumble finishes 301 faster than EASY, and both always finish
function game(hard, seed, start) {
  var rnd = seeded(seed), P = D.newPlayer(start), darts = 0, res = 'ok', turnPts = 0, inTurn = 0, best = 0;
  while (res !== 'win' && darts < 300) {
    var t = D.rumbleThrow(P.rem, hard, rnd, R), s = D.score(t.x, t.y, R); res = D.applyDart(P, s.pts); darts++; inTurn++;
    if (res === 'bust') { turnPts = 0; inTurn = 0; P.start = P.rem; continue; }
    turnPts += s.pts; if (inTurn === 3) { best = Math.max(best, turnPts); turnPts = 0; inTurn = 0; P.start = P.rem; }
  }
  return { darts: darts, win: res === 'win', best: best };
}
var he = 0, ee = 0, hb = 0, allWin = true;
for (var g = 0; g < 30; g++) { var h = game(true, 100 + g, 301), e = game(false, 900 + g, 301); he += h.darts; ee += e.darts; hb = Math.max(hb, h.best); if (!h.win || !e.win) allWin = false; }
he /= 30; ee /= 30;
ok(allWin, 'every seeded game finishes');
ok(he < ee - 3, 'HARD Rumble checks out faster than EASY (' + he.toFixed(1) + ' vs ' + ee.toFixed(1) + ' darts)');
ok(he > 14 && he < 28, 'HARD Rumble is strong but beatable on 301 (' + he.toFixed(1) + ' darts)');
ok(ee < 60, 'EASY Rumble still finishes (' + ee.toFixed(1) + ' darts)');
ok(game(true, 7, 501).win, '501 finishes too');
// the aim sway stays small
var maxD = 0; for (var t = 0; t < 60; t += 0.01) { var d = D.drift(t); maxD = Math.max(maxD, Math.abs(d.x), Math.abs(d.y)); }
ok(maxD <= D.DRIFT + 0.01 && maxD > D.DRIFT * 0.6, 'aim sway within ' + D.DRIFT + ' px');
// records
var st = {};
D.record(st, { done: true, win: false, hard: false, start: 301, darts: 30, bestTurn: 45 });
D.record(st, { done: true, win: true, hard: true, start: 301, darts: 21, bestTurn: 100 });
D.record(st, { done: true, win: true, hard: false, start: 501, darts: 15, bestTurn: 60 });
ok(st.darts.games === 3 && st.darts.wins === 2 && st.darts.hardWins === 1 && st.darts.bestTurn === 100 && st.darts.fewest === 21, 'records');
if (fails) { console.log(fails + ' darts test(s) failed'); process.exit(1); }
console.log('darts tests passed (HARD ' + he.toFixed(1) + ' / EASY ' + ee.toFixed(1) + ' darts for 301, best HARD turn ' + hb + ', perfect worst ' + worst + ')');
