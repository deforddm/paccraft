/* Blockcade v5.17 — Joust Duel: two flying knights on one phone. Bump your friend from ABOVE to score. First to 5 wins. */
(function () {
  'use strict';
  var R = PCMini.reg;
  R({
    id: 'joust2', name: 'Joust Duel', cat: 'action', twoP: true, medals: [300, 600, 900], music: 'lava', lives: 0, noLevel: true,
    blurb: 'Play a friend on one phone, or Rumble by yourself! Tap to flap, slide your finger to steer. Bump the other knight from ABOVE. First to 5!',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      g.fillStyle = '#1a0f22'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4361f'; g.fillRect(0, h - 6, w, 6);
      for (var i = 0; i < 3; i++) g.drawImage(tex.blocks[T.BASALT].top, 0, 0, 16, 8, [4, 40, 22][i], [30, 30, 16][i], 20, 4);
      g.fillStyle = '#f7c936'; g.fillRect(8, 20, 10, 8); g.fillStyle = '#3f8fe0'; g.fillRect(44, 18, 10, 8);
      g.fillStyle = '#e8e8ee'; g.fillRect(4, 19, 4, 2); g.fillRect(18, 19, 4, 2); g.fillRect(40, 17, 4, 2); g.fillRect(54, 17, 4, 2);
      PCTex.drawText(g, '2P', 46, 2, 1, '#fff', '#000');
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, LAVA = H - 24, G = 420, WIN = 5;
      var PLAT = [[20, 330, 90], [210, 330, 90], [115, 240, 90], [10, 150, 70], [240, 150, 70], [120, 80, 80]];
      var START = [[45, 150], [275, 150]], NAMES = ['GOLD', 'BLUE'], COLS = ['#f7c936', '#7ec8ff'];
      var K = [mk(0), mk(1)], fingers = {}, score = [0, 0], wait = 1.2, bumps = 0, mode = PCDuelMode.start('joust2'), aiT = 0;   // v5.21 mode 1 = vs Rumble
      function mk(i) { return { i: i, x: START[i][0], y: START[i][1], vx: 0, vy: 0, w: 14, h: 16, ground: false, face: i ? -1 : 1, flap: 0, flapT: 0, inv: 1.5, hold: false, steer: 0 }; }
      function respawn(k) { var hold = k.hold, steer = k.steer, n = mk(k.i); Object.keys(n).forEach(function (key) { k[key] = n[key]; }); k.hold = hold; k.steer = steer; }
      function physics(o, dt) {
        var py = o.y; o.vy = Math.min(320, o.vy + G * dt); o.x += o.vx * dt; o.y += o.vy * dt; o.ground = false;
        if (o.x < -10) o.x += W + 20; if (o.x > W + 10) o.x -= W + 20;
        if (o.y < 30) { o.y = 30; o.vy = Math.abs(o.vy) * 0.3; }
        PLAT.forEach(function (p) {
          if (o.x + o.w / 2 < p[0] || o.x - o.w / 2 > p[0] + p[2]) return;
          if (o.vy >= 0 && py <= p[1] + 0.5 && o.y >= p[1]) { o.y = p[1]; o.vy = 0; o.ground = true; }
          else if (o.vy < 0 && py - o.h >= p[1] + 8 && o.y - o.h < p[1] + 8) { o.y = p[1] + 8 + o.h; o.vy = 40; }
        });
      }
      function flap(o, power) { o.vy = Math.max(-240, o.vy - power); o.flap = 0.18; }
      function nm(i) { return i ? (mode === 1 ? 'RUMBLE' : 'BLUE') : (mode === 1 ? 'YOU' : 'GOLD'); }
      // Rumble's knight tries to get above you and drop on you, and flaps away from the lava
      function think(dt) {
        var me = K[1], you = K[0], dx = you.x - me.x; if (Math.abs(dx) > W / 2) dx = -dx;
        var above = me.y < you.y - 10, ty = you.y - (above ? 6 : 40);
        me.steer = Math.abs(dx) < 10 ? 0 : dx > 0 ? 1 : -1;
        if (!PCDuelMode.isHard('joust2') && Math.sin(c.time * 1.3) > 0.8) me.steer = 0;     // easy Rumble daydreams now and then
        if (!above && Math.abs(dx) < 40 && me.y < you.y + 30) me.steer = dx > 0 ? -1 : 1;    // too low and close: back off and climb
        aiT -= dt;
        if ((aiT <= 0 && me.y > ty && me.vy > -40) || (me.y > LAVA - 60 && me.vy > 0)) { flap(me, 190); aiT = PCDuelMode.isHard('joust2') ? 0.26 - Math.min(0.08, score[0] * 0.02) + Math.random() * 0.12 : 0.36 + Math.random() * 0.22; }
      }
      function point(who, why) {
        score[who]++; if (who === 0 || mode === 2) c.add(100, W / 2, H / 2 - 40, COLS[who]);   // Rumble's points don't count toward your score c.fx('crystal'); c.buzz([25, 30, 25]);
        c.say(nm(who) + (who === 0 && mode === 1 ? ' SCORE' : ' SCORES') + (why === 'lava' ? ' - LAVA!' : '!'), score[0] + ' - ' + score[1], 1.1);
        if (score[who] >= WIN) { c.fx('extralife'); c.end(mode === 1 ? who === 0 : true, nm(who) + (who === 0 && mode === 1 ? ' WIN ' : ' WINS ') + score[who] + ' - ' + score[1 - who] + '!', null, { winner: who }); return; }
        respawn(K[0]); respawn(K[1]); wait = 1.1;
      }
      // each player owns one half of the screen: every tap flaps; while the finger is down, its spot in that half steers
      function setFinger(f, x) {
        var k = K[f.who], local = x - (f.who ? W / 2 : 0);
        k.steer = mode === 1 ? (x < W / 3 ? -1 : x > W * 2 / 3 ? 1 : 0) : (local < W / 6 ? -1 : local > W / 3 ? 1 : 0);
      }
      return {
        multi: function (id, phase, x, y) {
          if (!mode) { if (phase === 'down') { mode = PCDuelMode.pick(c, x, y, 'joust2'); if (mode) wait = 1; } return; }
          if (phase === 'up') { var f0 = fingers[id]; delete fingers[id]; if (f0) { K[f0.who].hold = Object.keys(fingers).some(function (k) { return fingers[k].who === f0.who; }); if (!K[f0.who].hold) K[f0.who].steer = 0; } return; }
          if (phase === 'down') { fingers[id] = { who: mode === 1 || x < W / 2 ? 0 : 1 }; var k = K[fingers[id].who]; k.hold = true; if (wait <= 0) { flap(k, 190); c.fx('hop'); } k.flapT = 0.22; }
          if (fingers[id]) setFinger(fingers[id], x);
        },
        lines: function () { return [[mode === 1 ? 'You' : 'Gold player', score[0]], [mode === 1 ? 'Rumble' : 'Blue player', score[1]], ['Bumps', bumps]]; },
        label: function () { return score[0] + ' - ' + score[1]; },
        update: function (dt) {
          if (c.dir === 1 || c.dir === 3) K[0].steer = c.dir === 1 ? -1 : 1;           // keyboard drives gold
          if (!mode) { if (c.a) { mode = PCDuelMode.easy1P('joust2'); wait = 1; } return; }
          if (wait > 0) { wait -= dt; return; }
          if (mode === 1) think(dt);
          for (var i = 0; i < 2; i++) {
            var k = K[i];
            if (k.steer) k.face = k.steer;
            k.vx += k.steer * 380 * dt; k.vx *= k.ground ? Math.pow(0.02, dt) : Math.pow(0.5, dt); k.vx = c.clamp(k.vx, -150, 150);
            if (k.i === 0 && c.a) { k.flapT -= dt; if (k.flapT <= 0) { flap(k, 120); k.flapT = 0.22; } }   // keyboard: hold A to keep flapping
            k.flap -= dt; if (k.inv > 0) k.inv -= dt;
            physics(k, dt);
            if (k.y > LAVA) { c.K.burst(k.x, LAVA, '#ff8a1f', 14, 180); point(1 - i, 'lava'); return; }
          }
          if (c.dir !== 1 && c.dir !== 3 && !Object.keys(fingers).some(function (id) { return fingers[id].who === 0; })) K[0].steer = 0;
          var a = K[0], b = K[1];
          if (a.inv <= 0 && b.inv <= 0 && Math.abs(a.x - b.x) < 16 && Math.abs(a.y - b.y) < 18) {
            if (a.y < b.y - 4) { c.K.burst(b.x, b.y - 8, COLS[1], 14, 180); point(0); }
            else if (b.y < a.y - 4) { c.K.burst(a.x, a.y - 8, COLS[0], 14, 180); point(1); }
            else { var s = a.x < b.x ? -1 : 1; a.vx = 140 * s; b.vx = -140 * s; a.vy = Math.max(a.vy, 90); b.vy = Math.max(b.vy, 90); bumps++; c.fx('place'); c.buzz(12); }
          }
        },
        draw: function (g) {
          var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1a0f22'); gr.addColorStop(1, '#3a1420'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
          g.fillStyle = 'rgba(247,201,54,0.05)'; g.fillRect(0, 0, W / 2, H); g.fillStyle = 'rgba(126,200,255,0.05)'; g.fillRect(W / 2, 0, W / 2, H);
          g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(W / 2 - 1, 40, 2, LAVA - 40);
          for (var s = 0; s < 24; s++) { g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect((s * 131) % W, 30 + (s * 71) % 260, 1, 1); }
          PLAT.forEach(function (p) { c.fill(g, T.BASALT, p[0], p[1], p[2], 10, 10); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(p[0], p[1] + 8, p[2], 2); });
          c.fill(g, T.MAGMA, 0, LAVA, W, H - LAVA, 12); g.fillStyle = 'rgba(255,140,40,' + (0.25 + Math.sin(c.time * 3) * 0.1) + ')'; g.fillRect(0, LAVA, W, 3);
          K.forEach(function (k) {
            if (k.inv > 0 && Math.floor(c.time * 12) % 2) return;
            var wy = k.flap > 0 ? -7 : 0; g.fillStyle = '#e8e8ee'; g.fillRect(Math.round(k.x - 17), Math.round(k.y - 12 + wy), 9, 4); g.fillRect(Math.round(k.x + 8), Math.round(k.y - 12 + wy), 9, 4);
            if (k.i === 0) c.hero(g, k.x - 8, k.y - 16, 16, k.face > 0 ? 'right' : 'left', k.ground && Math.abs(k.vx) > 20 ? 1 + Math.floor(c.time * 8) % 2 : 0);
            else c.mon(g, mode === 1 ? 'rumble' : 'frost', k.x - 8, k.y - 16, 16, k.face > 0 ? 3 : 1);
            g.fillStyle = COLS[k.i]; g.fillRect(Math.round(k.x - 6), Math.round(k.y - 22), 12, 3);
          });
          if (!mode) { PCDuelMode.draw(c, g); return; }
          c.text(g, nm(0) + ' ' + score[0], 8, 30, 2, COLS[0]);
          var bs = nm(1) + ' ' + score[1]; c.text(g, bs, W - 8 - PCTex.textWidth(bs, 2), 30, 2, COLS[1]);
          c.ctext(g, mode === 1 ? 'TAP TO FLAP - HOLD A SIDE TO STEER' : 'TAP YOUR HALF TO FLAP - SLIDE TO STEER', W / 2, H - 14, 1, '#ddd');
        }
      };
    }
  });
})();
