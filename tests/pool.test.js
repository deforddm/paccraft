// v5.81 Block Pool: physics (collisions, cushions, pockets), the 8-ball rules, ball in hand, the aim line and Rumble.
global.window = {};
require('../src/games/pack-v581.js');
var P = window.PCPool, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
function seeded(s) { return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
function table(list) { return list.map(function (b) { return { id: b[0], x: b[1], y: b[2], vx: 0, vy: 0, on: true }; }); }
var on = function (B, id) { return B.filter(function (b) { return b.id === id; })[0].on; };
// rack
var rk = P.rack();
ok(rk.length === 16 && new Set(rk.map(function (b) { return b.id; })).size === 16, 'rack has the cue ball and 15 balls');
ok(rk.filter(function (b) { return b.id === 8; })[0].y < P.HEAD[1] && rk.every(function (b, i) { return rk.every(function (q, j) { return i === j || Math.hypot(b.x - q.x, b.y - q.y) >= 2 * P.R; }); }), 'no balls overlap in the rack');
// break
var B = P.rack(), ev = P.simulate(B, -Math.PI / 2, 1, true);
ok(ev.first !== null && B.filter(function (b) { return b.on && b.id !== 0 && (Math.abs(b.x - rk.filter(function (q) { return q.id === b.id; })[0].x) > 3); }).length + ev.potted.length >= 8, 'the break spreads the rack');
ok(B.every(function (b) { return !b.on || (b.x >= P.X0 + P.R - 0.01 && b.x <= P.X1 - P.R + 0.01 && b.y >= P.Y0 + P.R - 0.01 && b.y <= P.Y1 - P.R + 0.01); }), 'every ball stays on the table');
// a straight pot into the top-left corner
var T1 = table([[0, 120, 160], [3, 80, 120]]), e1 = P.simulate(T1, Math.atan2(-40, -40), 0.6);
ok(e1.first === 3 && e1.potted.indexOf(3) >= 0 && !e1.scratch && on(T1, 0), 'a straight shot pots the ball and the cue ball stays');
// momentum: a full hit stops the cue ball and sends the object ball on
var T2 = table([[0, 160, 330], [5, 160, 250]]), e2 = P.shoot(T2, -Math.PI / 2, 0.5);
for (var k = 0; k < 120 && !(T2[1].vy < 0); k++) P.step(T2, e2, P.STEP);
ok(Math.abs(T2[0].vy) < 30 && T2[1].vy < -200, 'a full hit passes the speed on (' + T2[0].vy.toFixed(0) + ', ' + T2[1].vy.toFixed(0) + ')');
// scratch
var T3 = table([[0, 80, 120], [4, 200, 300]]), e3 = P.simulate(T3, Math.atan2(-40, -40), 0.4);
ok(e3.scratch && !on(T3, 0), 'the cue ball into a pocket is a scratch');
P.respot(T3); ok(on(T3, 0) && P.cue(T3).x === P.HEAD[0], 'a scratched cue ball comes back at the head spot');
// rules
var G = P.newGame(), r;
var full = P.rack();
r = P.judge(G, { first: 1, potted: [11], scratch: false }, full.map(function (b) { if (b.id === 11) b.on = false; return b; }));
ok(r.cont && r.game.groups[0] === 'stripe' && r.game.groups[1] === 'solid' && r.game.turn === 0, 'the first ball potted picks the group and you go again');
r = P.judge(G, { first: 2, potted: [], scratch: false }, P.rack());
ok(!r.cont && !r.foul && r.game.turn === 1 && !r.game.groups[0], 'nothing potted passes the turn');
r = P.judge(G, { first: 2, potted: [5], scratch: true }, P.rack());
ok(r.foul && r.game.inHand && r.game.turn === 1 && !r.game.groups[0], 'a scratch is a foul: ball in hand for the other player, no group');
r = P.judge(G, { first: null, potted: [], scratch: false }, P.rack());
ok(r.foul && r.game.inHand && r.game.turn === 1, 'hitting nothing is a foul');
var Gs = P.newGame(); Gs.breakShot = false; Gs.groups = ['solid', 'stripe'];
r = P.judge(Gs, { first: 10, potted: [3], scratch: false }, P.rack());
ok(r.foul && r.game.turn === 1, 'hitting the other group first is a foul');
r = P.judge(Gs, { first: 3, potted: [3, 12], scratch: false }, P.rack());
ok(r.cont && !r.foul && r.game.turn === 0, 'potting your own ball keeps your turn');
r = P.judge(Gs, { first: 3, potted: [12], scratch: false }, P.rack());
ok(!r.cont && r.game.turn === 1, 'potting only their ball passes the turn');
r = P.judge(Gs, { first: 3, potted: [8], scratch: false }, P.rack());
ok(r.game.over && r.game.winner === 1, 'the 8 early loses');
var cleared = table([[0, 160, 300], [8, 160, 200], [9, 100, 100]]), afterWin = cleared.map(function (b) { var q = Object.assign({}, b); if (q.id === 8) q.on = false; return q; });
r = P.judge(Gs, { first: 8, potted: [8], scratch: false }, afterWin);
ok(r.game.over && r.game.winner === 0, 'the 8 after clearing your group wins');
r = P.judge(Gs, { first: 8, potted: [8], scratch: true }, afterWin);
ok(r.game.over && r.game.winner === 1, 'the 8 with a scratch loses');
r = P.judge(Gs, { first: 9, potted: [], scratch: false }, cleared);
ok(r.foul, 'once your group is gone you must hit the 8 first');
ok(P.targets(Gs, cleared, 0).map(function (b) { return b.id; }).join() === '8' && P.targets(Gs, cleared, 1).map(function (b) { return b.id; }).join() === '9', 'targets: the 8 when your group is gone');
// ball in hand placement
ok(P.placeOk(P.rack(), 160, 340) && !P.placeOk(P.rack(), P.FOOT ? 0 : 160, 150) && !P.placeOk(P.rack(), 42, 84) && !P.placeOk(P.rack(), 10, 200), 'placing the cue ball: free spots only');
// aim line
var A = table([[0, 160, 330], [6, 160, 250]]), h = P.aimHit(A, -Math.PI / 2);
ok(h.id === 6 && Math.abs(h.y - (250 + 2 * P.R)) < 1e-6, 'the aim line stops where the cue ball touches');
ok(P.aimHit(A, 0).id === null && Math.abs(P.aimHit(A, 0).x - (P.X1 - P.R)) < 1e-6, 'with nothing in the way it runs to the cushion');
ok(P.aimFrom(0, 70).power === 0.5 && Math.abs(P.aimFrom(0, 70).angle + Math.PI / 2) < 1e-9 && P.aimFrom(2, 2) === null, 'pulling back aims the other way');
// Rumble finds an easy pot
var E = table([[0, 190, 232], [7, 100, 142], [12, 250, 360]]), Ge = P.newGame(); Ge.breakShot = false; Ge.groups = ['stripe', 'solid']; Ge.turn = 1;
var t0 = Date.now(), pl = P.plan(Ge, E), ms = Date.now() - t0, Ec = P.clone(E), ee = P.simulate(Ec, pl.a, pl.power);
ok(ee.potted.indexOf(7) >= 0 && !ee.scratch, 'Rumble pots the easy solid (' + JSON.stringify(ee.potted) + ')');
var Gr = P.newGame(); Gr.breakShot = false; Gr.groups = ['solid', 'stripe']; Gr.turn = 1;
var R0 = P.rack(); P.simulate(R0, -Math.PI / 2, 1, true); P.respot(R0);
var t1 = Date.now(); P.plan(Gr, R0); var ms2 = Date.now() - t1;
ok(ms2 < 1500, 'Rumble thinks fast enough on a full table (' + ms2 + ' ms)');
// a seeded game Rumble vs Rumble finishes
var rnd = seeded(7), GG = P.newGame(), BB = P.rack(), shots = 0;
while (!GG.over && shots < 120) {
  if (GG.inHand) P.respot(BB);
  var pp = P.plan(GG, BB, rnd), e = P.simulate(BB, pp.a + (rnd() - 0.5) * 0.06, pp.power, GG.breakShot), rr = P.judge(GG, e, BB);
  if (e.scratch) P.respot(BB); GG = rr.game; shots++;
}
ok(GG.over, 'a full Rumble-vs-Rumble game ends (' + shots + ' shots, winner ' + GG.winner + ')');
// records
var st = {}; P.recordGame(st, true, 7); P.recordGame(st, true, 5); P.recordGame(st, false, 2);
ok(st.pool.games === 3 && st.pool.wins === 2 && st.pool.best === 2 && st.pool.streak === 0 && st.pool.potted === 14 && st.pool.hardWins === 0, 'records: games, wins, best streak, balls potted');
P.recordGame(st, true, 7, true); P.recordGame(st, false, 3, true); ok(st.pool.hardWins === 1 && st.pool.games === 5, 'wins against HARD Rumble are counted');
var old = { pool: { games: 2, wins: 1, streak: 1, best: 1, potted: 9 } }; P.recordGame(old, true, 7, true); ok(old.pool.hardWins === 1 && old.pool.best === 2, 'an older record gains a hard-win count');
// v5.82 HARD Rumble: more candidates and a steadier hand pot more often than EASY
function potRate(wob, keep) { var cont = 0, tot = 0; for (var gI = 0; gI < 6; gI++) { var rr2 = seeded(gI + 11), Gx = P.newGame(), Bx = P.rack(), nx = 0;
  while (!Gx.over && nx < 120) { if (Gx.inHand) P.respot(Bx); var px = P.plan(Gx, Bx, rr2, keep), ex = P.simulate(Bx, px.a + (rr2() + rr2() - 1) * wob, px.power, Gx.breakShot), jx = P.judge(Gx, ex, Bx); if (ex.scratch) P.respot(Bx); if (nx > 0) { tot++; if (jx.cont) cont++; } Gx = jx.game; nx++; } }
  return cont / tot; }
var easyR = potRate(0.1, 16), hardR = potRate(0.035, 24);
ok(hardR > easyR + 0.05, 'HARD Rumble pots more than EASY (' + easyR.toFixed(2) + ' vs ' + hardR.toFixed(2) + ')');
// v5.84 trick shots: each one is possible (shots found by qa/pool/search.js), set up legally, and not done by a lazy tap
var TRICK_LINES = [[46, 0.9], [65, 0.8], [41, 0.9], [76.5, 0.8], [56.5, 0.8], [52.5, 0.95], [19, 0.8], [54.5, 0.85]];   // [degrees, power]
ok(P.TRICKS.length === 8 && TRICK_LINES.length === 8, 'eight trick shots');
P.TRICKS.forEach(function (t, i) {
  var B = P.trickBalls(i), ev = P.simulate(B, TRICK_LINES[i][0] * Math.PI / 180, TRICK_LINES[i][1]);   // angle in degrees
  ok(P.trickOk(t, ev), 'trick ' + (i + 1) + ' ' + t.name + ' can be done (' + JSON.stringify(ev.potted) + ')');
  var B0 = P.trickBalls(i);
  ok(B0.every(function (b, j) { return P.placeOk([], b.x, b.y) && B0.every(function (q, k) { return j === k || Math.hypot(b.x - q.x, b.y - q.y) >= 2 * P.R; }); }), 'trick ' + (i + 1) + ' balls are on the table and apart');
  ok(B0.some(function (b) { return b.id === 0; }) && t.pot.every(function (id) { return B0.some(function (b) { return b.id === id; }); }), 'trick ' + (i + 1) + ' has a cue ball and its target');
  ok(/^[A-Z0-9 -]+$/.test(t.name + t.tip) && t.tip.length <= 44, 'trick ' + (i + 1) + ' text fits the font');
  var lazy = 0; for (var a = 0; a < 360; a += 30) { var L = P.trickBalls(i); if (P.trickOk(t, P.simulate(L, a * Math.PI / 180, 0.5))) lazy++; }
  ok(lazy <= 1, 'trick ' + (i + 1) + ' is not done by a random shot (' + lazy + '/12)');
});
ok(!P.trickOk(P.TRICKS[4], { scratch: false, first: 8, potted: [4] }) && !P.trickOk(P.TRICKS[3], { scratch: false, first: 6, potted: [6] }) && !P.trickOk(P.TRICKS[0], { scratch: true, first: 3, potted: [3] }), 'trick rules: no touching the 8, combo must hit the 1 first, no scratch');
ok(P.trickStars(1) === 3 && P.trickStars(2) === 2 && P.trickStars(3) === 1, 'stars by try');
var ts = {}; P.recordTrick(ts, 2, 2); P.recordTrick(ts, 2, 1); P.recordTrick(ts, 0, 3); ok(ts.poolTricks.stars[2] === 2 && ts.poolTricks.stars[0] === 3, 'trick stars keep the best');
console.log(fails ? fails + ' pool failures' : 'pool tests passed (Rumble plan ' + ms + '/' + ms2 + ' ms, self-play ' + shots + ' shots, pot rate easy ' + easyR.toFixed(2) + ' hard ' + hardR.toFixed(2) + ')'); process.exit(fails ? 1 : 0);
