// v5.86 Air Hockey (Action, 2 players or vs Rumble): drag your mallet on your half and smack the puck into the
// other goal. First to 7. The physics and Rumble are pure (window.PCHockey) and checked by tests/hockey.test.js.
(function () {
  'use strict';
  var W = 320, H = 420, X0 = 12, X1 = 308, Y0 = 34, Y1 = 410, MID = (Y0 + Y1) / 2, PR = 9, MR = 17, GOAL = [114, 206];
  var STEP = 1 / 240, PUCK_MAX = 720, MALLET_V = 1100, WIN = 7;
  function makeState() {
    return { mr: [MR, MR], mv: [MALLET_V, MALLET_V], pow: { item: null, next: 20, active: [] }, puck: { x: W / 2, y: MID + 60, vx: 0, vy: 0 }, m: [{ x: W / 2, y: Y1 - 50, tx: W / 2, ty: Y1 - 50, vx: 0, vy: 0 }, { x: W / 2, y: Y0 + 50, tx: W / 2, ty: Y0 + 50, vx: 0, vy: 0 }], goal: null, t: 0, hits: 0 };
  }
  function clampMallet(i, x, y, r) {   // each mallet stays on its own half and inside the rink (r: its radius)
    r = r || MR;
    x = Math.max(X0 + r, Math.min(X1 - r, x));
    y = i === 0 ? Math.max(MID + r, Math.min(Y1 - r, y)) : Math.max(Y0 + r, Math.min(MID - r, y));
    return [x, y];
  }
  function serve(S, toward) {   // the puck waits, still, in the half of the player who was scored on
    S.puck.x = W / 2; S.puck.y = toward === 0 ? MID + 60 : MID - 60; S.puck.vx = S.puck.vy = 0; S.goal = null;
  }
  function sub(S, dt) {
    var p = S.puck;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < X0 + PR) { p.x = X0 + PR; p.vx = Math.abs(p.vx) * 0.9; } else if (p.x > X1 - PR) { p.x = X1 - PR; p.vx = -Math.abs(p.vx) * 0.9; }
    var inMouth = p.x > GOAL[0] + 2 && p.x < GOAL[1] - 2;
    if (p.y < Y0 + PR) { if (inMouth) { if (p.y < Y0 - PR) { S.goal = 0; return; } } else { p.y = Y0 + PR; p.vy = Math.abs(p.vy) * 0.9; } }
    if (p.y > Y1 - PR) { if (inMouth) { if (p.y > Y1 + PR) { S.goal = 1; return; } } else { p.y = Y1 - PR; p.vy = -Math.abs(p.vy) * 0.9; } }
    for (var i = 0; i < 2; i++) {
      var m = S.m[i], dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
      var rr = PR + (S.mr ? S.mr[i] : MR);
      if (d < rr && d > 1e-6) {
        var nx = dx / d, ny = dy / d; p.x = m.x + nx * rr; p.y = m.y + ny * rr;
        var rv = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny;   // the mallet is heavy: the puck bounces off it and picks up its speed
        if (rv < 0) { p.vx -= 1.9 * rv * nx; p.vy -= 1.9 * rv * ny; S.hits++; S.lastHit = i; }
      }
    }
    p.x = Math.max(X0 + PR, Math.min(X1 - PR, p.x));   // a mallet can't shove the puck through a side wall
    var sp = Math.hypot(p.vx, p.vy); if (sp > PUCK_MAX) { p.vx *= PUCK_MAX / sp; p.vy *= PUCK_MAX / sp; }
  }
  function step(S, dt) {   // mallets chase their targets (top speed MALLET_V), then the puck moves in small steps
    S.t += dt;
    for (var i = 0; i < 2; i++) {
      var m = S.m[i], c = clampMallet(i, m.tx, m.ty, S.mr ? S.mr[i] : MR), dx = c[0] - m.x, dy = c[1] - m.y, d = Math.hypot(dx, dy), mv = Math.min(d, (S.mv ? S.mv[i] : MALLET_V) * dt);
      var nx = d > 1e-6 ? m.x + dx / d * mv : m.x, ny = d > 1e-6 ? m.y + dy / d * mv : m.y;
      m.vx = (nx - m.x) / dt; m.vy = (ny - m.y) / dt; m.x = nx; m.y = ny;
    }
    var p = S.puck, sp = Math.hypot(p.vx, p.vy), ns = Math.max(0, sp - 45 * dt); if (sp > 0) { p.vx *= ns / sp; p.vy *= ns / sp; }
    var n = Math.max(1, Math.ceil(Math.max(sp, Math.hypot(S.m[0].vx, S.m[0].vy), Math.hypot(S.m[1].vx, S.m[1].vy)) * dt / 2));
    for (var k = 0; k < n && S.goal === null; k++) sub(S, dt / n);
  }
  // where the puck crosses height y if it keeps going (bouncing off the side walls), or null if it is not heading there
  function predictX(p, y) {
    if (Math.abs(p.vy) < 1 || (y - p.y) / p.vy < 0) return null;
    var x = p.x + p.vx * (y - p.y) / p.vy, lo = X0 + PR, w = X1 - PR - lo;
    var u = ((x - lo) % (2 * w) + 2 * w) % (2 * w); return lo + (u > w ? 2 * w - u : u);
  }
  // Rumble (the top mallet): strike the puck toward the gold goal when it is in his half, otherwise guard his goal
  function ai(S, hard, rnd) {
    var p = S.puck, m = S.m[1], r = rnd ? rnd() : 0.5, side = S.m[0].x < W / 2 ? 1 : -1, gx = W / 2 + side * (hard ? 34 : 20) + (r - 0.5) * (hard ? 24 : 70), gy = Y1 + 30;   // aim at the open side of the goal
    if (p.y < MID + 4 && (p.vy < 120 || p.y < m.y + 8)) {
      if (p.y < Y0 + MR + PR + 2 && Math.hypot(p.vx, p.vy) < 60) { m.tx = p.x + (p.x < W / 2 ? -1 : 1) * (PR + MR - 10); m.ty = p.y + 4; return; }   // stuck on the end wall: knock it out sideways
      if (p.y < m.y - 4) { m.tx = p.x + (p.x < W / 2 ? 30 : -30); m.ty = Math.max(Y0 + MR, p.y - 40); return; }   // get above (behind) it first
      var ax = p.x - gx, ay = p.y - gy, al = Math.hypot(ax, ay) || 1;
      m.tx = p.x + ax / al * (PR + MR - (hard ? 14 : 8)); m.ty = p.y + ay / al * (PR + MR - (hard ? 14 : 8));   // aim through the puck at the goal
      return;
    }
    var px = predictX(p, Y0 + 48);
    m.tx = px === null ? W / 2 + (p.x - W / 2) * 0.4 : Math.max(GOAL[0] - 10, Math.min(GOAL[1] + 10, px)); m.ty = Y0 + 44;
  }
  // v5.89 FRENZY: every 20 s a power-up block sits on the centre line; the player who last hit the puck into it gets
  // it for 8 s. GIANT = a bigger mallet, FREEZE = the other mallet moves at half speed.
  var POWERS = ['GIANT', 'FREEZE'], POW_EVERY = 20, POW_TIME = 8, POW_R = 11;
  function applyPowers(S) {
    S.mr = [MR, MR]; S.mv = [MALLET_V, MALLET_V];
    S.pow.active.forEach(function (a) { if (a.kind === 'GIANT') S.mr[a.owner] = 24; else if (a.kind === 'FREEZE') S.mv[1 - a.owner] = MALLET_V / 2; });
  }
  function frenzyStep(S, rnd) {   // call once per physics step while FRENZY is on
    var P = S.pow, p = S.puck;
    if (!P.item && S.t >= P.next) P.item = { kind: POWERS[Math.floor(rnd() * POWERS.length) % POWERS.length], x: 60 + rnd() * 200, y: MID };
    if (P.item && Math.hypot(p.x - P.item.x, p.y - P.item.y) < PR + POW_R) {
      var owner = S.lastHit != null ? S.lastHit : (p.vy < 0 ? 0 : 1);
      P.active = P.active.filter(function (a) { return a.kind !== P.item.kind; });   // the same power again restarts its clock
      P.active.push({ kind: P.item.kind, owner: owner, until: S.t + POW_TIME }); P.got = { kind: P.item.kind, owner: owner };
      P.item = null; P.next = S.t + POW_EVERY;
    }
    var n = P.active.length; P.active = P.active.filter(function (a) { return S.t < a.until; });
    applyPowers(S);
    return n !== P.active.length;
  }
  // v5.87 1-player records in save.stats.hockey: games, wins, wins vs HARD, best winning margin, best run of goals vs HARD
  function record(stats, r) {
    var h = stats.hockey = stats.hockey || { games: 0, wins: 0, hardWins: 0, bestMargin: 0, bestRunHard: 0 };
    if (r.done) { h.games++; if (r.my > r.their) { h.wins++; if (r.hard) h.hardWins++; h.bestMargin = Math.max(h.bestMargin, r.my - r.their); } }
    if (r.hard) h.bestRunHard = Math.max(h.bestRunHard || 0, r.run || 0);
    return h;
  }
  var api = { frenzyStep: frenzyStep, POW_EVERY: POW_EVERY, POW_TIME: POW_TIME, record: record, W: W, H: H, X0: X0, X1: X1, Y0: Y0, Y1: Y1, MID: MID, PR: PR, MR: MR, GOAL: GOAL, STEP: STEP, WIN: WIN, makeState: makeState, clampMallet: clampMallet, serve: serve, step: step, predictX: predictX, ai: ai };
  if (typeof window !== 'undefined') window.PCHockey = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  PCMini.reg({
    id: 'hockey', name: 'Air Hockey', cat: 'action', twoP: true, medals: [300, 700, 1100], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Smack the puck into the other goal! Drag your mallet around your half - swing it fast to shoot hard. Play Rumble or a friend on one phone. First to 7 wins. Turn on FRENZY for power-ups: hit the puck into a block to get a GIANT mallet or FREEZE the other mallet.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h) {
      g.fillStyle = '#cfe8f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#8fc0d8'; g.fillRect(0, h / 2 - 1, w, 2);
      g.fillStyle = '#d8322b'; g.fillRect(22, 0, 20, 3); g.fillStyle = '#3f5fd0'; g.fillRect(22, h - 3, 20, 3);
      g.fillStyle = '#f7c936'; g.beginPath(); g.arc(32, 46, 7, 0, 7); g.fill(); g.fillStyle = '#7a4ad0'; g.beginPath(); g.arc(32, 14, 7, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(40, 30, 4, 0, 7); g.fill();
    },
    make: function (c) {
      var K = window.PCHockey, S = K.makeState(), score = [0, 0], mode = PCDuelMode.start('hockey'), wait = 1.2, fingers = {}, acc = 0, over = false, run = 0, bestRun = 0;
      var SV = window.PacCraft && PacCraft.save ? PacCraft.save() : { stats: {} }; SV.stats = SV.stats || {};
      function names() { return mode === 1 ? ['YOU', 'RUMBLE'] : ['GOLD', 'BLUE']; }
      function goal(who) {
        score[who]++; c.fx('crystal'); c.buzz([25, 30, 25]);
        if (who === 0 && mode === 1) c.add(100);
        run = who === 0 ? run + 1 : 0; bestRun = Math.max(bestRun, run);
        var hardNow = mode === 1 && PCDuelMode.isHard('hockey');
        if (hardNow && who === 0 && run === 3) { K.record(SV.stats, { hard: true, run: 3 }); if (window.PacCraft && PacCraft.persist) PacCraft.persist(); c.say('HAT TRICK!', '3 IN A ROW', 1.4); c.fx('extralife'); }   // saved right away
        c.say(names()[who] + (who === 0 && mode === 1 ? ' SCORE!' : ' SCORES!'), score[0] + ' - ' + score[1], 1.1);
        if (score[0] >= K.WIN || score[1] >= K.WIN) {
          over = true; var w = score[0] > score[1] ? 0 : 1, hrec = null;
          if (mode === 1) { hrec = K.record(SV.stats, { done: true, hard: PCDuelMode.isHard('hockey'), my: score[0], their: score[1], run: bestRun }); if (window.PacCraft && PacCraft.persist) PacCraft.persist(); }
          if (mode === 1 && w === 0) { c.add(PCDuelMode.isHard('hockey') ? 500 : 300); c.ore(c.oreRoll(), c.W / 2, 200); }
          c.fx('extralife'); c.end(mode === 1 ? w === 0 : true, names()[w] + (w === 0 && mode === 1 ? ' WIN ' : ' WINS ') + Math.max(score[0], score[1]) + ' - ' + Math.min(score[0], score[1]) + '!', hrec ? [['Rumble', PCDuelMode.isHard('hockey') ? 'Hard' : 'Easy'], ['Record', hrec.wins + (hrec.wins === 1 ? ' win' : ' wins') + ' in ' + hrec.games + (hrec.games === 1 ? ' game' : ' games')], ['Most goals in a row', String(bestRun)]] : null, { winner: w });
          return;
        }
        K.serve(S, who === 0 ? 1 : 0); wait = 1;
      }
      return {
        multi: function (id, phase, x, y) {
          if (!mode) {
            if (phase !== 'down') return;
            if (y > c.H / 2 + 92 && y < c.H / 2 + 130 && x > 24 && x < c.W - 24) { PCDuelMode.hard.hockeyFrenzy = !PCDuelMode.hard.hockeyFrenzy; c.fx('click'); return; }   // v5.89
            mode = PCDuelMode.pick(c, x, y, 'hockey'); return;
          }
          if (phase === 'up') { delete fingers[id]; return; }
          if (phase === 'down') fingers[id] = mode === 1 || y > K.MID ? 0 : 1;
          var m = S.m[fingers[id]]; if (m) { m.tx = x; m.ty = y; }
        },
        lines: function () { return [[names()[0], score[0]], [names()[1], score[1]], ['Hits', S.hits]]; },
        label: function () { return mode ? score[0] + ' - ' + score[1] : 'WHO IS PLAYING?'; },
        update: function (dt) {
          if (!mode) { if (c.a) mode = PCDuelMode.easy1P('hockey'); return; }
          if (over) return;
          if (c.dir === 1) S.m[0].tx -= 300 * dt; if (c.dir === 3) S.m[0].tx += 300 * dt; if (c.dir === 0) S.m[0].ty -= 300 * dt; if (c.dir === 2) S.m[0].ty += 300 * dt;
          var hard = PCDuelMode.isHard('hockey');
          if (mode === 1) K.ai(S, hard, Math.random);
          if (mode === 1 && !hard) { S.m[1].tx = S.m[1].x + (S.m[1].tx - S.m[1].x) * 0.55; S.m[1].ty = S.m[1].y + (S.m[1].ty - S.m[1].y) * 0.55; }   // a sleepier Rumble only goes part of the way each frame
          if (wait > 0) { wait -= dt; return; }
          acc += Math.min(dt, 0.1); var h0 = S.hits;
          var fz = !!PCDuelMode.hard.hockeyFrenzy;
          while (acc >= K.STEP && S.goal === null) { K.step(S, K.STEP); if (fz) K.frenzyStep(S, Math.random); acc -= K.STEP; }
          if (fz && S.pow.got) { var gg = S.pow.got; S.pow.got = null; c.say(names()[gg.owner] + ' GOT ' + gg.kind + '!', gg.kind === 'GIANT' ? 'BIG MALLET FOR 8 SECONDS' : 'THE OTHER MALLET IS SLOW', 1.4); c.fx('extralife'); }
          if (S.hits > h0) c.fx(S.lastHit === 0 ? 'bonk' : 'hop');
          if (S.goal !== null) { acc = 0; goal(S.goal); }
        },
        draw: function (g) {
          var W = c.W, H = c.H;
          g.fillStyle = '#1a2a34'; g.fillRect(0, 0, W, H);
          g.fillStyle = '#dff1fa'; g.fillRect(K.X0, K.Y0, K.X1 - K.X0, K.Y1 - K.Y0);
          g.fillStyle = 'rgba(63,143,224,0.10)'; g.fillRect(K.X0, K.Y0, K.X1 - K.X0, K.MID - K.Y0); g.fillStyle = 'rgba(247,201,54,0.10)'; g.fillRect(K.X0, K.MID, K.X1 - K.X0, K.Y1 - K.MID);
          g.fillStyle = '#d8322b'; g.fillRect(K.X0, K.MID - 1, K.X1 - K.X0, 3);
          g.strokeStyle = '#d8322b'; g.lineWidth = 2; g.beginPath(); g.arc(W / 2, K.MID, 34, 0, 7); g.stroke();
          g.strokeStyle = '#8fc0d8'; g.beginPath(); g.arc(W / 2, K.Y0, 50, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(W / 2, K.Y1, 50, Math.PI, 2 * Math.PI); g.stroke(); g.lineWidth = 1;
          g.fillStyle = '#7a4ad0'; g.fillRect(K.GOAL[0], K.Y0 - 6, K.GOAL[1] - K.GOAL[0], 6); g.fillStyle = '#f7c936'; g.fillRect(K.GOAL[0], K.Y1, K.GOAL[1] - K.GOAL[0], 6);
          // score: blue's reads upside down for the player at the far end
          g.save(); g.translate(K.X1 - 26, K.MID - 12); g.rotate(Math.PI); c.ctext(g, String(score[1]), 0, -14, 3, 'rgba(122,74,208,0.6)'); g.restore();   // off to the side, clear of the face-off circle
          c.ctext(g, String(score[0]), K.X1 - 26, K.MID + 12, 3, 'rgba(200,150,20,0.7)');
          if (S.pow.item) {   // the FRENZY power-up block
            var it = S.pow.item, bob = Math.sin(S.t * 6) * 2; g.fillStyle = '#1a1420'; g.fillRect(it.x - 11, it.y - 11 + bob, 22, 22);
            g.fillStyle = it.kind === 'GIANT' ? '#7dff8a' : '#7ec8ff'; g.fillRect(it.x - 9, it.y - 9 + bob, 18, 18);
            c.ctext(g, it.kind === 'GIANT' ? 'G' : 'F', it.x, it.y - 5 + bob, 1, '#1a1420');
          }
          var p = S.puck; g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(p.x + 2, p.y + 3, K.PR, 0, 7); g.fill();
          g.fillStyle = '#111'; g.beginPath(); g.arc(p.x, p.y, K.PR, 0, 7); g.fill(); g.fillStyle = '#444'; g.beginPath(); g.arc(p.x - 2, p.y - 2, 4, 0, 7); g.fill();
          [['#f7c936', '#a8841e'], [mode === 1 ? '#7a4ad0' : '#3f8fe0', mode === 1 ? '#4a2a80' : '#1b3a5c']].forEach(function (col, i) {
            var m = S.m[i], mr = S.mr[i]; g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(m.x + 2, m.y + 3, mr, 0, 7); g.fill();
            g.fillStyle = col[1]; g.beginPath(); g.arc(m.x, m.y, mr, 0, 7); g.fill(); g.fillStyle = col[0]; g.beginPath(); g.arc(m.x, m.y, mr - 4, 0, 7); g.fill();
            if (S.mv[i] < 1000) { g.strokeStyle = '#7ec8ff'; g.lineWidth = 3; g.beginPath(); g.arc(m.x, m.y, mr + 2, 0, 7); g.stroke(); g.lineWidth = 1; }   // frozen
            g.fillStyle = col[1]; g.beginPath(); g.arc(m.x, m.y, 6, 0, 7); g.fill();
          });
          if (mode === 1) c.mon(g, 'rumble', S.m[1].x - 8, S.m[1].y - 8, 16, 2);
          if (!mode) {
            PCDuelMode.draw(c, g);
            var on = !!PCDuelMode.hard.hockeyFrenzy, ry = c.H / 2 + 94;
            g.fillStyle = '#1a1420'; g.fillRect(24, ry, c.W - 48, 34); g.fillStyle = on ? '#ff9a3a' : '#5a5060'; g.fillRect(27, ry + 3, c.W - 54, 28);
            c.ctext(g, 'FRENZY POWER-UPS: ' + (on ? 'ON' : 'OFF'), c.W / 2, ry + 7, 1, '#fff'); c.ctext(g, 'TAP TO SWITCH', c.W / 2, ry + 19, 1, on ? '#1a1420' : '#bbb');
            return;
          }
          if (PCDuelMode.hard.hockeyFrenzy && S.pow.active.length) S.pow.active.forEach(function (a, k) { c.text(g, names()[a.owner] + ' ' + a.kind + ' ' + Math.ceil(a.until - S.t), K.X0 + 4, K.MID + 8 + k * 10, 1, a.owner ? '#7a4ad0' : '#8a6a10'); });
          if (wait > 0 && score[0] + score[1] === 0) { if (mode === 2) c.ctext(g, 'BLUE: DRAG UP HERE', W / 2, 96, 1, '#3f5fd0'); c.ctext(g, mode === 1 ? 'DRAG YOUR MALLET - HIT THE PUCK' : 'GOLD: DRAG DOWN HERE', W / 2, H - 80, 1, '#8a6a10'); }
        }
      };
    }
  });
})();
