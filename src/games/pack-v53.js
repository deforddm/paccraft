/* Blockcade v5.3 — two new cabinets on PCMini: Slime Pop (bubble shooter) and Ore Crush (match-3). */
(function () {
  'use strict';
  var R = PCMini.reg;

  // ---------- Slime Pop: aim, fire, match three slimes of a colour ----------
  var SLIME = [['#4fc96a', '#b8ffc8'], ['#d8322b', '#ff9a8a'], ['#3f8fe0', '#a8d4ff'], ['#f2c230', '#fff2a0'], ['#8a4bd8', '#d3b0ff'], ['#f07b2a', '#ffc08a']];
  function slime(g, x, y, r, k, ore, tex) {
    var col = SLIME[k];
    g.fillStyle = '#0c080f'; g.fillRect(Math.round(x - r), Math.round(y - r + 2), r * 2, r * 2 - 3);
    g.fillStyle = col[0]; g.fillRect(Math.round(x - r + 1), Math.round(y - r + 2), r * 2 - 2, r * 2 - 4);
    g.fillRect(Math.round(x - r + 3), Math.round(y - r), r * 2 - 6, 3);
    g.fillStyle = col[1]; g.fillRect(Math.round(x - r + 3), Math.round(y - r + 3), 5, 4);
    if (ore) g.drawImage(tex.ores[ore], Math.round(x - 6), Math.round(y - 5), 12, 12);
    else { g.fillStyle = '#000'; g.fillRect(Math.round(x - 5), Math.round(y - 1), 3, 4); g.fillRect(Math.round(x + 2), Math.round(y - 1), 3, 4); }
  }
  R({
    id: 'slimepop', name: 'Slime Pop', cat: 'action', medals: [1500, 5000, 10000], music: 'crystal', lives: 0,
    blurb: 'Aim and fire slimes. Match three of a colour to pop them. Ore slimes pay real ore!',
    controls: { dpad: 'lr', a: 'FIRE', b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex) {
      g.fillStyle = '#16122a'; g.fillRect(0, 0, w, h);
      for (var r = 0; r < 3; r++) for (var i = 0; i < 6; i++) slime(g, 7 + i * 10 + (r % 2) * 5, 7 + r * 9, 5, (i + r * 2) % 4, null, tex);
      slime(g, 32, 40, 5, 1, null, tex);
      g.fillStyle = '#fff'; for (var d = 0; d < 4; d++) g.fillRect(34 + d * 3, 33 - d * 4, 1, 2);
    },
    make: function (c) {
      var W = c.W, H = c.H, tex = c.tex, RAD = 14, RH = 24.25, M = 13, TOP = 30, COLS = 10, DEATH = H - 78, GX = W / 2, GY = H - 46;
      var grid, odd0, ang = Math.PI / 2, ball = null, cur, next, shots, drops, popsTotal = 0, aiming = false, fallers = [];
      function shifted(r) { return (r + odd0) % 2 === 1; }
      function cx(r, col) { return M + RAD + col * RAD * 2 + (shifted(r) ? RAD : 0); }
      function cy(r) { return TOP + RAD + r * RH; }
      function colors() { return Math.min(6, 3 + Math.ceil(c.level / 2)); }
      function row(n) { var a = []; for (var i = 0; i < COLS; i++) a.push(n === false ? null : { k: c.ri(colors()), ore: Math.random() < 0.06 ? c.oreRoll() : null }); return a; }
      function present() { var s = {}; grid.forEach(function (rw) { rw.forEach(function (b) { if (b) s[b.k] = 1; }); }); var k = Object.keys(s).map(Number); return k.length ? k : [c.ri(colors())]; }
      function newBall() { var p = present(); return { k: c.pick(p) }; }
      function setup() {
        grid = []; odd0 = 0; var n = Math.min(9, 4 + c.level);
        for (var r = 0; r < n; r++) grid.push(row());
        cur = newBall(); next = newBall(); shots = 0; drops = Math.max(5, 9 - c.level);
      }
      function nb(r, col) {
        var s = shifted(r), out = [[r, col - 1], [r, col + 1]];
        [-1, 1].forEach(function (d) { if (s) { out.push([r + d, col], [r + d, col + 1]); } else { out.push([r + d, col - 1], [r + d, col]); } });
        return out.filter(function (p) { return p[0] >= 0 && p[1] >= 0 && p[1] < COLS; });
      }
      function at(r, col) { return grid[r] ? grid[r][col] : null; }
      function place(x, y, k) {
        var best = null, bd = 1e9;
        var r0 = Math.max(0, Math.round((y - TOP - RAD) / RH));
        for (var r = Math.max(0, r0 - 1); r <= r0 + 1; r++) for (var col = 0; col < COLS; col++) {
          if (at(r, col)) continue;
          var touching = r === 0 || nb(r, col).some(function (p) { return at(p[0], p[1]); });
          if (!touching) continue;
          var d = Math.hypot(cx(r, col) - x, cy(r) - y); if (d < bd) { bd = d; best = [r, col]; }
        }
        if (!best) best = [r0, Math.max(0, Math.min(COLS - 1, Math.round((x - M - RAD - (shifted(r0) ? RAD : 0)) / (RAD * 2))))];
        while (grid.length <= best[0]) grid.push(row(false));
        grid[best[0]][best[1]] = { k: k, ore: null };
        return best;
      }
      function resolve(p) {
        var k = grid[p[0]][p[1]].k, seen = {}, q = [p], grp = [];
        while (q.length) { var a = q.pop(), key = a[0] + ',' + a[1]; if (seen[key]) continue; seen[key] = 1; var b = at(a[0], a[1]); if (!b || b.k !== k) continue; grp.push(a); nb(a[0], a[1]).forEach(function (n) { q.push(n); }); }
        if (grp.length < 3) { shots++; if (shots >= drops) { shots = 0; grid.unshift(row()); odd0 ^= 1; c.fx('drop'); c.shake = 0.2; } return; }
        popsTotal += grp.length; c.fx('crumble'); c.buzz(15);
        grp.forEach(function (a) { var b = at(a[0], a[1]); K.burst(cx(a[0], a[1]), cy(a[0]), SLIME[b.k][0], 6, 140); if (b.ore) c.ore(b.ore, cx(a[0], a[1]), cy(a[0])); grid[a[0]][a[1]] = null; });
        c.add(grp.length * 10 * c.level, cx(p[0], p[1]), cy(p[0]), '#fff');
        // anything no longer hanging from the ceiling falls
        var hang = {}, st = [];
        for (var col = 0; col < COLS; col++) if (at(0, col)) st.push([0, col]);
        while (st.length) { var s = st.pop(), sk = s[0] + ',' + s[1]; if (hang[sk] || !at(s[0], s[1])) continue; hang[sk] = 1; nb(s[0], s[1]).forEach(function (n) { st.push(n); }); }
        var fell = 0;
        grid.forEach(function (rw, r) { rw.forEach(function (b, col) { if (b && !hang[r + ',' + col]) { fallers.push({ x: cx(r, col), y: cy(r), vy: 0, k: b.k, ore: b.ore }); rw[col] = null; fell++; } }); });
        if (fell) { c.add(fell * 20 * c.level, W / 2, DEATH - 20, '#ffe680'); c.fx('gem'); }
        while (grid.length && grid[grid.length - 1].every(function (b) { return !b; })) grid.pop();
        if (!grid.length) { c.add(500 * c.level, W / 2, H / 2, '#ffe680'); c.levelUp(); c.ore(null, W / 2, H / 2 - 30); setup(); }
      }
      var K = c.K;
      function fire() { if (ball || c.done) return; ball = { x: GX, y: GY, vx: Math.cos(ang) * 560, vy: -Math.sin(ang) * 560, k: cur.k }; cur = next; next = newBall(); c.fx('shoot'); }
      function aimAt(x, y) { var a = Math.atan2(GY - y, x - GX); ang = c.clamp(a, 0.17, Math.PI - 0.17); }
      setup();
      return {
        tap: function (x, y) { aiming = true; aimAt(x, y); },
        drag: function (x, y) { if (aiming) aimAt(x, y); },
        up: function () { if (aiming) { aiming = false; fire(); } },
        a: fire,
        lines: function () { return [['Slimes popped', popsTotal]]; },
        update: function (dt) {
          if (c.dir === 1) ang = Math.min(Math.PI - 0.17, ang + dt * 1.6);
          if (c.dir === 3) ang = Math.max(0.17, ang - dt * 1.6);
          for (var i = fallers.length - 1; i >= 0; i--) { var f = fallers[i]; f.vy += 900 * dt; f.y += f.vy * dt; if (f.y > H + 20) { if (f.ore) c.ore(f.ore, f.x, H - 60); fallers.splice(i, 1); } }
          if (!ball) return;
          var steps = 4;
          for (var s = 0; s < steps && ball; s++) {
            ball.x += ball.vx * dt / steps; ball.y += ball.vy * dt / steps;
            if (ball.x < M + RAD) { ball.x = M + RAD; ball.vx = Math.abs(ball.vx); }
            if (ball.x > W - M - RAD) { ball.x = W - M - RAD; ball.vx = -Math.abs(ball.vx); }
            var hit = ball.y <= TOP + RAD;
            for (var r = 0; r < grid.length && !hit; r++) for (var col = 0; col < COLS; col++) { if (grid[r][col] && Math.hypot(cx(r, col) - ball.x, cy(r) - ball.y) < RAD * 1.7) { hit = true; break; } }
            if (hit) {
              var p = place(ball.x, ball.y, ball.k); ball = null; c.fx('place'); resolve(p);
              for (var rr = 0; rr < grid.length; rr++) if (grid[rr].some(function (b) { return b; }) && cy(rr) > DEATH) { c.fx('death'); c.end(false, 'The slimes reached the bottom!'); return; }
            }
          }
        },
        draw: function (g) {
          g.fillStyle = '#16122a'; g.fillRect(0, 0, W, H);
          c.fill(g, c.T.STONE, 0, 22, W, 8, 8);
          g.fillStyle = 'rgba(216,50,43,0.35)'; g.fillRect(M, DEATH + RAD, W - M * 2, 2);
          grid.forEach(function (rw, r) { rw.forEach(function (b, col) { if (b) slime(g, cx(r, col), cy(r), RAD - 1, b.k, b.ore, tex); }); });
          fallers.forEach(function (f) { slime(g, f.x, f.y, RAD - 1, f.k, f.ore, tex); });
          // aim guide: dotted line with one wall bounce
          if (!ball) {
            var x = GX, y = GY, vx = Math.cos(ang), vy = -Math.sin(ang); g.fillStyle = 'rgba(255,255,255,0.55)';
            for (var d = 0; d < 34; d++) { x += vx * 9; y += vy * 9; if (x < M + RAD || x > W - M - RAD) vx = -vx; if (y < TOP) break; if (d % 2 === 0) g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
          }
          if (ball) slime(g, ball.x, ball.y, RAD - 1, ball.k, null, tex);
          else slime(g, GX, GY, RAD - 1, cur.k, null, tex);
          g.fillStyle = '#3b2a1d'; g.fillRect(GX - 22, GY + 14, 44, 10);
          c.text(g, 'NEXT', GX + 46, GY - 4, 1, '#bbb'); slime(g, GX + 58, GY + 14, 9, next.k, null, tex);
          var left = drops - shots; c.text(g, 'DROP IN ' + left, 14, GY + 8, 1, left <= 2 ? '#ff7a6a' : '#bbb');
        }
      };
    }
  });

  // ---------- Ore Crush: swap blocks, match three or more ----------
  var KINDS = ['coal', 'iron', 'gold', 'diamond', 'ember', 'crystal'];
  R({
    id: 'orecrush', name: 'Ore Crush', cat: 'puzzle', medals: [2500, 8000, 16000], music: 'crystal', lives: 0, clock: 75,
    blurb: 'Swap two blocks to line up three or more. Line up four ore blocks to keep that ore!',
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      var cols = ['#3a3a42', '#c99a1a', '#2aa8b8', '#b08a6a', '#b8361f', '#7a44c8'], ores = ['coal', 'gold', 'diamond', 'iron', 'ember'];
      for (var y = 0; y < 3; y++) for (var x = 0; x < 5; x++) { var i = (x * 2 + y * 3 + (x === 2 ? 1 : 0)) % 5; g.fillStyle = cols[i]; g.fillRect(2 + x * 12, 4 + y * 13, 11, 11); g.drawImage(tex.ores[ores[i]], 4 + x * 12, 6 + y * 13, 7, 7); }
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(2, 17, 60, 12);
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, N = 7, ROWS = 8, CS = 40, OX = 20, OY = 62;
      var b, sel = null, busy = 0, combo = 0, checkMoves = false, swapBack = null, matchesTotal = 0, bestCombo = 0, target;
      // each kind gets its own bold colour so matches are easy to spot on a phone
      var BG = { coal: ['#3a3a42', '#5c5c66'], iron: ['#b08a6a', '#e0c0a0'], gold: ['#c99a1a', '#ffe680'], diamond: ['#2aa8b8', '#9ff3ff'], ember: ['#b8361f', '#ff8a5a'], crystal: ['#7a44c8', '#c9a0ff'] };
      function kinds() { return KINDS.slice(0, Math.min(6, 4 + Math.floor((c.level + 1) / 2))); }
      function get(x, y) { return x >= 0 && y >= 0 && x < N && y < ROWS ? b[y][x] : null; }
      function runs() {
        var hit = [], groups = [];
        for (var y = 0; y < ROWS; y++) for (var x = 0; x < N; x++) {
          [[1, 0], [0, 1]].forEach(function (d) {
            var k = get(x, y) && get(x, y).k; if (!k) return;
            if (get(x - d[0], y - d[1]) && get(x - d[0], y - d[1]).k === k) return;
            var n = 1; while (get(x + d[0] * n, y + d[1] * n) && get(x + d[0] * n, y + d[1] * n).k === k) n++;
            if (n >= 3) { var cells = []; for (var i = 0; i < n; i++) cells.push([x + d[0] * i, y + d[1] * i]); groups.push({ k: k, cells: cells }); }
          });
        }
        groups.forEach(function (gp) { gp.cells.forEach(function (p) { hit.push(p); }); });
        return { hit: hit, groups: groups };
      }
      function fresh() { return { k: c.pick(kinds()), oy: 0 }; }
      function hasMove() {
        for (var y = 0; y < ROWS; y++) for (var x = 0; x < N; x++) for (var d = 0; d < 2; d++) {
          var x2 = x + (d ? 0 : 1), y2 = y + (d ? 1 : 0); if (!get(x2, y2)) continue;
          swap(x, y, x2, y2); var ok = runs().hit.length > 0; swap(x, y, x2, y2); if (ok) return true;
        }
        return false;
      }
      function fill() {
        do {
          b = []; for (var y = 0; y < ROWS; y++) { var rw = []; for (var x = 0; x < N; x++) rw.push(fresh()); b.push(rw); }
          var guard = 0; while (runs().hit.length && guard++ < 200) runs().hit.forEach(function (p) { b[p[1]][p[0]] = fresh(); });
        } while (!hasMove());
      }
      function swap(x1, y1, x2, y2) { var t = b[y1][x1]; b[y1][x1] = b[y2][x2]; b[y2][x2] = t; }
      function clearRuns() {
        var r = runs(); if (!r.hit.length) return false;
        combo++; bestCombo = Math.max(bestCombo, combo);
        var seen = {};
        r.groups.forEach(function (gp) {
          matchesTotal++;
          if (gp.cells.length >= 4 && gp.k !== 'crystal') { var m = gp.cells[1]; c.ore(gp.k, OX + m[0] * CS + 20, OY + m[1] * CS); }
          if (gp.k === 'crystal') { c.clock = Math.min(c.clockMax, c.clock + 3); c.K.pop(W / 2, OY - 14, '+3 SEC', '#c9a0ff'); }
        });
        r.hit.forEach(function (p) {
          var key = p[0] + ',' + p[1]; if (seen[key]) return; seen[key] = 1;
          c.K.burst(OX + p[0] * CS + 20, OY + p[1] * CS + 20, '#fff', 4, 120); b[p[1]][p[0]] = null;
        });
        var n = Object.keys(seen).length, pts = n * 10 * c.level * combo;
        c.add(pts, OX + r.hit[0][0] * CS + 20, OY + r.hit[0][1] * CS, combo > 1 ? '#ffe680' : '#fff');
        c.fx(combo > 1 ? 'gem' : 'crumble'); c.buzz(10);
        if (combo >= 3) c.say('COMBO x' + combo, null, 0.8);
        // drop what's left and refill from the top
        for (var x = 0; x < N; x++) {
          var wr = ROWS - 1;
          for (var y = ROWS - 1; y >= 0; y--) if (b[y][x]) { if (wr !== y) { b[wr][x] = b[y][x]; b[wr][x].oy -= (wr - y) * CS; b[y][x] = null; } wr--; }
          for (var y2 = wr; y2 >= 0; y2--) { b[y2][x] = fresh(); b[y2][x].oy = -(wr + 1) * CS - 10; }
        }
        return true;
      }
      function settled() { return b.every(function (rw) { return rw.every(function (t) { return Math.abs(t.oy) < 0.5; }); }); }
      function trySwap(x1, y1, x2, y2) {
        if (Math.abs(x1 - x2) + Math.abs(y1 - y2) !== 1 || !get(x2, y2)) return;
        swap(x1, y1, x2, y2); c.fx('click');
        combo = 0;
        if (!runs().hit.length) { swapBack = [x1, y1, x2, y2]; busy = 0.18; c.fx('nope'); }
        else { clearRuns(); busy = 0.05; checkMoves = true; }
      }
      fill(); target = 1500;
      return {
        tap: function (px, py) {
          if (busy > 0 || !settled()) return;
          var x = Math.floor((px - OX) / CS), y = Math.floor((py - OY) / CS); if (!get(x, y)) { sel = null; return; }
          c.sx = px; c.sy = py;
          if (sel && Math.abs(sel[0] - x) + Math.abs(sel[1] - y) === 1) { trySwap(sel[0], sel[1], x, y); sel = null; return; }
          sel = [x, y]; c.fx('click');
        },
        up: function () {
          if (!sel || busy > 0) return;
          var d = PCMini.swipe(c, 16); if (d < 0) return;
          trySwap(sel[0], sel[1], sel[0] + PCMini.DX[d], sel[1] + PCMini.DY[d]); sel = null;
        },
        lines: function () { return [['Matches', matchesTotal], ['Best combo', 'x' + bestCombo]]; },
        update: function (dt) {
          b.forEach(function (rw) { rw.forEach(function (t) { if (t.oy < 0) t.oy = Math.min(0, t.oy + 520 * dt); }); });
          if (busy > 0) { busy -= dt; if (busy <= 0 && swapBack) { swap(swapBack[0], swapBack[1], swapBack[2], swapBack[3]); swapBack = null; } return; }
          if (!settled()) return;
          if (clearRuns()) { busy = 0.12; checkMoves = true; return; }
          if (c.score >= target) { c.levelUp(); c.clock = Math.min(c.clockMax, c.clock + 20); target += 1500 + c.level * 900; c.say('LEVEL ' + c.level, '+20 SECONDS'); }
          if (checkMoves) { checkMoves = false; if (!hasMove()) { c.say('SHUFFLE!', null, 0.9); fill(); } }
        },
        draw: function (g) {
          g.fillStyle = '#16122a'; g.fillRect(0, 0, W, H);
          g.fillStyle = '#0c080f'; g.fillRect(OX - 4, OY - 4, N * CS + 8, ROWS * CS + 8);
          g.save(); g.beginPath(); g.rect(OX, OY, N * CS, ROWS * CS); g.clip();
          for (var y = 0; y < ROWS; y++) for (var x = 0; x < N; x++) {
            var t = b[y][x]; if (!t) continue;
            var px = OX + x * CS + 2, py = Math.round(OY + y * CS + 2 + t.oy), bg = BG[t.k];
            g.fillStyle = bg[0]; g.fillRect(px, py, CS - 4, CS - 4); g.fillStyle = bg[1]; g.fillRect(px, py, CS - 4, 3); g.fillRect(px, py, 3, CS - 4);
            g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(px, py + CS - 7, CS - 4, 3);
            g.drawImage(t.k === 'crystal' ? c.tex.crystal : c.tex.ores[t.k], px + 6, py + 5, CS - 16, CS - 16);
          }
          g.restore();
          if (sel) { g.strokeStyle = '#ffe680'; g.lineWidth = 3; g.strokeRect(OX + sel[0] * CS + 1.5, OY + sel[1] * CS + 1.5, CS - 3, CS - 3); }
          c.text(g, 'NEXT LEVEL ' + target, 20, 36, 1, '#ffe680');
          c.text(g, 'FOUR ORE IN A ROW: KEEP IT!', 20, 48, 1, '#bbb');
        }
      };
    }
  });
})();
