// v5.76 Block Bowling: scoring (strikes, spares, the 10th frame), game progress, card marks, and the roll physics.
global.window = {};
require('../src/games/pack-v576.js');
var B = window.PCBowling, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
var rep = function (v, n) { var a = []; for (var i = 0; i < n; i++) a.push(v); return a; };
ok(B.score(rep(10, 12)).total === 300, 'perfect game is 300');
ok(B.score(rep(5, 21)).total === 150, 'all 5-spares with a 5 bonus is 150');
ok(B.score(rep(0, 20)).total === 0 && B.score(rep(3, 20)).total === 60, 'open frames add up');
var s = B.score([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1]);
ok(s.total === 167 && s.frames[0].total === 20 && s.frames[1].total === 39 && s.frames[9].total === 167, 'mixed game scores like a real card (' + s.total + ')');
ok(B.score([10, 10, 10, 10, 10, 10, 10, 10, 10, 9, 1, 10]).total === 279, '10th frame spare then a strike bonus');
ok(B.score([10, 5]).frames[0].total === null && B.score([7, 3]).frames[0].total === null && B.score([7, 2]).frames[0].total === 9, 'frames wait for their bonus balls');
// progress through a game
ok(B.progress([]).frame === 0 && B.progress([10]).frame === 1 && B.progress([7]).ball === 1 && !B.progress([7]).fresh, 'progress early frames');
var nine = rep(10, 9);
ok(B.progress(nine.concat([3, 4])).done && !B.progress(nine.concat([3, 7])).done && B.progress(nine.concat([3, 7])).fresh && B.progress(nine.concat([3, 7, 5])).done, '10th frame gets a bonus ball only after a spare or strike');
ok(B.progress(nine.concat([10])).fresh && B.progress(nine.concat([10, 4])).fresh === false && B.progress(nine.concat([10, 10])).fresh && B.progress(rep(10, 12)).done, '10th frame racks reset after strikes');
// marks on the card
ok(B.mark([10], 0).join('') === 'X' && B.mark([7, 3], 0).join('') === '7/' && B.mark([0, 4], 0).join('') === '-4', 'frame marks');
ok(B.mark(nine.concat([10, 10, 10]), 9).join('') === 'XXX' && B.mark(nine.concat([10, 6, 4]), 9).join('') === 'X6/' && B.mark(nine.concat([8, 2, 10]), 9).join('') === '8/X', '10th frame marks');
// physics
var all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
ok(B.simRoll(all, { x: 160, vx: 0, vy: -450, spin: 0 }).length >= 8, 'a straight roll at the head pin knocks most pins down');
ok(B.simRoll(all, { x: 105, vx: 0, vy: -450, spin: 0 }).length === 0, 'a gutter ball knocks nothing');
ok(B.simRoll([6], { x: 160, vx: 0, vy: -450, spin: 0 }).length === 0 && B.simRoll([6], { x: 133, vx: 0, vy: -450, spin: 0 }).join() === '6', 'only standing pins can fall, and a corner pin can be picked off');
var cnt = 0, strikes = 0; for (var x = 140; x <= 180; x += 4) for (var sp = -0.4; sp <= 0.41; sp += 0.4) { cnt++; if (B.simRoll(all, { x: x, vx: 0, vy: -450, spin: sp }).length === 10) strikes++; }
ok(strikes > 0 && strikes < cnt * 0.6, 'strikes happen but are not automatic (' + strikes + '/' + cnt + ')');
// swipes
ok(B.launchFrom([[160, 380, 0], [160, 300, 0.2]]).vy < 0 && B.launchFrom([[160, 380, 0], [160, 390, 0.2]]) === null && B.launchFrom([[160, 380, 0]]) === null, 'only an upward swipe rolls');
var curve = B.launchFrom([[160, 380, 0], [180, 330, 0.1], [160, 280, 0.2]]); ok(curve && curve.spin < 0, 'a swipe bowed to the right hooks left');
ok(B.launchFrom([[20, 380, 0], [20, 280, 0.2]]).x === B.LANE_L + 8, 'the ball always starts on the lane');
// v5.77 Rumble, strike runs, saved records
var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, games = [];
for (var g = 0; g < 12; g++) {
  var rr = [], st = all.slice();
  while (!B.progress(rr).done) {
    var L = B.rumbleLaunch(st, rnd); ok(L.vy < 0 && L.x >= B.LANE_L + 8 && L.x <= B.LANE_R - 8 && Math.abs(L.spin) <= 1, 'Rumble rolls a legal ball');
    var d = B.simRoll(st, L); rr.push(d.length); st = st.filter(function (i) { return d.indexOf(i) < 0; });
    var pg = B.progress(rr); if (pg.fresh || pg.done) st = all.slice();
  }
  games.push(B.score(rr).total);
}
var avg = games.reduce(function (a, b) { return a + b; }, 0) / games.length;
ok(avg > 110 && avg < 200 && Math.min.apply(null, games) < Math.max.apply(null, games), 'Rumble bowls a believable game (avg ' + Math.round(avg) + ')');
ok(B.strikeRun(rep(10, 12)) === 12 && B.strikeRun([10, 10, 10, 3, 4]) === 3 && B.strikeRun([10, 10, 7, 3, 10]) === 2 && B.strikeRun([0, 10, 10]) === 1 && B.strikeRun([]) === 0, 'strike runs (a 10 on the second ball is a spare, not a strike)');
ok(B.strikeRun(rep(10, 9).concat([10, 10, 10])) === 12 && B.strikeRun(rep(0, 18).concat([10, 10, 10])) === 3, 'strike runs through the 10th frame');
var so = {}; B.recordGame(so, rep(10, 12)); B.recordGame(so, rep(3, 20));
ok(so.bowl.games === 2 && so.bowl.best === 300 && so.bowl.total === 360 && so.bowl.run === 12, 'games, best, total and longest run are saved');
var big = {}; B.recordGame(big, rep(10, 12)); B.recordGame(big, rep(3, 20)); ok(big.bowl.big === 1, 'games of 170+ are counted for Sports Week');
console.log(fails ? fails + ' bowling test(s) failed' : 'bowling tests passed (' + strikes + '/' + cnt + ' straight rolls struck)');
process.exit(fails ? 1 : 0);
