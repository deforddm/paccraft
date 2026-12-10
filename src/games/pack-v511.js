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
  // v5.69 Time Trial: best total and best lap per track, plus a ghost of the best lap, kept in save.stats.kartTT
  var GHOST_DT = 0.05, TT_TRACKS = 4;
  function ttRecord(stats, n, laps, total, ghost) {   // laps = lap times; ghost = samples of the fastest lap of this run
    var all = stats.kartTT = stats.kartTT || {}, r = all[n] = all[n] || { total: 0, lap: 0, ghost: null, runs: 0 };
    var fast = Math.min.apply(null, laps), out = { total: !r.total || total < r.total, lap: !r.lap || fast < r.lap };
    r.runs++; if (out.total) r.total = Math.round(total * 100) / 100;
    if (out.lap) { r.lap = Math.round(fast * 100) / 100; r.ghost = ghost; }
    return out;
  }
  function ghostAt(ghost, t) {   // where the ghost is t seconds into its lap: [x, y, angle] or null once it has finished
    if (!ghost || !ghost.length) return null;
    var i = Math.floor(t / GHOST_DT); if (i >= ghost.length) return null;
    var g = ghost[i]; return [g[0], g[1], g[2] / 100];
  }
  function clock(t) { t = Math.round(t * 10) / 10; var m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }
  window.PCCartKart = { trackFor: trackFor, ttRecord: ttRecord, ghostAt: ghostAt, clock: clock, GHOST_DT: GHOST_DT, TT_TRACKS: TT_TRACKS };

  R({
    id: 'cartkart', name: 'Cart Kart', cat: 'action', medals: [3000, 9000, 20000], music: 'desert', lives: 0, noLevel: true,
    blurb: 'Race your minecart against three monster carts - or pick TIME TRIAL and race your own ghost! Grab ores for BOOST, hit ? boxes for TNT or a magnet, and finish in the top 3!',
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
      var KK = window.PCCartKart, DM = window.PCDuelMode || { last: {} }, inMar = !!(window.PCQuest && PCQuest.marathonFor && PCQuest.marathonFor('cartkart'));
      var SV = window.PacCraft && PacCraft.save ? PacCraft.save() : { stats: {} }; SV.stats = SV.stats || {};
      var last0 = DM.last && DM.last.cartkart, tt = null, picking = !inMar && !last0;   // v5.69: tt = { n, t, lapT, laps, rec, best, ghost, lapStart }
      function ttBest(n) { return ((SV.stats.kartTT || {})[n]) || null; }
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
        track = trackFor(tt ? tt.n : race); buildLayer();
        var a = track[0], b = track[1], dir = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(dir), ny = Math.cos(dir);
        carts = [0, 1, 2, 3].map(function (i) {
          var back = 14 + Math.floor(i / 2) * 18, side = (i % 2 ? 1 : -1) * 10, n = track.length;
          return { x: a[0] - Math.cos(dir) * back + nx * side, y: a[1] - Math.sin(dir) * back + ny * side, a: dir, v: 0, idx: n - 1, lap: -1, prog: -1, done: 0, cpu: i > 0,
            top: i ? (96 + race * 7) * (0.86 + i * 0.045) * (0.95 + Math.random() * 0.1) : 0, wob: Math.random() * 6 };
        });
        me = carts[0]; me.top = 118 + Math.min(race, 6) * 4;
        if (tt) { carts = [me]; me.top = 130; var b0 = ttBest(tt.n); tt.t = 0; tt.laps = []; tt.rec = []; tt.best = b0; tt.ghost = b0 && b0.ghost; tt.lapStart = -1; }
        pick = []; for (var k = 8; k < track.length; k += 12) pick.push({ i: k, off: (Math.random() - 0.5) * (TW - 16), kind: c.oreRoll(), t: 0 });
        boxes = tt ? [] : [Math.floor(track.length * 0.3), Math.floor(track.length * 0.7)].map(function (i) { return { i: i, t: 0 }; }); tnts = []; item = null; magnetT = 0;
        countdown = 3.2; finished = 0; results = [];
        c.say(tt ? 'TIME TRIAL' : 'RACE ' + (race + 1), tt ? 'TRACK ' + (tt.n + 1) + (tt.best ? ' - BEAT ' + KK.clock(tt.best.total) : '') : 'GET READY!', 1.5);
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
      function begin(mode, n) {
        picking = false; if (DM.last && !inMar) DM.last.cartkart = { mode: mode, n: n };
        tt = mode === 'tt' ? { n: n } : null; setup();
      }
      if (picking) { track = trackFor(0); buildLayer(); carts = []; me = { lap: 0 }; countdown = 0; }
      else if (last0 && !inMar) begin(last0.mode, last0.n); else setup();
      function ttLap() {   // me just crossed the line in a time trial
        if (tt.lapStart >= 0) {
          var lt = tt.t - tt.lapStart; tt.laps.push(lt);
          if (!tt.fast || lt < tt.fast.t) tt.fast = { t: lt, g: tt.rec };
          var bl = tt.best && tt.best.lap; c.K.pop(me.x, me.y - 20, KK.clock(lt) + (bl ? (lt < bl ? ' BEST!' : ' +' + (lt - bl).toFixed(1)) : ''), lt < (bl || 1e9) ? '#7dff8a' : '#ffe680');
        }
        tt.lapStart = tt.t; tt.rec = [];
        if (tt.laps.length >= LAPS) { ttFinish(); return; }
        c.say('LAP ' + (tt.laps.length + 1), tt.laps.length === LAPS - 1 ? 'FINAL LAP!' : null, 1); c.fx('gem');
      }
      function ttFinish() {
        finished = 2; me.done = 1;
        var out = KK.ttRecord(SV.stats, tt.n, tt.laps, tt.t, tt.fast.g), r = SV.stats.kartTT[tt.n];
        c.add(500 * LAPS + (out.total ? 2000 : 0) + (out.lap ? 1000 : 0), W / 2, H / 2, '#ffe680');
        if (out.total) { c.ore(c.oreRoll(), W / 2, H / 2 - 40); c.fx('extralife'); }
        if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        c.end(true, out.total ? 'NEW TRACK RECORD!' : 'TIME TRIAL DONE!', [['Track', String(tt.n + 1)], ['Time', KK.clock(tt.t)], ['Record', KK.clock(r.total)], ['Fastest lap', KK.clock(Math.min.apply(null, tt.laps)) + (out.lap ? ' (new best)' : '')]]);
      }
      function doBoost() { if (boost >= 1 && boostT <= 0 && countdown <= 0) { boost -= 1; boostT = 1.6; c.fx('go'); c.buzz(25); } }
      function useItem() {
        if (!item || countdown > 0) return;
        if (item === 'tnt') { tnts.push({ x: me.x - Math.cos(me.a) * 16, y: me.y - Math.sin(me.a) * 16, t: 12 }); c.fx('place'); }
        item = null;
      }
      return {
        a: function () { if (picking) begin('race', 0); else doBoost(); },
        b: function () { if (picking) begin('tt', 0); else useItem(); },
        tap: function (x, y) {
          if (picking) {
            if (y > 120 && y < 170 && x > 30 && x < W - 30) { c.fx('click'); begin('race', 0); }
            for (var n = 0; n < TT_TRACKS; n++) { var bx = 30 + (n % 2) * ((W - 60) / 2 + 4), by = 222 + Math.floor(n / 2) * 58; if (x > bx && x < bx + (W - 60) / 2 - 4 && y > by && y < by + 50) { c.fx('click'); begin('tt', n); } }
            return;
          }
          if (x > W / 3 && x < W * 2 / 3) doBoost();
        },
        lines: function () { return tt ? [] : [['Races won', wins], ['Podium finishes', podiums], ['Races entered', race + (finished === 2 ? 0 : 1)]]; },
        label: function () { return picking ? 'PICK A MODE' : 'LAP ' + Math.max(1, Math.min(LAPS, (tt ? tt.laps.length : me.lap) + 1)) + '/' + LAPS; },
        update: function (dt) {
          if (finished === 2 || picking) return;
          if (countdown > 0) { var before = Math.ceil(countdown); countdown -= dt; if (Math.ceil(countdown) !== before && countdown > 0) c.fx('click'); if (countdown <= 0) { c.fx('go'); c.say('GO!', null, 0.7); } return; }
          if (boostT > 0) boostT -= dt;
          if (tt) { tt.t += dt; if (tt.lapStart >= 0) { tt.gT = (tt.gT || 0) + dt; while (tt.gT >= GHOST_DT) { tt.gT -= GHOST_DT; tt.rec.push([Math.round(me.x), Math.round(me.y), Math.round(me.a * 100)]); } } }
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
            if (tt && nr.i < 8 && k.idx > track.length - 8) { k.lap++; if (k.lap > (tt.maxLap == null ? -2 : tt.maxLap)) { tt.maxLap = k.lap; ttLap(); } }
            else if (nr.i < 8 && k.idx > track.length - 8) { k.lap++; if (k.lap >= LAPS && !k.done) { k.done = results.length + 1; results.push(k); if (k === me) endRace(); } else if (k === me && !k.done) { c.say('LAP ' + (k.lap + 1), k.lap === LAPS - 1 ? 'FINAL LAP!' : null, 1); c.fx('gem'); } }
            if (nr.i > track.length - 8 && k.idx < 8 && k.lap >= 0) k.lap--;    // reversed over the line
            k.idx = nr.i; k.prog = k.lap * track.length + nr.i;
          });
          if (finished === 2) return;
          if (tt) { pick.forEach(function (o) { if (o.t > 0) { o.t -= dt; return; } var q = track[o.i], q2 = track[(o.i + 1) % track.length], l = Math.hypot(q2[0] - q[0], q2[1] - q[1]); o.x = q[0] - (q2[1] - q[1]) / l * o.off; o.y = q[1] + (q2[0] - q[0]) / l * o.off; if (Math.hypot(me.x - o.x, me.y - o.y) < 12) { o.t = 8; boost = Math.min(3, boost + 1); c.fx('gem'); } }); return; }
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
          if (picking) {
            g.fillStyle = 'rgba(20,16,28,0.82)'; g.fillRect(0, 22, W, H - 22);
            c.ctext(g, 'PICK A MODE', W / 2, 80, 3, '#fff');
            g.fillStyle = '#d8322b'; g.fillRect(30, 120, W - 60, 50); c.ctext(g, 'RACE', W / 2, 128, 3, '#fff'); c.ctext(g, 'VS THE MONSTER CARTS', W / 2, 156, 1, '#fff');
            c.ctext(g, 'TIME TRIAL - RACE YOUR GHOST', W / 2, 202, 1, '#ffe680');
            for (var n = 0; n < TT_TRACKS; n++) {
              var bx = 30 + (n % 2) * ((W - 60) / 2 + 4), by = 222 + Math.floor(n / 2) * 58, bw = (W - 60) / 2 - 4, rb = ttBest(n);
              g.fillStyle = '#3a8a4a'; g.fillRect(bx, by, bw, 50); c.ctext(g, 'TRACK ' + (n + 1), bx + bw / 2, by + 8, 2, '#fff');
              c.ctext(g, rb ? 'BEST ' + KK.clock(rb.total) : 'NO TIME YET', bx + bw / 2, by + 32, 1, '#fff');
            }
            return;
          }
          if (tt && tt.ghost && tt.lapStart >= 0) { var gp = KK.ghostAt(tt.ghost, tt.t - tt.lapStart); if (gp) { g.save(); g.globalAlpha = 0.55; g.translate(gp[0], gp[1]); g.rotate(gp[2]); g.fillStyle = '#ffffff'; g.fillRect(-8, -6, 16, 12); g.fillStyle = '#9fd4ff'; g.fillRect(-7, -5, 14, 10); g.restore(); } }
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
          if (tt) {
            c.text(g, KK.clock(tt.t), 8, 28, 2, '#ffe680');
            if (tt.best) c.text(g, 'BEST LAP ' + KK.clock(tt.best.lap), 226, 30, 1, '#9fd4ff');
          } else { var p = place(me); c.text(g, ord(p), 8, 28, 2, p === 1 ? '#ffe680' : p <= 3 ? '#fff' : '#ff7a6a'); }
          if (item) c.text(g, 'ITEM: ' + item.toUpperCase(), 226, 30, 1, '#ffb02a'); else if (magnetT > 0) c.text(g, 'MAGNET ' + Math.ceil(magnetT), 226, 30, 1, '#7dff8a');
          c.text(g, 'BOOST', 120, 30, 1, '#bbb'); for (var b2 = 0; b2 < 3; b2++) { g.fillStyle = b2 < boost ? '#ffb02a' : 'rgba(255,255,255,0.2)'; g.fillRect(156 + b2 * 12, 29, 10, 6); }
          if (countdown > 0) { var n = Math.ceil(countdown); c.ctext(g, n > 3 ? '' : String(n), W / 2, H / 2 - 30, 5, '#ffe680'); }
        }
      };
    }
  });
})();
