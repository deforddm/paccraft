/* Blockcade v5.4 — two more cabinets on PCMini: Cube Checkers (checkers vs Rumble) and Sky Joust (Joust-style flapping). */
(function () {
  'use strict';
  var R = PCMini.reg;

  // ---------- Cube Checkers: you (gold) against Rumble (magma) ----------
  // board: 64 cells, 0 empty, 1 your piece, 2 your king, -1 Rumble's piece, -2 Rumble's king
  function side(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function inB(x, y) { return x >= 0 && y >= 0 && x < 8 && y < 8; }
  function dirs(v) { var k = Math.abs(v) === 2; return v > 0 ? (k ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1, -1], [1, -1]]) : (k ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1, 1], [1, 1]]); }
  function jumps(b, x, y, v, path, caps, out) {
    var found = false;
    dirs(v).forEach(function (d) {
      var mx = x + d[0], my = y + d[1], lx = x + d[0] * 2, ly = y + d[1] * 2;
      if (!inB(lx, ly) || b[ly * 8 + lx] !== 0 || side(b[my * 8 + mx]) !== -side(v)) return;
      if (caps.some(function (c) { return c[0] === mx && c[1] === my; })) return;
      found = true;
      var nb = b.slice(); nb[y * 8 + x] = 0; nb[my * 8 + mx] = 0; nb[ly * 8 + lx] = v;
      var crowned = Math.abs(v) === 1 && (v > 0 ? ly === 0 : ly === 7);
      var np = path.concat([[lx, ly]]), nc = caps.concat([[mx, my]]);
      if (crowned) out.push({ path: np, caps: nc });            // crowning ends the turn
      else jumps(nb, lx, ly, v, np, nc, out);
    });
    if (!found && caps.length) out.push({ path: path, caps: caps });
  }
  function moves(b, s) {
    var caps = [], steps = [];
    for (var i = 0; i < 64; i++) {
      var v = b[i]; if (side(v) !== s) continue;
      var x = i % 8, y = Math.floor(i / 8);
      jumps(b, x, y, v, [[x, y]], [], caps);
      dirs(v).forEach(function (d) { var nx = x + d[0], ny = y + d[1]; if (inB(nx, ny) && b[ny * 8 + nx] === 0) steps.push({ path: [[x, y], [nx, ny]], caps: [] }); });
    }
    return caps.length ? caps : steps;            // a capture has to be taken
  }
  function apply(b, m) {
    var nb = b.slice(), a = m.path[0], z = m.path[m.path.length - 1], v = nb[a[1] * 8 + a[0]];
    nb[a[1] * 8 + a[0]] = 0; m.caps.forEach(function (c) { nb[c[1] * 8 + c[0]] = 0; });
    if (v === 1 && z[1] === 0) v = 2; if (v === -1 && z[1] === 7) v = -2;
    nb[z[1] * 8 + z[0]] = v; return nb;
  }
  function score(b) { var s = 0; for (var i = 0; i < 64; i++) { var v = b[i]; if (!v) continue; var y = Math.floor(i / 8); s += (Math.abs(v) === 2 ? 1.7 : 1 + (v > 0 ? (7 - y) : y) * 0.04) * side(v); } return s; }
  function search(b, s, depth, a, bt) {
    var ms = moves(b, s);
    if (!ms.length) return -1000 * s;
    if (depth === 0) return score(b);
    if (s < 0) { var best = 1e9; for (var i = 0; i < ms.length; i++) { best = Math.min(best, search(apply(b, ms[i]), 1, depth - 1, a, bt)); bt = Math.min(bt, best); if (bt <= a) break; } return best; }
    var hi = -1e9; for (var j = 0; j < ms.length; j++) { hi = Math.max(hi, search(apply(b, ms[j]), -1, depth - 1, a, bt)); a = Math.max(a, hi); if (bt <= a) break; } return hi;
  }
  R({
    id: 'checkers', name: 'Cube Checkers', cat: 'brain', medals: [600, 2000, 5000], music: 'meadow', lives: 0, noLevel: false,
    blurb: 'Checkers against Rumble. Jump his cubes, reach the far side to crown a king. Jumps are a must!',
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#3b2a1d' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      [[1, 0], [3, 0], [5, 0], [0, 3], [2, 3], [4, 3]].forEach(function (p, i) { g.drawImage(tex.blocks[i < 3 ? T.MAGMA : T.GOLD].top, 0, 0, 16, 16, 3 + p[0] * 10, 5 + p[1] * 10, 8, 8); });
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, CS = 38, OX = 8, OY = 78, b, legal, sel = null, turn, wait = 0, flash = null, won = 0, caps = 0, lastMove = null;
      function setup() {
        b = []; for (var i = 0; i < 64; i++) { var x = i % 8, y = Math.floor(i / 8); b.push((x + y) % 2 === 1 ? (y < 3 ? -1 : y > 4 ? 1 : 0) : 0); }
        turn = 1; legal = moves(b, 1); sel = null; lastMove = null;
      }
      function depth() { return Math.min(4, 1 + c.level); }
      function finish(m, who) {
        var n = m.caps.length; b = apply(b, m); lastMove = m;
        m.caps.forEach(function (p) { c.K.burst(OX + p[0] * CS + 19, OY + p[1] * CS + 19, who > 0 ? '#ff7a3a' : '#ffe680', 10, 160); });
        if (who > 0 && n) { caps += n; c.add(50 * n * c.level, OX + m.path[m.path.length - 1][0] * CS + 19, OY + m.path[m.path.length - 1][1] * CS, '#ffe680'); c.fx('bonk'); if (n >= 2) c.say('DOUBLE JUMP!', null, 0.9); }
        else c.fx(n ? 'shieldhit' : 'place');
        turn = -who; legal = moves(b, turn);
        if (!legal.length) {
          if (turn < 0) { won++; c.add(500 * c.level, W / 2, H / 2, '#ffe680'); c.ore(null, W / 2, H / 2 - 30); c.levelUp(); c.say('YOU WIN!', 'RUMBLE GETS SMARTER', 2); wait = 2; turn = 0; }
          else { c.fx('death'); c.end(false, 'Rumble won this board!'); }
        } else if (turn < 0) wait = 0.55;
      }
      setup();
      return {
        tap: function (px, py) {
          if (turn !== 1) return;
          var x = Math.floor((px - OX) / CS), y = Math.floor((py - OY) / CS); if (!inB(x, y)) return;
          if (sel) {
            var m = legal.filter(function (mv) { var a = mv.path[0], z = mv.path[mv.path.length - 1]; return a[0] === sel[0] && a[1] === sel[1] && z[0] === x && z[1] === y; })[0];
            if (m) { sel = null; finish(m, 1); return; }
          }
          if (legal.some(function (mv) { return mv.path[0][0] === x && mv.path[0][1] === y; })) { sel = [x, y]; c.fx('click'); }
          else if (side(b[y * 8 + x]) === 1) { c.fx('nope'); flash = { t: 0.8 }; sel = null; }
          else sel = null;
        },
        lines: function () { return [['Boards won', won], ['Cubes jumped', caps]]; },
        label: function () { return 'LV ' + c.level; },
        update: function (dt) {
          if (flash && (flash.t -= dt) <= 0) flash = null;
          if (wait > 0) {
            wait -= dt; if (wait > 0) return;
            if (turn === 0) { setup(); return; }
            if (turn < 0) {
              var ms = legal, best = null, bv = 1e9;
              c.shuffle(ms.slice()).forEach(function (m) { var v = search(apply(b, m), 1, depth() - 1, -1e9, 1e9); if (v < bv) { bv = v; best = m; } });
              if (c.level === 1 && Math.random() < 0.3) best = c.pick(ms);       // level 1 Rumble makes mistakes
              finish(best, -1);
            }
          }
        },
        draw: function (g) {
          g.fillStyle = '#16122a'; g.fillRect(0, 0, W, H);
          for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
            var px = OX + x * CS, py = OY + y * CS; g.fillStyle = (x + y) % 2 ? '#3b2a1d' : '#d9c39a'; g.fillRect(px, py, CS, CS);
          }
          if (lastMove) lastMove.path.forEach(function (p) { g.fillStyle = 'rgba(255,230,128,0.18)'; g.fillRect(OX + p[0] * CS, OY + p[1] * CS, CS, CS); });
          var mustJump = turn === 1 && legal.length && legal[0].caps.length;
          if (turn === 1 && (flash || mustJump)) legal.forEach(function (m) { var a = m.path[0]; g.strokeStyle = 'rgba(125,255,138,' + (0.5 + Math.sin(c.time * 8) * 0.3) + ')'; g.lineWidth = 2; g.strokeRect(OX + a[0] * CS + 2, OY + a[1] * CS + 2, CS - 4, CS - 4); });
          if (sel) {
            g.strokeStyle = '#ffe680'; g.lineWidth = 3; g.strokeRect(OX + sel[0] * CS + 1.5, OY + sel[1] * CS + 1.5, CS - 3, CS - 3);
            legal.forEach(function (m) { var a = m.path[0], z = m.path[m.path.length - 1]; if (a[0] === sel[0] && a[1] === sel[1]) { g.fillStyle = 'rgba(125,255,138,0.45)'; g.fillRect(OX + z[0] * CS + 12, OY + z[1] * CS + 12, CS - 24, CS - 24); } });
          }
          for (var i = 0; i < 64; i++) {
            var v = b[i]; if (!v) continue;
            var cx = OX + (i % 8) * CS, cy = OY + Math.floor(i / 8) * CS;
            g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(cx + 6, cy + 30, CS - 12, 4);
            if (v > 0) c.gold(g, cx + 5, cy + 4, CS - 10); else c.block(g, T.MAGMA, cx + 5, cy + 4, CS - 10);
            if (Math.abs(v) === 2) { g.fillStyle = '#ffe680'; g.fillRect(cx + 10, cy + 1, 18, 4); g.fillRect(cx + 10, cy - 2, 4, 3); g.fillRect(cx + 17, cy - 2, 4, 3); g.fillRect(cx + 24, cy - 2, 4, 3); }
          }
          c.mon(g, 'rumble', 8, 28, 28, 2);
          c.text(g, turn < 0 ? 'RUMBLE IS THINKING...' : turn > 0 ? (mustJump ? 'YOU MUST JUMP!' : 'YOUR MOVE') : 'NEXT BOARD...', 44, 36, 2, turn > 0 ? '#ffe680' : '#bbb');
          c.text(g, 'TAP A GOLD CUBE THEN WHERE TO GO', 8, H - 28, 1, '#bbb');
        }
      };
    }
  });

  window.PCCheckers = { moves: moves, apply: apply, side: side, inB: inB };   // v5.15: shared with Checkers Duel

  // ---------- Sky Joust: flap above the bats to bonk them ----------
  R({
    id: 'joust', name: 'Sky Joust', cat: 'action', medals: [1500, 5000, 12000], music: 'lava', lives: 3,
    blurb: 'Flap to fly. Bump a bat from ABOVE to knock it out, then grab its ore egg before it hatches!',
    controls: { dpad: 'lr', a: 'FLAP', b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      g.fillStyle = '#1a0f22'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4361f'; g.fillRect(0, h - 6, w, 6);
      for (var i = 0; i < 3; i++) g.drawImage(tex.blocks[T.BASALT].top, 0, 0, 16, 8, [4, 40, 22][i], [30, 30, 16][i], 20, 4);
      g.drawImage(tex.mons.sly[0], 40, 12, 12, 12); g.fillStyle = '#5a3a6a'; g.fillRect(36, 15, 4, 3); g.fillRect(52, 15, 4, 3);
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, LAVA = H - 24, G = 420;
      var PLAT = [[20, 330, 90], [210, 330, 90], [115, 240, 90], [10, 150, 70], [240, 150, 70], [120, 80, 80]];
      var me, bats, eggs, wave = 0, waveT = 0, flapT = 0, knocked = 0, eggsGot = 0;
      function body(x, y) { return { x: x, y: y, vx: 0, vy: 0, w: 14, h: 16, ground: false, face: 1, flap: 0 }; }
      function spawnMe() { me = body(160, 240); me.inv = 2; }   // on the middle platform
      function newWave() {
        wave++; c.level = wave; var n = Math.min(7, 1 + wave);
        for (var i = 0; i < n; i++) { var p = PLAT[i % PLAT.length], bt = body(p[0] + p[2] / 2, p[1] - 30); bt.ai = c.rnd(0, 1); bt.speed = Math.min(1.6, 0.8 + wave * 0.1) * c.rnd(0.85, 1.15); bt.spawnT = 0.9 + i * 0.25; bats.push(bt); }
        c.say('WAVE ' + wave, wave === 1 ? 'BONK BATS FROM ABOVE' : null);
      }
      function physics(o, dt) {
        var py = o.y; o.vy = Math.min(320, o.vy + G * dt); o.x += o.vx * dt; o.y += o.vy * dt; o.ground = false;
        if (o.x < -10) o.x += W + 20; if (o.x > W + 10) o.x -= W + 20;
        if (o.y < 30) { o.y = 30; o.vy = Math.abs(o.vy) * 0.3; }
        PLAT.forEach(function (p) {
          if (o.x + o.w / 2 < p[0] || o.x - o.w / 2 > p[0] + p[2]) return;
          if (o.vy >= 0 && py <= p[1] + 0.5 && o.y >= p[1]) { o.y = p[1]; o.vy = 0; o.ground = true; }               // landed on top
          else if (o.vy < 0 && py - o.h >= p[1] + 8 && o.y - o.h < p[1] + 8) { o.y = p[1] + 8 + o.h; o.vy = 40; }   // bonked the underside
        });
      }
      function flap(o, power) { o.vy = Math.max(-240, o.vy - power); o.flap = 0.18; }
      bats = []; eggs = []; spawnMe(); newWave();
      return {
        a: function () { flap(me, 190); c.fx('hop'); },
        tap: function (x) { flap(me, 190); c.fx('hop'); if (x < W / 3) me.face = -1; else if (x > W * 2 / 3) me.face = 1; },
        lines: function () { return [['Bats bonked', knocked], ['Ore eggs caught', eggsGot]]; },
        label: function () { return 'WAVE ' + wave; },
        update: function (dt) {
          var steer = c.dir === 1 ? -1 : c.dir === 3 ? 1 : (c.touching ? (c.tx < W / 3 ? -1 : c.tx > W * 2 / 3 ? 1 : 0) : 0);
          if (steer) me.face = steer;
          me.vx += steer * 380 * dt; me.vx *= me.ground ? Math.pow(0.02, dt) : Math.pow(0.5, dt); me.vx = c.clamp(me.vx, -150, 150);
          if (c.a) { flapT -= dt; if (flapT <= 0) { flap(me, 120); flapT = 0.22; } } else flapT = 0;
          me.flap -= dt; if (me.inv > 0) me.inv -= dt;
          physics(me, dt);
          if (me.y > LAVA) { me.vy = -260; me.y = LAVA - 2; if (!c.hit(me.x, LAVA)) { c.say('OUCH! LAVA!', null, 1); spawnMe(); } return; }
          bats.forEach(function (bt) {
            if (bt.spawnT > 0) { bt.spawnT -= dt; return; }
            bt.ai += dt; bt.flap -= dt;
            var tx = me.x + Math.sin(bt.ai * 0.7) * 60, ty = me.y - 24 - Math.sin(bt.ai) * 30;
            var dx = tx - bt.x; if (Math.abs(dx) > W / 2) dx = -dx;
            bt.vx += Math.sign(dx) * 200 * bt.speed * dt; bt.vx = c.clamp(bt.vx, -95 * bt.speed, 95 * bt.speed); bt.face = bt.vx >= 0 ? 1 : -1;
            if (bt.y > ty && bt.vy > -60 && Math.random() < dt * 6 * bt.speed) flap(bt, 150);
            if (bt.y > LAVA - 40) flap(bt, 200);
            physics(bt, dt);
            // joust: whoever is higher wins
            if (me.inv <= 0 && !bt.dead && Math.abs(bt.x - me.x) < 16 && Math.abs(bt.y - me.y) < 18) {
              if (me.y < bt.y - 4) {
                bt.dead = true; knocked++; c.add(100 * wave, bt.x, bt.y - 20, '#ffe680'); c.fx('bonk'); c.buzz(20); c.K.burst(bt.x, bt.y - 8, '#c9a0ff', 12, 160);
                eggs.push({ x: bt.x, y: bt.y - 8, vx: bt.vx * 0.5, vy: -80, t: 7, ore: c.oreRoll(), w: 10, h: 10, ground: false });
                me.vy = -140;
              } else if (bt.y < me.y - 4) {
                me.inv = 1.5; if (!c.hit(me.x, me.y)) { me.vy = -200; me.vx = -me.vx; }
              } else { var s = me.x < bt.x ? -1 : 1; me.vx = 120 * s; bt.vx = -120 * s; c.fx('place'); }
            }
          });
          bats = bats.filter(function (bt) { return !bt.dead; });
          for (var i = eggs.length - 1; i >= 0; i--) {
            var e = eggs[i]; e.vx *= Math.pow(0.4, dt); physics(e, dt); e.t -= dt;
            if (e.y > LAVA) { eggs.splice(i, 1); continue; }
            if (Math.abs(e.x - me.x) < 14 && Math.abs(e.y - me.y) < 18) { eggs.splice(i, 1); eggsGot++; c.add(250 * wave, e.x, e.y - 14, '#7dff8a'); c.ore(e.ore, e.x, e.y - 30); continue; }
            if (e.t <= 0) { eggs.splice(i, 1); var nb = body(e.x, e.y); nb.ai = 0; nb.speed = Math.min(1.8, 1 + wave * 0.1); nb.spawnT = 0; bats.push(nb); c.fx('nope'); c.K.pop(e.x, e.y - 20, 'HATCHED!', '#ff7a6a'); }
          }
          if (!bats.length && !eggs.length) { waveT += dt; if (waveT > 1) { waveT = 0; c.add(300 * wave, W / 2, H / 2, '#ffe680'); ctx_levelUp(); newWave(); } }
        },
        draw: function (g) {
          var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1a0f22'); gr.addColorStop(1, '#3a1420'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
          for (var s = 0; s < 24; s++) { g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect((s * 131) % W, 30 + (s * 71) % 260, 1, 1); }
          PLAT.forEach(function (p) { c.fill(g, T.BASALT, p[0], p[1], p[2], 10, 10); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(p[0], p[1] + 8, p[2], 2); });
          c.fill(g, T.MAGMA, 0, LAVA, W, H - LAVA, 12); g.fillStyle = 'rgba(255,140,40,' + (0.25 + Math.sin(c.time * 3) * 0.1) + ')'; g.fillRect(0, LAVA, W, 3);
          eggs.forEach(function (e) {
            var blink = e.t < 2 && Math.floor(c.time * 8) % 2;
            g.fillStyle = blink ? '#ff7a6a' : '#f5ecd8'; g.fillRect(Math.round(e.x - 6), Math.round(e.y - 12), 12, 12);
            g.drawImage(c.tex.ores[e.ore], Math.round(e.x - 4), Math.round(e.y - 10), 8, 8);
          });
          bats.forEach(function (bt) {
            if (bt.spawnT > 0) { g.globalAlpha = 0.4 + Math.sin(c.time * 20) * 0.3; }
            var wy = bt.flap > 0 ? -6 : 0; g.fillStyle = '#5a3a6a'; g.fillRect(Math.round(bt.x - 15), Math.round(bt.y - 12 + wy), 8, 4); g.fillRect(Math.round(bt.x + 7), Math.round(bt.y - 12 + wy), 8, 4);
            c.mon(g, 'sly', bt.x - 8, bt.y - 16, 16, bt.face > 0 ? 3 : 1);
            g.globalAlpha = 1;
          });
          if (!(me.inv > 0 && Math.floor(c.time * 12) % 2)) {
            var wy2 = me.flap > 0 ? -7 : 0; g.fillStyle = '#e8e8ee'; g.fillRect(Math.round(me.x - 17), Math.round(me.y - 12 + wy2), 9, 4); g.fillRect(Math.round(me.x + 8), Math.round(me.y - 12 + wy2), 9, 4);
            c.hero(g, me.x - 8, me.y - 16, 16, me.face > 0 ? 'right' : 'left', me.ground && Math.abs(me.vx) > 20 ? 1 + Math.floor(c.time * 8) % 2 : 0);
          }
          c.text(g, 'HOLD FLAP OR TAP TO FLY', 8, 30, 1, '#bbb');
        }
      };
      function ctx_levelUp() { c.ctx.addOre('coal', 1); c.fx('extralife'); c.ctx.pet.hop(); }
    }
  });
})();
