// v5.66 Endgame School: every drill is a legal start, the queen and rook pars are the true fewest moves against
// perfect defence (a small retrograde tablebase below), perfect play beats Rumble's defence within par, and the
// defence takes hanging pieces and dodges a mate in one.
global.window = {};
require('../src/games/pack-v525.js');
require('../src/games/pack-v566.js');
var E = window.PCChess, G = window.PCEndgame, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }

// v5.67: the game's own hint tablebase (PCEndgame.table) - longest mates must be the known 10 (queen) and 16 (rook)
var t0 = Date.now(), TB = { Q: G.table('Q'), R: G.table('R') }, tbMs = Date.now() - t0;
function longest(tb) { var m = 0; for (var i = 0; i < tb.W.length; i++) m = Math.max(m, tb.W[i]); return (m + 1) / 2; }
ok(longest(TB.Q) === 10 && longest(TB.R) === 16, 'tablebase longest mates are 10 (queen) and 16 (rook), got ' + longest(TB.Q) + ' and ' + longest(TB.R));
var steps = 0, gq = G.build('Q'), rq; do { rq = gq.next(); steps++; } while (!rq.done);
ok(steps > 500, 'the table build is split into many small steps for the game (' + steps + ')');

G.DRILLS.forEach(function (d, i) {
  var st = E.fromFen(d[1]), pieces = st.b.filter(Boolean).sort().join('');
  ok(st.turn === 'w' && !E.inCheck(st, 'b') && !E.inCheck(st, 'w') && E.status(st) === null, d[0] + ' is a legal start');
  ok(/^[A-Z !.:\/?0-9-]+$/.test(d[3]) && d[3].length <= 50, d[0] + ' tip fits the font');
  if (i) ok(d[2] >= G.DRILLS[i - 1][2], 'pars rise: ' + d[0]);
  var one = pieces === 'KQk' ? 'Q' : pieces === 'KRk' ? 'R' : null;
  if (one) {
    var v = TB[one].dtm(st); ok((v + 1) / 2 === d[2], d[0] + ' par ' + d[2] + ' is the true fewest moves (' + (v + 1) / 2 + ')');
    // perfect play against Rumble's defence: always step to the fastest mate; must mate within par, never lose the piece
    var n = 0, s = st;
    while (E.status(s) !== 'mate' && n < 60) {
      var best = TB[one].best(E, s); ok(!!best, d[0] + ' hint finds a move');
      s = E.make(s, best); n++;
      if (E.status(s) === 'mate') break;
      var r = G.defend(E, s); ok(!r.cap, d[0] + ' perfect play never loses the piece'); s = E.make(s, r);
    }
    ok(E.status(s) === 'mate' && n <= d[2], d[0] + ' perfect play mates in ' + n + ' (par ' + d[2] + ')');
    ok(G.hintPiece(st) === one, d[0] + ' offers a hint');
  } else {
    // pars for the 4-piece drills come from the C tablebase (/home/claude/qa/endgame/tb.c); check them against the known longest mates
    var lim = { KRRk: 7, BBKk: 19, BKNk: 33 }[pieces];
    ok(lim && d[2] >= 1 && d[2] <= lim, d[0] + ' par within the known longest (' + lim + ')');
    ok(G.hintPiece(st) === null, d[0] + ' has no hint');
    if (pieces === 'BBKk') { var bs = []; st.b.forEach(function (p, q) { if (p === 'B') bs.push(((q >> 3) + (q & 7)) % 2); }); ok(bs[0] !== bs[1], 'two bishops on opposite colours'); }
  }
});

// Rumble's defence
var hang = E.fromFen('8/8/8/8/4k3/3R4/8/K7 b - - 0 1');
var cap = G.defend(E, hang); ok(cap && cap.cap === 'R', 'defence takes a hanging rook');
var dodge = E.fromFen('k7/8/1K6/8/8/8/8/7R b - - 0 1');   // Ka7?? allows Rh7#? check it picks a move with no mate in one where one exists
var dm = G.defend(E, dodge), after = E.make(dodge, dm);
var safe = E.legal(dodge).some(function (m) { return !E.mateMoves(E.make(dodge, m)).length; });
ok(!safe || !E.mateMoves(after).length, 'defence dodges a mate in one when it can');
ok(G.defend(E, E.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')) === null, 'no move when stalemated');

// stars and saved bests
ok(G.stars(7, 7) === 3 && G.stars(9, 7) === 3 && G.stars(10, 7) === 2 && G.stars(15, 7) === 2 && G.stars(16, 7) === 1, 'star thresholds');
var sv = {}; ok(G.record(sv, 2, 12, 7) && sv.chessEnd.best[2] === 12 && sv.chessEnd.stars[2] === 2, 'first record');
ok(!G.record(sv, 2, 14, 7) && sv.chessEnd.best[2] === 12, 'worse run keeps the best');
ok(G.record(sv, 2, 8, 7) && sv.chessEnd.best[2] === 8 && sv.chessEnd.stars[2] === 3, 'better run updates best and stars');
ok(G.record(sv, 2, 30, 7) === false && sv.chessEnd.stars[2] === 3, 'stars never drop');
var sv2 = {}; G.record(sv2, 0, 5, 5, 2); ok(sv2.chessEnd.stars[0] === 2, 'a hinted run gets at most 2 stars');
ok(G.DRILLS.length === 8 && G.DRILLS[5][0] === 'ROOK 2', 'new drills appended after the first six');

console.log(fails ? fails + ' endgame test(s) failed' : 'endgame tests passed (hint tables ' + tbMs + ' ms)');
process.exit(fails ? 1 : 0);
