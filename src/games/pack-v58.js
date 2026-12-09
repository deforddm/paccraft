/* Blockcade v5.8 — Ore Pinball (flippers, bumpers, ore drop targets) and Gold Grab (Lode Runner-style digging). */
(function () {
  'use strict';
  var R = PCMini.reg;

  // ---------- Ore Pinball ----------
  function closest(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t; return [ax + dx * t, ay + dy * t, t];
  }
  R({
    id: 'pinball', name: 'Ore Pinball', cat: 'skill', medals: [3000, 12000, 30000], music: 'caves', lives: 3,
    blurb: 'Flip the ball into bumpers and knock down all five ore targets to win real ore!',
    controls: { dpad: 'lr', a: 'FLIP', b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      g.fillStyle = '#16122a'; g.fillRect(0, 0, w, h);
      [[20, 14], [44, 14], [32, 24]].forEach(function (b) { g.fillStyle = '#d8322b'; g.fillRect(b[0] - 5, b[1] - 5, 10, 10); g.fillStyle = '#ff9a8a'; g.fillRect(b[0] - 3, b[1] - 3, 3, 3); });
      g.fillStyle = '#f7c936'; g.save(); g.translate(16, 42); g.rotate(0.35); g.fillRect(0, -2, 14, 4); g.restore(); g.save(); g.translate(48, 42); g.rotate(Math.PI - 0.35); g.fillRect(0, -2, 14, 4); g.restore();
      g.fillStyle = '#e8e8ee'; g.fillRect(36, 32, 4, 4);
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, BR = 6, G = 520, E = 0.55;
      var WALLS = [[10, 60, 50, 22], [50, 22, 270, 22], [270, 22, 310, 62], [310, 62, 310, 410], [290, 130, 290, 410], [290, 410, 310, 410],
        [10, 60, 10, 300], [10, 300, 92, 358], [290, 300, 208, 358], [60, 250, 60, 290], [60, 290, 84, 310], [240, 250, 240, 290], [240, 290, 216, 310]];
      var BUMP = [[110, 140, 16], [205, 140, 16], [158, 196, 16]];
      var flips = [{ px: 92, py: 360, s: 1, a: 0.5, pa: 0.5 }, { px: 208, py: 360, s: -1, a: 0.5, pa: 0.5 }], FL = 50, A_REST = 0.5, A_UP = -0.42;
      var targets, ball, flash = {}, hits = 0, sets = 0, still = 0;
      function newTargets() { targets = []; for (var i = 0; i < 5; i++) targets.push({ x: 92 + i * 30, y: 76, w: 20, h: 8, up: true, ore: c.oreRoll() }); }
      function newBall() { ball = { x: 300, y: 402, vx: 0, vy: 0, lane: true }; }
      function tip(f, a) { return [f.px + Math.cos(a) * FL * f.s, f.py + Math.sin(a) * FL]; }
      var saveT = 0;   // ball save: a ball that drains soon after launch comes back free
      function launch() { if (!ball.lane || ball.y < 380) return; ball.vy = -(660 + Math.random() * 80); ball.vx = 0; c.fx('shoot'); saveT = 8; }
      function bounceSeg(ax, ay, bx, by, sv) {
        var q = closest(ball.x, ball.y, ax, ay, bx, by), dx = ball.x - q[0], dy = ball.y - q[1], d = Math.hypot(dx, dy), rr = BR + (sv ? 4 : 1);
        if (d >= rr || d === 0) return false;
        var nx = dx / d, ny = dy / d; ball.x = q[0] + nx * rr; ball.y = q[1] + ny * rr;
        var svx = sv ? sv[0] * q[2] : 0, svy = sv ? sv[1] * q[2] : 0, rvx = ball.vx - svx, rvy = ball.vy - svy, vn = rvx * nx + rvy * ny;
        if (vn < 0) { ball.vx -= (1 + E) * vn * nx; ball.vy -= (1 + E) * vn * ny; }
        return true;
      }
      newTargets(); newBall();
      function flipUp(i) { return c.a || (i === 0 ? c.dir === 1 : c.dir === 3) || (c.touching && (i === 0 ? c.tx < W / 2 : c.tx >= W / 2)); }
      return {
        tap: function () { if (ball.lane) launch(); },
        a: function () { if (ball.lane) launch(); else c.fx('click'); },
        lines: function () { return [['Bumper hits', hits], ['Target sets', sets]]; },
        label: function () { return 'X' + c.level; },
        update: function (dt) {
          flips.forEach(function (f, i) { f.pa = f.a; var up = flipUp(i); if (up && f.a > A_UP + 0.01 && f.pa >= A_REST - 0.01) c.fx('click'); f.a = up ? Math.max(A_UP, f.a - 14 * dt) : Math.min(A_REST, f.a + 9 * dt); });
          var N = 8, h = dt / N;
          for (var s = 0; s < N; s++) {
            ball.vy += G * h; ball.x += ball.vx * h; ball.y += ball.vy * h;
            var sp = Math.hypot(ball.vx, ball.vy); if (sp > 950) { ball.vx *= 950 / sp; ball.vy *= 950 / sp; }
            WALLS.forEach(function (w) { bounceSeg(w[0], w[1], w[2], w[3]); });
            if (ball.x < 290) ball.lane = false;
            flips.forEach(function (f) {
              var t0 = tip(f, f.pa + (f.a - f.pa) * s / N), t1 = tip(f, f.pa + (f.a - f.pa) * (s + 1) / N);
              var sv = [(t1[0] - t0[0]) / h, (t1[1] - t0[1]) / h];
              bounceSeg(f.px, f.py, t1[0], t1[1], sv);
            });
            BUMP.forEach(function (b, i) {
              var dx = ball.x - b[0], dy = ball.y - b[1], d = Math.hypot(dx, dy);
              if (d < b[2] + BR && d > 0) {
                var nx = dx / d, ny = dy / d; ball.x = b[0] + nx * (b[2] + BR); ball.y = b[1] + ny * (b[2] + BR);
                var v = Math.max(430, Math.hypot(ball.vx, ball.vy)); ball.vx = nx * v; ball.vy = ny * v;
                flash['b' + i] = 0.15; hits++; c.add(100 * c.level, b[0], b[1] - 20, '#ff9a8a'); c.fx('bonk'); c.buzz(8);
              }
            });
            targets.forEach(function (t, i) {
              if (!t.up) return;
              if (ball.x + BR > t.x && ball.x - BR < t.x + t.w && ball.y + BR > t.y && ball.y - BR < t.y + t.h) {
                t.up = false; ball.vy = Math.abs(ball.vy) * 0.8 + 40; c.add(250 * c.level, t.x + 10, t.y - 10, '#ffe680'); c.fx('mined', { tile: T.STONE }); c.K.burst(t.x + 10, t.y + 4, '#ffe680', 8, 120);
                if (targets.every(function (q) { return !q.up; })) { sets++; targets.forEach(function (q) { c.ore(q.ore, q.x + 10, q.y); }); c.levelUp(); c.say('ORE SET!', 'SCORE X' + c.level); newTargets(); }
              }
            });
          }
          for (var k in flash) if ((flash[k] -= dt) <= 0) delete flash[k];
          if (!ball.lane && Math.hypot(ball.vx, ball.vy) < 15) { still += dt; if (still > 3) { ball.vy = -300; ball.vx = (Math.random() - 0.5) * 200; still = 0; c.say('NUDGE!', null, 0.6); } } else still = 0;
          if (saveT > 0 && !ball.lane) saveT -= dt;
          if (ball.y > H + 12) { if (saveT > 0) { c.say('BALL SAVED!', 'TAP TO LAUNCH', 1.3); c.fx('extralife'); newBall(); saveT = 0; } else { c.fx('death'); if (!c.hit(W / 2, H - 20)) { c.say('BALL LOST', 'TAP TO LAUNCH', 1.3); newBall(); } } }
        },
        draw: function (g) {
          g.fillStyle = '#16122a'; g.fillRect(0, 0, W, H);
          c.fill(g, T.BASALT, 0, 22, W, 8, 8);
          g.strokeStyle = '#8a7a9a'; g.lineWidth = 3; g.lineCap = 'round';
          WALLS.forEach(function (w) { g.beginPath(); g.moveTo(w[0], w[1]); g.lineTo(w[2], w[3]); g.stroke(); });
          BUMP.forEach(function (b, i) {
            var on = flash['b' + i]; g.fillStyle = on ? '#fff' : '#d8322b'; g.fillRect(b[0] - b[2], b[1] - b[2], b[2] * 2, b[2] * 2);
            g.fillStyle = on ? '#ffe680' : '#ff9a8a'; g.fillRect(b[0] - b[2] + 3, b[1] - b[2] + 3, 8, 6); c.mon(g, 'rumble', b[0] - 9, b[1] - 9, 18);
          });
          targets.forEach(function (t) { if (t.up) { g.drawImage(c.tex.blocks[T[t.ore.toUpperCase()]].top, 0, 0, 16, 8, t.x, t.y, t.w, t.h); } else { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(t.x, t.y + t.h - 2, t.w, 2); } });
          flips.forEach(function (f) { var t = tip(f, f.a); g.strokeStyle = '#f7c936'; g.lineWidth = 9; g.beginPath(); g.moveTo(f.px, f.py); g.lineTo(t[0], t[1]); g.stroke(); g.fillStyle = '#9c7410'; g.fillRect(f.px - 3, f.py - 3, 6, 6); });
          g.fillStyle = '#e8e8ee'; g.fillRect(Math.round(ball.x - BR), Math.round(ball.y - BR), BR * 2, BR * 2); g.fillStyle = '#fff'; g.fillRect(Math.round(ball.x - BR + 2), Math.round(ball.y - BR + 2), 3, 3);
          if (ball.lane) c.ctext(g, 'TAP', 300, 380, 1, Math.floor(c.time * 3) % 2 ? '#ffe680' : '#fff');
          if (saveT > 0 && !ball.lane && Math.floor(c.time * 4) % 2) c.ctext(g, 'BALL SAVE', W / 2, 400, 1, '#7dff8a');
          c.text(g, 'HOLD LEFT OR RIGHT SIDE TO FLIP', 14, 34, 1, '#bbb');
        }
      };
    }
  });

  // ---------- Gold Grab: dig traps, dodge Mudges, grab every gold block ----------
  var LEVELS = [
    ['................', '................', '..$..P....$.....', '#####H####H#####', '.....H----H.....', '.....H....H.....', '.$...H.E..H..$..', '###H######H#H###',
      '...H......H.H...', '...H......H.H...', '.$.H...$..H.H.$.', '####H#####H#####', '....H.....H.....', '....H.....H.....', '.$..H..E..H...$.', '================'],
    ['................', '.$....P.....$...', '#H######H######H', '.H......H......H', '.H.$----H----$.H', '.H......H......H', '####H#######H###', '....H.......H...',
      '..$.H...E...H.$.', '######H#H#######', '......H.H.......', '......H.H.......', '.$....H.H.E...$.', '#######H########', '..$....H....$...', '================'],
    ['................', '$......P.......$', '##H##########H##', '..H----------H..', '..H..$.....$.H..', '..H..#######.H..', '..H..........H..', '..H.$..E.....H.$', '######H####H####', '......H....H....', '.$....H.--.H..$.', '###H###.....###H', '...H...$..E....H', '...H..#####....H', '.$.H.......$...H', '================'],
    ['................', '......P.........', '#H############H#', '.H..$......$..H.', '.H#####--#####H.', '.H............H.', '.H$...E....$..H.', '####H######H####', '....H......H....', '....H.----.H....', '..$.H......H.$..', '##H###H##H###H##', '..H...H..H...H..', '..H...H..H...H..', '.$H.$.H.EH.$.H$.', '================']
  ];
  function levelRows(n) { var base = LEVELS[n % LEVELS.length]; return Math.floor(n / LEVELS.length) % 2 ? base.map(function (r) { return r.split('').reverse().join(''); }) : base.slice(); }
  // pure movement rules shared by the game and the reachability check
  function rules(grid, holes) {
    var Wc = 16, Hc = grid.length;
    function tile(x, y) { return y < 0 || y >= Hc ? '=' : x < 0 || x >= Wc ? '=' : grid[y][x]; }
    function solid(x, y) { var t = tile(x, y); return (t === '#' && !(holes && holes[x + ',' + y])) || t === '='; }
    function support(x, y, occ) { var t = tile(x, y); return t === 'H' || t === '-' || y + 1 >= Hc || solid(x, y + 1) || tile(x, y + 1) === 'H' || !!(occ && occ(x, y + 1)); }
    function can(x, y, d) {
      if (d === 1) return !solid(x - 1, y); if (d === 3) return !solid(x + 1, y);
      if (d === 0) return tile(x, y) === 'H' && !solid(x, y - 1);
      if (d === 2) return !solid(x, y + 1) && y + 1 < Hc;
      return false;
    }
    return { tile: tile, solid: solid, support: support, can: can };
  }
  // every gold block reachable without digging (used by the QA check)
  function reachableGold(n) {
    var g = levelRows(n), Rr = rules(g), start = null, gold = 0, seen = {}, q = [];
    g.forEach(function (r, y) { r.split('').forEach(function (ch, x) { if (ch === 'P') start = [x, y]; if (ch === '$') gold++; }); });
    q.push(start); var got = 0;
    while (q.length) {
      var p = q.shift(), k = p[0] + ',' + p[1]; if (seen[k]) continue; seen[k] = 1; if (g[p[1]][p[0]] === '$') got++;
      if (!Rr.support(p[0], p[1])) { q.push([p[0], p[1] + 1]); continue; }
      [0, 1, 2, 3].forEach(function (d) { if (Rr.can(p[0], p[1], d)) q.push([p[0] + [0, -1, 0, 1][d], p[1] + [-1, 0, 1, 0][d]]); });
    }
    return { gold: gold, got: got };
  }
  window.PCGoldGrab = { levels: LEVELS.length * 2, reachableGold: reachableGold };

  R({
    id: 'goldgrab', name: 'Gold Grab', cat: 'action', medals: [2000, 8000, 20000], music: 'forest', lives: 3,
    blurb: 'Grab every gold block! Dig holes in the bricks to trap the Mudges chasing you.',
    controls: { dpad: true, a: 'DIG ▶', b: '◀ DIG' },
    pet: [302, 418],
    thumb: function (g, w, h, tex, T) {
      g.fillStyle = '#16122a'; g.fillRect(0, 0, w, h);
      for (var x = 0; x < 8; x++) { g.drawImage(tex.blocks[T.CLAY].top, 0, 0, 16, 16, x * 8, 20, 8, 8); g.drawImage(tex.blocks[T.CLAY].top, 0, 0, 16, 16, x * 8, 40, 8, 8); }
      g.fillStyle = '#8a6a3a'; g.fillRect(40, 20, 2, 20); g.fillRect(46, 20, 2, 20); for (var y = 22; y < 40; y += 4) g.fillRect(40, y, 8, 1);
      g.fillStyle = '#f7c936'; g.fillRect(12, 14, 6, 6); g.fillRect(26, 34, 6, 6);
      g.drawImage(tex.mons.mudge[0], 50, 30, 10, 10);
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, TS = 20, OY = 44, Wc = 16;
      var grid, Rr, Rh, holes, hero, mons, spawn, goldLeft, lvlIdx = 0, grabbed = 0, trapped = 0, digCd = 0;
      function at(e) { return [Math.round(e.x), Math.round(e.y)]; }
      function setup() {
        var rows = levelRows(lvlIdx); grid = rows.map(function (r) { return r.split(''); });
        holes = {}; Rr = rules(grid, holes); Rh = rules(grid, null); /* the hero runs over open holes; Mudges fall in */ mons = []; goldLeft = 0; spawn = { mons: [] };
        grid.forEach(function (r, y) { r.forEach(function (ch, x) {
          if (ch === 'P') { spawn.hero = [x, y]; r[x] = '.'; }
          if (ch === 'E') { spawn.mons.push([x, y]); r[x] = '.'; }
          if (ch === '$') goldLeft++;
        }); });
        place();
      }
      function ent(p, sp) { return { x: p[0], y: p[1], tx: p[0], ty: p[1], sp: sp, face: 1, trapped: 0 }; }
      function place() {
        hero = ent(spawn.hero, 5.2); hero.inv = 1.2;
        mons = spawn.mons.map(function (p) { return ent(p, Math.min(4.4, 2.6 + lvlIdx * 0.3)); });
        if (lvlIdx >= 2) { var extra = ent([spawn.mons[0][0] === 7 ? 12 : 7, 1], Math.min(4.4, 2.6 + lvlIdx * 0.3)); mons.push(extra); }
      }
      function occByMon(x, y) { return mons.some(function (m) { return m.trapped && Math.round(m.x) === x && Math.round(m.y) === y; }); }
      function aligned(e) { return e.x === e.tx && e.y === e.ty; }
      function step(e, dt) {
        var dx = e.tx - e.x, dy = e.ty - e.y, d = Math.abs(dx) + Math.abs(dy), mv = e.sp * dt * (dy > 0 && !Rr.support(Math.floor(e.x), Math.floor(e.y)) ? 1.4 : 1);
        if (d <= mv) { e.x = e.tx; e.y = e.ty; } else { e.x += Math.sign(dx) * Math.min(Math.abs(dx), mv); e.y += Math.sign(dy) * Math.min(Math.abs(dy), mv); }
      }
      function go(e, d) { e.tx = e.x + [0, -1, 0, 1][d]; e.ty = e.y + [-1, 0, 1, 0][d]; if (d === 1) e.face = -1; if (d === 3) e.face = 1; }
      function dig(dir) {
        if (!aligned(hero) || digCd > 0) return;
        var x = hero.x, y = hero.y; if (!Rh.support(x, y, occByMon) || Rr.tile(x, y) === 'H') { c.fx('nope'); return; }
        var bx = x + dir, by = y + 1;
        if (Rr.tile(bx, by) !== '#' || holes[bx + ',' + by] || Rr.solid(bx, y) || Rr.tile(bx, y) === 'H') { c.fx('nope'); return; }
        holes[bx + ',' + by] = { t: 5.5 }; digCd = 0.35; hero.face = dir; c.fx('mined', { tile: T.CLAY }); c.K.burst(OXp(bx) + 10, OY + by * TS + 4, '#b86b4b', 8, 100);
      }
      function OXp(x) { return x * TS; }
      function caught() {
        if (hero.inv > 0) return;
        c.fx('death'); if (!c.hit(OXp(hero.x) + 10, OY + hero.y * TS)) { c.say('CAUGHT!', null, 1); place(); }
      }
      setup();
      return {
        a: function () { dig(1); }, b: function () { dig(-1); },
        tap: function (px, py) { var hx = OXp(hero.x) + 10, hy = OY + hero.y * TS + 10; if (Math.abs(py - hy) < 30 && Math.abs(px - hx) < 50 && Math.abs(px - hx) > 8) dig(px > hx ? 1 : -1); },
        lines: function () { return [['Gold grabbed', grabbed], ['Mudges trapped', trapped]]; },
        label: function () { return 'STAGE ' + (lvlIdx + 1); },
        update: function (dt) {
          if (digCd > 0) digCd -= dt; if (hero.inv > 0) hero.inv -= dt;
          // holes refill
          Object.keys(holes).forEach(function (k) {
            var h = holes[k]; h.t -= dt; if (h.t > 0) return;
            var xy = k.split(',').map(Number); delete holes[k];
            if (Math.round(hero.x) === xy[0] && Math.round(hero.y) === xy[1]) caught();
            mons.forEach(function (m) { if (Math.round(m.x) === xy[0] && Math.round(m.y) === xy[1]) { trapped++; c.add(300 * (lvlIdx + 1), OXp(m.x) + 10, OY + m.y * TS, '#ffe680'); c.fx('bonk'); var sp = c.pick([1, 2, 13, 14]); m.x = m.tx = sp; m.y = m.ty = 0; m.trapped = 0; } });
          });
          // hero
          if (aligned(hero)) {
            var x = hero.x, y = hero.y;
            if (grid[y][x] === '$') { grid[y][x] = '.'; goldLeft--; grabbed++; c.add(150 * (lvlIdx + 1), OXp(x) + 10, OY + y * TS, '#ffe680'); c.fx('gem'); if (Math.random() < 0.25) c.ore(null, OXp(x) + 10, OY + y * TS - 20);
              if (!goldLeft) { c.add(1500 * (lvlIdx + 1), W / 2, H / 2, '#ffe680'); c.ore('gold', W / 2, H / 2 - 30); c.levelUp(true); lvlIdx++; c.say('STAGE CLEAR!', 'STAGE ' + (lvlIdx + 1) + ' NEXT', 1.6); setup(); return; } }
            if (!Rh.support(x, y, occByMon)) go(hero, 2);
            else if (c.dir >= 0 && Rh.can(x, y, c.dir) && !(c.dir === 2 && occByMon(x, y + 1))) go(hero, c.dir);
          }
          step(hero, dt);
          // Mudges
          mons.forEach(function (m) {
            if (m.trapped) { m.trapped += dt; return; }
            if (aligned(m)) {
              var x = m.x, y = m.y;
              if (holes[x + ',' + y]) { m.trapped = 0.01; c.fx('splash'); return; }
              if (!Rr.support(x, y, occByMon)) { go(m, 2); }
              else {
                var hx = Math.round(hero.x), hy = Math.round(hero.y), opts = [0, 1, 2, 3].filter(function (d) { return Rr.can(x, y, d) && !(d === 2 && Rr.tile(x, y + 1) !== 'H' && Rr.tile(x, y) !== '-' && Rr.tile(x, y) !== 'H'); });
                if (opts.length) {
                  var best = opts[0], bs = 1e9;
                  opts.forEach(function (d) { var nx = x + [0, -1, 0, 1][d], ny = y + [-1, 0, 1, 0][d], sc = Math.abs(ny - hy) * 3 + Math.abs(nx - hx) + Math.random() * 1.5; if (d === (m.last + 2) % 4) sc += 2; if (sc < bs) { bs = sc; best = d; } });
                  m.last = best; go(m, best);
                }
              }
            }
            step(m, dt);
            if (!m.trapped && Math.abs(m.x - hero.x) < 0.6 && Math.abs(m.y - hero.y) < 0.6) caught();
          });
        },
        draw: function (g) {
          g.fillStyle = '#16122a'; g.fillRect(0, 0, W, H);
          for (var y = 0; y < grid.length; y++) for (var x = 0; x < Wc; x++) {
            var t = grid[y][x], px = OXp(x), py = OY + y * TS, hole = holes[x + ',' + y];
            if (t === '#') {
              if (hole) { g.fillStyle = '#0c080f'; g.fillRect(px, py, TS, TS); if (hole.t < 1.2) { var f = 1 - hole.t / 1.2; g.drawImage(c.tex.blocks[T.CLAY].top, 0, 0, 16, 16 * f, px, py + TS * (1 - f), TS, TS * f); } }
              else g.drawImage(c.tex.blocks[T.CLAY].top, 0, 0, 16, 16, px, py, TS, TS);
            } else if (t === '=') g.drawImage(c.tex.blocks[T.BASALT].top, 0, 0, 16, 16, px, py, TS, TS);
            else if (t === 'H') { g.fillStyle = '#8a6a3a'; g.fillRect(px + 3, py, 3, TS); g.fillRect(px + 14, py, 3, TS); for (var r = 2; r < TS; r += 6) g.fillRect(px + 3, py + r, 14, 2); }
            else if (t === '-') { g.fillStyle = '#c9b08a'; g.fillRect(px, py + 2, TS, 2); }
            else if (t === '$') c.gold(g, px + 5, py + 8 + Math.round(Math.sin(c.time * 4 + x) * 1), 11);
          }
          mons.forEach(function (m) { c.mon(g, 'mudge', OXp(m.x) + 1, OY + m.y * TS + 1, 18, hero.x < m.x ? 1 : 3); if (m.trapped) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(OXp(m.x), OY + m.y * TS + 12, TS, 8); } });
          if (!(hero.inv > 0 && Math.floor(c.time * 12) % 2)) c.hero(g, OXp(hero.x) + 1, OY + hero.y * TS + 1, 18, Rr.tile(Math.round(hero.x), Math.round(hero.y)) === 'H' && !aligned(hero) && hero.ty !== hero.y ? 'up' : hero.face > 0 ? 'right' : 'left', aligned(hero) ? 0 : 1 + Math.floor(c.time * 8) % 2);
          c.text(g, 'GOLD ' + goldLeft, 8, 27, 2, '#ffe680'); c.text(g, 'DIG: A OR TAP BESIDE YOU', 150, 30, 1, '#bbb');
        }
      };
    }
  });
})();
