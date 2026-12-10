/* Blockcade v5.14 — Pong Duel: two players on one phone, one at each end. First to 7 wins. */
(function () {
  'use strict';
  var R = PCMini.reg;
  R({
    id: 'duel', name: 'Pong Duel', cat: 'action', twoP: true, medals: [150, 400, 900], music: 'meadow', lives: 0, noLevel: true,
    blurb: '2 PLAYERS on one phone! Each player drags a plank at their end of the screen. First to 7 points wins.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 232],
    thumb: function (g, w, h, tex, T) {
      for (var y = 0; y < h; y += 16) for (var x = 0; x < w; x += 16) g.drawImage(tex.blocks[T.GRASS].top, x, y);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, 23, w, 2);
      g.fillStyle = '#f7c936'; g.fillRect(24, 42, 18, 4); g.fillStyle = '#3f8fe0'; g.fillRect(18, 4, 18, 4); g.fillStyle = '#5ef0a8'; g.fillRect(36, 26, 6, 6);
      PCTex.drawText(g, '2P', 46, 2, 1, '#fff', '#000');
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, WIN = 7, PW = 60;
      var p1 = W / 2, p2 = W / 2, s1 = 0, s2 = 0, hits = 0, rally = 0, best = 0, wait = 1.2, fingers = {};
      var b = { x: W / 2, y: H / 2, vx: 0, vy: 0 }, Y1 = H - 40, Y2 = 52;
      function serve(dir) { var a = c.rnd(-0.5, 0.5), s = 190; b.x = W / 2; b.y = H / 2; b.vx = Math.sin(a) * s; b.vy = dir * Math.cos(a) * s; wait = 1; rally = 0; }
      function point(who) {
        if (who === 1) s1++; else s2++; best = Math.max(best, rally);
        c.fx('crystal'); c.buzz([25, 30, 25]); c.say(who === 1 ? 'GOLD SCORES!' : 'BLUE SCORES!', s1 + ' - ' + s2, 1.1);
        if (s1 >= WIN || s2 >= WIN) { c.fx('extralife'); c.end(true, (s1 > s2 ? 'GOLD' : 'BLUE') + ' WINS ' + Math.max(s1, s2) + ' - ' + Math.min(s1, s2) + '!', null, { winner: s1 > s2 ? 0 : 1 }); return; }
        serve(who === 1 ? -1 : 1);
      }
      serve(1);
      function steer(x, y) { if (y > H / 2) p1 = x; else p2 = x; }
      return {
        multi: function (id, phase, x, y) { if (phase === 'up') { delete fingers[id]; return; } if (phase === 'down') fingers[id] = y > H / 2 ? 1 : 2; if (fingers[id] === 1) p1 = x; else if (fingers[id] === 2) p2 = x; },
        lines: function () { return [['Gold player', s1], ['Blue player', s2], ['Longest rally', best]]; },
        label: function () { return s1 + ' - ' + s2; },
        update: function (dt) {
          if (c.dir === 1) p1 -= 260 * dt; if (c.dir === 3) p1 += 260 * dt;     // keyboard moves the gold (bottom) plank
          p1 = c.clamp(p1, PW / 2, W - PW / 2); p2 = c.clamp(p2, PW / 2, W - PW / 2);
          if (wait > 0) { wait -= dt; return; }
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < 6) { b.x = 6; b.vx = Math.abs(b.vx); } if (b.x > W - 6) { b.x = W - 6; b.vx = -Math.abs(b.vx); }
          if (b.vy > 0 && b.y >= Y1 - 5 && b.y <= Y1 + 8 && Math.abs(b.x - p1) < PW / 2 + 4) { b.vy = -Math.abs(b.vy) * 1.05; b.vx += (b.x - p1) * 4; b.y = Y1 - 5; hits++; rally++; c.add(10, p1, Y1 - 14, '#f7c936'); c.fx('bonk'); }
          if (b.vy < 0 && b.y <= Y2 + 5 && b.y >= Y2 - 8 && Math.abs(b.x - p2) < PW / 2 + 4) { b.vy = Math.abs(b.vy) * 1.05; b.vx += (b.x - p2) * 4; b.y = Y2 + 5; hits++; rally++; c.add(10, p2, Y2 + 14, '#7ec8ff'); c.fx('hop'); }
          b.vx = c.clamp(b.vx, -280, 280); b.vy = c.clamp(b.vy, -460, 460);
          if (b.y < 24) point(1); else if (b.y > H + 6) point(2);
        },
        draw: function (g) {
          c.fill(g, T.GRASS, 0, 0, W, H, 32); g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(0, 0, W, H);
          g.fillStyle = 'rgba(63,143,224,0.12)'; g.fillRect(0, 22, W, H / 2 - 22); g.fillStyle = 'rgba(247,201,54,0.10)'; g.fillRect(0, H / 2, W, H / 2);
          g.fillStyle = 'rgba(255,255,255,0.3)'; for (var x = 4; x < W; x += 24) g.fillRect(x, H / 2 - 1, 12, 3);
          // the blue player sits at the far end, so their score reads upside down for them
          g.save(); g.translate(W / 2, H / 2 - 40); g.rotate(Math.PI); c.ctext(g, String(s2), 0, -14, 4, '#7ec8ff'); g.restore();
          c.ctext(g, String(s1), W / 2, H / 2 + 26, 4, '#f7c936');
          g.fillStyle = '#1b3a5c'; g.fillRect(p2 - PW / 2, Y2 - 5, PW, 10); g.fillStyle = '#3f8fe0'; g.fillRect(p2 - PW / 2 + 1, Y2 - 4, PW - 2, 8);
          c.block(g, T.PLANKS, p1 - PW / 2, Y1, PW, 10); g.fillStyle = 'rgba(247,201,54,0.35)'; g.fillRect(p1 - PW / 2, Y1, PW, 3);
          g.fillStyle = '#2f8a5a'; g.fillRect(b.x - 7, b.y - 7, 14, 14); g.fillStyle = '#5ef0a8'; g.fillRect(b.x - 6, b.y - 6, 12, 12); g.fillStyle = '#123'; g.fillRect(b.x - 4, b.y - 2, 2, 3); g.fillRect(b.x + 2, b.y - 2, 2, 3);
          if (wait > 0 && s1 + s2 === 0) { c.ctext(g, 'BLUE: DRAG UP HERE', W / 2, 90, 1, '#7ec8ff'); c.ctext(g, 'GOLD: DRAG DOWN HERE', W / 2, H - 70, 1, '#f7c936'); }
        }
      };
    }
  });
})();
