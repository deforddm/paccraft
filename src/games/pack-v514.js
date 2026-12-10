/* Blockcade v5.14 — Pong Duel: two players on one phone, one at each end. First to 7 wins. */
(function () {
  'use strict';
  var R = PCMini.reg;
  // v5.20 shared "1 PLAYER vs RUMBLE / 2 PLAYERS" chooser shown at the start of a duel match
  window.PCDuelMode = {
    last: {},     // v5.21: the choice per game is kept for Play Again and cleared when you go back to the arcade (cab.js quit)
    hard: {},     // v5.22: true when the 1-player game is against full-power Rumble, false for the easy Rumble
    start: function (id) { return this.last[id] || 0; },
    isHard: function (id) { return !!this.hard[id]; },
    easy1P: function (id) { this.last[id] = 1; this.hard[id] = false; return 1; },     // keyboard A on the card = easy 1 player
    btns: function (W, H) { return [
      { y: H / 2 - 96, h: 50, t: '1 PLAYER EASY', s: 'VS A SLEEPY RUMBLE', m: 1, hard: false, col: '#7dff8a' },
      { y: H / 2 - 36, h: 50, t: '1 PLAYER HARD', s: 'VS RUMBLE AT FULL POWER', m: 1, hard: true, col: '#f7c936' },
      { y: H / 2 + 34, h: 50, t: '2 PLAYERS', s: 'ON ONE PHONE', m: 2, hard: false, col: '#7ec8ff' }]; },
    pick: function (c, x, y, id) {
      var hit = null; this.btns(c.W, c.H).forEach(function (b) { if (y >= b.y && y <= b.y + b.h && x > 24 && x < c.W - 24) hit = b; });
      if (!hit) return 0;
      c.fx('click'); if (id) { this.last[id] = hit.m; this.hard[id] = hit.hard; }
      return hit.m;
    },
    draw: function (c, g) {
      var W = c.W, H = c.H; g.fillStyle = 'rgba(10,6,16,0.72)'; g.fillRect(0, 0, W, H);
      c.ctext(g, 'WHO IS PLAYING?', W / 2, H / 2 - 130, 2, '#fff');
      this.btns(W, H).forEach(function (b) {
        g.fillStyle = '#1a1420'; g.fillRect(24, b.y, W - 48, b.h); g.fillStyle = b.col; g.fillRect(27, b.y + 3, W - 54, b.h - 6);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(27, b.y + b.h - 12, W - 54, 9);
        c.ctext(g, b.t, W / 2, b.y + 9, 2, '#1a1420'); c.ctext(g, b.s, W / 2, b.y + 31, 1, '#1a1420');
      });
    }
  };
  R({
    id: 'duel', name: 'Pong Duel', cat: 'action', twoP: true, medals: [150, 400, 900], music: 'meadow', lives: 0, noLevel: true,
    blurb: 'Play a friend on one phone, or play Rumble by yourself! Drag your plank at your end of the screen. First to 7 points wins.',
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
      var p1 = W / 2, p2 = W / 2, s1 = 0, s2 = 0, hits = 0, rally = 0, best = 0, wait = 1.2, fingers = {}, mode = PCDuelMode.start('duel'), aiErr = 0;   // mode 1 = vs Rumble, 2 = two players
      var b = { x: W / 2, y: H / 2, vx: 0, vy: 0 }, Y1 = H - 40, Y2 = 52;
      function serve(dir) { var a = c.rnd(-0.5, 0.5), s = 190; b.x = W / 2; b.y = H / 2; b.vx = Math.sin(a) * s; b.vy = dir * Math.cos(a) * s; wait = 1; rally = 0; aiErr = c.rnd(-22, 22); }
      function blueName() { return mode === 1 ? 'RUMBLE' : 'BLUE'; }
      function point(who) {
        if (who === 1) s1++; else s2++; best = Math.max(best, rally);
        c.fx('crystal'); c.buzz([25, 30, 25]); c.say(who === 1 ? (mode === 1 ? 'YOU SCORE!' : 'GOLD SCORES!') : blueName() + ' SCORES!', s1 + ' - ' + s2, 1.1);
        if (s1 >= WIN || s2 >= WIN) { c.fx('extralife'); c.end(mode === 1 ? s1 > s2 : true, (s1 > s2 ? (mode === 1 ? 'YOU' : 'GOLD') : blueName()) + (s1 > s2 && mode === 1 ? ' WIN ' : ' WINS ') + Math.max(s1, s2) + ' - ' + Math.min(s1, s2) + '!', null, { winner: s1 > s2 ? 0 : 1 }); return; }
        serve(who === 1 ? -1 : 1);
      }
      serve(1);
      function steer(x, y) { if (y > H / 2) p1 = x; else p2 = x; }
      return {
        multi: function (id, phase, x, y) { if (!mode) { if (phase === 'down') mode = PCDuelMode.pick(c, x, y, 'duel'); return; } if (phase === 'up') { delete fingers[id]; return; } if (phase === 'down') fingers[id] = (y > H / 2 || mode === 1) ? 1 : 2; if (fingers[id] === 1) p1 = x; else if (fingers[id] === 2) p2 = x; },
        lines: function () { return [[mode === 1 ? 'You' : 'Gold player', s1], [mode === 1 ? 'Rumble' : 'Blue player', s2], ['Longest rally', best]]; },
        label: function () { return s1 + ' - ' + s2; },
        update: function (dt) {
          if (c.dir === 1) p1 -= 260 * dt; if (c.dir === 3) p1 += 260 * dt;     // keyboard moves the gold (bottom) plank
          if (!mode) { if (c.a) mode = PCDuelMode.easy1P('duel'); return; }
          if (mode === 1) {     // Rumble follows the ball on its way up, with a little wobble so it can be beaten
            var hard = PCDuelMode.isHard('duel'), tgt = b.vy < 0 ? b.x + aiErr * (hard ? 1 : 1.8) : W / 2, sp = hard ? 150 + Math.min(80, (s1 + s2) * 8) : 92 + Math.min(30, (s1 + s2) * 3);
            p2 += c.clamp(tgt - p2, -sp * dt, sp * dt);
          }
          p1 = c.clamp(p1, PW / 2, W - PW / 2); p2 = c.clamp(p2, PW / 2, W - PW / 2);
          if (wait > 0) { wait -= dt; return; }
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < 6) { b.x = 6; b.vx = Math.abs(b.vx); } if (b.x > W - 6) { b.x = W - 6; b.vx = -Math.abs(b.vx); }
          if (b.vy > 0 && b.y >= Y1 - 5 && b.y <= Y1 + 8 && Math.abs(b.x - p1) < PW / 2 + 4) { b.vy = -Math.abs(b.vy) * 1.05; b.vx += (b.x - p1) * 4; b.y = Y1 - 5; hits++; rally++; c.add(10, p1, Y1 - 14, '#f7c936'); c.fx('bonk'); }
          if (b.vy < 0 && b.y <= Y2 + 5 && b.y >= Y2 - 8 && Math.abs(b.x - p2) < PW / 2 + 4) { b.vy = Math.abs(b.vy) * 1.05; b.vx += (b.x - p2) * 4; b.y = Y2 + 5; hits++; rally++; aiErr = c.rnd(-26, 26); if (mode === 2) c.add(10, p2, Y2 + 14, '#7ec8ff'); c.fx('hop'); }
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
          if (mode === 1) c.mon(g, 'rumble', p2 - 8, Y2 - 26, 16, 2);
          if (!mode) { PCDuelMode.draw(c, g); return; }
          if (wait > 0 && s1 + s2 === 0) { if (mode === 2) c.ctext(g, 'BLUE: DRAG UP HERE', W / 2, 90, 1, '#7ec8ff'); c.ctext(g, mode === 1 ? 'DRAG TO MOVE YOUR PLANK' : 'GOLD: DRAG DOWN HERE', W / 2, H - 70, 1, '#f7c936'); }
        }
      };
    }
  });
})();
