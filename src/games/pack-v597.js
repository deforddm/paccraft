/* Blockcade v5.97 — Knight's Tour: jump the knight to every open square exactly once. Squares it can reach glow;
   UNDO takes a jump back, HINT shows a jump that still finishes (it costs a star). The board, the moves and the solver
   are pure (window.PCKnight) and tests/knight.test.js proves every level can be finished from its start square. */
(function () {
  'use strict';
  var JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  // w x h board, blocked squares as [x, y], the knight starts on `start`
  var LEVELS = [
    { name: 'TINY', w: 4, h: 3, start: [0, 0], block: [] },
    { name: 'LITTLE', w: 5, h: 4, start: [0, 0], block: [] },
    { name: 'FIVE', w: 5, h: 5, start: [0, 0], block: [] },
    { name: 'DONUT', w: 5, h: 5, start: [0, 0], block: [[2, 2]] },
    { name: 'SIX', w: 6, h: 6, start: [0, 0], block: [] },
    { name: 'GAP', w: 6, h: 6, start: [0, 0], block: [[2, 2], [3, 2]] },
    { name: 'SEVEN', w: 7, h: 7, start: [0, 0], block: [] },
    { name: 'CASTLE', w: 7, h: 7, start: [0, 6], block: [[0, 0], [6, 0], [3, 2], [3, 4]] },
    { name: 'FULL BOARD', w: 8, h: 8, start: [0, 0], block: [] },
    { name: 'THE PIT', w: 8, h: 8, start: [0, 7], block: [[3, 3], [4, 3], [3, 4], [4, 4]] }
  ];
  function board(L) {
    var open = [];
    for (var y = 0; y < L.h; y++) for (var x = 0; x < L.w; x++) open.push(!L.block.some(function (b) { return b[0] === x && b[1] === y; }));
    return { w: L.w, h: L.h, open: open, n: open.filter(Boolean).length };
  }
  function idx(B, x, y) { return y * B.w + x; }
  function jumps(B, sq, visited) {   // squares the knight on sq can jump to (open and not visited)
    var x = sq % B.w, y = Math.floor(sq / B.w), out = [];
    JUMPS.forEach(function (j) { var nx = x + j[0], ny = y + j[1]; if (nx < 0 || ny < 0 || nx >= B.w || ny >= B.h) return; var s = idx(B, nx, ny); if (B.open[s] && !visited[s]) out.push(s); });
    return out;
  }
  function isJump(B, a, b) { var dx = Math.abs(a % B.w - b % B.w), dy = Math.abs(Math.floor(a / B.w) - Math.floor(b / B.w)); return (dx === 1 && dy === 2) || (dx === 2 && dy === 1); }
  // finish the tour from `path` (squares visited so far, last = knight); Warnsdorff order with backtracking and a node cap.
  // Returns the rest of the tour, [] if it is already complete, or null if there is no way (or the cap ran out).
  function solve(B, start, path, cap) {
    var p = path && path.length ? path.slice() : [typeof start === 'number' ? start : idx(B, start[0], start[1])];
    var visited = {}; p.forEach(function (s) { visited[s] = true; });
    var nodes = 0, need = B.n, orig = p.length;
    function deg(s) { return jumps(B, s, visited).length; }
    function dfs() {
      if (p.length === need) return true;
      if (++nodes > (cap || 2e5)) return false;
      var cur = p[p.length - 1], next = jumps(B, cur, visited);
      next.sort(function (a, b) { return deg(a) - deg(b) || a - b; });
      // a square with no way out, other than the last one, means a dead end
      for (var i = 0; i < next.length; i++) {
        var s = next[i]; visited[s] = true; p.push(s);
        if (dfs()) return true;
        p.pop(); visited[s] = false;
      }
      return false;
    }
    return dfs() ? p.slice(orig) : null;
  }
  function stars(hints) { return hints === 0 ? 3 : hints <= 2 ? 2 : 1; }
  // progress in save.stats.knight = { stars: { level: n }, best: { level: seconds } }
  function record(stats, i, hints, secs) {
    var k = stats.knight || (stats.knight = { stars: {}, best: {} }), s = stars(hints), first = !k.stars[i];
    k.stars[i] = Math.max(k.stars[i] || 0, s);
    var t = Math.round(secs * 10) / 10, newBest = !k.best[i] || t < k.best[i]; if (newBest) k.best[i] = t;
    return { stars: s, first: first, newBest: newBest, best: k.best[i] };
  }
  function unlocked(stats, i) { return i === 0 || !!(stats.knight && stats.knight.stars[i - 1]); }
  function clockText(t) { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  var api = { LEVELS: LEVELS, JUMPS: JUMPS, board: board, idx: idx, jumps: jumps, isJump: isJump, solve: solve, stars: stars, record: record, unlocked: unlocked, clockText: clockText };
  if (typeof window !== 'undefined') window.PCKnight = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  PCMini.reg({
    id: 'knight', name: "Knight's Tour", cat: 'brain', medals: [300, 1200, 2400], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Jump the knight to every open square exactly once! It moves like a chess knight - two one way, one the other. Green squares are where it can go. UNDO takes a jump back, HINT shows a jump that still works but costs a star.',
    controls: { dpad: false, a: 'UNDO', b: null },
    pet: [18, 418],
    thumb: function (g, w, h) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      g.fillStyle = 'rgba(80,255,120,0.6)'; g.fillRect(22, 4, 10, 10); g.fillRect(42, 24, 10, 10); g.fillStyle = '#f7c936'; g.fillRect(4, 26, 6, 6); g.fillRect(14, 16, 6, 6);
      if (window.PCChess && PCChess.sprite) { g.imageSmoothingEnabled = false; g.drawImage(PCChess.sprite('N'), 22, 14, 10, 10); }
    },
    make: function (c) {
      var W = c.W, H = c.H, K = window.PCKnight;
      var SV = window.PacCraft && PacCraft.save ? PacCraft.save() : { stats: {} }; SV.stats = SV.stats || {};
      var picking = true, li = 0, L = null, B = null, path = [], hints = 0, t0 = 0, done = false, hintSq = -1, stuck = false, endT = 0, endFn = null, finT = 0, aWas = false;
      function firstOpen() { for (var i = 0; i < K.LEVELS.length; i++) if (!(SV.stats.knight && SV.stats.knight.stars[i])) return i; return K.LEVELS.length - 1; }
      function load(i) { li = i; L = K.LEVELS[i]; B = K.board(L); path = [K.idx(B, L.start[0], L.start[1])]; hints = 0; t0 = c.time; done = false; hintSq = -1; stuck = false; picking = false; c.say(L.name, B.n + ' SQUARES', 1.2); }
      function cell() { return Math.min(40, Math.floor(304 / B.w), Math.floor(290 / B.h)); }
      function origin() { var cs = cell(); return { x: Math.floor((W - cs * B.w) / 2), y: 64 + Math.floor((290 - cs * B.h) / 2), cs: cs }; }
      function visitedMap() { var v = {}; path.forEach(function (s) { v[s] = true; }); return v; }
      function moves() { return K.jumps(B, path[path.length - 1], visitedMap()); }
      function jump(s) {
        path.push(s); hintSq = -1; c.fx('click');
        if (path.length === B.n) return win();
        stuck = moves().length === 0; if (stuck) { c.fx('nope'); c.say('STUCK!', 'UNDO OR RESTART', 1.4); }
      }
      function undo() { if (picking || done || path.length < 2) return; path.pop(); hintSq = -1; stuck = false; c.fx('click'); }
      function restart() { if (picking || done) return; path = path.slice(0, 1); hintSq = -1; stuck = false; c.fx('click'); }
      function hint() {
        if (picking || done) return;
        var rest = K.solve(B, null, path, 3e5);
        if (!rest || !rest.length) { c.say('NO WAY FROM HERE', 'TRY UNDO', 1.4); c.fx('nope'); return; }
        hintSq = rest[0]; hints++; c.fx('crystal');
      }
      function win() {
        done = true; var secs = c.time - t0; finT = secs; var r = K.record(SV.stats, li, hints, secs); if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        c.add(100 * r.stars * (li + 1), W / 2, H / 2, '#ffe680'); if (r.stars === 3) c.ore(c.oreRoll(), W / 2, H / 2 - 40); c.fx('extralife'); c.buzz([30, 40, 30]);
        c.say('TOUR COMPLETE!', r.stars + (r.stars === 1 ? ' STAR' : ' STARS'), 1.4);
        endFn = function () { c.end(true, li === K.LEVELS.length - 1 && r.first ? 'EVERY TOUR DONE!' : L.name + ' DONE!', [['Time', K.clockText(secs) + (r.newBest ? ' (best!)' : '')], ['Hints', hints], ['Stars', r.stars + ' of 3']], {}); }; endT = 1.2;
      }
      var BY = 372, BW = (W - 16) / 3;
      return {
        tap: function (x, y) {
          if (picking) {   // the level grid: 5 across, 2 rows
            var gx = Math.floor((x - 10) / 60), gy = Math.floor((y - 96) / 92), i = gy * 5 + gx;
            if (gx >= 0 && gx < 5 && gy >= 0 && gy < 2 && i < K.LEVELS.length) { if (K.unlocked(SV.stats, i)) { c.fx('click'); load(i); } else c.fx('nope'); }
            if (y >= 300 && y <= 340 && x > 60 && x < W - 60) { c.fx('click'); load(firstOpen()); }
            return;
          }
          if (done) return;
          if (y >= BY && y <= BY + 36) { var b = Math.floor((x - 8) / BW); if (b === 0) undo(); else if (b === 1) hint(); else if (b === 2) restart(); return; }
          var o = origin(), bx = Math.floor((x - o.x) / o.cs), by = Math.floor((y - o.y) / o.cs);
          if (bx < 0 || by < 0 || bx >= B.w || by >= B.h) return;
          var s = K.idx(B, bx, by);
          if (moves().indexOf(s) >= 0) jump(s); else c.fx('nope');
        },
        lines: function () { return []; },
        label: function () { return picking ? "KNIGHT'S TOUR" : 'LEVEL ' + (li + 1) + ' - ' + path.length + ' / ' + B.n; },
        update: function (dt) {
          if (endFn) { endT -= dt; if (endT <= 0) { var f = endFn; endFn = null; f(); } return; }
          if (picking) { if (c.a) load(firstOpen()); return; }
          if (c.a && !aWas) undo(); aWas = c.a;
        },
        draw: function (g) {
          g.fillStyle = '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          var KS = SV.stats.knight || { stars: {}, best: {} };
          if (picking) {
            c.ctext(g, "KNIGHT'S TOUR", W / 2, 34, 3, '#ffe680'); c.ctext(g, 'VISIT EVERY SQUARE ONCE', W / 2, 66, 1, '#9fd4ff');
            K.LEVELS.forEach(function (Lv, i) {
              var x = 10 + (i % 5) * 60, y = 96 + Math.floor(i / 5) * 92, open = K.unlocked(SV.stats, i), st = KS.stars[i] || 0;
              g.fillStyle = '#1a1420'; g.fillRect(x, y, 56, 84); g.fillStyle = !open ? '#3a3040' : st ? '#3a9a40' : '#c89614'; g.fillRect(x + 2, y + 2, 52, 80);
              if (!open) { c.ctext(g, '?', x + 28, y + 30, 3, '#888'); return; }
              c.ctext(g, String(i + 1), x + 28, y + 8, 3, '#fff'); c.ctext(g, Lv.w + 'X' + Lv.h, x + 28, y + 36, 1, '#fff');
              for (var k = 0; k < 3; k++) { g.fillStyle = '#1a1420'; g.fillRect(x + 11 + k * 12, y + 50, 10, 10); g.fillStyle = k < st ? '#ffe680' : '#5a5060'; g.fillRect(x + 12 + k * 12, y + 51, 8, 8); }   // stars as little blocks (the font has no star)
              if (KS.best[i]) c.ctext(g, K.clockText(KS.best[i]), x + 28, y + 66, 1, '#1a1420');
            });
            g.fillStyle = '#1a1420'; g.fillRect(60, 300, W - 120, 40); g.fillStyle = '#7dff8a'; g.fillRect(63, 303, W - 126, 34);
            c.ctext(g, 'CONTINUE', W / 2, 312, 2, '#1a1420');
            c.ctext(g, 'TAP A LEVEL - FINISH ONE TO OPEN THE NEXT', W / 2, 356, 1, '#bbb');
            return;
          }
          var o = origin(), cs = o.cs, mv = done ? [] : moves(), order = {}; path.forEach(function (s, k) { order[s] = k + 1; });
          for (var y = 0; y < B.h; y++) for (var x = 0; x < B.w; x++) {
            var s = K.idx(B, x, y), px = o.x + x * cs, py = o.y + y * cs;
            if (!B.open[s]) { g.fillStyle = '#4c4c4c'; g.fillRect(px, py, cs, cs); g.fillStyle = '#6b6b6b'; g.fillRect(px + 2, py + 2, cs - 4, cs - 4); continue; }
            g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(px, py, cs, cs);
            if (order[s]) { g.fillStyle = 'rgba(247,201,54,0.55)'; g.fillRect(px, py, cs, cs); if (s !== path[path.length - 1]) c.ctext(g, order[s], px + cs / 2, py + cs / 2 - 4, 1, '#1a1420'); }
            if (mv.indexOf(s) >= 0) { g.fillStyle = 'rgba(80,255,120,' + (0.5 + 0.2 * Math.sin(c.time * 6)) + ')'; g.fillRect(px + 2, py + 2, cs - 4, cs - 4); }
            if (s === hintSq) { g.strokeStyle = '#7ec8ff'; g.lineWidth = 3; g.strokeRect(px + 2, py + 2, cs - 4, cs - 4); g.lineWidth = 1; }
          }
          var cur = path[path.length - 1], kx = o.x + (cur % B.w) * cs, ky = o.y + Math.floor(cur / B.w) * cs;
          if (window.PCChess && PCChess.sprite) g.drawImage(PCChess.sprite('N'), kx + 2, ky + 2, cs - 4, cs - 4);
          c.ctext(g, L.name + '   ' + path.length + ' / ' + B.n, W / 2, 30, 2, '#ffe680');
          c.ctext(g, 'TIME ' + K.clockText(done ? finT : c.time - t0) + '   HINTS ' + hints + '   STARS ' + K.stars(hints), W / 2, 50, 1, '#9fd4ff');
          ['UNDO', 'HINT', 'RESTART'].forEach(function (t, k) { var bx = 8 + k * BW; g.fillStyle = '#1a1420'; g.fillRect(bx + 2, BY, BW - 4, 36); g.fillStyle = k === 1 ? '#7ec8ff' : '#c9a0ff'; g.fillRect(bx + 4, BY + 2, BW - 8, 32); c.ctext(g, t, bx + BW / 2, BY + 11, 2, '#1a1420'); });
          c.ctext(g, stuck ? 'STUCK! UNDO A JUMP OR RESTART' : 'TAP A GREEN SQUARE TO JUMP', W / 2, 360, 1, stuck ? '#ff9a3a' : '#bbb');
        }
      };
    }
  });
})();
