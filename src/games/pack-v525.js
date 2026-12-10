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
  function start() {
    var b = [], back = 'rnbqkbnr';
    for (var i = 0; i < 64; i++) b.push('');
    for (var f = 0; f < 8; f++) { b[f] = back[f]; b[8 + f] = 'p'; b[48 + f] = 'P'; b[56 + f] = back[f].toUpperCase(); }
    return { b: b, turn: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0, full: 1 };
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
  var engine = { start: start, legal: legal, make: make, perft: perft, status: status, inCheck: inCheck, best: best, bestTimed: bestTimed, depthReached: function () { return bestTimed.depth || 0; }, evaluate: evaluate, nodes: function () { return nodes; } };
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
      var think = 0, played = 0, caps = [0, 0], over = false, hist = [], promoPick = null;
      var flip = function () { return mode === 1 && me === 'b'; };   // the player's pieces are always at the bottom
      function vs(s) { return flip() ? 63 - s : s; }                 // board square <-> screen square
      function name(sd) { return mode === 1 ? (sd === me ? 'YOU' : 'RUMBLE') : (sd === 'w' ? 'GOLD' : 'PURPLE'); }
      function begin() { if (mode === 1 && me === 'b') think = 0.6; }
      if (mode) begin();
      function finish(res, loser) {
        over = true;
        var winner = loser === 'w' ? 'b' : 'w', youWin = mode === 1 && winner === me;
        if (res === 'mate') {
          c.fx(youWin || mode === 2 ? 'extralife' : 'death');
          if (youWin) { c.add(500 * (lv + 1), W / 2, H / 2, '#ffe680'); c.ore('diamond', W / 2, H / 2 - 30); }
          c.end(mode === 1 ? youWin : true, 'CHECKMATE! ' + name(winner) + (youWin ? ' WIN!' : ' WINS!'), [['Level', mode === 1 ? LV[lv] + (me === 'b' ? ' AS PURPLE' : '') : '2 players']], { winner: winner === 'w' ? 0 : 1 });
        } else {
          if (mode === 1) c.add(150 * (lv + 1), W / 2, H / 2, '#7ec8ff');
          c.end(false, 'DRAW - ' + ({ stalemate: 'STALEMATE', fifty: '50 MOVE RULE', material: 'NOT ENOUGH PIECES' })[res], [['Level', mode === 1 ? LV[lv] : '2 players']]);
        }
      }
      function play(m) {
        hist.push(st);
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
        if (mode === 1 && st.turn !== me) think = 0.45;
      }
      function sqAt(x, y) { var cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); return cx >= 0 && cx < 8 && cy >= 0 && cy < 8 ? vs(cy * 8 + cx) : -1; }
      var undoY = OY + 8 * CS + 6;
      function tapBoard(x, y) {
        if (over || (mode === 1 && st.turn !== me) || think > 0) return;
        if (promoPick) {                                    // v5.26 promotion picker: four pieces in a row across the middle
          var i = Math.floor((x - (W / 2 - 2 * 46)) / 46);
          if (y > H / 2 - 30 && y < H / 2 + 30 && i >= 0 && i < 4) { var want = VALUE_ORDER[i]; var m = promoPick.filter(function (mv) { return mv.promo.toLowerCase() === want; })[0]; promoPick = null; if (m) play(m); }
          else promoPick = null;
          return;
        }
        if (mode === 1 && y > undoY - 2 && y < undoY + 22 && x > W - 96 && hist.length >= 2) { st = hist[hist.length - 2]; hist.length -= 2; moves = E.legal(st); last = null; sel = -1; c.fx('click'); return; }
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
      var chooseSide = function (y) { return y >= 352 && y <= 384; };
      return {
        tap: function (x, y) {
          if (!mode) {
            if (chooseSide(y)) { me = me === 'w' ? 'b' : 'w'; if (DM) DM.hard.chessSide = me; c.fx('click'); return; }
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
          if (!mode || over) return;
          if (think > 0) {
            think -= dt;
            if (think <= 0 && mode === 1 && st.turn !== me) {
              var m = E.best(st, lv);
              if (m) { if (m.promo && m.promo.toLowerCase() !== 'q') m = moves.filter(function (x) { return x.from === m.from && x.to === m.to && x.promo && x.promo.toLowerCase() === 'q'; })[0] || m; play(m); }
            }
          }
        },
        draw: function (g) {
          g.fillStyle = '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          if (!mode) {
            c.ctext(g, 'BLOCK CHESS', W / 2, 40, 3, '#ffe680'); c.ctext(g, 'WHO IS PLAYING?', W / 2, 72, 2, '#fff');
            btns().forEach(function (b) { g.fillStyle = '#1a1420'; g.fillRect(24, b.y, W - 48, 40); g.fillStyle = b.col; g.fillRect(27, b.y + 3, W - 54, 34); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(27, b.y + 29, W - 54, 8); c.ctext(g, b.t, W / 2, b.y + 7, 2, '#1a1420'); c.ctext(g, b.s, W / 2, b.y + 26, 1, '#1a1420'); });
            g.fillStyle = '#2a2236'; g.fillRect(24, 352, W - 48, 32);
            c.ctext(g, 'VS RUMBLE YOU PLAY: ' + (me === 'w' ? 'GOLD' : 'PURPLE'), W / 2, 358, 1, me === 'w' ? '#ffe680' : '#c9a0ff');
            c.ctext(g, 'TAP TO SWAP', W / 2, 372, 1, '#888');
            g.drawImage(sprite(me === 'w' ? 'K' : 'k'), 32, 356, 24, 24);
            return;
          }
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
          if (mode === 1 && hist.length >= 2 && !over && st.turn === me) { g.fillStyle = '#3a2f48'; g.fillRect(W - 96, undoY - 2, 88, 22); c.ctext(g, 'UNDO', W - 52, undoY + 2, 2, '#fff'); }
          if (promoPick) {
            g.fillStyle = 'rgba(10,6,16,0.8)'; g.fillRect(0, H / 2 - 52, W, 104); c.ctext(g, 'PROMOTE TO', W / 2, H / 2 - 46, 2, '#fff');
            for (var q = 0; q < 4; q++) { var px = W / 2 - 2 * 46 + q * 46; g.fillStyle = '#d9c39a'; g.fillRect(px + 2, H / 2 - 24, 42, 46); g.drawImage(sprite(st.turn === 'w' ? VALUE_ORDER[q].toUpperCase() : VALUE_ORDER[q]), px + 4, H / 2 - 22, 38, 38); }
          }
        }
      };
    }
  });
})();
