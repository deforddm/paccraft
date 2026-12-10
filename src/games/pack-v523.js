/* Blockcade v5.23 — Rail Duel: light-cycle style minecart duel. Leave a rail behind you, make the other cart crash. 1 player vs Rumble or 2 players. */
(function () {
  'use strict';
  var R = PCMini.reg;
  var CS = 10, TOP = 40, COLS = 32, ROWS = 38, WIN = 3;
  var DX = [0, -1, 0, 1], DY = [-1, 0, 1, 0];          // 0 up, 1 left, 2 down, 3 right (same as c.dir)
  R({
    id: 'railduel', name: 'Rail Duel', cat: 'action', twoP: true, medals: [100, 200, 300], music: 'caves', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Play a friend or Rumble! Your cart lays rail behind it. Swipe to turn and make the other cart crash into a rail. First to 3 wins.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      g.fillStyle = '#14101c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f7c936'; g.fillRect(8, 40, 4, 6); g.fillRect(8, 20, 4, 24); g.fillRect(8, 20, 26, 4);
      g.fillStyle = '#7ec8ff'; g.fillRect(52, 4, 4, 22); g.fillRect(36, 24, 20, 4); g.fillRect(36, 24, 4, 12);
      g.fillStyle = '#fff'; g.fillRect(32, 19, 6, 6); g.fillRect(35, 34, 6, 6);
      PCTex.drawText(g, '2P', 46, 38, 1, '#fff', '#000');
    },
    make: function (c) {
      var W = c.W, H = c.H, COL = ['#f7c936', '#7ec8ff'], DARK = ['#8a6a10', '#2a5f8f'];
      var grid, carts, score = [0, 0], wait = 1.4, step = 0, mode = PCDuelMode.start('railduel'), fingers = {}, crashes = 0, turns = 0;
      function name(i) { return i ? (mode === 1 ? 'RUMBLE' : 'BLUE') : (mode === 1 ? 'YOU' : 'GOLD'); }
      function round() {
        grid = new Uint8Array(COLS * ROWS);
        carts = [{ x: 8, y: ROWS - 4, d: 0, next: 0, alive: true }, { x: COLS - 9, y: 3, d: 2, next: 2, alive: true }];
        carts.forEach(function (k, i) { grid[k.y * COLS + k.x] = i + 1; });
        wait = 1.4; step = 0;
      }
      round();
      function free(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && !grid[y * COLS + x]; }
      function turn(i, d) { var k = carts[i]; if (d < 0 || (d + 2) % 4 === k.d) return; if (k.next !== d) turns++; k.next = d; }
      // room left after moving one step in direction d (capped flood fill)
      function room(x, y, cap) {
        if (!free(x, y)) return 0;
        var seen = {}, q = [x + y * COLS], n = 0; seen[q[0]] = 1;
        while (q.length && n < cap) {
          var p = q.shift(), px = p % COLS, py = (p - px) / COLS; n++;
          for (var d = 0; d < 4; d++) { var nx = px + DX[d], ny = py + DY[d], key = nx + ny * COLS; if (!seen[key] && free(nx, ny)) { seen[key] = 1; q.push(key); } }
        }
        return n;
      }
      function think() {          // Rumble picks a direction for the blue cart before each step
        var k = carts[1], hard = PCDuelMode.isHard('railduel'), best = k.d, bestV = -1;
        [k.d, (k.d + 1) % 4, (k.d + 3) % 4].forEach(function (d) {
          var nx = k.x + DX[d], ny = k.y + DY[d];
          var v = hard ? room(nx, ny, 260) : (free(nx, ny) ? Math.min(room(nx, ny, 24), 20) + Math.random() * 6 + (d === k.d ? 2 : 0) : 0);   // easy looks only a short way ahead
          if (hard && v > 0) { var you = carts[0]; v += -0.02 * (Math.abs(nx - you.x) + Math.abs(ny - you.y)) + (d === k.d ? 0.5 : 0); }
          if (v > bestV) { bestV = v; best = d; }
        });
        if (!hard && Math.random() < 0.06) best = c.pick([k.d, (k.d + 1) % 4, (k.d + 3) % 4]);   // easy Rumble wobbles now and then
        k.next = best;
      }
      function tick() {
        if (mode === 1) think();
        carts.forEach(function (k) { k.d = k.next; k.nx = k.x + DX[k.d]; k.ny = k.y + DY[k.d]; });
        var a = carts[0], b = carts[1];
        var deadA = !free(a.nx, a.ny), deadB = !free(b.nx, b.ny);
        if (a.nx === b.nx && a.ny === b.ny) { deadA = deadB = true; }
        if (!deadA) { a.x = a.nx; a.y = a.ny; grid[a.y * COLS + a.x] = 1; }
        if (!deadB) { b.x = b.nx; b.y = b.ny; grid[b.y * COLS + b.x] = 2; }
        if (deadA || deadB) {
          crashes++; c.fx('boom'); c.buzz([40, 30, 60]); c.shake = 0.3;
          [a, b].forEach(function (k, i) { if (i === 0 ? deadA : deadB) c.K.burst(TOPX(k.x), TOPY(k.y), COL[i], 16, 180); });
          if (deadA && deadB) { c.say('CRASH! NO POINT', score[0] + ' - ' + score[1], 1.2); round(); return; }
          var who = deadA ? 1 : 0; score[who]++;
          if (who === 0 || mode === 2) c.add(100, W / 2, H / 2, COL[who]);
          c.fx('crystal'); c.say(name(who) + (who === 0 && mode === 1 ? ' SCORE!' : ' SCORES!'), score[0] + ' - ' + score[1], 1.2);
          if (score[who] >= WIN) { c.fx('extralife'); c.end(mode === 1 ? who === 0 : true, name(who) + (who === 0 && mode === 1 ? ' WIN ' : ' WINS ') + score[who] + ' - ' + score[1 - who] + '!', null, { winner: who }); return; }
          round();
        }
      }
      function TOPX(x) { return x * CS + CS / 2; }
      function TOPY(y) { return TOP + y * CS + CS / 2; }
      function owner(y) { return mode === 1 || y > TOP + ROWS * CS / 2 ? 0 : 1; }
      return {
        multi: function (id, phase, x, y) {
          if (!mode) { if (phase === 'down') { mode = PCDuelMode.pick(c, x, y, 'railduel'); if (mode) wait = 1.2; } return; }
          if (phase === 'down') { fingers[id] = { who: owner(y), sx: x, sy: y }; return; }
          var f = fingers[id]; if (!f) return;
          if (phase === 'up') { delete fingers[id]; return; }
          var dx = x - f.sx, dy = y - f.sy;
          if (Math.hypot(dx, dy) > 16) { turn(f.who, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : (dy > 0 ? 2 : 0)); f.sx = x; f.sy = y; }
        },
        a: function () { if (!mode) { mode = PCDuelMode.easy1P('railduel'); wait = 1.2; } },
        lines: function () { return [[mode === 1 ? 'You' : 'Gold player', score[0]], [mode === 1 ? 'Rumble' : 'Blue player', score[1]], ['Turns', turns]]; },
        label: function () { return score[0] + ' - ' + score[1]; },
        update: function (dt) {
          if (!mode) { if (c.a) { mode = PCDuelMode.easy1P('railduel'); wait = 1.2; } return; }
          if (c.dir >= 0) turn(0, c.dir);
          if (wait > 0) { wait -= dt; return; }
          var rate = mode === 1 && !PCDuelMode.isHard('railduel') ? 7 : 9;   // cells per second
          step += dt * rate;
          while (step >= 1 && !c.done) { step -= 1; tick(); if (wait > 0) break; }
        },
        draw: function (g) {
          g.fillStyle = '#14101c'; g.fillRect(0, 0, W, H);
          g.fillStyle = 'rgba(247,201,54,0.05)'; g.fillRect(0, TOP + ROWS * CS / 2, W, ROWS * CS / 2);
          g.fillStyle = 'rgba(126,200,255,0.05)'; g.fillRect(0, TOP, W, ROWS * CS / 2);
          g.fillStyle = 'rgba(255,255,255,0.04)';
          for (var gx = 0; gx <= COLS; gx += 4) g.fillRect(gx * CS, TOP, 1, ROWS * CS);
          for (var gy = 0; gy <= ROWS; gy += 4) g.fillRect(0, TOP + gy * CS, W, 1);
          g.strokeStyle = '#5a4a6a'; g.lineWidth = 2; g.strokeRect(1, TOP + 1, W - 2, ROWS * CS - 2);
          for (var i = 0; i < grid.length; i++) {
            var v = grid[i]; if (!v) continue;
            var x = (i % COLS) * CS, y = TOP + Math.floor(i / COLS) * CS;
            g.fillStyle = DARK[v - 1]; g.fillRect(x + 1, y + 1, CS - 2, CS - 2);
            g.fillStyle = COL[v - 1]; g.fillRect(x + 3, y + 3, CS - 6, CS - 6);
          }
          carts.forEach(function (k, i) {
            var x = k.x * CS, y = TOP + k.y * CS;
            g.fillStyle = '#1a1420'; g.fillRect(x - 2, y - 2, CS + 4, CS + 4);
            g.fillStyle = '#c9ccd4'; g.fillRect(x - 1, y - 1, CS + 2, CS + 2);
            g.fillStyle = COL[i]; g.fillRect(x + 1, y + 1, CS - 2, CS - 2);
            g.fillStyle = '#1a1420'; g.fillRect(x + CS / 2 - 1 + DX[k.d] * 3, y + CS / 2 - 1 + DY[k.d] * 3, 3, 3);
          });
          if (!mode) { PCDuelMode.draw(c, g); return; }
          c.text(g, name(0) + ' ' + score[0], 8, 24, 2, COL[0]);
          var bs = name(1) + ' ' + score[1]; c.text(g, bs, W - 8 - PCTex.textWidth(bs, 2), 24, 2, COL[1]);
          if (wait > 0 && score[0] + score[1] === 0) c.ctext(g, mode === 1 ? 'SWIPE TO TURN' : 'SWIPE IN YOUR HALF TO TURN', W / 2, TOP + ROWS * CS / 2 - 4, 1, '#ddd');
        }
      };
    }
  });
})();
