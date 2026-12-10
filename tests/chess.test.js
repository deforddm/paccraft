// Block Chess: move generation must match the standard perft counts, and the special rules must work.
global.window = {};
require('../src/games/pack-v525.js');
var E = window.PCChess, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
var s0 = E.start();
[[1, 20], [2, 400], [3, 8902]].forEach(function (d) { var n = E.perft(s0, d[0]); ok(n === d[1], 'perft ' + d[0] + ' = ' + n + ' (want ' + d[1] + ')'); });
// "Kiwipete" position: castling, en passant, promotion and pins all at once (perft 1 = 48, 2 = 2039)
function fen(f) {
  var parts = f.split(' '), b = [], rows = parts[0].split('/');
  rows.forEach(function (r) { for (var i = 0; i < r.length; i++) { var ch = r[i]; if (/\d/.test(ch)) for (var k = 0; k < +ch; k++) b.push(''); else b.push(ch); } });
  var ep = parts[3] === '-' ? -1 : (8 - +parts[3][1]) * 8 + (parts[3].charCodeAt(0) - 97);
  return { b: b, turn: parts[1], castle: { K: parts[2].indexOf('K') >= 0, Q: parts[2].indexOf('Q') >= 0, k: parts[2].indexOf('k') >= 0, q: parts[2].indexOf('q') >= 0 }, ep: ep, half: 0, full: 1 };
}
var kiwi = fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -');
ok(E.perft(kiwi, 1) === 48, 'kiwipete perft 1 = ' + E.perft(kiwi, 1));
ok(E.perft(kiwi, 2) === 2039, 'kiwipete perft 2 = ' + E.perft(kiwi, 2));
// position 3 (en passant and discovered checks along the rank): perft 1 = 14, 2 = 191, 3 = 2812
var p3 = fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -');
ok(E.perft(p3, 3) === 2812, 'position 3 perft 3 = ' + E.perft(p3, 3));
// fool's mate is checkmate; a bare-kings position is a draw
var s = s0; [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']].forEach(function (mv) {
  var sq = function (a) { return (8 - +a[1]) * 8 + (a.charCodeAt(0) - 97); };
  var m = E.legal(s).filter(function (x) { return x.from === sq(mv[0]) && x.to === sq(mv[1]); })[0]; ok(!!m, 'move ' + mv.join('-')); s = E.make(s, m);
});
ok(E.status(s) === 'mate', "fool's mate is checkmate (got " + E.status(s) + ')');
ok(E.status(fen('8/8/8/4k3/8/8/8/4K3 w - -')) === 'material', 'bare kings is a draw');
ok(E.status(fen('7k/5Q2/6K1/8/8/8/8/8 b - -')) === 'stalemate', 'stalemate is found');
// Rumble finds a mate in one at every level, and the hard search answers quickly from the start
var m1 = fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -');
[0, 1, 2].forEach(function (lv) { var m = E.best(m1, lv); ok(m && E.status(E.make(m1, m)) === 'mate', 'level ' + lv + ' finds the back-rank mate'); });
var t0 = Date.now(); E.best(s0, 2); var ms = Date.now() - t0; ok(ms < 4000, 'hard move from the start took ' + ms + ' ms');
// v5.26 Expert: iterative deepening keeps to its time cap, finds the mate in one, and reaches at least depth 3 from the start
var t1 = Date.now(), em = E.best(s0, 3), et = Date.now() - t1; ok(em && et < 2600, 'expert move in ' + et + ' ms'); ok(E.depthReached() >= 3, 'expert reached depth ' + E.depthReached());
var mm = E.best(m1, 3); ok(mm && E.status(E.make(m1, mm)) === 'mate', 'expert finds the back-rank mate');
// promotion offers all four pieces
var pr = fen('8/P6k/8/8/8/8/8/K7 w - -'), promos = E.legal(pr).filter(function (m) { return m.promo; }).map(function (m) { return m.promo; }).sort().join('');
ok(promos === 'BNQR', 'promotion choices ' + promos);
// v5.27 every mate puzzle: legal (the side not to move is not in check), mate in 1 has a mating move, mate in 2 has no
// mate in 1 but has a first move that forces mate against every reply
E.puzzles.forEach(function (p, i) {
  var st = E.fromFen(p[0]), n = p[1]; ok(!E.inCheck(st, 'b'), 'puzzle ' + (i + 1) + ' has black already in check');
  if (n > 1) ok(!E.canMate(st, n - 1), 'puzzle ' + (i + 1) + ' is really a mate in ' + (n - 1) + ' or less');
  ok(E.mateNMoves(st, n).length > 0, 'puzzle ' + (i + 1) + ' has no forced mate in ' + n);
  if (n === 2) ok(E.mate2Moves(st).length === E.mateNMoves(st, 2).length, 'puzzle ' + (i + 1) + ' mate2Moves and mateNMoves disagree');
});
ok(E.puzzles.filter(function (p) { return p[1] === 3; }).length >= 8, 'at least 8 mate-in-3 puzzles');
// v5.29 rating maths: even game is +/- half of K, beating a stronger player pays more, the floor holds
ok(E.rate(800, 800, 1, 0) === 820 && E.rate(800, 800, 0, 0) === 780 && E.rate(800, 800, 0.5, 0) === 800, 'even rating changes');
ok(E.rate(800, 1500, 1, 0) > E.rate(800, 600, 1, 0), 'beating Expert pays more than beating Easy');
ok(E.rate(1200, 600, 1, 20) - 1200 < 3 && E.rate(1200, 600, 1, 20) >= 1200, 'beating a much weaker level barely moves you');
ok(E.rate(110, 1500, 0, 0) >= 100, 'rating never drops below 100');
ok(E.RUMBLE_R.join() === '600,900,1200,1500', 'Rumble level ratings');
// v5.31 Opening School: every line is legal from the start, Max's side ends the line, names fit the font
require('../src/games/pack-v531.js');
const OP = global.window && window.PCOpenings ? window.PCOpenings : globalThis.PCOpenings;
ok(OP && OP.OPEN.length >= 17, 'at least 17 openings');
OP.OPEN.forEach(o => {
  ok(OP.playLine(E, o), o[0] + ' is a legal line');
  const n = OP.lineMoves(o).length;
  ok(((n - 1) % 2 === 0) === (o[1] === 'w'), o[0] + ' ends on the learner\'s move');
  ok(/^[A-Z0-9 .:!?\/-]+$/.test(o[0] + o[3]) && o[3].length <= 50, o[0] + ' text fits the pixel font');
});
// v6.8 Opening Quiz: four different names, the answer among them, every opening comes up, and no two lines end the same
{
  const n = OP.OPEN.length, seen = new Set(); let okAll = true, avoidOk = true;
  for (let sd = 1; sd <= 600; sd++) {
    const q = OP.quizPick(sd, n), set = new Set(q.choices);
    if (q.choices.length !== 4 || set.size !== 4 || !set.has(q.answer) || q.choices.some(i => i < 0 || i >= n || i !== Math.floor(i))) okAll = false;
    seen.add(q.answer);
    if (OP.quizPick(sd, n, q.answer).answer === q.answer) avoidOk = false;
  }
  ok(okAll, 'quiz questions: 4 different openings including the answer');
  ok(seen.size === n, 'every opening comes up as an answer (' + seen.size + '/' + n + ')');
  ok(avoidOk, 'the same answer never comes twice in a row');
  ok(JSON.stringify(OP.quizPick(77, n)) === JSON.stringify(OP.quizPick(77, n)), 'quiz pick is stable for a seed');
  const ends = OP.OPEN.map(o => OP.playLine(E, o).b.join(','));
  ok(new Set(ends).size === n, 'no two openings end on the same position');
  ok(OP.quizPoints(1) === 25 && OP.quizPoints(10) === 250 && OP.quizPoints(30) === 250, 'quiz points');
  const pr = {}; ok(OP.recordQuiz(pr, 4) === true && pr.quizBest === 4 && OP.recordQuiz(pr, 2) === false && pr.quizBest === 4 && pr.quizRuns === 2, 'quiz best and runs');
}
// v5.32 Daily Puzzle: the pick is stable for a date, always a real mate in 2 or 3, and the streak counts days in a row
require('../src/games/pack-v532.js');
const DY = window.PCDaily;
ok(DY.pick(E, '2026-12-09') === DY.pick(E, '2026-12-09'), 'daily pick is stable for a date');
const picks = new Set();
for (let i = 0; i < 60; i++) { const d = new Date(2026, 11, 1 + i), k = DY.key(d), ix = DY.pick(E, k); picks.add(ix); const pz = E.puzzles[ix]; ok(pz && pz[1] >= 2 && E.mateNMoves(E.fromFen(pz[0]), pz[1]).length > 0, 'daily ' + k + ' is a valid mate'); }
ok(picks.size >= 15, 'daily picks vary (' + picks.size + ' different in 60 days)');
const sv = {};
ok(DY.solve(sv, '2026-12-09') === 1 && DY.solve(sv, '2026-12-09') === 1, 'same day does not add to the streak');
ok(DY.solve(sv, '2026-12-10') === 2 && DY.solve(sv, '2026-12-11') === 3, 'days in a row grow the streak');
ok(DY.solve(sv, '2026-12-14') === 1 && sv.chessDay.best === 3 && sv.chessDay.solved === 4, 'a missed day resets the streak, best kept');
ok(DY.solve(sv, '2027-01-01') === 1 && DY.solve(sv, '2027-01-02') === 2, 'streak across a new year');
// v5.33 learn from a loss: 1.e4 d5 2.Qg4?? hangs the queen to Bxg4 - the finder must pick move index 2 and suggest something else
{
  const mv = (st, f, t) => E.legal(st).find(m => m.from === f && m.to === t);
  const sq = n => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
  let st = E.start(); const states = [], moves = [];
  [['e2', 'e4'], ['d7', 'd5'], ['d1', 'g4'], ['c8', 'g4']].forEach(p => { const m = mv(st, sq(p[0]), sq(p[1])); states.push(st); moves.push(m); st = E.make(st, m); });
  const mk = E.mistake(states, moves, 'w');
  ok(mk && mk.i === 2 && mk.drop > 500 && !(mk.best.from === sq('d1') && mk.best.to === sq('g4')), 'mistake finder picks Qg4?? (' + JSON.stringify(mk && { i: mk.i, drop: mk.drop }) + ')');
  ok(E.sqName(sq('g4')) === 'g4' && E.sqName(0) === 'a8', 'square names');
  const mb = E.mistake(states, moves, 'b');
  ok(mb && mb.i !== 3 || (mb && mb.drop < 100), 'taking the queen is not black\'s mistake');
}
// v5.46 coach: a hanging piece after the player's move
{
  const pos = (fen) => E.fromFen(fen);
  // white knight on e5 attacked by black pawn d6 - a cheaper piece wins it
  ok(E.hanging(pos('4k3/8/3p4/4N3/8/8/8/4K3 b - - 0 1'), 28) === 'KNIGHT', 'knight attacked by a pawn is hanging');
  // white rook on d5, attacked by black rook d8, defended by white rook d1 - equal trade, not hanging
  ok(E.hanging(pos('3rk3/8/8/3R4/8/8/8/3RK3 b - - 0 1'), 27) === null, 'defended rook vs rook is fine');
  // same but undefended - hanging
  ok(E.hanging(pos('3rk3/8/8/3R4/8/8/8/4K3 b - - 0 1'), 27) === 'ROOK', 'undefended rook is hanging');
  // queen on h5 not attacked - fine; pawns and kings are ignored
  ok(E.hanging(pos('4k3/8/8/7Q/8/8/8/4K3 b - - 0 1'), 31) === null, 'safe queen');
  ok(E.hanging(pos('4k3/8/3p4/4P3/8/8/8/4K3 b - - 0 1'), 28) === null, 'pawns are not coached');
}
// v5.52 clocks
ok(E.flagResult(E.start(), 'w') === 'loss' && E.flagResult(E.start(), 'b') === 'loss', 'flag with full armies is a loss');
ok(E.flagResult(E.fromFen('4k3/8/8/8/8/8/8/R3K3 w - -'), 'w') === 'draw', 'flag when the other side has a bare king is a draw');
ok(E.flagResult(E.fromFen('4k3/8/8/8/8/8/8/R3K3 w - -'), 'b') === 'loss', 'black flagged against a rook is a loss');
ok(E.flagResult(E.fromFen('4k3/8/8/8/8/8/8/2N1K3 w - -'), 'b') === 'draw', 'K+N cannot mate a bare king: draw');
ok(E.flagResult(E.fromFen('4k3/4p3/8/8/8/8/8/2N1K3 w - -'), 'b') === 'loss', 'K+N vs K+P can mate: loss');
ok(E.clockText(300) === '5:00' && E.clockText(9.2) === '0:10' && E.clockText(-1) === '0:00', 'clock text');
ok(E.CLOCKS.join() === '0,5,10', 'clock choices');
// v5.49 Puzzle Rush
require('../src/games/pack-v549.js');
var RU = window.PCRush, ord = RU.order(E.puzzles, (function () { var x = 7; return function () { x = (x * 16807) % 2147483647; return x / 2147483647; }; })());
ok(ord.length === E.puzzles.length && new Set(ord).size === ord.length, 'rush order uses every puzzle once');
ok(ord.every(function (p, i) { return !i || E.puzzles[ord[i - 1]][1] <= E.puzzles[p][1]; }), 'rush goes mate in 1, then 2, then 3');
// v5.72 resume: replaying the saved moves rebuilds the same game, special moves included
{ var sqn = function (a) { return (8 - +a[1]) * 8 + (a.charCodeAt(0) - 97); };
  var line = 'e2e4 d7d5 e4d5 c7c5 d5c6 b8a6 c6b7 g8f6 b7a8 e7e6 g1f3 f8e7 f1e2 e8g8 e1g1'.split(' '), s2 = E.start(), played2 = [];
  line.forEach(function (u) { var m = E.legal(s2).filter(function (q) { return q.from === sqn(u.slice(0, 2)) && q.to === sqn(u.slice(2, 4)) && (!q.promo || q.promo === 'Q'); })[0]; ok(!!m, 'resume line move ' + u); played2.push(m); s2 = E.make(s2, m); });
  var snap = JSON.parse(JSON.stringify(E.snapMoves(played2))), rr = E.replay(snap);
  ok(rr && JSON.stringify(rr.st) === JSON.stringify(s2) && rr.hist.length === line.length && rr.mvs.length === line.length, 'replay rebuilds the exact position (en passant, promotion and castling)');
  ok(rr && rr.caps[0] === 4 && rr.caps[1] === 0, 'replay counts captures (' + (rr && rr.caps) + ')');
  ok(snap[8][2] === 'Q', 'promotion piece is saved');
  ok(E.replay([[52, 28, ''], [12, 28, '']]) === null, 'an impossible move list is rejected');
  ok(E.replay([]).hist.length === 0, 'empty list gives the start position'); }
