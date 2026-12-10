// v5.74 Creeper Defense: the path, building rules and waves; a simple build holds the early waves, nothing built loses.
global.window = {};
require('../src/games/pack-v574.js');
var D = window.PCDefense, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
function play(st, waves, between) {
  for (var w = 1; w <= waves; w++) { D.startWave(st); var t = 0; while (st.active && st.lives > 0 && t < 600) { D.step(st, 0.05); t += 0.05; } if (st.lives <= 0) return w; if (between) between(st); }
  return 0;
}
ok(D.LEN === 40, 'path is 40 cells long (' + D.LEN + ')');
var p0 = D.posAt(0), pE = D.posAt(D.LEN); ok(p0[0] === -1 && p0[1] === 1 && pE[0] === -1 && pE[1] === 9, 'path runs from the left edge back to the base');
ok(!D.buildable(3, 1) && !D.buildable(8, 3) && D.buildable(3, 2) && !D.buildable(-1, 0) && !D.buildable(10, 0), 'no building on the path or off the grid');
var s = D.makeState();
ok(D.place(s, 3, 2, 'arrow') && s.gold === 70 && !D.place(s, 3, 2, 'frost') && !D.place(s, 3, 1, 'frost') && !D.place(s, 4, 2, 'tnt') && D.place(s, 4, 2, 'frost') && s.gold === 10, 'placing costs gold, needs room and money');
var s2 = D.makeState(); s2.gold = 1000; D.place(s2, 3, 2, 'arrow');
ok(D.upgrade(s2, 3, 2) && D.upgrade(s2, 3, 2) && !D.upgrade(s2, 3, 2) && D.towerAt(s2, 3, 2).lv === 3, 'upgrades stop at level 3');
ok(D.waveList(1).length === 8 && D.waveList(3).indexOf('rumble') >= 0 && D.waveList(5).slice(-1)[0] === 'boss' && D.waveList(4).indexOf('boss') < 0, 'wave make-up');
ok(D.hpFor('mudge', 2) > D.hpFor('mudge', 1) && D.hpFor('boss', 5) > D.hpFor('mudge', 5) * 10, 'waves get tougher');
ok(play(D.makeState(), 5) === 2, 'with nothing built the Mudges get through by wave 2');
var simple = D.makeState(); D.place(simple, 2, 2, 'arrow'); D.place(simple, 5, 2, 'arrow');
var lostAt = play(simple, 3); ok(lostAt === 0 && simple.lives === 10 && simple.kills > 20, 'two arrow turrets hold waves 1-3 without a leak (lost at ' + lostAt + ', lives ' + simple.lives + ')');
ok(simple.gold > 250 && !simple.active, 'kills and wave bonuses pay gold');
// a player who keeps building lasts much longer, but the waves win in the end (no endless stalemate)
var spots = []; for (var y = 0; y < D.ROWS; y++) for (var x = 0; x < D.COLS; x++) if (D.buildable(x, y)) spots.push([x, y]);
var near = function (p) { var n = 0; for (var d = 0; d < D.LEN; d += 0.25) { var q = D.posAt(d); if (Math.hypot(q[0] - p[0], q[1] - p[1]) <= 2.2) n++; } return n; };
spots.sort(function (a, b) { return near(b) - near(a); });
var order = ['arrow', 'arrow', 'frost', 'tnt'], k = 0;
var keepBuilding = function (st) { spots.forEach(function (sp) { var ty = order[k % 4]; if (!D.towerAt(st, sp[0], sp[1]) && st.gold >= D.TYPES[ty].cost) { D.place(st, sp[0], sp[1], ty); k++; } }); st.towers.forEach(function (t) { while (D.upgrade(st, t.x, t.y)); }); };
var g = D.makeState(); keepBuilding(g); var end = play(g, 60, keepBuilding);
ok(end >= 15 && end <= 50, 'a busy builder lasts past wave 15 but not forever (lost at wave ' + end + ')');
// v5.75 second map, selling, best wave
var M2 = D.MAPS[1], q0 = M2.posAt(0), qE = M2.posAt(M2.len);
ok(D.MAPS.length === 2 && M2.len === 30 && q0[0] === -1 && qE[1] === 11, 'map 2 path runs from the left edge to the bottom (' + M2.len + ')');
ok(!M2.buildable(3, 5) && M2.buildable(2, 5) && M2.buildable(3, 1), 'map 2 build rules');
var t2 = D.makeState(1); ok(t2.map === 1 && !D.place(t2, 3, 5, 'arrow') && D.place(t2, 4, 5, 'arrow') && D.place(t2, 7, 7, 'arrow'), 'map 2 placing');
var lost2 = play(t2, 3); ok(lost2 === 0 && t2.lives === 10, 'two arrows hold map 2 waves 1-3 without a leak (lost at ' + lost2 + ', lives ' + t2.lives + ')');
ok(play(D.makeState(1), 4) === 2, 'map 2 with nothing built is lost at wave 2');
var sl = D.makeState(); sl.gold = 500; D.place(sl, 3, 2, 'tnt'); D.upgrade(sl, 3, 2);
ok(D.sellValue(D.towerAt(sl, 3, 2)) === 72 && D.sell(sl, 3, 2) === 72 && !D.towerAt(sl, 3, 2) && sl.gold === 500 - 80 - 64 + 72 && D.sell(sl, 3, 2) === 0, 'selling gives back half of what was spent');
ok(D.place(sl, 3, 2, 'arrow'), 'the square can be built on again after selling');
var bs = {}; ok(D.recordBest(bs, 0, 7) && !D.recordBest(bs, 0, 5) && D.recordBest(bs, 1, 9) && bs.defBest[0] === 7 && D.bestWave(bs) === 9 && D.bestWave({}) === 0, 'best wave per map');
console.log(fails ? fails + ' defense test(s) failed' : 'creeper defense tests passed (builder reached wave ' + end + ')');
process.exit(fails ? 1 : 0);
