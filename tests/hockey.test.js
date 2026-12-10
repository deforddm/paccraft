// v5.86 Air Hockey: walls, goals, mallet halves, hits, and Rumble.
global.window = {};
require('../src/games/pack-v586.js');
var K = window.PCHockey, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
function seeded(s) { return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
function park(S) { S.m[0].tx = S.m[0].x = K.X0 + K.MR; S.m[0].ty = S.m[0].y = K.Y1 - K.MR; S.m[1].tx = S.m[1].x = K.X0 + K.MR; S.m[1].ty = S.m[1].y = K.Y0 + K.MR; }
function run(S, secs, each) { for (var t = 0; t < secs && S.goal === null; t += K.STEP) { if (each) each(S); K.step(S, K.STEP); } return S.goal; }
// the puck never leaves the rink unless it goes in a goal
var rnd = seeded(3), outside = 0, goals = 0;
for (var i = 0; i < 300; i++) {
  var S = K.makeState(); park(S); S.puck.x = 40 + rnd() * 240; S.puck.y = 80 + rnd() * 260; var a = rnd() * Math.PI * 2, v = 200 + rnd() * 500; S.puck.vx = Math.cos(a) * v; S.puck.vy = Math.sin(a) * v;
  for (var t = 0; t < 4 && S.goal === null; t += K.STEP) { K.step(S, K.STEP); var p = S.puck; if (S.goal === null && (p.x < K.X0 + K.PR - 0.01 || p.x > K.X1 - K.PR + 0.01 || p.y < K.Y0 - K.PR - 0.01 || p.y > K.Y1 + K.PR + 0.01)) outside++; }
  if (S.goal !== null) goals++;
}
ok(outside === 0, 'the puck stays in the rink (' + outside + ' escapes)');
ok(goals > 10 && goals < 290, 'some random shots go in (' + goals + '/300)');
// straight shots score at the right end
var A = K.makeState(); park(A); A.puck.x = 160; A.puck.y = 200; A.puck.vy = -500; ok(run(A, 3) === 0, 'a shot into the top goal scores for gold');
var B = K.makeState(); park(B); B.puck.x = 160; B.puck.y = 200; B.puck.vy = 500; ok(run(B, 3) === 1, 'a shot into the bottom goal scores for blue');
var Cw = K.makeState(); park(Cw); Cw.puck.x = 60; Cw.puck.y = 200; Cw.puck.vy = -500; run(Cw, 0.6); ok(Cw.goal === null && Cw.puck.vy > 0, 'a shot beside the goal bounces off the end wall');
// mallets stay on their own half
var D = K.makeState(); D.m[0].tx = 160; D.m[0].ty = 40; D.m[1].tx = 160; D.m[1].ty = 400; D.m[0].x = 160; D.m[1].x = 160; run(D, 1);
ok(D.m[0].y >= K.MID + K.MR - 0.01 && D.m[1].y <= K.MID - K.MR + 0.01, 'mallets cannot cross the middle');
ok(K.clampMallet(0, -50, 999)[0] === K.X0 + K.MR && K.clampMallet(0, -50, 999)[1] === K.Y1 - K.MR, 'mallets stay inside the rink');
// a moving mallet sends a still puck flying
var E = K.makeState(); E.puck.x = 160; E.puck.y = 300; E.m[0].x = 160; E.m[0].y = 380; E.m[0].tx = 160; E.m[0].ty = 260; E.m[1].x = 20 + K.MR; E.m[1].tx = 20 + K.MR;
for (var k = 0; k < 40; k++) K.step(E, K.STEP);
ok(E.puck.vy < -500 && E.hits >= 1, 'a swing hits the puck hard (' + E.puck.vy.toFixed(0) + ')');
// prediction with a wall bounce
var pp = { x: 280, y: 300, vx: 200, vy: -200 }, px = K.predictX(pp, 100);
ok(Math.abs(px - (2 * (K.X1 - K.PR) - 480)) < 1e-6 && K.predictX({ x: 100, y: 300, vx: 0, vy: 100 }, 100) === null, 'puck prediction bounces off the side wall');
// Rumble beats a player who never moves
var r2 = seeded(9), F = K.makeState(), sc = [0, 0], t0 = 0;
F.m[0].tx = F.m[0].x = 160; F.m[0].ty = F.m[0].y = K.Y1 - 60; K.serve(F, 1);
while (t0 < 120 && sc[1] < 3) { K.ai(F, true, r2); K.step(F, K.STEP); t0 += K.STEP; if (F.goal !== null) { sc[F.goal]++; K.serve(F, 1); } }   // the idle player never hits it back, so Rumble serves again
ok(sc[1] >= 3, 'HARD Rumble scores 3 on an idle player (' + sc.join('-') + ' in ' + t0.toFixed(0) + ' s)');
var r3 = seeded(4), G2 = K.makeState(), sc2 = [0, 0], t1 = 0; G2.m[0].tx = G2.m[0].x = 160; G2.m[0].ty = G2.m[0].y = K.Y1 - 60; K.serve(G2, 1);
while (t1 < 120 && sc2[1] < 3) { K.ai(G2, false, r3); K.step(G2, K.STEP); t1 += K.STEP; if (G2.goal !== null) { sc2[G2.goal]++; K.serve(G2, 1); } }
ok(sc2[1] >= 3, 'EASY Rumble also scores on an idle player (' + sc2.join('-') + ' in ' + t1.toFixed(0) + ' s)');
// a guarding Rumble blocks a slow straight shot, an idle one lets it in
var Hh = K.makeState(); Hh.m[0].x = 20 + K.MR; Hh.m[0].tx = Hh.m[0].x; Hh.puck.x = 160; Hh.puck.y = 260; Hh.puck.vy = -260;
var blocked = run(Hh, 3, function (S) { K.ai(S, true, function () { return 0.5; }); });
var Ii = K.makeState(); park(Ii); Ii.puck.x = 160; Ii.puck.y = 260; Ii.puck.vy = -260;
ok(blocked !== 0 && run(Ii, 3) === 0, 'Rumble guards his goal; an idle Rumble lets it in');
// Rumble digs a puck out from against his end wall
var Jj = K.makeState(); Jj.puck.x = 90; Jj.puck.y = K.Y0 + K.PR + 1; Jj.m[1].x = 200; Jj.m[1].y = 120; var freed = false;
for (var q = 0; q < 240 * 4 && !freed; q++) { K.ai(Jj, true, function () { return 0.5; }); K.step(Jj, K.STEP); if (Jj.puck.y > K.Y0 + 60 || Jj.goal !== null) freed = true; }
ok(freed, 'Rumble knocks a puck off his end wall');
// v5.87 records
var st = {}; K.record(st, { done: true, hard: false, my: 7, their: 4, run: 2 }); K.record(st, { done: true, hard: true, my: 5, their: 7, run: 3 }); K.record(st, { done: true, hard: true, my: 7, their: 1, run: 2 });
ok(st.hockey.games === 3 && st.hockey.wins === 2 && st.hockey.hardWins === 1 && st.hockey.bestMargin === 6 && st.hockey.bestRunHard === 3, 'records: games, wins, hard wins, best margin, best hard run');
K.record(st, { hard: true, run: 4 }); ok(st.hockey.games === 3 && st.hockey.bestRunHard === 4, 'a hat trick mid-game is saved without counting a game');
K.record(st, { done: true, hard: false, my: 7, their: 0, run: 7 }); ok(st.hockey.bestRunHard === 4, 'easy runs do not count for the hat trick');
// v5.89 FRENZY power-ups
var Fz = K.makeState(); park(Fz); var half = function () { return 0.5; };
for (var u = 0; u < 240 * 19; u++) { K.step(Fz, K.STEP); K.frenzyStep(Fz, half); }
ok(!Fz.pow.item, 'no power-up before 20 s');
for (u = 0; u < 240 * 2; u++) { K.step(Fz, K.STEP); K.frenzyStep(Fz, half); }
ok(Fz.pow.item && Fz.pow.item.y === K.MID && Fz.pow.item.x >= 60 && Fz.pow.item.x <= 260, 'a power-up appears on the centre line at 20 s');
var it = Fz.pow.item; Fz.lastHit = 0; Fz.puck.x = it.x; Fz.puck.y = it.y + 30; Fz.puck.vx = 0; Fz.puck.vy = -200;
for (u = 0; u < 240 && Fz.pow.item; u++) { K.step(Fz, K.STEP); K.frenzyStep(Fz, half); }
ok(!Fz.pow.item && Fz.pow.active.length === 1 && Fz.pow.active[0].owner === 0, 'the puck picks it up for the player who hit it last');
var kind = Fz.pow.active[0].kind;
ok(kind === 'GIANT' ? Fz.mr[0] === 24 && Fz.mr[1] === K.MR : Fz.mv[1] < Fz.mv[0], kind + ' takes effect');
for (u = 0; u < 240 * 9; u++) { Fz.goal = null; K.step(Fz, K.STEP); K.frenzyStep(Fz, half); }
ok(Fz.pow.active.length === 0 && Fz.mr[0] === K.MR && Fz.mv[0] === Fz.mv[1], 'it wears off after 8 s');
var pickT = Fz.pow.next - K.POW_EVERY; ok(pickT > 20 && pickT < 22, 'the next one is scheduled 20 s after the pickup (' + pickT.toFixed(2) + ')');
// a GIANT mallet reaches a puck a normal one misses
var G1 = K.makeState(); park(G1); G1.m[0].x = G1.m[0].tx = 160; G1.m[0].y = G1.m[0].ty = 330; G1.puck.x = 160; G1.puck.y = 330 - (K.PR + 20); K.step(G1, K.STEP);
var G2 = K.makeState(); park(G2); G2.mr = [24, K.MR]; G2.m[0].x = G2.m[0].tx = 160; G2.m[0].y = G2.m[0].ty = 330; G2.puck.x = 160; G2.puck.y = 330 - (K.PR + 20); K.step(G2, K.STEP);
ok(G1.puck.y === 330 - (K.PR + 20) && G2.puck.y < 330 - (K.PR + 20) - 3, 'a GIANT mallet covers more of the rink');
// FREEZE: a frozen mallet covers half the distance
var Z = K.makeState(); Z.mv = [1100, 550]; Z.m[0].tx = Z.m[0].x + 200; Z.m[1].tx = Z.m[1].x + 200; Z.m[0].x -= 100; Z.m[1].x -= 100; Z.m[0].tx = Z.m[0].x + 200; Z.m[1].tx = Z.m[1].x + 200;
var x0 = Z.m[0].x, x1 = Z.m[1].x; for (u = 0; u < 24; u++) K.step(Z, K.STEP);
ok(Math.abs((Z.m[1].x - x1) * 2 - (Z.m[0].x - x0)) < 1, 'a FROZEN mallet moves at half speed');
console.log(fails ? fails + ' hockey failures' : 'air hockey tests passed (hard ' + sc.join('-') + ' in ' + t0.toFixed(0) + ' s, easy ' + sc2.join('-') + ' in ' + t1.toFixed(0) + ' s)'); process.exit(fails ? 1 : 0);
