/* Blockcade v5.11 — Cart Kart: top-down minecart racing against three monster carts. */
(function () {
  'use strict';
  var R = PCMini.reg;

  // a closed track centreline for race n: an oval bent by a couple of slow waves
  function trackFor(n) {
    var pts = [], N = 72, ph = n * 1.7, k = 2 + (n % 3), amp = 0.10 + (n % 4) * 0.04;
    for (var i = 0; i < N; i++) {
      var t = i / N * Math.PI * 2, f = 1 + amp * Math.sin(k * t + ph) + 0.06 * Math.cos((k + 1) * t - ph);
      pts.push([Math.cos(t) * f, Math.sin(t) * f]);
    }
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    pts.forEach(function (p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    return pts.map(function (p) { return [40 + (p[0] - minX) / (maxX - minX) * 240, 78 + (p[1] - minY) / (maxY - minY) * 300]; });
  }
  window.PCCartKart = { trackFor: trackFor };

  R({
    id: 'cartkart', name: 'Cart Kart', cat: 'action', medals: [3000, 9000, 20000], music: 'desert', lives: 0, noLevel: true,
    blurb: 'Race your minecart against three monster carts. Grab ores for BOOST, hit ? boxes for TNT or a magnet, and finish in the top 3!',
    controls: { dpad: 'lr', a: 'BOOST', b: 'ITEM' },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      for (var y = 0; y < h; y += 16) for (var x = 0; x < w; x += 16) g.drawImage(tex.blocks[T.GRASS].top, 0, 0, 16, 16, x, y, 16, 16);
      g.strokeStyle = '#7a6450'; g.lineWidth = 10; g.beginPath(); g.ellipse(32, 24, 24, 15, 0, 0, Math.PI * 2); g.stroke();
      [['#d8322b', 10, 20], ['#3f8fe0', 22, 9], ['#f7c936', 48, 30]].forEach(function (c) { g.fillStyle = '#222'; g.fillRect(c[1] - 1, c[2] - 1, 9, 7); g.fillStyle = c[0]; g.fillRect(c[1], c[2], 7, 5); });
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, TW = 46, LAPS = 3;
      var item = null, magnetT = 0, boxes = [], tnts = [];   // v5.13 item boxes
      var race = 0, track, segLen, layer, carts, me, pick, countdown, finished, results, boost = 0, boostT = 0, wins = 0, podiums = 0;
      var COLS = ['#f7c936', '#d8322b', '#3f8fe0', '#4fc96a'], MONS = [null, 'rumble', 'frost', 'sly'];
      function nearest(p, from) {   // nearest centreline index, searched near the last known one
        var best = from, bd = 1e9, n = track.length;
        for (var k = -6; k <= 10; k++) { var i = (from + k + n) % n, q = track[i], d = (q[0] - p.x) * (q[0] - p.x) + (q[1] - p.y) * (q[1] - p.y); if (d < bd) { bd = d; best = i; } }
        return { i: best, d: Math.sqrt(bd) };
      }
      function buildLayer() {
        layer = document.createElement('canvas'); layer.width = W; layer.height = H;
        var g = layer.getContext('2d'); g.imageSmoothingEnabled = false;
        for (var y = 22; y < H; y += 16) for (var x = 0; x < W; x += 16) g.drawImage(c.tex.blocks[T.GRASS].top, 0, 0, 16, 16, x, y, 16, 16);
        function path() { g.beginPath(); track.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); }
        g.lineJoin = 'round'; g.strokeStyle = '#3b2a1d'; g.lineWidth = TW + 8; path(); g.stroke();
        g.strokeStyle = '#7a6450'; g.lineWidth = TW; path(); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.setLineDash([6, 6]); path(); g.stroke(); g.setLineDash([]);
        // chequered start line across the track at point 0
        var a = track[0], b = track[1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
        for (var s = -TW / 2; s < TW / 2; s += 4) for (var r = 0; r < 2; r++) { g.fillStyle = ((s + TW) / 4 + r) % 2 < 1 ? '#fff' : '#111'; g.fillRect(a[0] + nx * s + dx / l * r * 4 - 2, a[1] + ny * s + dy / l * r * 4 - 2, 4, 4); }
      }
      function setup() {
        track = trackFor(race); buildLayer();
        var a = track[0], b = track[1], dir = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(dir), ny = Math.cos(dir);
        carts = [0, 1, 2, 3].map(function (i) {
          var back = 14 + Math.floor(i / 2) * 18, side = (i % 2 ? 1 : -1) * 10, n = track.length;
          return { x: a[0] - Math.cos(dir) * back + nx * side, y: a[1] - Math.sin(dir) * back + ny * side, a: dir, v: 0, idx: n - 1, lap: -1, prog: -1, done: 0, cpu: i > 0,
            top: i ? (96 + race * 7) * (0.86 + i * 0.045) * (0.95 + Math.random() * 0.1) : 0, wob: Math.random() * 6 };
        });
        me = carts[0]; me.top = 118 + Math.min(race, 6) * 4;
        pick = []; for (var k = 8; k < track.length; k += 12) pick.push({ i: k, off: (Math.random() - 0.5) * (TW - 16), kind: c.oreRoll(), t: 0 });
        boxes = [Math.floor(track.length * 0.3), Math.floor(track.length * 0.7)].map(function (i) { return { i: i, t: 0 }; }); tnts = []; item = null; magnetT = 0;
        countdown = 3.2; finished = 0; results = [];
        c.say('RACE ' + (race + 1), 'GET READY!', 1.5);
      }
      function place(cart) { return 1 + carts.filter(function (o) { return o !== cart && (o.done ? (cart.done ? o.done < cart.done : true) : !cart.done && o.prog > cart.prog); }).length; }
      function ord(n) { return n + (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH'); }
      function steerTo(cart, tx, ty, dt, rate) { var want = Math.atan2(ty - cart.y, tx - cart.x), d = want - cart.a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; cart.a += Math.max(-rate * dt, Math.min(rate * dt, d)); }
      function endRace() {
        var p = place(me), pts = [3000, 1800, 1000, 0][p - 1] * (race + 1);
        if (pts) c.add(pts, W / 2, H / 2, '#ffe680');
        if (p === 1) { wins++; c.ore(c.oreRoll(), W / 2, H / 2 - 40); }
        if (p <= 3) { podiums++; c.ore('coal', W / 2, H / 2 - 20); c.fx('extralife'); c.say(ord(p) + ' PLACE!', 'NEXT RACE...', 2); race++; c.level = race + 1; setTimeout(function () { if (!c.done) setup(); }, 2200); finished = 2; }
        else { c.fx('death'); c.end(false, 'Finished 4th — so close!'); }
      }
      setup();
      function doBoost() { if (boost >= 1 && boostT <= 0 && countdown <= 0) { boost -= 1; boostT = 1.6; c.fx('go'); c.buzz(25); } }
      function useItem() {
        if (!item || countdown > 0) return;
        if (item === 'tnt') { tnts.push({ x: me.x - Math.cos(me.a) * 16, y: me.y - Math.sin(me.a) * 16, t: 12 }); c.fx('place'); }
        item = null;
      }
      return {
        a: doBoost, b: useItem,
        tap: function (x) { if (x > W / 3 && x < W * 2 / 3) doBoost(); },
        lines: function () { return [['Races won', wins], ['Podium finishes', podiums], ['Races entered', race + (finished === 2 ? 0 : 1)]]; },
        label: function () { return 'LAP ' + Math.max(1, Math.min(LAPS, me.lap + 1)) + '/' + LAPS; },
        update: function (dt) {
          if (finished === 2) return;
          if (countdown > 0) { var before = Math.ceil(countdown); countdown -= dt; if (Math.ceil(countdown) !== before && countdown > 0) c.fx('click'); if (countdown <= 0) { c.fx('go'); c.say('GO!', null, 0.7); } return; }
          if (boostT > 0) boostT -= dt;
          var steer = c.dir === 1 ? -1 : c.dir === 3 ? 1 : (c.touching ? (c.tx < W / 3 ? -1 : c.tx > W * 2 / 3 ? 1 : 0) : 0);
          carts.forEach(function (k) {
            var nr = nearest(k, k.idx), off = nr.d > TW / 2;
            if (k.cpu && k.spin > 0) { /* spinning out after TNT */ }
            else if (k.cpu) {
              var ahead = track[(nr.i + 4) % track.length], side = Math.sin(c.time * 0.7 + k.wob) * 8;
              steerTo(k, ahead[0] + side, ahead[1] + side, dt, 3.2);
            } else if (window.PCCartKart.auto) { var ah = track[(nr.i + 4) % track.length]; steerTo(k, ah[0], ah[1], dt, 3.1); }   // QA autopilot only
            else k.a += steer * 3.1 * dt;
            var top = k.cpu ? k.top : k.top * (boostT > 0 ? 1.55 : 1);
            if (off) top *= 0.45;
            if (k.done) top *= 0.4;
            k.v += (top - k.v) * Math.min(1, dt * (k.v < top ? 1.8 : 3));
            k.x += Math.cos(k.a) * k.v * dt; k.y += Math.sin(k.a) * k.v * dt;
            k.x = c.clamp(k.x, 6, W - 6); k.y = c.clamp(k.y, 28, H - 6);
            // laps: crossing from the end of the track back to the start
            if (nr.i < 8 && k.idx > track.length - 8) { k.lap++; if (k.lap >= LAPS && !k.done) { k.done = results.length + 1; results.push(k); if (k === me) endRace(); } else if (k === me && !k.done) { c.say('LAP ' + (k.lap + 1), k.lap === LAPS - 1 ? 'FINAL LAP!' : null, 1); c.fx('gem'); } }
            if (nr.i > track.length - 8 && k.idx < 8 && k.lap >= 0) k.lap--;    // reversed over the line
            k.idx = nr.i; k.prog = k.lap * track.length + nr.i;
          });
          if (finished === 2) return;
          if (results.length >= 3 && !me.done) { me.done = 4; results.push(me); endRace(); return; }
          // carts bump each other
          for (var i = 0; i < 4; i++) for (var j = i + 1; j < 4; j++) {
            var a = carts[i], b = carts[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
            if (d < 12 && d > 0) { var push = (12 - d) / 2, ux = dx / d, uy = dy / d; a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; if (a === me || b === me) c.buzz(8); }
          }
          // item boxes: TNT to drop behind you, or a magnet that pulls ores in for 6 seconds
          boxes.forEach(function (bx) {
            if (bx.t > 0) { bx.t -= dt; return; }
            var q = track[bx.i]; bx.x = q[0]; bx.y = q[1];
            if (!item && Math.hypot(me.x - q[0], me.y - q[1]) < 14) { bx.t = 6; item = Math.random() < 0.5 ? 'tnt' : 'magnet'; c.fx('unlock'); c.K.pop(q[0], q[1] - 16, item === 'tnt' ? 'TNT!' : 'MAGNET!', '#ffe680'); if (item === 'magnet') { magnetT = 6; item = null; } }
          });
          if (magnetT > 0) magnetT -= dt;
          for (var ti = tnts.length - 1; ti >= 0; ti--) {
            var tn = tnts[ti]; tn.t -= dt; if (tn.t <= 0) { tnts.splice(ti, 1); continue; }
            carts.forEach(function (k) { if (k.cpu && Math.hypot(k.x - tn.x, k.y - tn.y) < 11 && tn.t > 0) { tn.t = 0; k.v *= 0.15; k.spin = 1; c.fx('boom'); c.K.burst(tn.x, tn.y, '#ff8a3a', 16, 180); c.add(200 * (race + 1), tn.x, tn.y - 16, '#ffe680'); } });
          }
          carts.forEach(function (k) { if (k.spin > 0) { k.spin -= dt; k.a += dt * 10; } });
          // ore pickups on the track
          pick.forEach(function (o) {
            if (o.t > 0) { o.t -= dt; return; }
            var q = track[o.i], q2 = track[(o.i + 1) % track.length], l = Math.hypot(q2[0] - q[0], q2[1] - q[1]), px = q[0] - (q2[1] - q[1]) / l * o.off, py = q[1] + (q2[0] - q[0]) / l * o.off;
            o.x = px; o.y = py;
            if (Math.hypot(me.x - px, me.y - py) < (magnetT > 0 ? 40 : 12)) { o.t = 8; boost = Math.min(3, boost + 1); c.ore(o.kind, px, py - 10); o.kind = c.oreRoll(); c.add(100 * (race + 1), px, py - 24, '#7dff8a'); }
          });
        },
        draw: function (g) {
          g.drawImage(layer, 0, 0);
          boxes.forEach(function (bx) { if (bx.t > 0 || bx.x == null) return; var bob = Math.sin(c.time * 4) * 1.5; g.fillStyle = '#1b1822'; g.fillRect(Math.round(bx.x - 7), Math.round(bx.y - 7 + bob), 14, 14); g.fillStyle = '#8a5ad6'; g.fillRect(Math.round(bx.x - 6), Math.round(bx.y - 6 + bob), 12, 12); c.ctext(g, '?', bx.x + 1, bx.y - 4 + bob, 1, '#ffe680'); });
          tnts.forEach(function (tn) { g.drawImage(c.tex.tnt[Math.floor(c.time * 6) % 2] || c.tex.tnt[0], Math.round(tn.x - 6), Math.round(tn.y - 6), 12, 12); });
          if (magnetT > 0) { g.strokeStyle = 'rgba(125,255,138,' + (0.3 + Math.sin(c.time * 10) * 0.15) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(me.x, me.y, 40, 0, Math.PI * 2); g.stroke(); }
          pick.forEach(function (o) { if (o.t > 0 || o.x == null) return; g.drawImage(c.tex.ores[o.kind], Math.round(o.x - 6), Math.round(o.y - 6 + Math.sin(c.time * 5 + o.i) * 1.5), 12, 12); });
          carts.slice().sort(function (p, q) { return p.y - q.y; }).forEach(function (k, ii) {
            var i = carts.indexOf(k);
            g.save(); g.translate(Math.round(k.x), Math.round(k.y)); g.rotate(k.a);
            if (k === me && boostT > 0) { g.fillStyle = 'rgba(255,170,40,' + (0.5 + Math.random() * 0.4) + ')'; g.fillRect(-16, -3, 7, 6); }
            g.fillStyle = '#1b1822'; g.fillRect(-8, -6, 16, 12); g.fillStyle = COLS[i]; g.fillRect(-7, -5, 14, 10); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-7, 2, 14, 3);
            g.restore();
            if (k.cpu) c.mon(g, MONS[i], k.x - 7, k.y - 12, 14); else c.hero(g, k.x - 7, k.y - 13, 14, 'down', 0);
          });
          // HUD: place, boost meter
          var p = place(me); c.text(g, ord(p), 8, 28, 2, p === 1 ? '#ffe680' : p <= 3 ? '#fff' : '#ff7a6a');
          if (item) c.text(g, 'ITEM: ' + item.toUpperCase(), 226, 30, 1, '#ffb02a'); else if (magnetT > 0) c.text(g, 'MAGNET ' + Math.ceil(magnetT), 226, 30, 1, '#7dff8a');
          c.text(g, 'BOOST', 120, 30, 1, '#bbb'); for (var b2 = 0; b2 < 3; b2++) { g.fillStyle = b2 < boost ? '#ffb02a' : 'rgba(255,255,255,0.2)'; g.fillRect(156 + b2 * 12, 29, 10, 6); }
          if (countdown > 0) { var n = Math.ceil(countdown); c.ctext(g, n > 3 ? '' : String(n), W / 2, H / 2 - 30, 5, '#ffe680'); }
        }
      };
    }
  });
})();
