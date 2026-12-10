// v5.78 Block Golf: every hole can be made in par (stored lines found by qa/golf/search.js are replayed with the
// game's own physics), plus walls, water, sand, the cup, the drag-to-aim maths, hole points and saved rounds.
global.window = {};
require('../src/games/pack-v578.js');
var G = window.PCGolf, fails = 0;
function ok(c, m) { if (!c) { fails++; var pr = {}; G.recordRound(pr, [2, 3, 3, 3, 3, 3, 3, 3, 4]); G.recordRound(pr, [3, 3, 3, 3, 3, 3, 3, 3, 4]); G.recordRound(pr, [2, 2, 2], 'golf');
ok(pr.golf.parRounds === 1, 'rounds at or under par are counted (' + pr.golf.parRounds + ')');
var prb = {}; G.recordRound(prb, [3, 3, 2, 3, 2, 3, 4, 3, 3], 'golfB'); ok(prb.golfB.parRounds === 1, 'back nine at par counts');
console.log('FAIL ' + m); } }
var LINES = [
  [[4.7124,0.7]],
  [[5.6549,1],[1.6057,0.9]],
  [[5.7247,1],[2.1642,0.8]],
  [[5.62,1],[0.0349,1]],
  [[5.7247,1],[4.2586,0.5]],
  [[3.4907,1],[5.8294,0.75]],
  [[5.2709,1],[0.7679,0.8]],
  [[5.7945,1],[1.5708,0.9]],
  [[5.8643,1],[3.3161,1],[0.6283,0.9]]
];
ok(G.HOLES.length === 9 && LINES.length === 9, 'nine holes');
G.HOLES.forEach(function (h, i) {
  var r = G.playLine(h, LINES[i]);
  ok(r.sunk && r.strokes <= h.par, 'hole ' + (i + 1) + ' makeable in par ' + h.par + ' (' + JSON.stringify(r) + ')');
  ok(h.par >= 2 && h.par <= 5, 'hole ' + (i + 1) + ' par is sensible');
  ok(!G.blocks(h).some(function (b) { return G.inRect(h.tee[0], h.tee[1], b) || G.inRect(h.cup[0], h.cup[1], b); }), 'hole ' + (i + 1) + ' tee and cup are clear of walls');
  ok(!h.water.some(function (b) { return G.inRect(h.tee[0], h.tee[1], b) || G.inRect(h.cup[0], h.cup[1], b); }) && !h.sand.some(function (b) { return G.inRect(h.tee[0], h.tee[1], b); }), 'hole ' + (i + 1) + ' tee is on grass and the cup is dry');
  ok(/^[A-Z ]+$/.test(h.name) && h.name.length <= 20, 'hole ' + (i + 1) + ' name fits the font');
});
ok(G.PAR === 27, 'course par 27 (' + G.PAR + ')');
// v5.79 back nine: lines found by qa/golf/search2.js, [angle, power, time hit]
var BACK_LINES = [
  [[3.7699,1,0],[1.5184,0.925,0]],
  [[5.6025,1,0],[0,1,0]],
  [[4.7124,0.7,0]],
  [[3.5081,1,0],[4.7124,0.475,0]],
  [[4.0317,1,0]],
  [[5.1836,1,0],[0.5236,0.325,0]],
  [[5.969,1,0],[3.5081,1,1.6],[0,0.4,0]],
  [[5.5501,0.775,0],[4.3459,0.85,0]],
  [[5.9167,0.925,0],[3.7176,0.7,1.6]]
];
ok(G.BACK.length === 9 && G.BACK_PAR === 26, 'back nine has 9 holes, par 26 (' + G.BACK_PAR + ')');
G.BACK.forEach(function (h, i) {
  var r = G.playLine(h, BACK_LINES[i]);
  ok(r.sunk && r.strokes <= h.par, 'back hole ' + (i + 10) + ' makeable in par ' + h.par + ' (' + JSON.stringify(r) + ')');
  ok(/^[A-Z ]+$/.test(h.name) && h.name.length <= 20, 'back hole ' + (i + 10) + ' name fits the font');
  var hazards = G.blocks(h).concat(h.water);
  ok(!hazards.some(function (b) { return G.inRect(h.tee[0], h.tee[1], b) || G.inRect(h.cup[0], h.cup[1], b); }), 'back hole ' + (i + 10) + ' tee and cup are clear');
  ok(!h.bumpers.some(function (u) { return Math.hypot(u[0] - h.tee[0], u[1] - h.tee[1]) < u[2] + 8 || Math.hypot(u[0] - h.cup[0], u[1] - h.cup[1]) < u[2] + 8; }), 'back hole ' + (i + 10) + ' bumpers clear of tee and cup');
  h.movers.forEach(function (m) { for (var t = 0; t < m.p; t += 0.05) { var mr = G.moverRect(m, t); ok(!G.inRect(h.tee[0], h.tee[1], mr) && !G.inRect(h.cup[0], h.cup[1], mr) && mr[0] >= G.X0 - 1 && mr[0] + mr[2] <= G.X1 + 1, 'back hole ' + (i + 10) + ' mover stays on the green and off tee and cup'); if (fails) break; } });
});
// a mover blocks or lets through depending on when you hit
var WM = G.BACK[2], open1 = G.simShot(WM, WM.tee, -Math.PI / 2, 0.7, 0), shut = G.simShot(WM, WM.tee, -Math.PI / 2, 0.7, 0.5);
ok(open1.sunk && !shut.sunk && shut.y > 230, 'the gate decides by timing');
var BA = G.BACK[1], bump = G.simShot(BA, [160, 260], -Math.PI / 2, 0.3, 0);
ok(bump.y > 200, 'a bumper kicks the ball back (' + bump.y.toFixed(1) + ')');
var st2 = {}; G.recordRound(st2, [3, 2, 2, 3, 2, 3, 4, 3, 3], 'golfB'); ok(st2.golfB.best === 25 && !st2.golf, 'back nine saves to golfB');
// physics
var H1 = G.HOLES[0];
var soft = G.simShot(H1, H1.tee, -Math.PI / 2, 0.2);
ok(!soft.sunk && soft.y < H1.tee[1] && soft.y > H1.cup[1], 'a soft putt rolls up and stops short');
var hard = G.simShot(H1, H1.tee, 0, 1);
ok(hard.x >= G.X0 + G.BALL_R - 0.5 && hard.x <= G.X1 - G.BALL_R + 0.5 && hard.y >= G.Y0 && hard.y <= G.Y1, 'a full shot into the side wall stays on the green');
var fast = G.makeBall(H1, [H1.cup[0], H1.cup[1] + 30]); G.shoot(fast, -Math.PI / 2, 1);
for (var k = 0; k < 2000 && fast.moving; k++) G.step(H1, fast, 1 / 120);
ok(!fast.sunk, 'a ball going too fast rolls over the cup');
var slow = G.simShot(H1, [H1.cup[0], H1.cup[1] + 40], -Math.PI / 2, 0.3);
ok(slow.sunk, 'a gentle putt drops in');
var pond = G.HOLES[3], wet = G.simShot(pond, pond.tee, -Math.PI / 2, 0.8);
ok(wet.wet, 'straight at the pond goes in the water');
var line = G.playLine(pond, [[-Math.PI / 2, 0.8], [-Math.PI / 2, 0.8]]);
ok(!line.sunk && line.strokes === 4 && line.pos[0] === pond.tee[0] && line.pos[1] === pond.tee[1], 'water costs a stroke and puts the ball back');
var trap = { tee: [0, 0], cup: [40, 40], walls: [], water: [], sand: [[100, 140, 120, 150]] }, grass = G.simShot(H1, [160, 300], -Math.PI / 2, 0.55), sand = G.simShot(trap, [160, 300], -Math.PI / 2, 0.55);
ok(sand.y > grass.y + 10, 'sand slows the ball (' + sand.y.toFixed(1) + ' vs ' + grass.y.toFixed(1) + ')');
var wall = G.HOLES[1], hit = G.simShot(wall, wall.tee, -Math.PI / 2, 1);
ok(hit.y > 238, 'the wall block stops a straight shot (' + hit.y.toFixed(1) + ')');
// aiming
var s1 = G.aimFrom(0, 65);
ok(s1 && Math.abs(s1.angle + Math.PI / 2) < 1e-9 && Math.abs(s1.power - 0.5) < 1e-9, 'pulling down aims up at half power');
ok(G.aimFrom(3, 4) === null && G.aimFrom(-500, 0).power === 1 && Math.abs(G.aimFrom(-50, 0).angle) < 1e-9, 'tiny pulls ignored, power capped, pull left aims right');
// points and names
ok(G.holePoints(1, 2) === 700 && G.holePoints(2, 3) === 450 && G.holePoints(3, 3) === 250 && G.holePoints(4, 3) === 120 && G.holePoints(8, 3) === 20 && G.holePoints(2, 4) === 700, 'hole points');
ok(G.holeName(1, 2) === 'HOLE IN ONE!' && G.holeName(2, 3) === 'BIRDIE!' && G.holeName(3, 3) === 'PAR' && G.holeName(6, 3) === '+3', 'hole names');
// saved rounds
var st = {}, g = G.recordRound(st, [2, 3, 3, 3, 1, 3, 3, 3, 4]);
ok(g.rounds === 1 && g.best === 25 && g.aces === 1 && g.holes[4] === 1, 'first round saved');
G.recordRound(st, [3, 3, 3, 3, 2, 3, 3, 3, 4]); ok(st.golf.best === 25 && st.golf.rounds === 2 && st.golf.holes[4] === 1, 'a worse round keeps the best');
G.recordRound(st, [2, 2, 3]); ok(st.golf.rounds === 2 && st.golf.holes[1] === 2, 'an unfinished round counts holes, not rounds');
console.log(fails ? fails + ' golf failures' : 'golf ok'); process.exit(fails ? 1 : 0);
