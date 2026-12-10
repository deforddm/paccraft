/* Blockcade v5.25 — Block Chess: full-rules chess with Minecraft-style pieces. Play Rumble (Easy, Medium, Hard) or a friend on one phone.
 * Engine: 64-square board (index = row * 8 + col, row 0 is the top / black's back rank), white = upper-case 'PNBRQK', black = lower-case.
 * window.PCChess exposes the engine for tests (perft) and QA. */
(function () {
  'use strict';
  var N = [-8, 8, -1, 1], DIAG = [-9, -7, 7, 9], KNIGHT = [-17, -15, -10, -6, 6, 10, 15, 17];
  var VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  function col(s) { return s & 7; }
  function row(s) { return s >> 3; }
  function white(p) { return p && p === p.toUpperCase(); }
  function side(p) { return !p ? '' : white(p) ? 'w' : 'b'; }
  // v5.96 Shuffle Chess: the 960 back ranks (bishops on opposite colours, king between the rooks), numbered the usual way (518 = normal chess)
  function rank960(n) {
    n = ((n % 960) + 960) % 960; var r = ['', '', '', '', '', '', '', ''];
    r[2 * (n % 4) + 1] = 'b'; n = Math.floor(n / 4);
    r[2 * (n % 4)] = 'b'; n = Math.floor(n / 4);
    function nth(k) { for (var i = 0, j = -1; i < 8; i++) if (!r[i] && ++j === k) return i; }
    r[nth(n % 6)] = 'q'; n = Math.floor(n / 6);
    var KN = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][n], a = nth(KN[0]), b2 = nth(KN[1]); r[a] = 'n'; r[b2] = 'n';
    r[nth(0)] = 'r'; r[nth(0)] = 'k'; r[nth(0)] = 'r';
    return r.join('');
  }
  var NORMAL_RANK = 'rnbqkbnr';
  function start(rank) {
    var b = [], back = rank || NORMAL_RANK, castles = back === NORMAL_RANK;   // shuffled starts have no castling
    for (var i = 0; i < 64; i++) b.push('');
    for (var f = 0; f < 8; f++) { b[f] = back[f]; b[8 + f] = 'p'; b[48 + f] = 'P'; b[56 + f] = back[f].toUpperCase(); }
    return { b: b, turn: 'w', castle: { K: castles, Q: castles, k: castles, q: castles }, ep: -1, half: 0, full: 1 };
  }
  // is square s attacked by side `by`?
  function attacked(b, s, by) {
    var r = row(s), c = col(s), i, t, p;
    var pawn = by === 'w' ? 'P' : 'p', pr = by === 'w' ? r + 1 : r - 1;          // a white pawn attacks upward (toward row 0)
    if (pr >= 0 && pr < 8) { if (c > 0 && b[pr * 8 + c - 1] === pawn) return true; if (c < 7 && b[pr * 8 + c + 1] === pawn) return true; }
    var kn = by === 'w' ? 'N' : 'n', kg = by === 'w' ? 'K' : 'k';
    for (i = 0; i < 8; i++) { t = s + KNIGHT[i]; if (t >= 0 && t < 64 && Math.abs(col(t) - c) <= 2 && b[t] === kn) return true; }
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; var rr = r + dr, cc = c + dc; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === kg) return true; }
    var rq = by === 'w' ? 'RQ' : 'rq', bq = by === 'w' ? 'BQ' : 'bq';
    var dirs = [[-1, 0, rq], [1, 0, rq], [0, -1, rq], [0, 1, rq], [-1, -1, bq], [-1, 1, bq], [1, -1, bq], [1, 1, bq]];
    for (i = 0; i < 8; i++) {
      var d = dirs[i], y = r + d[0], x = c + d[1];
      while (y >= 0 && y < 8 && x >= 0 && x < 8) { p = b[y * 8 + x]; if (p) { if (d[2].indexOf(p) >= 0) return true; break; } y += d[0]; x += d[1]; }
    }
    return false;
  }
  function kingSq(b, s) { var k = s === 'w' ? 'K' : 'k'; for (var i = 0; i < 64; i++) if (b[i] === k) return i; return -1; }
  function inCheck(st, s) { s = s || st.turn; return attacked(st.b, kingSq(st.b, s), s === 'w' ? 'b' : 'w'); }
  function pseudo(st) {
    var b = st.b, me = st.turn, out = [], i;
    function add(f, t, extra) { var m = { from: f, to: t, cap: b[t] }; if (extra) for (var k in extra) m[k] = extra[k]; out.push(m); }
    for (var s = 0; s < 64; s++) {
      var p = b[s]; if (!p || side(p) !== me) continue;
      var t = p.toLowerCase(), r = row(s), c = col(s);
      if (t === 'p') {
        var dir = me === 'w' ? -1 : 1, last = me === 'w' ? 0 : 7, home = me === 'w' ? 6 : 1, one = s + dir * 8;
        var promo = function (f, to, extra) { if (row(to) === last) ['q', 'r', 'b', 'n'].forEach(function (q) { var e = { promo: me === 'w' ? q.toUpperCase() : q }; if (extra) for (var k in extra) e[k] = extra[k]; add(f, to, e); }); else add(f, to, extra); };
        if (one >= 0 && one < 64 && !b[one]) { promo(s, one); var two = one + dir * 8; if (r === home && !b[two]) add(s, two, { double: true }); }
        [-1, 1].forEach(function (dc) {
          var cc = c + dc; if (cc < 0 || cc > 7) return; var to = (r + dir) * 8 + cc; if (to < 0 || to > 63) return;
          if (b[to] && side(b[to]) !== me) promo(s, to);
          else if (to === st.ep) add(s, to, { enp: true, cap: me === 'w' ? 'p' : 'P' });
        });
      } else if (t === 'n') {
        for (i = 0; i < 8; i++) { var to2 = s + KNIGHT[i]; if (to2 < 0 || to2 > 63 || Math.abs(col(to2) - c) > 2) continue; if (!b[to2] || side(b[to2]) !== me) add(s, to2); }
      } else if (t === 'k') {
        for (var dr = -1; dr <= 1; dr++) for (var dc2 = -1; dc2 <= 1; dc2++) { if (!dr && !dc2) continue; var y = r + dr, x = c + dc2; if (y < 0 || y > 7 || x < 0 || x > 7) continue; var to3 = y * 8 + x; if (!b[to3] || side(b[to3]) !== me) add(s, to3); }
        var opp = me === 'w' ? 'b' : 'w', K = me === 'w' ? 'K' : 'k', Q = me === 'w' ? 'Q' : 'q', base = me === 'w' ? 56 : 0;
        if (s === base + 4 && !attacked(b, s, opp)) {
          if (st.castle[K] && !b[base + 5] && !b[base + 6] && b[base + 7] === (me === 'w' ? 'R' : 'r') && !attacked(b, base + 5, opp) && !attacked(b, base + 6, opp)) add(s, base + 6, { castle: 'k' });
          if (st.castle[Q] && !b[base + 3] && !b[base + 2] && !b[base + 1] && b[base] === (me === 'w' ? 'R' : 'r') && !attacked(b, base + 3, opp) && !attacked(b, base + 2, opp)) add(s, base + 2, { castle: 'q' });
        }
      } else {
        var ds = t === 'b' ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : t === 'r' ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]];
        ds.forEach(function (d) { var y2 = r + d[0], x2 = c + d[1]; while (y2 >= 0 && y2 < 8 && x2 >= 0 && x2 < 8) { var to4 = y2 * 8 + x2; if (b[to4]) { if (side(b[to4]) !== me) add(s, to4); break; } add(s, to4); y2 += d[0]; x2 += d[1]; } });
      }
    }
    return out;
  }
  function make(st, m) {
    var b = st.b.slice(), p = b[m.from], me = st.turn;
    var ns = { b: b, turn: me === 'w' ? 'b' : 'w', castle: { K: st.castle.K, Q: st.castle.Q, k: st.castle.k, q: st.castle.q }, ep: -1, half: st.half + 1, full: st.full + (me === 'b' ? 1 : 0) };
    b[m.to] = m.promo || p; b[m.from] = '';
    if (m.enp) b[m.to + (me === 'w' ? 8 : -8)] = '';
    if (m.double) ns.ep = (m.from + m.to) / 2;
    if (m.castle) { var base = me === 'w' ? 56 : 0; if (m.castle === 'k') { b[base + 5] = b[base + 7]; b[base + 7] = ''; } else { b[base + 3] = b[base]; b[base] = ''; } }
    if (p === 'K') ns.castle.K = ns.castle.Q = false; if (p === 'k') ns.castle.k = ns.castle.q = false;
    [[56, 'Q'], [63, 'K'], [0, 'q'], [7, 'k']].forEach(function (rc) { if (m.from === rc[0] || m.to === rc[0]) ns.castle[rc[1]] = false; });
    if (p.toLowerCase() === 'p' || m.cap) ns.half = 0;
    return ns;
  }
  function legal(st) { var me = st.turn; return pseudo(st).filter(function (m) { var n = make(st, m); return !attacked(n.b, kingSq(n.b, me), n.turn); }); }
  function perft(st, d) { if (!d) return 1; var ms = legal(st), n = 0; if (d === 1) return ms.length; for (var i = 0; i < ms.length; i++) n += perft(make(st, ms[i]), d - 1); return n; }
  function insufficient(b) { var rest = b.filter(function (p) { return p && p.toLowerCase() !== 'k'; }); return !rest.length || (rest.length === 1 && 'nNbB'.indexOf(rest[0]) >= 0); }
  // result of the position for the side to move: null (play on), 'mate', 'stalemate', 'fifty', 'material'
  function status(st) {
    var ms = legal(st);
    if (!ms.length) return inCheck(st) ? 'mate' : 'stalemate';
    if (st.half >= 100) return 'fifty';
    if (insufficient(st.b)) return 'material';
    return null;
  }
  // ---- Rumble's search: material + a little position, alpha-beta with captures first and a short capture-only tail ----
  function pst(p, s) {
    var t = p.toLowerCase(), r = white(p) ? row(s) : 7 - row(s), c = col(s), center = 3.5 - Math.max(Math.abs(3.5 - row(s)), Math.abs(3.5 - c));
    if (t === 'p') return (6 - r) * 8 + (c >= 2 && c <= 5 ? center * 4 : 0);
    if (t === 'n' || t === 'b') return center * 10 - (r === 7 ? 10 : 0);
    if (t === 'q') return center * 3;
    if (t === 'k') return r === 7 ? (c <= 2 || c >= 6 ? 20 : 0) : -r * 6;
    return r === 1 ? 15 : 0;    // rook on the 7th
  }
  function evaluate(st) {      // from white's point of view
    var v = 0, b = st.b;
    for (var s = 0; s < 64; s++) { var p = b[s]; if (!p) continue; var w = VAL[p.toLowerCase()] + pst(p, s); v += white(p) ? w : -w; }
    return v;
  }
  function order(ms) { return ms.sort(function (a, b) { return ((b.cap ? VAL[b.cap.toLowerCase()] * 10 : 0) + (b.promo ? 800 : 0)) - ((a.cap ? VAL[a.cap.toLowerCase()] * 10 : 0) + (a.promo ? 800 : 0)); }); }
  var nodes = 0;
  function quiesce(st, alpha, beta, depth) {
    nodes++;
    var stand = evaluate(st) * (st.turn === 'w' ? 1 : -1);
    if (stand >= beta) return beta; if (stand > alpha) alpha = stand;
    if (depth <= 0) return alpha;
    var ms = order(legal(st).filter(function (m) { return m.cap || m.promo; }));
    for (var i = 0; i < ms.length; i++) { var v = -quiesce(make(st, ms[i]), -beta, -alpha, depth - 1); if (v >= beta) return beta; if (v > alpha) alpha = v; }
    return alpha;
  }
  function negamax(st, depth, alpha, beta, ply) {
    nodes++;
    var ms = legal(st);
    if (!ms.length) return inCheck(st) ? -100000 + ply : 0;
    if (st.half >= 100) return 0;
    if (depth <= 0) return quiesce(st, alpha, beta, 3);
    order(ms);
    for (var i = 0; i < ms.length; i++) { var v = -negamax(make(st, ms[i]), depth - 1, -beta, -alpha, ply + 1); if (v >= beta) return beta; if (v > alpha) alpha = v; }
    return alpha;
  }
  // v5.26 Expert: iterative deepening (depth 1, 2, 3...) until the time cap; an unfinished depth is thrown away
  var deadline = 0;
  function negamaxT(st, depth, alpha, beta, ply) {
    if ((++nodes & 255) === 0 && Date.now() > deadline) throw 'time';
    var ms = legal(st);
    if (!ms.length) return inCheck(st) ? -100000 + ply : 0;
    if (st.half >= 100) return 0;
    if (depth <= 0) return quiesce(st, alpha, beta, 4);
    order(ms);
    for (var i = 0; i < ms.length; i++) { var v = -negamaxT(make(st, ms[i]), depth - 1, -beta, -alpha, ply + 1); if (v >= beta) return beta; if (v > alpha) alpha = v; }
    return alpha;
  }
  function bestTimed(st, maxDepth, ms) {
    var moves = order(legal(st)); if (!moves.length) return null;
    var t0 = Date.now(), top = moves[0], reached = 0; deadline = t0 + ms; nodes = 0;
    for (var d = 1; d <= maxDepth; d++) {
      var bestM = null, bestV = -1e9, scored = [];
      try {
        for (var i = 0; i < moves.length; i++) {
          var v = -negamaxT(make(st, moves[i]), d - 1, -1e9, -bestV, 1);
          scored.push([v, moves[i]]); if (v > bestV) { bestV = v; bestM = moves[i]; }
        }
      } catch (e) { if (e !== 'time') throw e; break; }
      top = bestM; reached = d;
      if (bestV > 90000) break;                                   // found a forced mate
      scored.sort(function (a, b) { return b[0] - a[0]; }); moves = scored.map(function (x) { return x[1]; });   // best line first next time
      if (Date.now() - t0 > ms * 0.45) break;                     // the next depth would not finish in time
    }
    bestTimed.depth = reached;
    return top;
  }
  // level 0 = easy (1 ply, noisy), 1 = medium (2 ply), 2 = hard (3 ply + capture tail), 3 = expert (deepening, 2 s)
  function best(st, level) {
    if (level >= 3) return bestTimed(st, 6, 2000);
    var ms = order(legal(st)); if (!ms.length) return null;
    var depth = [1, 2, 3][level] || 1, noise = [90, 25, 0][level], top = null, topV = -1e9;
    nodes = 0;
    for (var i = 0; i < ms.length; i++) {
      var v = level === 0 ? evaluate(make(st, ms[i])) * (st.turn === 'w' ? 1 : -1) : -negamax(make(st, ms[i]), depth - 1, -1e9, 1e9, 1);
      if (level === 0) { var n2 = make(st, ms[i]); if (!legal(n2).length && inCheck(n2)) v = 99999; }    // even easy Rumble takes a mate in one
      v += (Math.random() - 0.5) * 2 * noise;
      if (v > topV) { topV = v; top = ms[i]; }
    }
    return top;
  }
  // v5.33 learn from a loss: for each of `side`'s moves, compare the best move (2-ply + capture tail) with the move played;
  // states[i] is the position before moves[i]. Returns the biggest drop: { i, drop, best, played } or null.
  function moveValues(st) {
    var cap = function (v) { return Math.max(-3000, Math.min(3000, v)); };
    return order(legal(st)).map(function (m) { return [cap(-negamax(make(st, m), 1, -1e9, 1e9, 1)), m]; });
  }
  function mistake(states, moves, side) {
    var worst = null;
    for (var i = 0; i < moves.length; i++) {
      if (states[i].turn !== side) continue;
      var vals = moveValues(states[i]), bestV = -1e9, bestM = null, playedV = null, pm = moves[i];
      vals.forEach(function (x) { if (x[0] > bestV) { bestV = x[0]; bestM = x[1]; } if (x[1].from === pm.from && x[1].to === pm.to && (x[1].promo || '') === (pm.promo || '')) playedV = x[0]; });
      if (playedV == null) continue;
      var drop = bestV - playedV;
      if (!worst || drop > worst.drop) worst = { i: i, drop: drop, best: bestM, played: pm };
    }
    return worst;
  }
  // v5.46 coach: st is the position right after the player's move, opponent to move. Returns the name of the piece on sq
  // if the opponent can take it and come out ahead (it is not defended, or a cheaper piece can take it), else null.
  var PNAME = { n: 'KNIGHT', b: 'BISHOP', r: 'ROOK', q: 'QUEEN', p: 'PAWN' };
  function hanging(st, sq) {
    var p = st.b[sq]; if (!p || p.toLowerCase() === 'k' || VAL[p.toLowerCase()] < 300) return null;
    var caps = legal(st).filter(function (m) { return m.to === sq; }); if (!caps.length) return null;
    var v = VAL[p.toLowerCase()];
    for (var i = 0; i < caps.length; i++) {
      var attacker = st.b[caps[i].from].toLowerCase();
      if (VAL[attacker] < v) return PNAME[p.toLowerCase()];                     // a cheaper piece wins it
      var after = make(st, caps[i]);
      if (!legal(after).some(function (m) { return m.to === sq; })) return PNAME[p.toLowerCase()];   // nobody can take back
    }
    return null;
  }
  function sqName(s) { return 'abcdefgh'[s & 7] + (8 - (s >> 3)); }
  // v5.27 puzzles: moves that mate at once, and first moves that force mate next turn whatever the reply
  function mateMoves(st) { return legal(st).filter(function (m) { var n = make(st, m); return !legal(n).length && inCheck(n); }); }
  function mate2Moves(st) {
    return legal(st).filter(function (m) {
      var n = make(st, m), rep = legal(n); if (!rep.length) return false;          // mate in 1 or stalemate is not a mate-in-2 key
      return rep.every(function (r) { return mateMoves(make(n, r)).length > 0; });
    });
  }
  // v5.28 general "mate in n": first moves after which every reply still allows mate in n-1 (n = 1 is mateMoves)
  function canMate(st, n) {
    if (n <= 1) return mateMoves(st).length > 0;
    return legal(st).some(function (m) { var a = make(st, m), rep = legal(a); if (!rep.length) return inCheck(a); return rep.every(function (r) { return canMate(make(a, r), n - 1); }); });
  }
  function mateNMoves(st, n) {
    if (n <= 1) return mateMoves(st);
    return legal(st).filter(function (m) { var a = make(st, m), rep = legal(a); if (!rep.length) return inCheck(a); return rep.every(function (r) { return canMate(make(a, r), n - 1); }); });
  }
  function fromFen(f) {
    var parts = f.split(' '), b = [];
    parts[0].split('/').forEach(function (r) { for (var i = 0; i < r.length; i++) { var ch = r[i]; if (/\d/.test(ch)) for (var k = 0; k < +ch; k++) b.push(''); else b.push(ch); } });
    var c = parts[2] || '-', e = parts[3] || '-';
    return { b: b, turn: parts[1] || 'w', castle: { K: c.indexOf('K') >= 0, Q: c.indexOf('Q') >= 0, k: c.indexOf('k') >= 0, q: c.indexOf('q') >= 0 }, ep: e === '-' ? -1 : (8 - +e[1]) * 8 + (e.charCodeAt(0) - 97), half: 0, full: 1 };
  }
  // v5.27 mate puzzles, easiest first: [position, mate in N]. Every one is checked by tests/chess.test.js.
  var PUZZLES = [["k7/2Q5/1K6/8/8/8/8/8 w - -", 1], ["k7/7R/8/8/8/8/8/6RK w - -", 1], ["7k/6pp/8/8/8/8/1B6/3Q2K1 w - -", 1], ["6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -", 1], ["6rk/6pp/8/6N1/8/8/8/6K1 w - -", 1], ["r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq -", 1], ["8/3p4/7R/8/K7/8/2R5/k7 w - -", 1], ["8/8/8/2p5/2p1r3/4QN2/3K4/7k w - -", 1], ["8/7K/R7/6pk/8/8/8/6R1 w - -", 1], ["5N2/8/8/5Q2/3p1K1k/3p2r1/8/8 w - -", 1], ["7k/4R3/8/3p4/8/8/R4K2/8 w - -", 1], ["6k1/4Q3/5K2/8/2p1p3/8/8/8 w - -", 1], ["1Q6/8/7k/5K1p/8/4p3/8/8 w - -", 1], ["7k/8/8/5R2/1p6/6R1/8/6K1 w - -", 1], ["6k1/8/3p2K1/1r6/8/7Q/p7/5N2 w - -", 1], ["4k3/1R6/8/8/8/3K4/3p4/2R5 w - -", 1], ["k7/8/2K5/8/8/8/8/7R w - -", 2], ["2Q5/2n5/1K6/pRp5/8/8/8/k7 w - -", 2], ["8/1K6/1Bp5/8/2p4k/5Q2/8/4r3 w - -", 2], ["1R6/8/8/8/p7/8/4R3/k2K4 w - -", 2], ["6k1/8/8/R7/7K/1p6/3R4/8 w - -", 2], ["8/8/5K2/6p1/8/7k/R7/4R3 w - -", 2], ["8/3K1k2/R2p4/6R1/8/8/8/8 w - -", 2], ["8/6k1/2R5/8/2p5/8/6K1/1R6 w - -", 2], ["4R1K1/p4Q2/8/8/5p2/k4n2/8/8 w - -", 2], ["8/4R3/8/8/8/4p3/3R4/3K3k w - -", 2], ["1k6/4B3/2KR4/8/p7/8/8/8 w - -", 2], ["k7/7p/8/5Q2/rBp5/8/5K2/8 w - -", 2], ["3R4/1Q6/K7/5p2/k7/3n4/7p/8 w - -", 2], ["8/2K5/k7/8/5p2/5RR1/8/8 w - -", 2], ["8/1R6/8/5B2/7k/3p1K2/8/8 w - -", 2], ["8/8/8/2Kp4/8/8/6Q1/k7 w - -", 3], ["8/7R/4k3/8/2R5/4K3/8/8 w - -", 3], ["3K4/1k6/8/8/8/Q7/8/8 w - -", 3], ["8/8/3R4/R7/8/6k1/8/5K2 w - -", 3], ["8/2R2pR1/8/6p1/3K4/8/8/k7 w - -", 3], ["7N/3p4/8/8/8/7k/8/2Q1K3 w - -", 3], ["8/p7/8/8/2p2R2/6k1/4K3/2R5 w - -", 3], ["2k5/8/8/8/1K6/8/6R1/1R6 w - -", 3], ["8/8/3R4/8/3p4/k2Kp3/8/2R5 w - -", 3], ["8/8/8/7k/8/5K1p/8/6Q1 w - -", 3],
    // v5.50: 20 more mate-in-1s and 10 more mate-in-2s, appended so saved progress keeps its numbering
    ["8/N7/6K1/5Q2/k1p5/p7/4r3/8 w - -", 1], ["4k3/8/5K2/6p1/8/Q4p2/8/8 w - -", 1], ["1k6/7R/2K5/8/5p2/8/4R3/8 w - -", 1], ["7k/5R2/7p/8/8/K2R4/8/8 w - -", 1], ["4k3/6R1/3p4/8/3K4/8/8/2R5 w - -", 1], ["5K2/7k/6p1/2p5/Q7/8/8/8 w - -", 1], ["8/6R1/4p3/8/1R6/8/k7/5K2 w - -", 1], ["8/3K4/5p2/7k/8/8/5R2/6R1 w - -", 1], ["8/8/4R3/8/Kp6/8/k7/3R4 w - -", 1], ["5R2/8/5K1k/6R1/8/2p5/8/8 w - -", 1], ["3R4/5p2/2K5/8/8/8/5R2/7k w - -", 1], ["8/8/2N5/4pK1k/2p5/5R2/b6B/8 w - -", 1], ["6k1/R7/8/8/8/4R3/p7/7K w - -", 1], ["1R6/5p2/8/4K3/8/3R4/8/k7 w - -", 1], ["2k5/p3K3/8/8/6R1/1R6/8/8 w - -", 1], ["4k3/7Q/2N5/2Kp4/8/5r1p/8/8 w - -", 1], ["8/4K3/8/4R3/8/6R1/3p4/7k w - -", 1], ["2R5/8/8/3p1KR1/8/8/8/7k w - -", 1], ["5Q2/8/1K6/4p3/2r5/2N5/7p/7k w - -", 1], ["K2k4/2p1pR2/2p5/8/6B1/8/8/8 w - -", 1], ["3k4/8/8/1R1K4/8/5R1p/8/8 w - -", 2], ["6R1/8/1p4R1/8/k7/2K5/8/8 w - -", 2], ["8/8/8/5K2/8/2p4k/3R1R2/8 w - -", 2], ["1k6/4Q3/3K4/8/8/8/8/8 w - -", 2], ["2K5/k7/8/p7/6R1/3R4/8/8 w - -", 2], ["6k1/2R1p3/8/5R2/1K6/8/8/8 w - -", 2], ["8/8/8/1K4Q1/8/1Bpp4/8/2r4k w - -", 2], ["8/1k6/7Q/6p1/6p1/8/4R3/5Kn1 w - -", 2], ["7k/Q4n2/2p5/8/1p6/8/8/5KR1 w - -", 2], ["1k5K/1p6/8/4n3/6R1/p7/8/3Q4 w - -", 2]];
  // v5.29 chess rating (Elo): Rumble's levels have fixed ratings; new players move faster (K 40 for the first 10 games, then 24)
  var RUMBLE_R = [600, 900, 1200, 1500];
  function rate(r, opp, score, games) {
    var expect = 1 / (1 + Math.pow(10, (opp - r) / 400)), k = games < 10 ? 40 : 24;
    return Math.max(100, Math.round(r + k * (score - expect)));
  }
  // v5.52 chess clocks: what happens when `side` runs out of time. A loss, unless the other side can't possibly mate
  // (it has only its king, or king and one knight or bishop while the flagged side has only its king): then a draw.
  function flagResult(st, side) {
    var other = { minor: 0, more: 0 }, mine = 0;
    st.b.forEach(function (p) {
      if (!p || p.toLowerCase() === 'k') return;
      var white = p === p.toUpperCase(), isMine = (side === 'w') === white;
      if (isMine) mine++; else if (p.toLowerCase() === 'n' || p.toLowerCase() === 'b') other.minor++; else other.more++;
    });
    if (!other.more && !other.minor) return 'draw';
    if (!other.more && other.minor === 1 && !mine) return 'draw';
    return 'loss';
  }
  function clockText(t) { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  var CLOCKS = [0, 5, 10];   // minutes; 0 = no clock
  // v5.72 resume: a game is saved as its moves from the start; replay rebuilds every position (null if anything is off)
  function snapMoves(mvs) { return mvs.map(function (m) { return [m.from, m.to, m.promo || '']; }); }
  function replay(list, rank) {
    var st = start(rank), hist = [], mvs = [], caps = [0, 0];
    for (var i = 0; i < (list || []).length; i++) {
      var x = list[i], m = legal(st).filter(function (q) { return q.from === x[0] && q.to === x[1] && (q.promo || '') === (x[2] || ''); })[0];
      if (!m) return null;
      if (m.cap) caps[st.turn === 'w' ? 0 : 1]++;
      hist.push(st); mvs.push(m); st = make(st, m);
    }
    return { st: st, hist: hist, mvs: mvs, caps: caps };
  }
  var engine = { rank960: rank960, attacked: attacked, snapMoves: snapMoves, replay: replay, flagResult: flagResult, clockText: clockText, CLOCKS: CLOCKS, hanging: hanging, mistake: mistake, sqName: sqName, RUMBLE_R: RUMBLE_R, rate: rate, puzzles: PUZZLES, canMate: canMate, mateNMoves: mateNMoves, mateMoves: mateMoves, mate2Moves: mate2Moves, fromFen: fromFen, start: start, legal: legal, make: make, perft: perft, status: status, inCheck: inCheck, best: best, bestTimed: bestTimed, depthReached: function () { return bestTimed.depth || 0; }, evaluate: evaluate, nodes: function () { return nodes; } };
  if (typeof window !== 'undefined') window.PCChess = engine;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  // ---------- pieces as little pixel sprites (10 x 10) ----------
  var ART = {
    p: ['..........', '....##....', '...####...', '...####...', '....##....', '...####...', '....##....', '...####...', '..######..', '..######..'],
    r: ['..#.##.#..', '..######..', '..######..', '...####...', '...####...', '...####...', '...####...', '..######..', '.########.', '.########.'],
    n: ['...###....', '..#####...', '.##.####..', '.#######..', '....####..', '...####...', '...####...', '..#####...', '.#######..', '.#######..'],
    b: ['....##....', '...#.##...', '...##.#...', '..######..', '..######..', '...####...', '....##....', '...####...', '..######..', '..######..'],
    q: ['#..#..#..#', '##.####.##', '.########.', '..######..', '...#..#...', '...####...', '...####...', '..######..', '.########.', '.########.'],
    k: ['....##....', '..######..', '....##....', '..######..', '.########.', '..######..', '...####...', '...####...', '..######..', '.########.']
  };
  var SPR = {};
  function sprite(p) {
    if (SPR[p]) return SPR[p];
    var cv = document.createElement('canvas'); cv.width = 12; cv.height = 12; var g = cv.getContext('2d'), a = ART[p.toLowerCase()], w = white(p);
    var body = w ? '#f7c936' : '#5b3a86', light = w ? '#fff0a0' : '#9d7ad0', edge = w ? '#5a4208' : '#f0e6ff';
    for (var y = 0; y < 10; y++) for (var x = 0; x < 10; x++) if (a[y][x] === '#') { g.fillStyle = edge; g.fillRect(x, y + 1, 3, 3); }
    for (y = 0; y < 10; y++) for (x = 0; x < 10; x++) if (a[y][x] === '#') { g.fillStyle = (y < 2 || (a[y][x - 1] !== '#')) ? light : body; g.fillRect(x + 1, y + 1, 1, 1); }
    SPR[p] = cv; return cv;
  }
  engine.sprite = sprite;   // v5.31: shared with Opening School
  var LV = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'];
  var VALUE_ORDER = 'qrbnp';
  function btns() {
    return [{ y: 96, t: '1 PLAYER EASY', s: 'RUMBLE IS STILL LEARNING', m: 1, lv: 0, col: '#7dff8a' }, { y: 142, t: '1 PLAYER MEDIUM', s: 'RUMBLE THINKS AHEAD', m: 1, lv: 1, col: '#f7c936' },
      { y: 188, t: '1 PLAYER HARD', s: 'RUMBLE AT FULL POWER', m: 1, lv: 2, col: '#ff8a5a' }, { y: 234, t: '1 PLAYER EXPERT', s: 'RUMBLE THINKS FOR 2 SECONDS', m: 1, lv: 3, col: '#ff5a8a' },
      { y: 292, t: '2 PLAYERS', s: 'PASS THE PHONE', m: 2, lv: 0, col: '#7ec8ff' }];
  }
  PCMini.reg({
    id: 'chess', name: 'Block Chess', cat: 'brain', medals: [400, 1100, 1700], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Real chess with block pieces! Play Rumble from Easy to Expert, as gold or purple, or pass the phone to a friend. Tap a piece, then tap where it goes.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      g.imageSmoothingEnabled = false; g.drawImage(sprite('k'), 12, 4, 11, 11); g.drawImage(sprite('Q'), 32, 24, 11, 11); g.drawImage(sprite('N'), 42, 24, 11, 11); g.drawImage(sprite('r'), 2, 4, 11, 11);
    },
    make: function (c) {
      var W = c.W, H = c.H, CS = 38, OX = 8, OY = 64, E = window.PCChess;
      var DM = window.PCDuelMode, st = E.start(), moves = E.legal(st), sel = -1, last = null, mode = DM ? DM.start('chess') : 0, lv = DM && DM.hard.chess != null ? +DM.hard.chess : 0;
      var me = DM && DM.hard.chessSide === 'b' ? 'b' : 'w';       // v5.26: the side the player takes against Rumble
      var clockMin = DM && CLOCKS.indexOf(+DM.hard.clock) >= 0 ? +DM.hard.clock : 0, clk = { w: 0, b: 0 };   // v5.52 clocks (seconds left)
      var shuffleN = -1;   // v5.96: the 960 number of this game's back rank, -1 = normal start
      function shuffleOn() { return !!(DM && DM.hard.chessShuffle); }
      var think = 0, played = 0, caps = [0, 0], over = false, hist = [], mvs = [], promoPick = null, rev = null;   // v5.33 mvs = moves played, rev = loss review
      var SV = window.PacCraft && window.PacCraft.save ? window.PacCraft.save() : {};
      var CR = SV.chessR = SV.chessR || { r: 800, games: 0, streak: 0, streakLv: -1, best: 800, wins: [0, 0, 0, 0] };   // v5.29 rating record
      function keep() {   // v5.72: save the unfinished 1-player game (cleared when it ends)
        if (mode !== 1) return;
        SV.chessGame = over ? null : { v: 1, lv: lv, me: me, clock: clockMin, clk: { w: Math.round(clk.w), b: Math.round(clk.b) }, moves: E.snapMoves(mvs), at: Date.now(), rank: shuffleN >= 0 ? shuffleN : null };
        if (window.PacCraft && PacCraft.persist) PacCraft.persist();
      }
      var saved = SV.chessGame && SV.chessGame.v === 1 && SV.chessGame.moves && SV.chessGame.moves.length ? SV.chessGame : null;
      function resume() {
        var sn = saved.rank != null && saved.rank >= 0 && saved.rank < 960 ? +saved.rank : -1;
        var r = E.replay(saved.moves, sn >= 0 ? E.rank960(sn) : null); if (!r) { SV.chessGame = null; saved = null; c.say('COULD NOT LOAD', 'THAT GAME', 1.2); return; }
        mode = 1; lv = saved.lv; me = saved.me === 'b' ? 'b' : 'w'; clockMin = saved.clock || 0;
        if (DM) { DM.last.chess = 1; DM.hard.chess = lv; DM.hard.chessSide = me; DM.hard.clock = clockMin; }
        shuffleN = sn; st = r.st; hist = r.hist; mvs = r.mvs; caps = r.caps; played = mvs.length; last = mvs[mvs.length - 1] || null; moves = E.legal(st);
        clk.w = saved.clk ? saved.clk.w : clockMin * 60; clk.b = saved.clk ? saved.clk.b : clockMin * 60;
        if (st.turn !== me) think = 0.8;
        c.fx('click'); c.say('GAME RESUMED', 'MOVE ' + (Math.floor(played / 2) + 1), 1.2);
      }
      function rated(score) {
        SV.chessGame = null;   // v5.72: a finished game is no longer resumable        // after a 1-player game: update the rating and the win streak, return lines for the result card
        if (mode !== 1) return [];
        var old = CR.r; CR.r = E.rate(CR.r, E.RUMBLE_R[lv], score, CR.games); CR.games++; CR.best = Math.max(CR.best, CR.r);
        if (score === 1 && clockMin > 0 && lv >= 2) CR.clockWins = (CR.clockWins || 0) + 1;   // v5.55 for the Beat the Clock trophy
        if (score === 1) { CR.wins[lv] = (CR.wins[lv] || 0) + 1; CR.streak = CR.streakLv === lv ? CR.streak + 1 : 1; CR.streakLv = lv; } else { CR.streak = 0; CR.streakLv = -1; }
        if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        var out = [['Chess rating', old + ' to ' + CR.r + ' (' + (CR.r >= old ? '+' : '') + (CR.r - old) + ')']];
        if (CR.streak >= 2 && lv < 3) out.push(['Next', '2 wins in a row - try ' + LV[lv + 1] + '!']);
        return out;
      }
      var flip = function () { return mode === 1 && me === 'b'; };   // the player's pieces are always at the bottom
      function vs(s) { return flip() ? 63 - s : s; }                 // board square <-> screen square
      function name(sd) { return mode === 1 ? (sd === me ? 'YOU' : 'RUMBLE') : (sd === 'w' ? 'GOLD' : 'PURPLE'); }
      function timed() { return mode === 1 && clockMin > 0; }
      function begin() {
        if (shuffleOn()) { do { shuffleN = Math.floor(Math.random() * 960); } while (shuffleN === 518); } else shuffleN = -1;   // v5.96
        st = E.start(shuffleN >= 0 ? E.rank960(shuffleN) : null); moves = E.legal(st); hist = []; mvs = [];
        if (shuffleN >= 0) c.say('SHUFFLE START', 'POSITION ' + shuffleN + ' - NO CASTLING', 1.6);
        clk.w = clk.b = clockMin * 60; if (mode === 1 && me === 'b') think = 0.6; }
      if (mode) begin();
      function finish(res, loser) {
        over = true;
        var winner = loser === 'w' ? 'b' : 'w', youWin = mode === 1 && winner === me;
        if (res === 'mate' && mode === 1 && !youWin) {     // v5.33: a loss to Rumble opens the review first
          c.fx('death');
          var mk = E.mistake(hist, mvs, me), endLines = [['Level', LV[lv] + (me === 'b' ? ' AS PURPLE' : '')]];
          if (mk && mk.drop >= 60) endLines.push(['Biggest slip', 'move ' + (Math.floor(mk.i / 2) + 1) + ' ' + E.sqName(mk.played.from) + '-' + E.sqName(mk.played.to) + ', better ' + E.sqName(mk.best.from) + '-' + E.sqName(mk.best.to)]);
          endLines = endLines.concat(rated(0));
          rev = { mk: mk && mk.drop >= 60 ? mk : null, k: mk && mk.drop >= 60 ? mk.i : hist.length, states: hist.concat([st]), lines: endLines, title: 'CHECKMATE! RUMBLE WINS!' };
          c.say('CHECKMATE!', rev.mk ? 'LETS FIND YOUR SLIP' : 'GOOD FIGHT', 1.6);
          return;
        }
        if (res === 'mate') {
          c.fx(youWin || mode === 2 ? 'extralife' : 'death');
          if (youWin) { c.add(500 * (lv + 1), W / 2, H / 2, '#ffe680'); c.ore('diamond', W / 2, H / 2 - 30); }
          c.end(mode === 1 ? youWin : true, 'CHECKMATE! ' + name(winner) + (youWin ? ' WIN!' : ' WINS!'), [['Level', mode === 1 ? LV[lv] + (me === 'b' ? ' AS PURPLE' : '') : '2 players']].concat(rated(youWin ? 1 : 0)), { winner: winner === 'w' ? 0 : 1 });
        } else {
          if (mode === 1) c.add(150 * (lv + 1), W / 2, H / 2, '#7ec8ff');
          c.end(false, 'DRAW - ' + ({ stalemate: 'STALEMATE', fifty: '50 MOVE RULE', material: 'NOT ENOUGH PIECES' })[res], [['Level', mode === 1 ? LV[lv] : '2 players']].concat(rated(0.5)));
        }
      }
      function flagged(side) {      // v5.52: a clock reached zero
        over = true; clk[side] = 0; think = 0; promoPick = null;
        var res = flagResult(st, side), youWin = side !== me, lvl = ['Level', LV[lv] + (me === 'b' ? ' AS PURPLE' : '') + ' - ' + clockMin + ' MIN'];
        if (res === 'draw') { c.add(150 * (lv + 1), W / 2, H / 2, '#7ec8ff'); c.end(false, 'DRAW - OUT OF TIME', [lvl, ['Flag', name(side) + ' ran out but no mate was possible']].concat(rated(0.5))); return; }
        if (youWin) { c.fx('extralife'); c.add(500 * (lv + 1), W / 2, H / 2, '#ffe680'); c.ore('diamond', W / 2, H / 2 - 30); }
        else c.fx('death');
        c.end(youWin, youWin ? 'RUMBLE RAN OUT OF TIME! YOU WIN!' : 'OUT OF TIME! RUMBLE WINS!', [lvl, ['Flag', youWin ? 'Rumble ran out of time' : 'your clock ran out']].concat(rated(youWin ? 1 : 0)));
      }
      function play(m) {
        hist.push(st); mvs.push(m);
        var who = st.turn, vt = vs(m.to); st = E.make(st, m); last = m; sel = -1; played++;
        if (m.cap) {
          caps[who === 'w' ? 0 : 1]++; c.fx('bonk'); c.K.burst(OX + (vt & 7) * CS + 19, OY + (vt >> 3) * CS + 19, who === 'w' ? '#ffe680' : '#c9a0ff', 10, 150);
          if (mode === 1 && who === me) c.add(Math.round({ p: 10, n: 30, b: 30, r: 50, q: 90 }[m.cap.toLowerCase()] * (lv + 1)), OX + (vt & 7) * CS + 19, OY + (vt >> 3) * CS, '#ffe680');
        } else c.fx(m.castle ? 'place' : 'click');
        if (m.promo) { c.say('PROMOTED!', null, 0.9); c.fx('extralife'); }
        moves = E.legal(st);
        var res = E.status(st);
        if (res) { finish(res, st.turn); return; }
        if (E.inCheck(st)) { c.say('CHECK!', null, 0.9); c.buzz([20, 30, 20]); }
        keep();
        if (mode === 1 && st.turn !== me) {
          think = 0.45;
          if (who === me && lv <= 1 && coachOn()) { var hp = E.hanging(st, m.to); if (hp) { c.say('CAREFUL!', 'YOUR ' + hp + ' CAN BE TAKEN', 1.8); think = 1.8; c.fx('nope'); } }   // v5.46 coach tip
        }
      }
      function sqAt(x, y) { var cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); return cx >= 0 && cx < 8 && cy >= 0 && cy < 8 ? vs(cy * 8 + cx) : -1; }
      var undoY = OY + 8 * CS + 6;
      function tapRev(x, y) {     // v5.33 review buttons under the board: BACK SLIP NEXT DONE
        if (y < undoY - 2 || y > undoY + 26) return;
        var b = Math.floor((x - 8) / ((W - 16) / 4)), n = rev.states.length - 1;
        if (b === 0 && rev.k > 0) rev.k--; else if (b === 1 && rev.mk) rev.k = rev.mk.i; else if (b === 2 && rev.k < n) rev.k++;
        else if (b === 3) { rev.done = true; c.end(false, rev.title, rev.lines, { winner: me === 'w' ? 1 : 0 }); return; }
        c.fx('click');
      }
      function tapBoard(x, y) {
        if (rev) { if (!rev.done) tapRev(x, y); return; }
        if (over || (mode === 1 && st.turn !== me) || think > 0) return;
        if (promoPick) {                                    // v5.26 promotion picker: four pieces in a row across the middle
          var i = Math.floor((x - (W / 2 - 2 * 46)) / 46);
          if (y > H / 2 - 30 && y < H / 2 + 30 && i >= 0 && i < 4) { var want = VALUE_ORDER[i]; var m = promoPick.filter(function (mv) { return mv.promo.toLowerCase() === want; })[0]; promoPick = null; if (m) play(m); }
          else promoPick = null;
          return;
        }
        if (mode === 1 && y > undoY - 2 && y < undoY + 22 && x > W - 96 && hist.length >= 2) { st = hist[hist.length - 2]; hist.length -= 2; mvs.length -= 2; moves = E.legal(st); last = null; sel = -1; c.fx('click'); keep(); return; }
        var s = sqAt(x, y);
        if (s < 0) { sel = -1; return; }
        if (sel >= 0) {
          var pick = moves.filter(function (m) { return m.from === sel && m.to === s; });
          if (pick.length > 1) { promoPick = pick; c.fx('click'); return; }
          if (pick.length) { play(pick[0]); return; }
        }
        if (moves.some(function (m) { return m.from === s; })) { sel = s; c.fx('click'); } else { if (st.b[s]) c.fx('nope'); sel = -1; }
      }
      // pieces each side has taken, from what is missing on the board (a promoted pawn can make this off by one; fine for a tray)
      function taken() {
        var start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, have = { P: 0, N: 0, B: 0, R: 0, Q: 0, p: 0, n: 0, b: 0, r: 0, q: 0 }, out = { w: [], b: [] };
        st.b.forEach(function (p) { if (p && have[p] != null) have[p]++; });
        VALUE_ORDER.split('').forEach(function (t) {
          for (var k = have[t]; k < start[t]; k++) out.w.push(t);                       // black pieces gold has taken
          for (var j = have[t.toUpperCase()]; j < start[t]; j++) out.b.push(t.toUpperCase());
        });
        return out;
      }
      function drawRev(g) {      // v5.33: step through the lost game; the slip is red, the better move green
        var S = rev.states[rev.k], n = rev.states.length - 1, atSlip = rev.mk && rev.k === rev.mk.i, prev = rev.k > 0 ? mvs[rev.k - 1] : null;
        for (var v = 0; v < 64; v++) {
          var s = vs(v), x = OX + (v & 7) * CS, y = OY + (v >> 3) * CS;
          g.fillStyle = ((v & 7) + (v >> 3)) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(x, y, CS, CS);
          if (!atSlip && prev && (s === prev.from || s === prev.to)) { g.fillStyle = 'rgba(255,230,128,0.35)'; g.fillRect(x, y, CS, CS); }
          if (atSlip && (s === rev.mk.played.from || s === rev.mk.played.to)) { g.fillStyle = 'rgba(255,60,60,0.5)'; g.fillRect(x, y, CS, CS); }
          if (atSlip && (s === rev.mk.best.from || s === rev.mk.best.to)) { g.fillStyle = 'rgba(80,230,110,' + (0.4 + Math.sin(c.time * 5) * 0.15) + ')'; g.fillRect(x, y, CS, CS); }
          if (S.b[s]) g.drawImage(sprite(S.b[s]), x + 1, y + 1, CS - 2, CS - 2);
        }
        g.strokeStyle = '#1a1420'; g.lineWidth = 3; g.strokeRect(OX - 1.5, OY - 1.5, CS * 8 + 3, CS * 8 + 3);
        c.text(g, 'REVIEW ' + rev.k + ' / ' + n, 8, 26, 2, '#ffe680');
        var t2 = atSlip ? 'RED: YOU PLAYED ' + E.sqName(rev.mk.played.from).toUpperCase() + '-' + E.sqName(rev.mk.played.to).toUpperCase() + '   GREEN: BETTER ' + E.sqName(rev.mk.best.from).toUpperCase() + '-' + E.sqName(rev.mk.best.to).toUpperCase()
          : rev.mk ? 'TAP SLIP TO SEE YOUR BIGGEST MISTAKE' : 'NO BIG SLIP - RUMBLE JUST PLAYED WELL';
        c.text(g, t2, 8, 48, 1, atSlip ? '#fff' : '#bbb');
        var bw = (W - 16) / 4, labels = ['BACK', 'SLIP', 'NEXT', 'DONE'];
        labels.forEach(function (l, i) {
          var on = i === 3 || (i === 1 ? !!rev.mk : i === 0 ? rev.k > 0 : rev.k < n);
          g.fillStyle = i === 3 ? '#3f9a4a' : i === 1 ? '#a3342a' : '#3a2f48'; if (!on) g.fillStyle = '#241c2e';
          g.fillRect(8 + i * bw + 2, undoY - 2, bw - 4, 26); c.ctext(g, l, 8 + i * bw + bw / 2, undoY + 4, 2, on ? '#fff' : '#555');
        });
      }
      var chooseSide = function (y) { return y >= 352 && y <= 384; };
      function coachOn() { return !(DM && DM.hard.coach === false); }   // v5.46: coach tips on Easy and Medium, on unless switched off
      return {
        tap: function (x, y) {
          if (!mode) {
            if (saved && y >= 40 && y <= 86 && x > 24 && x < W - 24) { resume(); return; }
            if (chooseSide(y)) {
              if (x >= W / 2) { if (DM) DM.hard.chessShuffle = !shuffleOn(); c.fx('click'); return; }   // v5.96 SHUFFLE START
              me = me === 'w' ? 'b' : 'w'; if (DM) DM.hard.chessSide = me; c.fx('click'); return;
            }
            if (y >= 388 && y <= 412) {
              if (x < W / 2) { if (DM) DM.hard.coach = !coachOn(); }
              else { clockMin = CLOCKS[(CLOCKS.indexOf(clockMin) + 1) % CLOCKS.length]; if (DM) DM.hard.clock = clockMin; }   // v5.52
              c.fx('click'); return;
            }
            var hit = null; btns().forEach(function (b) { if (y >= b.y && y <= b.y + 40 && x > 24 && x < W - 24) hit = b; });
            if (hit) { mode = hit.m; lv = hit.lv; if (DM) { DM.last.chess = mode; DM.hard.chess = lv; DM.hard.chessSide = me; } c.fx('click'); begin(); }
            return;
          }
          tapBoard(x, y);
        },
        a: function () { if (!mode) { mode = 1; lv = 0; if (DM) { DM.last.chess = 1; DM.hard.chess = 0; } begin(); } },
        lines: function () { return [['Moves', played], [mode === 1 ? 'Pieces you took' : 'Gold took', caps[me === 'w' || mode === 2 ? 0 : 1]], [mode === 1 ? 'Pieces Rumble took' : 'Purple took', caps[me === 'w' || mode === 2 ? 1 : 0]]]; },
        label: function () { return mode === 1 ? 'VS ' + LV[lv] : mode === 2 ? '2 PLAYERS' : ''; },
        update: function (dt) {
          if (!mode || over || rev) return;
          if (timed()) { clk[st.turn] -= dt; if (clk[st.turn] <= 0) { flagged(st.turn); return; } }
          if (think > 0) {
            think -= dt;
            if (think <= 0 && mode === 1 && st.turn !== me) {
              var t0 = Date.now(), m = E.best(st, lv);
              if (timed()) { clk[st.turn] -= (Date.now() - t0) / 1000; if (clk[st.turn] <= 0) { flagged(st.turn); return; } }   // Rumble's thinking time comes off its clock
              if (m) { if (m.promo && m.promo.toLowerCase() !== 'q') m = moves.filter(function (x) { return x.from === m.from && x.to === m.to && x.promo && x.promo.toLowerCase() === 'q'; })[0] || m; play(m); }
            }
          }
        },
        draw: function (g) {
          g.fillStyle = '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          if (!mode) {
            c.ctext(g, 'BLOCK CHESS', W / 2, saved ? 14 : 28, 3, '#ffe680');
            if (saved) {   // v5.72: carry on the last unfinished game against Rumble
              g.fillStyle = '#1a1420'; g.fillRect(24, 44, W - 48, 40); g.fillStyle = '#c9a0ff'; g.fillRect(27, 47, W - 54, 34); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(27, 73, W - 54, 8);
              c.ctext(g, 'RESUME GAME', W / 2, 51, 2, '#1a1420'); c.ctext(g, 'VS ' + LV[saved.lv] + ' AS ' + (saved.me === 'b' ? 'PURPLE' : 'GOLD') + ' - MOVE ' + (Math.floor(saved.moves.length / 2) + 1) + (saved.clock ? ' - ' + saved.clock + ' MIN' : ''), W / 2, 70, 1, '#1a1420');
              c.ctext(g, 'OR START A NEW GAME - RATING ' + CR.r, W / 2, 88, 1, '#9fd4ff');
            } else { c.ctext(g, 'YOUR CHESS RATING ' + CR.r + (CR.games ? '' : ' - NEW'), W / 2, 56, 1, '#9fd4ff'); c.ctext(g, 'WHO IS PLAYING?', W / 2, 72, 2, '#fff'); }
            var sug = CR.streak >= 2 && CR.streakLv < 3 ? CR.streakLv + 1 : -1;
            btns().forEach(function (b) { g.fillStyle = '#1a1420'; g.fillRect(24, b.y, W - 48, 40); g.fillStyle = b.col; g.fillRect(27, b.y + 3, W - 54, 34); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(27, b.y + 29, W - 54, 8); c.ctext(g, b.t, W / 2, b.y + 7, 2, '#1a1420'); c.ctext(g, b.s, W / 2, b.y + 26, 1, '#1a1420'); });
            btns().forEach(function (b) { if (b.m === 1 && b.lv === sug) { g.fillStyle = '#1a1420'; g.fillRect(W - 84, b.y - 8, 56, 18); g.fillStyle = '#fff'; g.fillRect(W - 82, b.y - 6, 52, 14); c.ctext(g, 'NEXT!', W - 56, b.y - 3, 1, '#c0302a'); } });   // suggested level after 2 wins in a row
            g.fillStyle = '#2a2236'; g.fillRect(24, 352, W / 2 - 28, 32); g.fillStyle = shuffleOn() ? '#5a3a8a' : '#2a2236'; g.fillRect(W / 2 + 4, 352, W / 2 - 28, 32);
            g.drawImage(sprite(me === 'w' ? 'K' : 'k'), 28, 356, 24, 24);
            c.ctext(g, 'YOU PLAY ' + (me === 'w' ? 'GOLD' : 'PURPLE'), W / 4 + 22, 358, 1, me === 'w' ? '#ffe680' : '#c9a0ff');
            c.ctext(g, 'TAP TO SWAP', W / 4 + 22, 372, 1, '#888');
            c.ctext(g, 'SHUFFLE START: ' + (shuffleOn() ? 'ON' : 'OFF'), 3 * W / 4 - 12, 358, 1, shuffleOn() ? '#ffe680' : '#888');
            c.ctext(g, 'MIXED-UP BACK ROW', 3 * W / 4 - 12, 372, 1, shuffleOn() ? '#fff' : '#888');
            g.fillStyle = '#2a2236'; g.fillRect(24, 390, W / 2 - 28, 20); g.fillRect(W / 2 + 4, 390, W / 2 - 28, 20);
            c.ctext(g, 'COACH TIPS: ' + (coachOn() ? 'ON' : 'OFF'), W / 4 + 12, 396, 1, coachOn() ? '#7dff8a' : '#888');
            c.ctext(g, 'CLOCK: ' + (clockMin ? clockMin + ' MIN' : 'OFF'), 3 * W / 4 - 12, 396, 1, clockMin ? '#ffe680' : '#888');
            return;
          }
          if (rev) { drawRev(g); return; }
          var kingSq = -1; if (E.inCheck(st)) for (var i = 0; i < 64; i++) if (st.b[i] === (st.turn === 'w' ? 'K' : 'k')) kingSq = i;
          for (var v = 0; v < 64; v++) {
            var s = vs(v), x = OX + (v & 7) * CS, y = OY + (v >> 3) * CS;
            g.fillStyle = ((v & 7) + (v >> 3)) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(x, y, CS, CS);
            if (last && (s === last.from || s === last.to)) { g.fillStyle = 'rgba(255,230,128,0.35)'; g.fillRect(x, y, CS, CS); }
            if (s === kingSq) { g.fillStyle = 'rgba(255,60,60,0.55)'; g.fillRect(x, y, CS, CS); }
            if (s === sel) { g.strokeStyle = '#7dff8a'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, CS - 3, CS - 3); }
            if (st.b[s]) g.drawImage(sprite(st.b[s]), x + 1, y + 1, CS - 2, CS - 2);
          }
          if (sel >= 0) moves.forEach(function (m) {
            if (m.from !== sel) return; var vt = vs(m.to), x2 = OX + (vt & 7) * CS, y2 = OY + (vt >> 3) * CS;
            g.fillStyle = m.cap ? 'rgba(255,90,60,0.55)' : 'rgba(125,255,138,0.6)';
            if (m.cap) { g.fillRect(x2, y2, CS, 4); g.fillRect(x2, y2 + CS - 4, CS, 4); g.fillRect(x2, y2, 4, CS); g.fillRect(x2 + CS - 4, y2, 4, CS); } else g.fillRect(x2 + 14, y2 + 14, 10, 10);
          });
          g.strokeStyle = '#1a1420'; g.lineWidth = 3; g.strokeRect(OX - 1.5, OY - 1.5, CS * 8 + 3, CS * 8 + 3);
          var turnTxt = over ? '' : mode === 2 ? (st.turn === 'w' ? 'GOLD' : 'PURPLE') + ' TO MOVE' : st.turn === me ? 'YOUR MOVE' : 'RUMBLE IS THINKING...';
          c.text(g, turnTxt, 8, 26, 2, st.turn === 'w' ? '#ffe680' : '#c9a0ff');
          if (mode === 1) c.mon(g, 'rumble', W - 34, 22, 24, st.turn !== me ? 2 : 1);
          // captured-pieces tray: the opponent's take sits above the board, yours below
          var tk = taken(), topSide = flip() ? 'w' : 'b', botSide = flip() ? 'b' : 'w';
          tk[topSide].forEach(function (p, k) { g.drawImage(sprite(p), 8 + k * 13, 46, 14, 14); });
          tk[botSide].forEach(function (p, k) { g.drawImage(sprite(p), 8 + k * 13, undoY + 2, 14, 14); });
          if (!tk[botSide].length) c.text(g, 'TAP A PIECE - THEN A GREEN SQUARE', 8, undoY + 6, 1, '#999');
          if (timed()) {      // v5.52: Rumble's clock top right, yours bottom right
            var op = me === 'w' ? 'b' : 'w', ct = function (sd) { return clk[sd] < 30 && st.turn === sd && !over ? (Math.floor(c.time * 4) % 2 ? '#ff5a5a' : '#fff') : st.turn === sd && !over ? '#fff' : '#777'; };
            var t1 = clockText(clk[op]), t2 = clockText(clk[me]);
            c.text(g, t1, W - 8 - PCTex.textWidth(t1, 2), 47, 2, ct(op)); c.text(g, t2, W - 8 - PCTex.textWidth(t2, 2), undoY + 24, 2, ct(me));
          }
          if (mode === 1 && hist.length >= 2 && !over && st.turn === me) { g.fillStyle = '#3a2f48'; g.fillRect(W - 96, undoY - 2, 88, 22); c.ctext(g, 'UNDO', W - 52, undoY + 2, 2, '#fff'); }
          if (promoPick) {
            g.fillStyle = 'rgba(10,6,16,0.8)'; g.fillRect(0, H / 2 - 52, W, 104); c.ctext(g, 'PROMOTE TO', W / 2, H / 2 - 46, 2, '#fff');
            for (var q = 0; q < 4; q++) { var px = W / 2 - 2 * 46 + q * 46; g.fillStyle = '#d9c39a'; g.fillRect(px + 2, H / 2 - 24, 42, 46); g.drawImage(sprite(st.turn === 'w' ? VALUE_ORDER[q].toUpperCase() : VALUE_ORDER[q]), px + 4, H / 2 - 22, 38, 38); }
          }
        }
      };
    }
  });

  // ---------- v5.27 Mate Puzzles: find the checkmate. Mate in 1 first, then mate in 2. ----------
  PCMini.reg({
    id: 'chesspuz', name: 'Mate Puzzles', cat: 'brain', medals: [600, 2000, 4500], music: 'meadow', lives: 3, noLevel: true,
    w: 320, h: 420,
    blurb: 'Chess puzzles! Find the moves that checkmate Rumble: mate in 1, 2, then 3. Solve them to unlock more and replay any for 3 stars. A wrong move costs a heart.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      g.imageSmoothingEnabled = false; g.drawImage(sprite('k'), 2, 4, 11, 11); g.drawImage(sprite('Q'), 22, 14, 11, 11); g.drawImage(sprite('K'), 22, 34, 11, 11);
      PCTex.drawText(g, '?', 50, 2, 2, '#ff8a5a', '#000');
    },
    make: function (c) {
      var W = c.W, H = c.H, CS = 38, OX = 8, OY = 64, E = window.PCChess, P = E.puzzles;
      var SV = window.PacCraft && window.PacCraft.save ? window.PacCraft.save() : {};
      var prog = SV.chessPuz = SV.chessPuz || { solved: 0, stars: {} };     // solved = how many puzzles in a row are done
      var idx = Math.min(prog.solved, P.length - 1), st, moves, sel = -1, last = null, made = 0, stars = 3, hintOn = false, wait = 0, solvedNow = 0, done = false, flash = 0, goodCache = null, picking = true, replyDue = false;   // v5.28: picking = the puzzle grid is showing
      function load(i) {
        idx = i; st = E.fromFen(P[i][0]); moves = E.legal(st); sel = -1; last = null; made = 0; stars = 3; hintOn = false; wait = 0; goodCache = null; replyDue = false; picking = false;
        c.say('PUZZLE ' + (i + 1), 'MATE IN ' + P[i][1], 1.4);
      }
      var GY = 96;   // top of the puzzle grid
      function left() { return P[idx][1] - made; }     // how many of your moves are still to come, mate included
      function good() {      // the moves that keep the puzzle on track right now (worked out once per position)
        if (!goodCache) goodCache = E.mateNMoves(st, left());
        return goodCache;
      }
      function solved() {
        var pts = 100 * stars * P[idx][1]; c.add(pts, W / 2, H / 2, '#ffe680'); c.fx('extralife'); c.buzz([30, 40, 30]);
        prog.stars[idx] = Math.max(prog.stars[idx] || 0, stars); if (idx >= prog.solved) prog.solved = idx + 1;
        if (stars === 3) c.ore(c.pick(['gold', 'diamond', 'iron']), W / 2, H / 2 - 40);
        solvedNow++; if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        c.say('CHECKMATE!', stars === 3 ? 'PERFECT - 3 STARS' : stars + (stars === 1 ? ' STAR' : ' STARS'), 1.6);
        done = idx + 1 >= P.length && prog.solved >= P.length; wait = 1.8;
      }
      function tryMove(m) {
        var ok = good().some(function (g) { return g.from === m.from && g.to === m.to && (g.promo || '') === (m.promo || ''); });
        if (!ok) {
          stars = Math.max(1, stars - 1); flash = 0.5; sel = -1; c.fx('nope');
          if (c.hit(OX + 4 * CS, OY + 4 * CS)) return;
          c.say('NOT THAT ONE', 'TRY AGAIN', 1); return;
        }
        st = E.make(st, m); last = m; sel = -1; moves = E.legal(st); goodCache = null; c.fx(m.cap ? 'bonk' : 'click');
        if (!moves.length && E.inCheck(st)) { solved(); return; }
        // longer mates: Rumble picks the reply that leaves you the fewest winning moves, then it is your move again
        made++; replyDue = true; wait = 0.7;
      }
      function rumbleReply() {
        var reps = E.legal(st), best = null, bv = 1e9;
        reps.forEach(function (r) { var n = E.mateNMoves(E.make(st, r), left()).length; if (n < bv) { bv = n; best = r; } });
        st = E.make(st, best); last = best; moves = E.legal(st); goodCache = null; replyDue = false; c.fx(best.cap ? 'shieldhit' : 'click');
        c.say(left() === 1 ? 'NOW MATE HIM!' : 'MATE IN ' + left() + ' NOW', null, 1);
      }
      return {
        tap: function (x, y) {
          if (picking) {
            if (y >= 40 && y <= 78 && x > 24 && x < W - 24) { c.fx('click'); load(Math.min(prog.solved, P.length - 1)); return; }
            var gi = Math.floor((x - 16) / 36) + 8 * Math.floor((y - GY) / 32);   // v5.50: 8 across so 71 puzzles fit
            if (x >= 16 && x < 16 + 8 * 36 && y >= GY && gi >= 0 && gi < P.length) { if (gi <= prog.solved) { c.fx('click'); load(gi); } else c.fx('nope'); }
            return;
          }
          if (wait > 0 || done) return;
          if (y > OY + 8 * CS + 4 && x > W - 96) { if (!hintOn) { hintOn = true; stars = Math.max(1, stars - 1); c.fx('click'); } return; }   // HINT costs a star
          var cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); if (cx < 0 || cx > 7 || cy < 0 || cy > 7) { sel = -1; return; }
          var s = cy * 8 + cx;
          if (sel >= 0) { var pick = moves.filter(function (m) { return m.from === sel && m.to === s; }); if (pick.length) { tryMove(pick.filter(function (m) { return !m.promo || m.promo === 'Q'; })[0] || pick[0]); return; } }
          if (moves.some(function (m) { return m.from === s; })) { sel = s; c.fx('click'); } else sel = -1;
        },
        lines: function () { return [['Puzzles solved', solvedNow], ['Unlocked', Math.min(prog.solved + 1, P.length) + ' / ' + P.length]]; },
        label: function () { return picking ? 'PICK A PUZZLE' : 'PUZZLE ' + (idx + 1) + '/' + P.length; },
        update: function (dt) {
          if (flash > 0) flash -= dt;
          if (wait > 0) {
            wait -= dt; if (wait > 0) return;
            if (done) { c.end(true, 'ALL ' + P.length + ' PUZZLES SOLVED!'); return; }
            if (replyDue && moves.length && st.turn === 'b') { rumbleReply(); return; }
            load(idx + 1 < P.length ? idx + 1 : Math.min(prog.solved, P.length - 1));
          }
        },
        draw: function (g) {
          g.fillStyle = flash > 0 ? '#3a1420' : '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          if (picking) {      // v5.28 puzzle grid: replay any unlocked puzzle, see its stars
            var next = Math.min(prog.solved, P.length - 1), tot = 0; Object.keys(prog.stars).forEach(function (k) { tot += prog.stars[k]; });
            g.fillStyle = '#1a1420'; g.fillRect(24, 40, W - 48, 38); g.fillStyle = '#7dff8a'; g.fillRect(27, 43, W - 54, 32);
            c.ctext(g, prog.solved >= P.length ? 'ALL SOLVED - PLAY 1 AGAIN' : 'CONTINUE - PUZZLE ' + (next + 1), W / 2, 52, 2, '#1a1420');
            c.text(g, 'STARS ' + tot + ' / ' + P.length * 3, 16, 82, 1, '#ffe680'); c.text(g, 'GREEN 1 - BLUE 2 - RED 3 MOVES', 120, 82, 1, '#999');
            P.forEach(function (pz, i) {
              var gx = 16 + (i % 8) * 36, gy = GY + Math.floor(i / 8) * 32, open = i <= prog.solved;
              g.fillStyle = !open ? '#2a2236' : ['#3f9a4a', '#3f6fc0', '#c04a4a'][pz[1] - 1]; g.fillRect(gx + 1, gy + 1, 34, 30);
              c.ctext(g, open ? String(i + 1) : '?', gx + 18, gy + 5, 2, open ? '#fff' : '#555');
              var sn = prog.stars[i] || 0; for (var k = 0; k < 3; k++) { g.fillStyle = k < sn ? '#ffe680' : 'rgba(0,0,0,0.35)'; g.fillRect(gx + 6 + k * 9, gy + 23, 6, 5); }
            });
            return;
          }
          var hint = hintOn && st.turn === 'w' ? good()[0] : null;
          for (var s = 0; s < 64; s++) {
            var x = OX + (s & 7) * CS, y = OY + (s >> 3) * CS;
            g.fillStyle = ((s & 7) + (s >> 3)) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(x, y, CS, CS);
            if (last && (s === last.from || s === last.to)) { g.fillStyle = 'rgba(255,230,128,0.35)'; g.fillRect(x, y, CS, CS); }
            if (hint && s === hint.from) { g.fillStyle = 'rgba(90,180,255,' + (0.35 + Math.sin(c.time * 6) * 0.2) + ')'; g.fillRect(x, y, CS, CS); }
            if (s === sel) { g.strokeStyle = '#7dff8a'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, CS - 3, CS - 3); }
            if (st.b[s]) g.drawImage(sprite(st.b[s]), x + 1, y + 1, CS - 2, CS - 2);
          }
          if (sel >= 0) moves.forEach(function (m) { if (m.from !== sel) return; var x2 = OX + (m.to & 7) * CS, y2 = OY + (m.to >> 3) * CS; g.fillStyle = m.cap ? 'rgba(255,90,60,0.6)' : 'rgba(125,255,138,0.6)'; g.fillRect(x2 + 14, y2 + 14, 10, 10); });
          g.strokeStyle = '#1a1420'; g.lineWidth = 3; g.strokeRect(OX - 1.5, OY - 1.5, CS * 8 + 3, CS * 8 + 3);
          c.text(g, made && left() === 1 ? 'NOW MATE!' : 'MATE IN ' + left(), 8, 30, 2, '#ffe680');
          for (var k = 0; k < 3; k++) { var sx = W - 74 + k * 22, sy = 28; g.fillStyle = k < stars ? '#ffe680' : '#4a3d55'; g.fillRect(sx + 6, sy, 4, 16); g.fillRect(sx, sy + 6, 16, 4); g.fillRect(sx + 3, sy + 3, 10, 10); }   // little pixel stars
          var by = OY + 8 * CS + 10;
          c.text(g, 'GOLD TO MOVE - FIND THE MATE', 8, by + 2, 1, '#bbb');
          if (!hintOn && st.turn === 'w' && wait <= 0) { g.fillStyle = '#3a2f48'; g.fillRect(W - 96, by - 4, 88, 22); c.ctext(g, 'HINT', W - 52, by, 2, '#9fd4ff'); }
        }
      };
    }
  });
})();
