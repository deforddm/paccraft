// v5.61 Crate Push: every level can be solved, and its par is the true fewest moves (breadth-first search)
'use strict';
global.window = {};
const C = require('../src/games/pack-v561.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
let prev = 0, t0 = Date.now();
C.LEVELS.forEach((lv, i) => {
  const L = C.parse(lv.rows), goals = L.goal.filter(Boolean).length;
  ok(L.p >= 0 && L.crates.length > 0 && goals === L.crates.length, 'level ' + (i + 1) + ': one hero, crates = plates (' + L.crates.length + '/' + goals + ')');
  ok(!C.solved(L, { p: L.p, crates: L.crates }), 'level ' + (i + 1) + ' does not start solved');
  ok(lv.rows.every(r => /^[#_ .$*@+]+$/.test(r)), 'level ' + (i + 1) + ' uses known tiles');
  const best = C.solve(L, 3000000);
  ok(best === lv.par, 'level ' + (i + 1) + ' par ' + lv.par + ' = solver ' + best);
  if (i === 12) prev = 0;   // v5.62: 13-18 are a second set with its own rising pars
  ok(lv.par >= prev, 'levels get longer within each set (' + (i + 1) + ')'); prev = lv.par;
});
// pushing rules: a crate can't go into a wall or another crate, and moves into walls are blocked
{ const L = C.parse(['#####', '#@$$#', '#####']); ok(C.step(L, { p: L.p, crates: L.crates }, 3) === null, 'cannot push two crates');
  const L2 = C.parse(['####', '#@$#', '####']); ok(C.step(L2, { p: L2.p, crates: L2.crates }, 3) === null && C.step(L2, { p: L2.p, crates: L2.crates }, 1) === null, 'walls block');
  const L3 = C.parse(['#####', '#@$.#', '#####']), s = C.step(L3, { p: L3.p, crates: L3.crates }, 3); ok(s && s.pushed && C.solved(L3, s), 'one push solves'); }
ok(C.stars(10, 10) === 3 && C.stars(15, 10) === 2 && C.stars(16, 10) === 1, 'stars by moves');
console.log(fails ? fails + ' FAILED' : 'crate push tests passed (' + C.LEVELS.length + ' levels solved by BFS in ' + (Date.now() - t0) + ' ms)'); process.exit(fails ? 1 : 0);