// v5.68 Puzzle Rush Survival
{ var SO = RU.survOrder(E.puzzles, function () { return 0.37; }), kinds = SO.map(function (i) { return E.puzzles[i][1]; }).join('');
  ok(/^1{8}2{12}3{10}/.test(kinds), 'survival goes 8 mate-in-1, 12 mate-in-2, then every mate-in-3 (' + kinds.slice(0, 30) + ')');
  ok(new Set(SO.slice(0, 30)).size === 30, 'no repeats in the first 30 survival puzzles');
  ok(RU.more(E.puzzles).every(function (i) { return E.puzzles[i][1] >= 2; }), 'survival refills with mate in 2 and 3 only');
  var svv = {}; ok(RU.finishSurv(svv, 7) && svv.chessRush.survBest === 7 && svv.chessRush.survRuns === 1 && !RU.finishSurv(svv, 5) && svv.chessRush.survBest === 7 && svv.chessRush.survRuns === 2 && svv.chessRush.total === 12 && svv.chessRush.best === 0, 'survival best and runs, rush best untouched'); }
var rs = {}; ok(RU.finish(rs, 4) && rs.chessRush.best === 4 && !RU.finish(rs, 3) && rs.chessRush.best === 4 && rs.chessRush.runs === 2 && rs.chessRush.total === 7, 'rush best and run counts');
ok(RU.clock(180) === '3:00' && RU.clock(65.2) === '1:06' && RU.clock(0) === '0:00' && RU.clock(-2) === '0:00', 'rush clock text');
// v5.96 Shuffle Chess
var ranks = {}, rankOk = true, perftOk = true, n960 = 0;
for (var n = 0; n < 960; n++) {
  var rk = E.rank960(n); ranks[rk] = 1;
  var bi = [], ki = rk.indexOf('k'), r1 = rk.indexOf('r'), r2 = rk.lastIndexOf('r');
  for (var i = 0; i < 8; i++) if (rk[i] === 'b') bi.push(i);
  if (rk.length !== 8 || bi.length !== 2 || (bi[0] + bi[1]) % 2 !== 1 || !(r1 < ki && ki < r2) || rk.split('q').length !== 2 || rk.split('n').length !== 3) rankOk = false;
  var s9 = E.start(rk), p1 = E.perft(s9, 1);
  if ((n !== 518 && (s9.castle.K || s9.castle.Q || s9.castle.k || s9.castle.q)) || p1 < 18 || p1 > 21 || E.perft(s9, 2) !== p1 * p1) perftOk = false;
  n960++;
}
ok(Object.keys(ranks).length === 960 && rankOk, 'all 960 back ranks are valid and different');
ok(E.rank960(518) === 'rnbqkbnr' && E.rank960(0) === 'bbqnnrkr' && E.rank960(959) === 'rkrnnqbb', 'the usual numbering (518 is normal chess)');
ok(perftOk, 'every shuffled start: 18-21 first moves, mirrored replies, no castling rights (518 is normal chess)');
ok(E.start().castle.K && E.start('rnbqkbnr').castle.q, 'normal chess still castles');
// random games from shuffled starts never castle and always leave the mover's king safe
var seed = 5, rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, castled = false, unsafe = false;
for (var gg = 0; gg < 40; gg++) {
  var sx = E.start(E.rank960(Math.floor(rnd() * 960)));
  for (var ply = 0; ply < 60; ply++) {
    var lms = E.legal(sx); if (!lms.length) break;
    var mv = lms[Math.floor(rnd() * lms.length)]; if (mv.castle) castled = true;
    var mover = sx.turn; sx = E.make(sx, mv);
    var kk = sx.b.indexOf(mover === 'w' ? 'K' : 'k'); if (kk < 0 || E.attacked(sx.b, kk, sx.turn)) unsafe = true;
  }
}
ok(!castled, 'no castling in shuffle games');
ok(!unsafe, 'shuffle games never leave the mover in check');
// resume: the saved moves replay from the same shuffled rank
var rk7 = E.rank960(7), sa = E.start(rk7), list = [];
for (var k = 0; k < 12; k++) { var lm = E.legal(sa); if (!lm.length) break; var pick = lm[(k * 7) % lm.length]; list.push(pick); sa = E.make(sa, pick); }
var rp = E.replay(E.snapMoves(list), rk7);
ok(rp && rp.st.b.join() === sa.b.join() && rp.mvs.length === list.length, 'resume replays a shuffled game');
ok(E.replay(E.snapMoves(list), null) === null || E.replay(E.snapMoves(list), null).st.b.join() !== sa.b.join(), 'replaying from the wrong start does not give the same game');
console.log(fails ? fails + ' FAILED' : 'chess tests passed (' + E.puzzles.length + ' puzzles verified, perft 20/400/8902, kiwipete, mates, hard move ' + ms + ' ms, expert ' + et + ' ms depth ' + E.depthReached() + ')'); process.exit(fails ? 1 : 0);
