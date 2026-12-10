/* Blockcade v5.19 — Tank Duel: two block tanks in a small maze on one phone. Drag in your half to drive, tap to fire bouncing shots. First to 5. */
(function () {
  'use strict';
  var R = PCMini.reg;
  // 16 x 19 cells of 20 px under a 40 px header; '#' = stone wall. The layout is the same turned upside down, so both sides are fair.
  var MAP = [
    '################',
    '#..............#',
    '#..............#',
    '#...##....##...#',
    '#...#......#...#',
    '#..............#',
    '#.##...##...##.#',
    '#..............#',
    '#......##......#',
    '#..#........#..#',
    '#......##......#',
    '#..............#',
    '#.##...##...##.#',
    '#..............#',
    '#...#......#...#',
    '#...##....##...#',
    '#..............#',
    '#..............#',
    '################'
  ];
  var CELL = 20, TOP = 40, COLS = 16, ROWS = MAP.length;
  function wall(x, y) { var cx = Math.floor(x / CELL), cy = Math.floor((y - TOP) / CELL); if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return true; return MAP[cy][cx] === '#'; }
  function hitsWall(x, y, r) { return wall(x - r, y - r) || wall(x + r, y - r) || wall(x - r, y + r) || wall(x + r, y + r); }
  R({
    id: 'tankduel', name: 'Tank Duel', cat: 'action', twoP: true, medals: [300, 600, 900], music: 'lava', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Play a friend on one phone, or Rumble by yourself! Drag to drive your tank, tap to fire. Shots bounce off walls! First to 5 hits wins.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      g.fillStyle = '#2a2a30'; g.fillRect(0, 0, w, h);
      g.drawImage(tex.blocks[T.STONE].top, 0, 0, 16, 16, 20, 18, 24, 8);
      g.fillStyle = '#f7c936'; g.fillRect(8, 32, 12, 10); g.fillRect(18, 36, 8, 3);
      g.fillStyle = '#3f8fe0'; g.fillRect(44, 6, 12, 10); g.fillRect(38, 10, 8, 3);
      g.fillStyle = '#fff'; g.fillRect(30, 37, 3, 3);
      PCTex.drawText(g, '2P', 46, 38, 1, '#fff', '#000');
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, WIN = 5, SPEED = 70, SHOT = 170, RAD = 7;
      var COLS2 = ['#f7c936', '#7ec8ff'], NAMES = ['GOLD', 'BLUE'];
      var START = [[2.5 * CELL, TOP + 16.5 * CELL, -Math.PI / 2], [13.5 * CELL, TOP + 2.5 * CELL, Math.PI / 2]];
      var tanks, shots = [], score = [0, 0], wait = 1.2, fingers = {}, hitsTotal = 0, fired = 0, mode = PCDuelMode.start('tankduel'), ai = { t: 0, wander: 0, lastX: 0, lastY: 0, stuck: 0 };   // v5.20 mode 1 = vs Rumble, 2 = two players
      var layer = document.createElement('canvas'); layer.width = W; layer.height = H;
      (function () {
        var g = layer.getContext('2d'); g.imageSmoothingEnabled = false;
        g.fillStyle = '#26232c'; g.fillRect(0, 0, W, H);
        for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
          if (MAP[y][x] === '#') c.block(g, T.STONE, x * CELL, TOP + y * CELL, CELL);
          else { g.fillStyle = (x + y) % 2 ? '#3a3530' : '#403a34'; g.fillRect(x * CELL, TOP + y * CELL, CELL, CELL); }
        }
        g.fillStyle = 'rgba(247,201,54,0.07)'; g.fillRect(0, TOP + ROWS * CELL / 2, W, ROWS * CELL / 2);
        g.fillStyle = 'rgba(126,200,255,0.07)'; g.fillRect(0, TOP, W, ROWS * CELL / 2);
      })();
      function reset() { tanks = START.map(function (s, i) { return { i: i, x: s[0], y: s[1], a: s[2], want: s[2], drive: null, inv: 1.2, cool: 0 }; }); shots = []; if (ai) { ai.wander = 0; ai.stuck = 0; } }
      reset();
      function fire(t) {
        if (wait > 0 || t.cool > 0 || shots.filter(function (s) { return s.who === t.i; }).length >= 2) return;
        var sx = t.x + Math.cos(t.a) * 11, sy = t.y + Math.sin(t.a) * 11;
        if (wall(sx, sy)) return;
        shots.push({ who: t.i, x: sx, y: sy, vx: Math.cos(t.a) * SHOT, vy: Math.sin(t.a) * SHOT, life: 3, bounces: 0 });
        t.cool = 0.35; fired++; c.fx('hop');
      }
      // clear straight line between two points (no wall in the way)
      function sight(ax, ay, bx, by) { var n = Math.ceil(Math.hypot(bx - ax, by - ay) / 6); for (var i = 1; i < n; i++) if (wall(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true; }
      function think(dt) {      // Rumble drives the blue tank: aim and fire when it can see gold, otherwise roam toward gold
        var me = tanks[1], you = tanks[0]; ai.t -= dt;
        var hard = PCDuelMode.isHard('tankduel'); me.slow = hard ? 1 : 0.62;
        var see = sight(me.x, me.y, you.x, you.y), aim = Math.atan2(you.y - me.y, you.x - me.x) + (hard ? 0 : ai.miss || 0);
        if (see) {
          me.want = aim; me.drive = Math.hypot(you.x - me.x, you.y - me.y) > 90 ? 'ai' : null;
          var d = aim - me.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          if (!me.drive) me.a += c.clamp(d, -5 * dt, 5 * dt);
          if (Math.abs(d) < 0.12 && ai.t <= 0) { fire(me); ai.t = hard ? 0.9 - Math.min(0.4, score[0] * 0.08) : 1.9 + Math.random(); ai.miss = c.rnd(-0.3, 0.3); }
        } else {
          if (ai.wander <= 0 || ai.stuck > 0.6) { me.want = aim + c.rnd(-1.4, 1.4); ai.wander = c.rnd(0.8, 1.6); ai.stuck = 0; }
          ai.wander -= dt; me.drive = 'ai';
          if (Math.hypot(me.x - ai.lastX, me.y - ai.lastY) < 0.5) ai.stuck += dt; else ai.stuck = 0;
          ai.lastX = me.x; ai.lastY = me.y;
        }
      }
      function name(i) { return i ? (mode === 1 ? 'RUMBLE' : 'BLUE') : (mode === 1 ? 'YOU' : 'GOLD'); }
      function point(who, x, y) {
        score[who]++; hitsTotal++; if (who === 0 || mode === 2) c.add(100, W / 2, H / 2, COLS2[who]);   // Rumble's points don't count toward your score c.fx('boom'); c.buzz([40, 30, 60]); c.K.burst(x, y, '#ff8a1f', 18, 200); c.shake = 0.3;
        c.say(name(who) + (who === 0 && mode === 1 ? ' SCORE!' : ' SCORES!'), score[0] + ' - ' + score[1], 1.1);
        if (score[who] >= WIN) { c.fx('extralife'); c.end(mode === 1 ? who === 0 : true, name(who) + (who === 0 && mode === 1 ? ' WIN ' : ' WINS ') + score[who] + ' - ' + score[1 - who] + '!', null, { winner: who }); return; }
        reset(); wait = 1.2;
      }
      // a finger belongs to the tank whose half it went down in (bottom = gold, top = blue)
      function owner(y) { return mode === 1 || y > TOP + ROWS * CELL / 2 ? 0 : 1; }
      return {
        multi: function (id, phase, x, y) {
          if (!mode) { if (phase === 'down') { mode = PCDuelMode.pick(c, x, y, 'tankduel'); if (mode) wait = 1; } return; }
          if (phase === 'down') { fingers[id] = { who: owner(y), sx: x, sy: y, moved: false }; return; }
          var f = fingers[id]; if (!f) return;
          var t = tanks[f.who];
          if (phase === 'up') { if (!f.moved) fire(t); if (t.drive === id) t.drive = null; delete fingers[id]; return; }
          var dx = x - f.sx, dy = y - f.sy;
          if (Math.hypot(dx, dy) > 10) { f.moved = true; t.drive = id; t.want = Math.atan2(dy, dx); }
        },
        a: function () { if (!mode) { mode = PCDuelMode.easy1P('tankduel'); wait = 1; return; } fire(tanks[0]); },
        lines: function () { return [[mode === 1 ? 'You' : 'Gold player', score[0]], [mode === 1 ? 'Rumble' : 'Blue player', score[1]], ['Shots fired', fired]]; },
        label: function () { return score[0] + ' - ' + score[1]; },
        update: function (dt) {
          if (c.dir >= 0) { tanks[0].want = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][c.dir]; tanks[0].drive = 'keys'; } else if (tanks[0].drive === 'keys') tanks[0].drive = null;
          if (!mode) return;
          if (wait > 0) { wait -= dt; return; }
          if (mode === 1) think(dt);
          tanks.forEach(function (t) {
            t.cool -= dt; if (t.inv > 0) t.inv -= dt;
            if (t.drive == null) return;
            var d = t.want - t.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
            var turn = 7 * dt; t.a += Math.abs(d) < turn ? d : Math.sign(d) * turn;
            if (Math.abs(d) < 1.2) {
              var sp = SPEED * (t.slow || 1), nx = t.x + Math.cos(t.a) * sp * dt, ny = t.y + Math.sin(t.a) * sp * dt;
              if (!hitsWall(nx, t.y, RAD)) t.x = nx;
              if (!hitsWall(t.x, ny, RAD)) t.y = ny;
            }
          });
          var a = tanks[0], b = tanks[1], dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy);
          if (dd < RAD * 2 && dd > 0) { var push = (RAD * 2 - dd) / 2, ux = dx / dd, uy = dy / dd; if (!hitsWall(a.x - ux * push, a.y - uy * push, RAD)) { a.x -= ux * push; a.y -= uy * push; } if (!hitsWall(b.x + ux * push, b.y + uy * push, RAD)) { b.x += ux * push; b.y += uy * push; } }
          for (var i = shots.length - 1; i >= 0; i--) {
            var s = shots[i]; s.life -= dt;
            var nx2 = s.x + s.vx * dt, ny2 = s.y + s.vy * dt, bounced = false;
            if (wall(nx2, s.y)) { s.vx = -s.vx; bounced = true; } else s.x = nx2;
            if (wall(s.x, ny2)) { s.vy = -s.vy; bounced = true; } else s.y = ny2;
            if (bounced) { s.bounces++; c.fx('click'); }
            if (s.life <= 0 || s.bounces > 3) { shots.splice(i, 1); continue; }
            for (var k = 0; k < 2; k++) {
              var t = tanks[k];
              if (t.inv > 0 || (k === s.who && s.bounces === 0)) continue;
              if (Math.abs(s.x - t.x) < RAD + 2 && Math.abs(s.y - t.y) < RAD + 2) { shots.splice(i, 1); point(1 - k, t.x, t.y); return; }
            }
          }
        },
        draw: function (g) {
          g.drawImage(layer, 0, 0);
          shots.forEach(function (s) { g.fillStyle = '#fff'; g.fillRect(Math.round(s.x - 2), Math.round(s.y - 2), 4, 4); g.fillStyle = COLS2[s.who]; g.fillRect(Math.round(s.x - 1), Math.round(s.y - 1), 2, 2); });
          tanks.forEach(function (t) {
            if (t.inv > 0 && Math.floor(c.time * 12) % 2) return;
            g.save(); g.translate(Math.round(t.x), Math.round(t.y)); g.rotate(t.a);
            g.fillStyle = '#1a1420'; g.fillRect(-9, -9, 18, 18);
            g.fillStyle = t.i ? '#3f8fe0' : '#d9a520'; g.fillRect(-8, -8, 16, 16);
            g.fillStyle = t.i ? '#7ec8ff' : '#f7c936'; g.fillRect(-6, -6, 12, 12);
            g.fillStyle = '#1a1420'; g.fillRect(-8, -9, 16, 3); g.fillRect(-8, 6, 16, 3);
            g.fillStyle = '#2a2430'; g.fillRect(0, -2, 13, 4); g.fillStyle = '#c9ccd4'; g.fillRect(0, -1, 12, 2);
            g.restore();
          });
          if (mode === 1) c.mon(g, 'rumble', tanks[1].x - 6, tanks[1].y - 6, 12, 2);
          c.text(g, (mode === 1 ? 'YOU ' : 'GOLD ') + score[0], 8, 24, 2, COLS2[0]);
          var bs = (mode === 1 ? 'RUMBLE ' : 'BLUE ') + score[1]; c.text(g, bs, W - 8 - PCTex.textWidth(bs, 2), 24, 2, COLS2[1]);
          if (!mode) { PCDuelMode.draw(c, g); return; }
          if (c.time < 8) c.ctext(g, 'DRAG TO DRIVE - TAP TO FIRE', W / 2, H - 2 - 8, 1, '#ddd');
        }
      };
    }
  });
})();
