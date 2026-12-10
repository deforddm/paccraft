// v5.61 Crate Push (Puzzle): push every crate onto a pressure plate. 12 hand-made levels; each is proven solvable by a
// breadth-first search in tests/crate.test.js, which also checks the par (fewest moves) used for 3 stars.
(function () {
  'use strict';
  var LEVELS = [
    { rows: ['#######', '#@ $ .#', '#######'], par: 3 },
    { rows: ['######', '#@ $.#', '#  $.#', '######'], par: 5 },
    { rows: ['_#####', '##   #', '#@$  #', '## $.#', '_#. ##', '_####_'], par: 11 },
    { rows: ['#######', '#.  @ #', '# $#$ #', '#   . #', '#######'], par: 15 },
    { rows: ['_####__', '_#  ###', '_#$   #', '##.#. #', '#  $ @#', '#     #', '#######'], par: 17 },
    { rows: ['#######', '#. # .#', '# $ $ #', '#  @  #', '# $ $ #', '#. # .#', '#######'], par: 21 },
    { rows: ['########', '#  .   #', '# $$$  #', '#.#@#. #', '#  $  .#', '#  .$ ##', '#######_'], par: 27 },
    { rows: ['#########', '#   #   #', '# $ . $ #', '#  .@.  #', '# $ . $ #', '#   #   #', '#########'], par: 28 },
    { rows: ['#######', '#.   .#', '# $#$ #', '#  @  #', '# $#$ #', '#.   .#', '#######'], par: 33 },
    { rows: ['__#####', '###   #', '#.@$  #', '### $.#', '#.##$ #', '# # . ##', '#$ *$$.#', '#   .  #', '########'], par: 34 },
    { rows: ['__######', '__#    #', '###$$$ #', '#@ $.. #', '# $...##', '####  #_', '___####_'], par: 34 },
    { rows: ['_#######', '_# ..  #', '##$##$ #', '#  .@  #', '# $##$ #', '#   .  #', '########'], par: 51 },
    // v5.62 bonus set 13-18: four crates each, ordered by par
    { rows: ['_######_', '_#.  .#_', '##$##$##', '#  @   #', '# $##$ #', '#.    .#', '########'], par: 32 },
    { rows: ['########', '#.   #.#', '# $$   #', '#  #$# #', '#. @  .#', '###$ ###', '__#  #__', '__####__'], par: 38 },
    { rows: ['_#######', '##  .  #', '#  $#$ #', '# .@  .#', '#  $#$ #', '##  .  #', '_#######'], par: 40 },
    { rows: ['#########', '#.  #  .#', '#  $ $  #', '## #@# ##', '#  $ $  #', '#.  #  .#', '#########'], par: 44 },
    { rows: ['_#######', '_#  .  #', '##$#$# #', '#. @  .#', '# $#$# #', '#  .   #', '########'], par: 46 },
    { rows: ['#########', '#   .   #', '# $###$ #', '#.  @  .#', '# $###$ #', '#   .   #', '#########'], par: 53 }
  ];
  function parse(rows) {
    var H = rows.length, W = Math.max.apply(null, rows.map(function (r) { return r.length; })), wall = [], goal = [], crates = [], p = -1, floor = [];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var ch = rows[y][x] || '_', i = y * W + x;
      wall[i] = ch === '#'; floor[i] = ch !== '#' && ch !== '_'; goal[i] = ch === '.' || ch === '*' || ch === '+';
      if (ch === '$' || ch === '*') crates.push(i); if (ch === '@' || ch === '+') p = i;
    }
    return { W: W, H: H, wall: wall, floor: floor, goal: goal, crates: crates.sort(function (a, b) { return a - b; }), p: p };
  }
  var DX = [0, -1, 0, 1], DY = [-1, 0, 1, 0];
  // one move in direction d: returns the new state or null if blocked; state = { p, crates (sorted) }
  function step(L, st, d) {
    var x = st.p % L.W, y = Math.floor(st.p / L.W), nx = x + DX[d], ny = y + DY[d];
    if (nx < 0 || ny < 0 || nx >= L.W || ny >= L.H) return null;
    var n = ny * L.W + nx; if (!L.floor[n]) return null;
    var ci = st.crates.indexOf(n);
    if (ci < 0) return { p: n, crates: st.crates, pushed: false };
    var bx = nx + DX[d], by = ny + DY[d]; if (bx < 0 || by < 0 || bx >= L.W || by >= L.H) return null;
    var b = by * L.W + bx; if (!L.floor[b] || st.crates.indexOf(b) >= 0) return null;
    var c = st.crates.slice(); c[ci] = b; c.sort(function (a, b2) { return a - b2; });
    return { p: n, crates: c, pushed: true };
  }
  function solved(L, st) { return st.crates.every(function (c) { return L.goal[c]; }); }
  // breadth-first search: fewest moves to solve, or -1
  function solve(L, limit) {
    var start = { p: L.p, crates: L.crates }, key = function (s) { return s.p + ':' + s.crates.join(','); };
    if (solved(L, start)) return 0;
    var seen = {}, q = [start], dist = [0]; seen[key(start)] = 1; limit = limit || 400000;
    for (var h = 0; h < q.length && q.length < limit; h++) {
      for (var d = 0; d < 4; d++) { var n = step(L, q[h], d); if (!n) continue; var k = key(n); if (seen[k]) continue; seen[k] = 1; if (solved(L, n)) return dist[h] + 1; q.push(n); dist.push(dist[h] + 1); }
    }
    return -1;
  }

  function stars(moves, par) { return moves <= par ? 3 : moves <= Math.ceil(par * 1.5) ? 2 : 1; }
  function rec(save) { var r = save.cratePush = save.cratePush || { solved: 0, stars: {} }; if (!r.stars) r.stars = {}; return r; }
  var api = { LEVELS: LEVELS, parse: parse, step: step, solved: solved, solve: solve, stars: stars, rec: rec };
  if (typeof window !== 'undefined') window.PCCrate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  PCMini.reg({
    id: 'crate', name: 'Crate Push', cat: 'puzzle', medals: [500, 1500, 4000], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Push every crate onto a gold plate! You can push but never pull, so think before you move. Undo takes back a step. Fewer moves means more stars.',
    controls: { dpad: true, a: 'UNDO', b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      for (var y = 0; y < 3; y++) for (var x = 0; x < 5; x++) g.drawImage(tex.blocks[T.PLANKS].top, 0, 0, 16, 16, 4 + x * 11, 8 + y * 11, 11, 11);
      g.fillStyle = '#f7c936'; g.fillRect(41, 21, 9, 9); g.fillStyle = '#8a5a2a'; g.fillRect(16, 19, 11, 11); g.fillStyle = '#5a3a18'; g.fillRect(16, 24, 11, 2); g.fillRect(21, 19, 2, 11);
      g.fillStyle = '#ffe680'; g.fillRect(29, 23, 6, 2); g.fillRect(33, 21, 2, 6);
    },
    make: function (c) {
      var W = c.W, H = c.H, T = window.PCWorld.TILE;
      var SV = window.PacCraft && window.PacCraft.save ? window.PacCraft.save() : {}, R = rec(SV);
      var picking = true, idx = Math.min(R.solved, LEVELS.length - 1), L, st, hist, moves, done = false, face = 'down', flash = 0;
      function load(i) { idx = i; L = parse(LEVELS[i].rows); st = { p: L.p, crates: L.crates }; hist = []; moves = 0; picking = false; face = 'down'; c.say('LEVEL ' + (i + 1), 'PAR ' + LEVELS[i].par + ' MOVES', 1.2); }
      function cell() { return Math.min(32, Math.floor(300 / L.W), Math.floor(290 / L.H)); }
      function go(d) {
        if (picking || done) return;
        var n = step(L, st, d); face = ['up', 'left', 'down', 'right'][d];
        if (!n) { c.fx('nope'); flash = 0.15; return; }
        hist.push(st); st = { p: n.p, crates: n.crates }; moves++; c.fx(n.pushed ? 'bonk' : 'click');
        if (solved(L, st)) win();
      }
      function undo() { if (picking || done || !hist.length) return; st = hist.pop(); moves--; c.fx('click'); }
      function win() {
        done = true; var s = stars(moves, LEVELS[idx].par), first = idx >= R.solved;
        R.stars[idx] = Math.max(R.stars[idx] || 0, s); if (idx >= R.solved) R.solved = idx + 1;
        if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        c.add(100 * s * (idx + 1), W / 2, H / 2, '#ffe680'); if (s === 3) c.ore('gold', W / 2, H / 2 - 40); c.fx('extralife'); c.buzz([30, 40, 30]);
        c.say('SOLVED!', s + (s === 1 ? ' STAR' : ' STARS'), 1.4);
        setTimeout(function () { if (!c.done) c.end(true, idx === LEVELS.length - 1 && first ? 'ALL CRATE LEVELS DONE!' : 'LEVEL ' + (idx + 1) + ' SOLVED!', [['Moves', moves + ' (par ' + LEVELS[idx].par + ')'], ['Stars', s + ' / 3'], ['Levels solved', R.solved + ' / ' + LEVELS.length]]); }, 1400);
      }
      var BY = 380, BW = (W - 16) / 3;
      return {
        dir: function (d) { go(d); },
        a: function () { undo(); },
        up: function () { var d = PCMini.swipe(c, 18); if (d >= 0) go(d); },
        tap: function (x, y) {
          if (picking) {
            if (y >= 40 && y < 78) { load(Math.min(R.solved, LEVELS.length - 1)); c.fx('click'); return; }
            var gi = Math.floor((x - 16) / 48) + 6 * Math.floor((y - 96) / 58);   // v5.62: 6 across for 18 levels
            if (x >= 16 && x < 16 + 6 * 48 && y >= 96 && gi >= 0 && gi < LEVELS.length) { if (gi <= R.solved) { c.fx('click'); load(gi); } else c.fx('nope'); }
            return;
          }
          if (y >= BY && y < BY + 30 && !done) {
            var b = Math.floor((x - 8) / BW);
            if (b === 0) undo(); else if (b === 1) { st = { p: L.p, crates: L.crates }; hist = []; moves = 0; c.fx('click'); } else { picking = true; c.fx('click'); }
          }
        },
        lines: function () { return [['Levels solved', R.solved + ' / ' + LEVELS.length]]; },
        label: function () { return picking ? 'CRATES' : 'LEVEL ' + (idx + 1); },
        update: function (dt) { if (flash > 0) flash -= dt; },
        draw: function (g) {
          g.fillStyle = flash > 0 ? '#2a1420' : '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          if (picking) {
            var tot = 0; Object.keys(R.stars).forEach(function (k) { tot += R.stars[k]; });
            g.fillStyle = '#1a1420'; g.fillRect(24, 40, W - 48, 38); g.fillStyle = '#7dff8a'; g.fillRect(27, 43, W - 54, 32);
            c.ctext(g, R.solved >= LEVELS.length ? 'ALL DONE - PLAY ' + LEVELS.length + ' AGAIN' : 'CONTINUE - LEVEL ' + (Math.min(R.solved, LEVELS.length - 1) + 1), W / 2, 52, 2, '#1a1420');
            c.text(g, 'STARS ' + tot + ' / ' + LEVELS.length * 3, 16, 84, 1, '#ffe680');
            LEVELS.forEach(function (lv, i) {
              var gx = 16 + (i % 6) * 48, gy = 96 + Math.floor(i / 6) * 58, open = i <= R.solved;
              g.fillStyle = open ? ['#3f9a4a', '#3f6fc0', '#c08a20', '#c04a4a', '#8a4ac0', '#8a4ac0'][Math.floor(i / 3)] : '#2a2236'; g.fillRect(gx + 2, gy + 2, 44, 54);
              c.ctext(g, open ? String(i + 1) : '?', gx + 24, gy + 12, 2, open ? '#fff' : '#555');
              var sn = R.stars[i] || 0; for (var k = 0; k < 3; k++) { g.fillStyle = k < sn ? '#ffe680' : 'rgba(0,0,0,0.35)'; g.fillRect(gx + 8 + k * 11, gy + 40, 8, 7); }
            });
            c.ctext(g, 'GREEN EASY - BLUE - GOLD - RED HARD', W / 2, 336, 1, '#999'); c.ctext(g, 'PURPLE 13-18 BONUS - FOUR CRATES EACH', W / 2, 350, 1, '#b48cf0');
            return;
          }
          var S = cell(), ox = Math.round((W - L.W * S) / 2), oy = Math.round(50 + (300 - L.H * S) / 2);
          for (var y = 0; y < L.H; y++) for (var x = 0; x < L.W; x++) {
            var i = y * L.W + x, X = ox + x * S, Y = oy + y * S;
            if (L.wall[i]) c.block(g, T.STONE, X, Y, S);
            else if (L.floor[i]) {
              c.block(g, T.PLANKS, X, Y, S);
              if (L.goal[i]) { g.fillStyle = '#7a5a10'; g.fillRect(X + S * 0.18, Y + S * 0.18, S * 0.64, S * 0.64); g.fillStyle = '#f7c936'; g.fillRect(X + S * 0.25, Y + S * 0.25, S * 0.5, S * 0.5); }
            }
          }
          st.crates.forEach(function (ci) {
            var X = ox + (ci % L.W) * S, Y = oy + Math.floor(ci / L.W) * S, on = L.goal[ci], m = Math.max(2, Math.round(S * 0.08));
            g.fillStyle = '#2a1a0a'; g.fillRect(X + 1, Y + 1, S - 2, S - 2);
            g.fillStyle = on ? '#c99a3a' : '#8a5a2a'; g.fillRect(X + m, Y + m, S - 2 * m, S - 2 * m);
            g.fillStyle = on ? '#8a6a1a' : '#5a3a18'; g.fillRect(X + m, Y + S / 2 - m / 2, S - 2 * m, m); g.fillRect(X + S / 2 - m / 2, Y + m, m, S - 2 * m);
            if (on) { g.fillStyle = '#fff6b0'; g.fillRect(X + m, Y + m, S - 2 * m, Math.max(1, m / 2)); }
          });
          c.hero(g, ox + (st.p % L.W) * S + S * 0.1, oy + Math.floor(st.p / L.W) * S + S * 0.05, S * 0.85, face, 0);
          var placed = st.crates.filter(function (ci) { return L.goal[ci]; }).length;
          c.text(g, 'MOVES ' + moves + '   PAR ' + LEVELS[idx].par, 8, 30, 2, moves <= LEVELS[idx].par ? '#ffe680' : '#bbb');
          c.text(g, 'ON PLATES ' + placed + ' / ' + st.crates.length, 8, 362, 1, '#9fd4ff');
          ['UNDO', 'RESTART', 'LEVELS'].forEach(function (t, i) { g.fillStyle = ['#3a2f48', '#6a3a2a', '#2a4a6a'][i]; g.fillRect(8 + i * BW + 2, BY, BW - 4, 28); c.ctext(g, t, 8 + i * BW + BW / 2, BY + 7, 2, '#fff'); });
        }
      };
    }
  });
})();
