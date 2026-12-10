// v5.97 Knight's Tour: every level can be finished, jumps are legal, hints work from part-way, and records.
global.window = {};
require('../src/games/pack-v597.js');
var K = window.PCKnight, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
function seeded(s) { return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
// every level: start square open, colours balanced enough for a tour, and the solver finds a full legal tour
K.LEVELS.forEach(function (L, i) {
  var B = K.board(L), st = K.idx(B, L.start[0], L.start[1]);
  ok(B.open[st], 'level ' + (i + 1) + ' starts on an open square');
  ok(/^[A-Z ]+$/.test(L.name) && L.name.length <= 12, 'level ' + (i + 1) + ' name fits the font');
  var rest = K.solve(B, L.start, [], 5e6), tour = rest && [st].concat(rest);
  ok(tour && tour.length === B.n, 'level ' + (i + 1) + ' ' + L.name + ' can be finished');
  if (tour) {
    var seen = {}, legal = true;
    tour.forEach(function (s, k) { if (seen[s] || !B.open[s]) legal = false; seen[s] = 1; if (k && !K.isJump(B, tour[k - 1], s)) legal = false; });
    ok(legal, 'level ' + (i + 1) + ' tour uses only knight jumps onto open, unvisited squares');
  }
});
ok(K.LEVELS.length >= 8 && K.LEVELS[K.LEVELS.length - 2].w === 8, 'levels run up to the full 8x8 board');
// jumps
var B5 = K.board({ w: 5, h: 5, start: [0, 0], block: [[2, 1]] });
ok(K.jumps(B5, 0, {}).join() === '11', 'corner jumps skip blocked squares');
ok(K.jumps(B5, 0, { 11: true }).every(function (s) { return s !== 11; }), 'visited squares are not offered');
ok(K.isJump(B5, 0, 11) && K.isJump(B5, 0, 7) && !K.isJump(B5, 0, 6) && !K.isJump(B5, 0, 2), 'isJump');
var B8 = K.board(K.LEVELS[8]);
ok(K.jumps(B8, K.idx(B8, 3, 3), {}).length === 8, 'a middle square has 8 jumps');
// hints part-way: random partial walks either get a working next jump or an honest null, and quickly
var rnd = seeded(11), checked = 0, slow = 0, wrong = 0, t0 = Date.now();
for (var g = 0; g < 30; g++) {
  var L = K.LEVELS[8 + (g % 2)], B = K.board(L), path = [K.idx(B, L.start[0], L.start[1])], v = {}; v[path[0]] = 1;
  var len = 8 + Math.floor(rnd() * 20);
  for (var k = 0; k < len; k++) { var j = K.jumps(B, path[path.length - 1], v); if (!j.length) break; var s = j[Math.floor(rnd() * j.length)]; path.push(s); v[s] = 1; }
  var t = Date.now(), rest = K.solve(B, null, path, 3e5), dt = Date.now() - t; if (dt > 1500) slow++;
  if (rest) { var full = path.concat(rest), seen2 = {}, good = full.length === B.n; full.forEach(function (q, k2) { if (seen2[q] || (k2 && !K.isJump(B, full[k2 - 1], q))) good = false; seen2[q] = 1; }); if (!good) wrong++; }
  checked++;
}
ok(wrong === 0, 'every hint leads to a real finish');
ok(slow === 0, 'hints answer within 1.5 s in node (' + (Date.now() - t0) + ' ms for ' + checked + ')');
ok(K.solve(K.board(K.LEVELS[0]), null, [0], 1000) !== null, 'hint from the start works');
// dead ends: on the 4x3 board, check every short walk against a plain brute-force search
var Bt = K.board(K.LEVELS[0]), deadSeen = 0, agree = true;
function brute(path, v) { if (path.length === Bt.n) return true; var j = K.jumps(Bt, path[path.length - 1], v); for (var q = 0; q < j.length; q++) { v[j[q]] = 1; path.push(j[q]); if (brute(path, v)) { path.pop(); v[j[q]] = 0; return true; } path.pop(); v[j[q]] = 0; } return false; }
(function walk(path, v) {
  if (path.length === 4) { var hintOk = K.solve(Bt, null, path, 1e6) !== null, real = brute(path.slice(), Object.assign({}, v)); if (hintOk !== real) agree = false; if (!real) deadSeen++; return; }
  K.jumps(Bt, path[path.length - 1], v).forEach(function (s2) { v[s2] = 1; path.push(s2); walk(path, v); path.pop(); v[s2] = 0; });
})([0], { 0: 1 });
ok(agree && deadSeen > 0, 'hints agree with brute force on every 3-jump walk (' + deadSeen + ' dead ends found)');
// records and unlocking
var st = {};
ok(K.unlocked(st, 0) && !K.unlocked(st, 1), 'only level 1 is open at first');
var r1 = K.record(st, 0, 0, 42.34);
ok(r1.stars === 3 && r1.first && r1.newBest && st.knight.best[0] === 42.3, 'first solve: 3 stars and a best time');
ok(K.unlocked(st, 1), 'solving a level opens the next');
var r2 = K.record(st, 0, 3, 50);
ok(r2.stars === 1 && !r2.first && !r2.newBest && st.knight.stars[0] === 3 && st.knight.best[0] === 42.3, 'a slower hinted run keeps the best');
ok(K.stars(0) === 3 && K.stars(1) === 2 && K.stars(2) === 2 && K.stars(3) === 1, 'stars by hints');
ok(K.clockText(65.9) === '1:05' && K.clockText(0) === '0:00', 'clock text');
if (fails) { console.log(fails + ' knight test(s) failed'); process.exit(1); }
console.log("knight's tour tests passed (" + K.LEVELS.length + ' levels solved, ' + checked + ' part-way hints in ' + (Date.now() - t0) + ' ms)');
