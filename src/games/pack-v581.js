// v5.81 Block Pool (Skill): 8-ball against Rumble. Put a finger down anywhere, pull back and let go to shoot - the
// line shows where the cue ball will hit. Pot your group (solids or stripes), then the 8. The physics, the rules
// and Rumble's shot picking are pure (window.PCPool) and checked by tests/pool.test.js.
(function () {
  'use strict';
  var STEP = 1 / 240, R = 6, X0 = 40, X1 = 280, Y0 = 82, Y1 = 394, MAXV = 680, FRICTION = 120, POCKET_R = 11, STOP_V = 3;
  var POCKETS = [[X0, Y0], [X1, Y0], [X0, (Y0 + Y1) / 2], [X1, (Y0 + Y1) / 2], [X0, Y1], [X1, Y1]];
  var HEAD = [160, 340], FOOT = [160, 150];
  function group(id) { return id === 0 ? 'cue' : id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe'; }
  function rack() {   // 15 balls in a triangle, apex toward the cue ball, 8 in the middle, a solid and a stripe in the back corners
    var order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 15, 7], balls = [{ id: 0, x: HEAD[0], y: HEAD[1], vx: 0, vy: 0, on: true }], k = 0;
    var dy = Math.sqrt(3) * (R + 0.6), dx = R + 0.6, jit = [0.0, 0.5, -0.4, 0.3, -0.6, 0.2, 0.6, -0.3, 0.1, -0.5, 0.4, -0.2, 0.5, -0.6, 0.3];   // a slightly loose rack, like a real one
    for (var r = 0; r < 5; r++) for (var i = 0; i <= r; i++, k++) balls.push({ id: order[k], x: FOOT[0] + (i - r / 2) * 2 * dx + jit[k], y: FOOT[1] - r * dy + jit[14 - k] * 0.6, vx: 0, vy: 0, on: true });
    return balls;
  }
  function clone(balls) { return balls.map(function (b) { return { id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, on: b.on }; }); }
  function cue(balls) { for (var i = 0; i < balls.length; i++) if (balls[i].id === 0) return balls[i]; return null; }
  function shoot(balls, angle, power, brk) {   // brk: the opening break, which scatters the rack when it is hit
    var c = cue(balls), v = Math.max(0.05, Math.min(1, power)) * MAXV; c.vx = Math.cos(angle) * v; c.vy = Math.sin(angle) * v;
    return { first: null, potted: [], scratch: false, cushions: 0, t: 0, moving: true, brk: brk ? Math.max(0.05, Math.min(1, power)) : 0 };
  }
  function scatter(balls, power) {   // a tight rack in a simple sim passes the hit straight through to the back balls; a real break spreads them
    var obj = balls.filter(function (b) { return b.on && b.id !== 0; }); if (!obj.length) return;
    var cx = obj.reduce(function (s, b) { return s + b.x; }, 0) / obj.length, cy = obj.reduce(function (s, b) { return s + b.y; }, 0) / obj.length;
    obj.forEach(function (b, i) {
      var ux = b.x - cx, uy = b.y - cy, ul = Math.hypot(ux, uy) || 1, tw = ((b.id * 37) % 11 - 5) * 0.06;   // a fixed small twist per ball
      var ca = Math.cos(tw), sa = Math.sin(tw), rx = (ux * ca - uy * sa) / ul, ry = (ux * sa + uy * ca) / ul, k = 300 * power * (0.7 + ((b.id * 13) % 7) / 20);
      b.vx += rx * k; b.vy += ry * k - 60 * power;
    });
  }
  function step(balls, ev, dt) {   // one fixed step, split so no ball moves more than 0.75 px at a time (keeps cut angles true)
    var vmax = 0; for (var i = 0; i < balls.length; i++) if (balls[i].on) vmax = Math.max(vmax, Math.abs(balls[i].vx) + Math.abs(balls[i].vy));
    var n = Math.max(1, Math.ceil(vmax * dt / 0.75)), was = ev.t;
    for (var k = 0; k < n && ev.moving; k++) sub(balls, ev, dt / n);
    ev.t = was + dt;
  }
  function sub(balls, ev, dt) {   // move, pockets, cushions, then ball-ball collisions
    ev.t += dt; var any = false;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i]; if (!b.on) continue;
      var sp = Math.hypot(b.vx, b.vy); if (sp === 0) continue;
      var ns = Math.max(0, sp - FRICTION * dt); b.vx *= ns / sp; b.vy *= ns / sp;
      if (ns < STOP_V) { b.vx = b.vy = 0; continue; }
      any = true; b.x += b.vx * dt; b.y += b.vy * dt;
      for (var p = 0; p < POCKETS.length; p++) if (Math.hypot(b.x - POCKETS[p][0], b.y - POCKETS[p][1]) < POCKET_R) {
        b.on = false; b.vx = b.vy = 0; b.pocket = p;
        if (b.id === 0) ev.scratch = true; else ev.potted.push(b.id);
        break;
      }
      if (!b.on) continue;
      if (b.x < X0 + R) { b.x = X0 + R; b.vx = -b.vx * 0.75; ev.cushions++; } else if (b.x > X1 - R) { b.x = X1 - R; b.vx = -b.vx * 0.75; ev.cushions++; }
      if (b.y < Y0 + R) { b.y = Y0 + R; b.vy = -b.vy * 0.75; ev.cushions++; } else if (b.y > Y1 - R) { b.y = Y1 - R; b.vy = -b.vy * 0.75; ev.cushions++; }
    }
    for (var a = 0; a < balls.length; a++) {
      var A = balls[a]; if (!A.on) continue;
      for (var z = a + 1; z < balls.length; z++) {
        var B = balls[z]; if (!B.on) continue;
        var dx = B.x - A.x, dy = B.y - A.y; if (dx > 2 * R || dx < -2 * R || dy > 2 * R || dy < -2 * R) continue;
        var d = Math.hypot(dx, dy); if (d >= 2 * R || d === 0) continue;
        // rewind both balls to the exact moment they touched, so the hit sends the object ball the true way
        var rvx = B.vx - A.vx, rvy = B.vy - A.vy, vv = rvx * rvx + rvy * rvy, back = 0;
        if (vv > 1e-9) { var bq = dx * rvx + dy * rvy, disc = bq * bq - vv * (dx * dx + dy * dy - 4 * R * R); if (disc >= 0) back = Math.max(0, Math.min(dt, (bq + Math.sqrt(disc)) / vv)); }
        A.x -= A.vx * back; A.y -= A.vy * back; B.x -= B.vx * back; B.y -= B.vy * back;
        dx = B.x - A.x; dy = B.y - A.y; d = Math.hypot(dx, dy) || 2 * R;
        var nx = dx / d, ny = dy / d, push = Math.max(0, (2 * R - d) / 2); A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
        var rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rel < 0) { var j = -(1 + 0.95) * rel / 2; A.vx -= j * nx; A.vy -= j * ny; B.vx += j * nx; B.vy += j * ny; any = true; }
        A.x += A.vx * back; A.y += A.vy * back; B.x += B.vx * back; B.y += B.vy * back;
        if (rel >= 0) continue;
        if (ev.first === null) { if (A.id === 0) ev.first = B.id; else if (B.id === 0) ev.first = A.id; if (ev.first !== null && ev.brk) { scatter(balls, ev.brk); ev.brk = 0; } }
      }
    }
    if (!any || ev.t > 15) { ev.moving = false; balls.forEach(function (b) { b.vx = b.vy = 0; }); }
  }
  function simulate(balls, angle, power, brk) { var ev = shoot(balls, angle, power, brk); while (ev.moving) step(balls, ev, STEP); return ev; }
  function left(balls, g) { return balls.filter(function (b) { return b.on && group(b.id) === g; }).length; }
  function newGame() { return { turn: 0, groups: [null, null], inHand: false, over: false, winner: null, breakShot: true }; }
  // the rules: what a finished shot means. Returns { game, msg, cont, foul }
  function judge(game, ev, balls) {
    var g = JSON.parse(JSON.stringify(game)), p = g.turn, o = 1 - p, mine = g.groups[p];
    var pottedOwn = mine ? ev.potted.filter(function (id) { return group(id) === mine; }).length : 0;
    var clearedBefore = !!mine && left(balls, mine) + pottedOwn === 0;
    var eight = ev.potted.indexOf(8) >= 0, msg = '', foul = false;
    if (ev.scratch) { foul = true; msg = 'SCRATCH!'; }
    else if (ev.first === null) { foul = true; msg = 'NO BALL HIT'; }
    else if (mine && !clearedBefore && group(ev.first) !== mine) { foul = true; msg = 'WRONG BALL FIRST'; }
    else if (mine && clearedBefore && ev.first !== 8) { foul = true; msg = 'HIT THE 8 FIRST'; }
    else if (!mine && ev.first === 8 && !g.breakShot) { foul = true; msg = 'WRONG BALL FIRST'; }
    g.breakShot = false;
    if (eight) {
      g.over = true; g.winner = clearedBefore && !foul ? p : o;
      return { game: g, msg: g.winner === p ? 'THE 8 GOES IN!' : 'THE 8 WENT IN EARLY!', cont: false, foul: foul };
    }
    var cont = false;
    if (!foul) {
      if (!mine) {
        var firstObj = ev.potted.filter(function (id) { return id !== 8; })[0];
        if (firstObj !== undefined) { g.groups[p] = group(firstObj); g.groups[o] = g.groups[p] === 'solid' ? 'stripe' : 'solid'; cont = true; msg = g.groups[p] === 'solid' ? 'SOLIDS!' : 'STRIPES!'; }
      } else if (pottedOwn > 0) { cont = true; msg = pottedOwn > 1 ? pottedOwn + ' IN!' : 'IN!'; }
    }
    if (foul) { g.inHand = true; g.turn = o; }
    else { g.inHand = false; if (!cont) g.turn = o; }
    return { game: g, msg: msg, cont: cont, foul: foul };
  }
  function placeOk(balls, x, y) {
    if (x < X0 + R || x > X1 - R || y < Y0 + R || y > Y1 - R) return false;
    if (POCKETS.some(function (q) { return Math.hypot(x - q[0], y - q[1]) < POCKET_R + R; })) return false;
    return !balls.some(function (b) { return b.on && b.id !== 0 && Math.hypot(b.x - x, b.y - y) < 2 * R + 1; });
  }
  function respot(balls) {   // a scratched cue ball comes back at the head spot (or the nearest free place)
    var c = cue(balls); c.on = true; c.vx = c.vy = 0;
    for (var d = 0; d < 200; d += 4) for (var s = -1; s <= 1; s += 2) { var y = HEAD[1] + s * d; if (placeOk(balls, HEAD[0], y)) { c.x = HEAD[0]; c.y = y; return; } }
  }
  // which balls the player at turn p should aim at
  function targets(game, balls, p) {
    var mine = game.groups[p];
    if (!mine) return balls.filter(function (b) { return b.on && b.id !== 0 && b.id !== 8; });
    var own = balls.filter(function (b) { return b.on && group(b.id) === mine; });
    return own.length ? own : balls.filter(function (b) { return b.on && b.id === 8; });
  }
  // Rumble: try ghost-ball shots at every target and pocket, simulate the best-looking ones, keep the best result
  function plan(game, balls, rnd, keep) {   // keep: how many of the best-looking shots to simulate (16 easy, 24 hard)
    rnd = rnd || Math.random;
    var c = cue(balls), cands = [];
    targets(game, balls, game.turn).forEach(function (t) {
      POCKETS.forEach(function (q) {
        var px = q[0] - t.x, py = q[1] - t.y, pd = Math.hypot(px, py); if (pd < 1) return;
        var gx = t.x - px / pd * 2 * R, gy = t.y - py / pd * 2 * R, ax = gx - c.x, ay = gy - c.y, ad = Math.hypot(ax, ay); if (ad < 1) return;
        var cut = Math.acos(Math.max(-1, Math.min(1, (ax * px + ay * py) / (ad * pd))));
        if (cut > 1.25) return;
        cands.push({ a: Math.atan2(ay, ax), score: cut * 2 + (ad + pd) / 300 });
      });
    });
    cands.sort(function (a, b) { return a.score - b.score; }); cands = cands.slice(0, keep || 16);
    if (!cands.length) for (var k = 0; k < 8; k++) cands.push({ a: rnd() * Math.PI * 2, score: 9 });
    var best = null;
    cands.forEach(function (cd) {
      [0.4, 0.6, 0.85].forEach(function (pw) {
        var B = clone(balls), ev = simulate(B, cd.a, pw, game.breakShot), r = judge(game, ev, B), v = 0;
        if (r.game.over) v = r.game.winner === game.turn ? 10000 : -10000;
        else if (r.foul) v = -500;
        else if (r.cont) v = 300 + ev.potted.length * 50;
        var cb = cue(B); if (!r.foul && cb && cb.on) v += Math.min(60, targets(r.game, B, game.turn).length ? 60 - Math.min(60, Math.hypot(cb.x - 160, cb.y - 238) / 4) : 0);
        if (!best || v > best.v) best = { a: cd.a, power: pw, v: v };
      });
    });
    return best;
  }
  // a drag (from where the finger went down to where it is) -> shot, pulling back like a slingshot
  function aimFrom(dx, dy) { var len = Math.hypot(dx, dy); if (len < 10) return null; return { angle: Math.atan2(-dy, -dx), power: Math.min(1, len / 140) }; }
  // the aim line: the first ball the cue ball would touch, and where the cue ball would be when it does
  function aimHit(balls, angle) {
    var c = cue(balls), dx = Math.cos(angle), dy = Math.sin(angle), best = null;
    balls.forEach(function (b) {
      if (!b.on || b.id === 0) return;
      var ox = b.x - c.x, oy = b.y - c.y, proj = ox * dx + oy * dy; if (proj <= 0) return;
      var perp = Math.abs(ox * dy - oy * dx); if (perp >= 2 * R) return;
      var t = proj - Math.sqrt(4 * R * R - perp * perp); if (!best || t < best.t) best = { t: t, id: b.id, x: c.x + dx * t, y: c.y + dy * t };
    });
    if (best) return best;
    var tx = dx > 0 ? (X1 - R - c.x) / dx : dx < 0 ? (X0 + R - c.x) / dx : 1e9, ty = dy > 0 ? (Y1 - R - c.y) / dy : dy < 0 ? (Y0 + R - c.y) / dy : 1e9, tt = Math.min(tx, ty);
    return { t: tt, id: null, x: c.x + dx * tt, y: c.y + dy * tt };
  }
  function recordGame(stats, won, potted, hard) {   // save.stats.pool: games, wins, best streak, balls potted, wins vs HARD (1-player games only)
    var s = stats.pool = stats.pool || { games: 0, wins: 0, streak: 0, best: 0, potted: 0 }; s.hardWins = s.hardWins || 0;
    s.games++; s.potted += potted; if (won) { s.wins++; s.streak++; s.best = Math.max(s.best, s.streak); if (hard) s.hardWins++; } else s.streak = 0;
    return s;
  }
  var api = { STEP: STEP, R: R, X0: X0, X1: X1, Y0: Y0, Y1: Y1, POCKETS: POCKETS, HEAD: HEAD, group: group, rack: rack, clone: clone, cue: cue, shoot: shoot, step: step,
    simulate: simulate, left: left, newGame: newGame, judge: judge, placeOk: placeOk, respot: respot, targets: targets, plan: plan, aimFrom: aimFrom, aimHit: aimHit, recordGame: recordGame };
  if (typeof window !== 'undefined') window.PCPool = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  var COL = ['#ffffff', '#f2c81e', '#2f5fd0', '#d8322b', '#7a3fc0', '#f07a1e', '#2f9a44', '#8a2a1a', '#111111'];
  PCMini.reg({
    id: 'pool', name: 'Block Pool', cat: 'skill', medals: [400, 900, 1500], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: '8-ball against Rumble! Put your finger down anywhere, pull back and let go to shoot - the line shows what you will hit. The first ball you pot picks your group: solids or stripes. Pot them all, then the 8 to win. Pot the 8 early and you lose!',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h) {
      g.fillStyle = '#6a3a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f7a3a'; g.fillRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#0a0a0a'; [[5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); g.fill(); });
      [[32, 18, '#f2c81e'], [28, 24, '#d8322b'], [36, 24, '#2f5fd0'], [32, 30, '#111']].forEach(function (b) { g.fillStyle = b[2]; g.beginPath(); g.arc(b[0], b[1], 3, 0, 7); g.fill(); });
      g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 50, 3, 0, 7); g.fill();
    },
    make: function (c) {
      var W = c.W, H = c.H, P = window.PCPool;
      var SV = window.PacCraft && PacCraft.save ? PacCraft.save() : { stats: {} }; SV.stats = SV.stats || {};
      var balls = P.rack(), game = P.newGame(), ev = null, aim = null, wait = 0.6, over = false, think = 0, myPots = 0, acc = 0, shotBy = 0;
      // v5.82 who is playing: 1 PLAYER EASY or HARD against Rumble, or 2 PLAYERS on one phone (GOLD breaks)
      var DM = window.PCDuelMode || { last: {} }, inMar = !!(window.PCQuest && PCQuest.marathonFor && PCQuest.marathonFor('pool'));
      var mode = inMar ? 'easy' : DM.last && DM.last.pool, picking = !mode, two = false, hard = false;
      var NAMES = ['YOU', 'RUMBLE'];
      function begin(m) {
        mode = m; picking = false; two = m === 'two'; hard = m === 'hard'; if (DM.last && !inMar) DM.last.pool = m;
        NAMES = two ? ['GOLD', 'BLUE'] : ['YOU', 'RUMBLE'];
        c.say('BLOCK POOL', two ? 'GOLD BREAKS' : hard ? 'HARD RUMBLE - YOU BREAK' : 'YOU BREAK', 1.6); wait = 0.6;
      }
      if (mode) begin(mode);
      function human() { return two || game.turn === 0; }
      function finishShot() {
        var r = P.judge(game, ev, balls);
        if (ev.scratch) P.respot(balls);
        if (shotBy === 0 && !two && !r.foul) { var mine = r.game.groups[0]; ev.potted.forEach(function (id) { if (mine && P.group(id) === mine) { myPots++; c.add(100); } }); }
        game = r.game; ev = null;
        if (game.over) { endGame(); return; }
        var who = two ? NAMES[game.turn] + '\'S TURN' : game.turn === 0 ? 'YOUR TURN' : 'RUMBLE\'S TURN';
        if (r.msg) c.say((shotBy === 1 && !two && r.msg ? 'RUMBLE: ' : '') + r.msg, r.foul ? (human() ? (two ? NAMES[game.turn] + ' - BALL IN HAND' : 'BALL IN HAND - TAP TO PLACE') : 'RUMBLE HAS BALL IN HAND') : r.cont ? 'GO AGAIN' : who, 1.4);
        else c.say(who, null, 1);
        if (r.foul) c.fx('nope'); else if (r.cont) c.fx(shotBy === 0 ? 'coin' : 'click');
        wait = 0.9; if (game.turn === 1 && !two) think = 1;
      }
      function endGame() {
        over = true; var won = game.winner === 0;
        if (two) {   // pass and play: no record, no points
          var gw = NAMES[game.winner];
          c.end(true, gw + ' WINS!', [['Winner', gw], ['Balls left', NAMES[0] + ' ' + (game.groups[0] ? P.left(balls, game.groups[0]) : 7) + ' - ' + NAMES[1] + ' ' + (game.groups[1] ? P.left(balls, game.groups[1]) : 7)]]);
          return;
        }
        var s = P.recordGame(SV.stats, won, myPots, hard); if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        if (won && hard) c.add(700);
        if (won) { c.add(800); c.ore(c.oreRoll(), W / 2, 200); c.buzz([30, 40, 80]); }
        var rl = game.groups[1] ? P.left(balls, game.groups[1]) : 7;
        c.end(won, won ? 'YOU WIN! THE 8 IS IN!' : shotBy === 0 ? 'THE 8 WENT IN EARLY!' : 'RUMBLE WINS!', [['Your balls potted', String(myPots)], ['Rumble had left', String(rl)], ['Rumble', hard ? 'Hard' : 'Easy'], ['Record', s.wins + (s.wins === 1 ? ' win' : ' wins') + ' in ' + s.games + (s.games === 1 ? ' game' : ' games')]]);
      }
      function rumbleShot() {
        if (game.inHand) {   // Rumble places the cue ball where its best shot looks easiest
          var bestSpot = null;
          [[160, 340], [100, 300], [220, 300], [160, 240], [80, 180], [240, 180], [160, 120]].forEach(function (s) {
            if (!P.placeOk(balls, s[0], s[1])) return; var B = P.clone(balls), cb = P.cue(B); cb.on = true; cb.x = s[0]; cb.y = s[1];
            var pl = P.plan(game, B, null, hard ? 24 : 16); if (pl && (!bestSpot || pl.v > bestSpot.v)) bestSpot = { x: s[0], y: s[1], v: pl.v };
          });
          var cb0 = P.cue(balls); if (bestSpot) { cb0.x = bestSpot.x; cb0.y = bestSpot.y; } cb0.on = true;
        }
        var pl2 = P.plan(game, balls, null, hard ? 24 : 16), wob = (Math.random() + Math.random() - 1) * (hard ? 0.02 : 0.045);   // Rumble's hand shakes a little (less on HARD)
        shotBy = 1; ev = P.shoot(balls, pl2.a + wob, pl2.power, game.breakShot); c.fx('bonk');
      }
      function drawBall(g, b) {
        var col = COL[b.id > 8 ? b.id - 8 : b.id];
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(b.x + 1, b.y + 1.5, P.R, 0, 7); g.fill();
        if (b.id > 8) {
          g.fillStyle = '#f4f0e6'; g.beginPath(); g.arc(b.x, b.y, P.R, 0, 7); g.fill();
          g.save(); g.beginPath(); g.arc(b.x, b.y, P.R, 0, 7); g.clip(); g.fillStyle = col; g.fillRect(b.x - P.R, b.y - 3, 2 * P.R, 6); g.restore();
        } else { g.fillStyle = col; g.beginPath(); g.arc(b.x, b.y, P.R, 0, 7); g.fill(); }
        if (b.id === 8) { g.fillStyle = '#fff'; g.fillRect(b.x - 1.5, b.y - 1.5, 3, 3); }
        g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(b.x - 3, b.y - 4, 2, 2);
      }
      function groupWord(p) { var gr = game.groups[p]; return gr === 'solid' ? 'SOLIDS' : gr === 'stripe' ? 'STRIPES' : 'OPEN'; }
      return {
        tap: function (x, y) {
          if (picking) { [['easy', 112], ['hard', 192], ['two', 272]].forEach(function (b) { if (x > 30 && x < W - 30 && y > b[1] && y < b[1] + 66) { c.fx('click'); begin(b[0]); } }); return; }
          if (over || ev || wait > 0 || !human()) return; aim = { x0: x, y0: y, x: x, y: y }; },
        drag: function (x, y) { if (aim) { aim.x = x; aim.y = y; } },
        up: function () {
          if (!aim) return; var s = P.aimFrom(aim.x - aim.x0, aim.y - aim.y0), a0 = aim; aim = null;
          if (!s) {
            if (game.inHand) { if (P.placeOk(balls, a0.x0, a0.y0)) { var cb = P.cue(balls); cb.x = a0.x0; cb.y = a0.y0; cb.on = true; c.fx('click'); } else c.say('NO ROOM THERE', null, 0.8); }
            else c.say('PULL BACK AND LET GO', null, 0.9);
            return;
          }
          shotBy = 0; ev = P.shoot(balls, s.angle, s.power, game.breakShot); game.inHand = false; c.fx(game.breakShot ? 'boom' : 'bonk');
        },
        lines: function () { return []; },
        a: function () { if (picking) begin('easy'); },
        b: function () { if (picking) begin('hard'); },
        label: function () { return picking ? 'WHO IS PLAYING?' : over ? 'GAME OVER' : NAMES[game.turn] + ' - ' + groupWord(game.turn); },
        update: function (dt) {
          if (over || picking) return;
          if (ev) {
            acc += Math.min(dt, 0.1); var n0 = ev.potted.length, c0 = ev.cushions;
            while (acc >= P.STEP && ev.moving) { P.step(balls, ev, P.STEP); acc -= P.STEP; }
            if (ev.potted.length > n0) c.fx('coin'); else if (ev.cushions > c0) c.fx('click');
            if (!ev.moving) { acc = 0; finishShot(); }
            return;
          }
          if (wait > 0) { wait -= dt; return; }
          if (game.turn === 1 && !two) { think -= dt; if (think <= 0) rumbleShot(); }
        },
        draw: function (g) {
          g.fillStyle = '#20140c'; g.fillRect(0, 0, W, H);
          if (picking) {
            c.ctext(g, 'BLOCK POOL', W / 2, 60, 3, '#fff');
            var ps = SV.stats.pool;
            [['1 PLAYER EASY', 'VS A WOBBLY RUMBLE', '#3f9a4a', 112], ['1 PLAYER HARD', 'RUMBLE AIMS TRUE' + (ps && ps.hardWins ? ' - ' + ps.hardWins + (ps.hardWins === 1 ? ' WIN' : ' WINS') : ''), '#c08a1e', 192], ['2 PLAYERS', 'PASS THE PHONE - GOLD BREAKS', '#3f5fd0', 272]].forEach(function (b) {
              g.fillStyle = b[2]; g.fillRect(30, b[3], W - 60, 66); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(30, b[3] + 60, W - 60, 6);
              c.ctext(g, b[0], W / 2, b[3] + 12, 3, '#fff'); c.ctext(g, b[1], W / 2, b[3] + 42, 1, '#fff');
            });
            c.ctext(g, ps && ps.games ? 'RECORD ' + ps.wins + (ps.wins === 1 ? ' WIN' : ' WINS') + ' IN ' + ps.games + ' - BEST STREAK ' + ps.best : 'WIN 3 IN A ROW FOR POOL SHARK', W / 2, 356, 1, '#ffe680');
            return;
          }
          g.fillStyle = '#6a3a1a'; g.fillRect(P.X0 - 14, P.Y0 - 14, P.X1 - P.X0 + 28, P.Y1 - P.Y0 + 28);
          g.fillStyle = '#8a5028'; g.fillRect(P.X0 - 14, P.Y0 - 14, P.X1 - P.X0 + 28, 4);
          g.fillStyle = '#1f7a3a'; g.fillRect(P.X0, P.Y0, P.X1 - P.X0, P.Y1 - P.Y0);
          g.fillStyle = '#23853f'; for (var y = P.Y0; y < P.Y1; y += 16) g.fillRect(P.X0, y, P.X1 - P.X0, 8);
          g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(P.X0, P.HEAD[1] - 30, P.X1 - P.X0, 1);
          g.fillStyle = '#060606'; P.POCKETS.forEach(function (q) { g.beginPath(); g.arc(q[0], q[1], 10, 0, 7); g.fill(); });
          balls.forEach(function (b) { if (b.on) drawBall(g, b); });
          var cb = P.cue(balls);
          if (aim && cb.on) {
            var s = P.aimFrom(aim.x - aim.x0, aim.y - aim.y0);
            if (s) {
              var hit = P.aimHit(balls, s.angle), col = s.power > 0.8 ? '#ff6a4a' : s.power > 0.5 ? '#ffd23a' : '#ffffff';
              g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(cb.x, cb.y); g.lineTo(hit.x, hit.y); g.stroke(); g.setLineDash([]);
              g.strokeStyle = '#fff'; g.beginPath(); g.arc(hit.x, hit.y, P.R, 0, 7); g.stroke();
              if (hit.id !== null) {   // the direction the object ball will roll
                var tb = balls.filter(function (b) { return b.id === hit.id; })[0], ux = tb.x - hit.x, uy = tb.y - hit.y, ul = Math.hypot(ux, uy) || 1;
                g.strokeStyle = 'rgba(255,230,120,0.8)'; g.beginPath(); g.moveTo(tb.x, tb.y); g.lineTo(tb.x + ux / ul * 30, tb.y + uy / ul * 30); g.stroke();
              }
              g.strokeStyle = '#c99a5a'; g.lineWidth = 3; g.beginPath(); g.moveTo(cb.x - Math.cos(s.angle) * (10 + s.power * 30), cb.y - Math.sin(s.angle) * (10 + s.power * 30)); g.lineTo(cb.x - Math.cos(s.angle) * (90 + s.power * 30), cb.y - Math.sin(s.angle) * (90 + s.power * 30)); g.stroke(); g.lineWidth = 1;
              g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(W / 2 - 52, 404, 104, 10); g.fillStyle = col; g.fillRect(W / 2 - 50, 406, 100 * s.power, 6);
            }
          }
          // top bar: groups and what is left
          function row(p, y, name, color) {
            c.text(g, name + ' ' + groupWord(p), 8, y, 1, game.turn === p && !over ? '#ffe680' : color);
            var gr = game.groups[p]; if (!gr) return;
            var ids = gr === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15], x = 120;
            ids.forEach(function (id) { var b = balls.filter(function (q) { return q.id === id; })[0]; if (b.on) { drawBall(g, { id: id, x: x, y: y + 3 }); } else { g.fillStyle = '#3a2a20'; g.beginPath(); g.arc(x, y + 3, 3, 0, 7); g.fill(); } x += 15; });
            if (P.left(balls, gr) === 0) drawBall(g, { id: 8, x: x + 4, y: y + 3 });
          }
          row(0, 30, NAMES[0], two ? '#ffd23a' : '#fff'); row(1, 48, NAMES[1], two ? '#8ab0ff' : '#c9a0ff');
          if (game.turn === 1 && !two && !over && !ev) c.mon(g, 'rumble', 286, 40, 22, 2);
          if (human() && game.inHand && !ev && !over) c.ctext(g, 'TAP TO PLACE THE CUE BALL', W / 2, 66, 1, '#ffe680');
          else if (human() && !ev && !aim && !over && wait <= 0) c.ctext(g, two ? NAMES[game.turn] + ' - PULL BACK AND LET GO' : 'PULL BACK AND LET GO TO SHOOT', W / 2, 66, 1, two ? (game.turn ? '#8ab0ff' : '#ffd23a') : '#bbb');
        }
      };
    }
  });
})();
