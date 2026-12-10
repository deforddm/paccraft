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
// v5.94 AROUND THE CLOCK
var S1 = function (n, m) { return { n: n, mult: m || 1, pts: n * (m || 1) }; };
ok(D.atcHit(1, S1(1)) === 2 && D.atcHit(1, S1(1, 3)) === 2 && D.atcHit(1, S1(1, 2)) === 2, 'any ring of the target counts');
ok(D.atcHit(1, S1(20, 3)) === 1 && D.atcHit(5, S1(0)) === 5, 'other numbers and misses do not');
ok(D.atcHit(20, S1(20)) === 21 && D.atcHit(21, S1(20)) === 21 && D.atcHit(21, { n: 25 }) === 22 && D.atcHit(21, { n: 50 }) === 22 && D.atcHit(22, { n: 50 }) === 22, 'the bull finishes');
ok(D.atcName(7) === '7' && D.atcName(21) === 'BULL' && D.atcName(22) === 'DONE', 'target names');
// a perfect run is 21 darts; a seeded wobbly run always finishes inside the dart limit
var pt = 1, pd = 0; while (pt < 22) { var q = pt <= 20 ? D.targetPoint(pt, 'S', R) : { x: 0, y: 0 }; pt = D.atcHit(pt, D.score(q.x, q.y, R)); pd++; }
ok(pd === 21, 'perfect run is 21 darts');
var rr = seeded(42), runs = [];
for (var g2 = 0; g2 < 20; g2++) { var t2 = 1, n2 = 0; while (t2 < 22 && n2 < 400) { var q2 = t2 <= 20 ? D.targetPoint(t2, 'S', R) : { x: 0, y: 0 }, dr = D.drift(rr() * 100); t2 = D.atcHit(t2, D.score(q2.x + dr.x + D.gauss(rr) * 5, q2.y + dr.y + D.gauss(rr) * 5, R)); n2++; } runs.push(n2); }
var avgRun = runs.reduce(function (a, b) { return a + b; }, 0) / runs.length;
ok(avgRun > 21 && avgRun < D.ATC_MAX, 'a steady player gets round in ' + avgRun.toFixed(1) + ' darts on average');
var sa = {};
ok(D.recordAtc(sa, 40, true) === true && sa.darts.atc === 40 && D.recordAtc(sa, 45, true) === false && sa.darts.atc === 40 && D.recordAtc(sa, 33, true) === true && sa.darts.atc === 33, 'best around-the-clock keeps the fewest darts');
ok(D.recordAtc(sa, 99, false) === false && sa.darts.atc === 33 && sa.darts.atcRuns === 4 && sa.darts.games === 0, 'an unfinished run counts as a run, not a game');
ok(D.atcPoints(21, 30, true) === 21 * 50 + 300 && D.atcPoints(10, 99, false) === 500 && D.atcPoints(21, 80, true) === 1050, 'around-the-clock points');
// v6.4 CRICKET
var SC = function (n, m) { return { n: n, mult: m || 1, pts: n * (m || 1) }; };
ok(D.crMarks(SC(20, 3)).t === 20 && D.crMarks(SC(20, 3)).m === 3 && D.crMarks(SC(15, 2)).m === 2 && D.crMarks({ n: 50 }).t === 25 && D.crMarks({ n: 50 }).m === 2 && D.crMarks({ n: 25 }).m === 1, 'marks: trebles 3, doubles 2, bullseye 2 bull marks');
ok(D.crMarks(SC(14, 3)) === null && D.crMarks({ n: 0 }) === null && D.crMarks(null) === null, 'numbers under 15 and misses give no marks');
var C = [D.crPlayer(), D.crPlayer()];
ok(D.CRICKET.length === 7 && D.CRICKET.every(function (t) { return C[0].marks[t] === 0; }), 'seven targets start open');
var r1 = D.crApply(C, 0, SC(20, 2)); ok(r1.used === 2 && r1.pts === 0 && !r1.closed && C[0].marks[20] === 2, 'two marks, no points yet');
var r2 = D.crApply(C, 0, SC(20, 3)); ok(r2.closed && r2.used === 1 && r2.pts === 40 && C[0].pts === 40 && C[0].marks[20] === 3, 'closing with extra marks scores the extras');
D.crApply(C, 1, SC(20, 3));
var r3 = D.crApply(C, 0, SC(20, 3)); ok(r3.pts === 0 && C[0].pts === 40, 'no points on a number the other player has closed');
ok(C[0].darts === 3 && C[1].darts === 1, 'darts are counted');
ok(D.crSym(0) === '' && D.crSym(1) === '/' && D.crSym(2) === 'X' && D.crSym(5) === 'O', 'mark symbols');
// winning needs every target closed and at least as many points
var W2 = [D.crPlayer(), D.crPlayer()]; D.CRICKET.forEach(function (t) { W2[0].marks[t] = 3; });
W2[1].pts = 10; ok(D.crWinner(W2) === -1, 'all closed but behind is not a win yet');
W2[0].pts = 10; ok(D.crWinner(W2) === 0, 'all closed and level wins');
W2[0].pts = 0; W2[1].pts = 0; W2[0].marks[25] = 2; ok(D.crWinner(W2) === -1, 'one bull mark short is not a win');
// out of turns: points, then marks, else a tie
var L = [D.crPlayer(), D.crPlayer()]; ok(D.crLimitWinner(L) === 2, 'empty boards tie');
L[1].marks[18] = 2; ok(D.crLimitWinner(L) === 1, 'more marks wins when points are level');
L[0].pts = 15; ok(D.crLimitWinner(L) === 0, 'more points wins first');
// Rumble's aim: highest open target; scores when behind on a number only he has closed
var A = [D.crPlayer(), D.crPlayer()];
ok(D.crAim(A, 1).n === 20 && D.crAim(A, 1).ring === 'T', 'starts on treble 20');
A[1].marks[20] = 3; ok(D.crAim(A, 1).n === 19, 'moves on to 19 once 20 is closed');
A[0].pts = 30; ok(D.crAim(A, 1).n === 20, 'behind on points: scores on his closed 20');
A[0].marks[20] = 3; ok(D.crAim(A, 1).n === 19, 'not on a number both have closed');
D.CRICKET.forEach(function (t) { A[1].marks[t] = 3; A[0].marks[t] = t === 25 ? 0 : 3; }); ok(D.crAim(A, 1).ring === 'BULL', 'all closed and behind: scores on the open bull');
// seeded games: every game ends, HARD beats EASY, and a steady player with the sway can beat HARD but not always
function crGame(h0, h1, seed, human) {
  var rnd = seeded(seed), P2 = [D.crPlayer(), D.crPlayer()], w = -1, turns = 0;
  while (w < 0 && turns < D.CR_TURNS * 2) {
    var who = turns % 2;
    for (var i = 0; i < 3 && w < 0; i++) {
      var t;
      if (human && who === 0) { var a = D.crAim(P2, 0), q = D.targetPoint(a.n, a.ring, R), dr = D.drift(rnd() * 100); t = { x: q.x + dr.x + D.gauss(rnd) * 5, y: q.y + dr.y + D.gauss(rnd) * 5 }; }
      else t = D.crThrow(P2, who, who ? h1 : h0, rnd, R);
      D.crApply(P2, who, D.score(t.x, t.y, R)); w = D.crWinner(P2);
    }
    turns++;
  }
  return { w: w < 0 ? D.crLimitWinner(P2) : w, limit: w < 0, darts: P2[0].darts };
}
var hvE = 0, hardClosed = 0, hd = 0, youH = 0, youE = 0;
for (var cg = 0; cg < 100; cg++) {
  var a1 = crGame(true, false, 300 + cg); if (a1.w === 0) hvE++; if (!a1.limit) { hardClosed++; hd += a1.darts; }
  if (crGame(null, true, 500 + cg, true).w === 0) youH++;
  if (crGame(null, false, 700 + cg, true).w === 0) youE++;
}
ok(hvE >= 90, 'HARD Rumble beats EASY Rumble (' + hvE + '/100)');
ok(hardClosed >= 95 && hd / hardClosed < 45, 'HARD closes out in ' + (hd / hardClosed).toFixed(1) + ' darts');
ok(youH >= 25 && youH <= 70, 'a steady player beats HARD Rumble some of the time (' + youH + '/100)');
ok(youE >= 90, 'a steady player nearly always beats EASY (' + youE + '/100)');
// records
var cs = {};
var c1 = D.recordCricket(cs, { win: false, hard: true, darts: 60, pts: 40 });
var c2 = D.recordCricket(cs, { win: true, hard: true, darts: 33, pts: 80 });
var c3 = D.recordCricket(cs, { win: true, hard: false, darts: 40, pts: 20 });
ok(cs.darts.cricket.games === 3 && cs.darts.cricket.wins === 2 && cs.darts.cricket.hardWins === 1 && cs.darts.cricket.fewest === 33 && cs.darts.cricket.best === 80, 'cricket records');
ok(!c1.newFewest && c2.newFewest && !c3.newFewest && cs.darts.games === 0, 'fewest darts only on a better win; 301 games untouched');
if (fails) { console.log(fails + ' darts test(s) failed'); process.exit(1); }
console.log('darts tests passed (cricket: you beat HARD ' + youH + '/100, around the clock ' + avgRun.toFixed(1) + ' darts, HARD ' + he.toFixed(1) + ' / EASY ' + ee.toFixed(1) + ' darts for 301, best HARD turn ' + hb + ', perfect worst ' + worst + ')');
