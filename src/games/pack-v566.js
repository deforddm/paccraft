// v5.66 Endgame School (Brain): learn the basic checkmates. Max has gold's king plus two rooks, a queen or one rook
// against Rumble's lone king and must mate within 50 moves. Losing a piece or stalemate fails the drill (costs a heart).
// Each par is the fewest moves against perfect defence, worked out with a retrograde tablebase
// (/home/claude/qa/endgame/tb.c; tests/endgame.test.js re-checks the queen and rook pars in JavaScript).
(function () {
  'use strict';
  // [name, FEN (white to move), par in white moves, tip]  (tips use only letters, digits, spaces and - . / : ! ?)
  var DRILLS = [
    ['TWO ROOKS', '8/8/8/4k3/8/8/8/R3K2R w - - 0 1', 5, 'LADDER MATE: ROOKS TAKE TURNS PUSHING THE KING'],
    ['TWO ROOKS 2', '2R5/8/8/8/4k3/8/R7/1K6 w - - 0 1', 6, 'KEEP THE ROOKS FAR FROM THE KING'],
    ['QUEEN', '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', 7, 'SHRINK THE BOX - THEN BRING YOUR KING'],
    ['QUEEN 2', 'Q7/8/8/2k5/8/8/8/7K w - - 0 1', 9, 'A KNIGHTS MOVE AWAY BOXES THE KING. NO STALEMATE!'],
    ['ROOK', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', 14, 'KING HELPS THE ROOK - FACE THE KINGS THEN CHECK'],
    ['ROOK 2', '7R/8/8/8/3k4/8/8/K7 w - - 0 1', 15, 'CUT THE KING OFF WITH THE ROOK FIRST']
  ];
  var LIMIT = 50;
  function stars(moves, par) { return moves <= par + 2 ? 3 : moves <= par + 8 ? 2 : 1; }
  function edge(s) { var r = s >> 3, c = s & 7; return Math.min(r, 7 - r, c, 7 - c); }
  // Rumble's defence: take a piece if it can, otherwise stay central, keep room to move and dodge a mate in one.
  function defend(E, st) {
    var ms = E.legal(st); if (!ms.length) return null;
    var caps = ms.filter(function (m) { return m.cap; }); if (caps.length) return caps[0];
    var best = null, bestV = -1e9;
    ms.forEach(function (m) {
      var n = E.make(st, m), v = edge(m.to) * 10 + E.legal(Object.assign({}, n, { turn: 'b' })).length;
      if (E.mateMoves(n).length) v -= 1000;
      if (v > bestV) { bestV = v; best = m; }
    });
    return best;
  }
  // records a solved drill; returns true for a new best (fewest moves)
  function record(save, i, moves, par) {
    var p = save.chessEnd = save.chessEnd || { stars: {}, best: {} };
    p.stars = p.stars || {}; p.best = p.best || {};
    p.stars[i] = Math.max(p.stars[i] || 0, stars(moves, par));
    var nb = !p.best[i] || moves < p.best[i]; if (nb) p.best[i] = moves;
    return nb;
  }
  var api = { DRILLS: DRILLS, LIMIT: LIMIT, stars: stars, defend: defend, record: record };
  if (typeof window !== 'undefined') window.PCEndgame = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  var ROW = 40, LY = 44;
  PCMini.reg({
    id: 'chessend', name: 'Endgame School', cat: 'brain', medals: [800, 2500, 5000], music: 'meadow', lives: 3, noLevel: true,
    w: 320, h: 420,
    blurb: 'Learn the checkmates every chess player must know! Trap Rumble\'s lone king with two rooks, a queen or one rook. Watch out: stalemate or losing a piece is a draw.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      var E = window.PCChess; if (!E || !E.sprite) return;
      g.imageSmoothingEnabled = false; g.drawImage(E.sprite('k'), 2, 4, 11, 11); g.drawImage(E.sprite('R'), 42, 4, 11, 11); g.drawImage(E.sprite('K'), 12, 24, 11, 11); g.drawImage(E.sprite('Q'), 32, 14, 11, 11);
    },
    make: function (c) {
      var W = c.W, H = c.H, CS = 38, OX = 8, OY = 64, E = window.PCChess, sprite = E.sprite;
      var SV = window.PacCraft && window.PacCraft.save ? window.PacCraft.save() : {};
      var picking = true, idx = 0, st = null, moves = [], sel = -1, last = null, made = 0, wait = 0, flash = 0, solvedN = 0, replyDue = false, after = null;
      function prog() { return SV.chessEnd || { stars: {}, best: {} }; }
      function load(i) {
        idx = i; st = E.fromFen(DRILLS[i][1]); moves = E.legal(st); sel = -1; last = null; made = 0; wait = 0; replyDue = false; picking = false; after = null;
        c.say(DRILLS[i][0], 'MATE IN ' + LIMIT + ' MOVES', 1.4);
      }
      function apply(m) { st = E.make(st, m); last = m; moves = E.legal(st); sel = -1; c.fx(m.cap ? 'bonk' : 'click'); }
      function fail(title, sub) {
        flash = 0.5; c.fx('nope');
        if (c.hit(OX + 4 * CS, OY + 4 * CS)) return;
        c.say(title, sub, 1.8); after = 'retry'; wait = 2;
      }
      function solved() {
        var par = DRILLS[idx][2], s = stars(made, par), pts = 100 * s * (idx + 1);
        var nb = record(SV, idx, made, par); solvedN++;
        c.add(pts, W / 2, H / 2, '#ffe680'); c.fx('extralife'); c.buzz([30, 40, 30]);
        if (s === 3) c.ore(c.pick(['gold', 'iron', 'diamond']), W / 2, H / 2 - 40);
        if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        c.say('CHECKMATE IN ' + made + '!', s + (s === 1 ? ' STAR' : ' STARS') + (nb ? ' - NEW BEST' : ''), 2);
        after = 'list'; wait = 2.2;
      }
      function afterMine() {
        var res = E.status(st);
        if (res === 'mate') { solved(); return; }
        if (res === 'stalemate') { fail('STALEMATE!', 'LEAVE A SQUARE FREE'); return; }
        if (made >= LIMIT) { fail(LIMIT + ' MOVES!', 'TRY A FASTER PLAN'); return; }
        replyDue = true; wait = 0.5;
      }
      function total() { var t = 0, p = prog().stars || {}; Object.keys(p).forEach(function (k) { t += p[k]; }); return t; }
      function star(g, x, y, on, sz) { g.fillStyle = on ? '#ffe680' : '#4a3d55'; g.fillRect(x + sz * 0.37, y, sz * 0.25, sz); g.fillRect(x, y + sz * 0.37, sz, sz * 0.25); g.fillRect(x + sz * 0.2, y + sz * 0.2, sz * 0.6, sz * 0.6); }
      return {
        tap: function (x, y) {
          if (picking) {
            var i = Math.floor((y - LY) / ROW);
            if (y >= LY && i >= 0 && i < DRILLS.length && x > 10 && x < W - 10) { c.fx('click'); load(i); }
            return;
          }
          if (wait > 0 || replyDue || st.turn !== 'w') return;
          var by = OY + 8 * CS + 10;
          if (y > by + 6 && x > W - 96) { c.fx('click'); load(idx); return; }   // RESTART (no heart)
          var cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); if (cx < 0 || cx > 7 || cy < 0 || cy > 7) { sel = -1; return; }
          var s = cy * 8 + cx;
          if (sel >= 0) { var pick = moves.filter(function (m) { return m.from === sel && m.to === s; }); if (pick.length) { made++; apply(pick[0]); afterMine(); return; } }
          if (moves.some(function (m) { return m.from === s; })) { sel = s; c.fx('click'); } else sel = -1;
        },
        lines: function () { return [['Mates this run', String(solvedN)], ['Stars', total() + ' / ' + DRILLS.length * 3]]; },
        label: function () { return picking ? 'PICK A CHECKMATE' : DRILLS[idx][0]; },
        update: function (dt) {
          if (flash > 0) flash -= dt;
          if (wait > 0) {
            wait -= dt; if (wait > 0) return;
            if (replyDue) {
              replyDue = false; var m = defend(E, st); if (!m) return;
              apply(m);
              if (m.cap) fail('RUMBLE TOOK IT!', 'GUARD YOUR PIECES');
              return;
            }
            if (after === 'retry') { after = null; load(idx); return; }
            if (after === 'list') {
              after = null; picking = true;
              var p = prog().stars || {}, all = DRILLS.every(function (_, i) { return p[i] >= 1; });
              if (all && solvedN >= DRILLS.length) c.end(true, 'ALL ' + DRILLS.length + ' CHECKMATES!');
            }
          }
        },
        draw: function (g) {
          g.fillStyle = flash > 0 ? '#3a1420' : '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          if (picking) {
            var pr = prog(), ps = pr.stars || {}, pb = pr.best || {};
            DRILLS.forEach(function (d, i) {
              var y0 = LY + i * ROW, sn = ps[i] || 0, kind = d[0].indexOf('ROOKS') >= 0 ? '#7dff8a' : d[0].indexOf('QUEEN') >= 0 ? '#9fd4ff' : '#ff9a6a';
              g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(10, y0, W - 20, ROW - 6);
              g.fillStyle = kind; g.fillRect(10, y0, 6, ROW - 6);
              c.text(g, d[0], 24, y0 + 6, 2, '#fff');
              c.text(g, 'PAR ' + d[2] + (pb[i] ? ' - YOUR BEST ' + pb[i] : ''), 24, y0 + 22, 1, sn ? '#7dff8a' : '#bbb');
              for (var k = 0; k < 3; k++) star(g, W - 74 + k * 20, y0 + 9, k < sn, 14);
            });
            var yb = LY + DRILLS.length * ROW + 4;
            c.ctext(g, 'STARS ' + total() + ' / ' + DRILLS.length * 3, W / 2, yb, 1, '#999');
            c.ctext(g, 'PAR IS THE FEWEST MOVES VS PERFECT DEFENCE', W / 2, yb + 12, 1, '#777');
            return;
          }
          for (var q = 0; q < 64; q++) {
            var x = OX + (q & 7) * CS, y = OY + (q >> 3) * CS;
            g.fillStyle = ((q & 7) + (q >> 3)) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(x, y, CS, CS);
            if (last && (q === last.from || q === last.to)) { g.fillStyle = 'rgba(255,230,128,0.35)'; g.fillRect(x, y, CS, CS); }
            if (st.b[q] === 'k' && E.inCheck(st, 'b')) { g.fillStyle = 'rgba(255,60,60,0.45)'; g.fillRect(x, y, CS, CS); }
            if (q === sel) { g.strokeStyle = '#7dff8a'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, CS - 3, CS - 3); }
            if (st.b[q]) g.drawImage(sprite(st.b[q]), x + 1, y + 1, CS - 2, CS - 2);
          }
          if (sel >= 0) moves.forEach(function (m) { if (m.from !== sel) return; var x2 = OX + (m.to & 7) * CS, y2 = OY + (m.to >> 3) * CS; g.fillStyle = m.cap ? 'rgba(255,90,60,0.6)' : 'rgba(125,255,138,0.6)'; g.fillRect(x2 + 14, y2 + 14, 10, 10); });
          g.strokeStyle = '#1a1420'; g.lineWidth = 3; g.strokeRect(OX - 1.5, OY - 1.5, CS * 8 + 3, CS * 8 + 3);
          var par = DRILLS[idx][2], s3 = stars(Math.max(made, 1), par);
          c.text(g, 'MOVES ' + made + '  PAR ' + par, 8, 30, 2, made >= LIMIT - 5 ? '#ff7a6a' : '#ffe680');
          for (var k = 0; k < 3; k++) star(g, W - 74 + k * 22, 28, k < s3, 16);
          var by = OY + 8 * CS + 10;
          c.text(g, DRILLS[idx][3], 8, by + 2, 1, '#bbb');
          c.text(g, E.status(st) === 'mate' ? 'CHECKMATE!' : st.turn === 'w' && !replyDue ? 'YOUR MOVE - LIMIT ' + LIMIT : 'RUMBLE...', 8, by + 14, 1, st.turn === 'w' ? '#7dff8a' : '#9d7ad0');
          if (st.turn === 'w' && wait <= 0 && !replyDue) { g.fillStyle = '#3a2f48'; g.fillRect(W - 96, by + 10, 88, 22); c.ctext(g, 'RESTART', W - 52, by + 14, 2, '#9fd4ff'); }
        }
      };
    }
  });
})();
