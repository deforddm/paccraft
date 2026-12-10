// v5.76 Block Bowling (Skill): 10-frame bowling. Swipe up to roll; where the swipe starts sets the ball's spot,
// its direction aims, its speed sets power and a curved swipe adds hook. Scoring and the roll physics are pure
// (window.PCBowling) and checked by tests/bowling.test.js.
(function () {
  'use strict';
  var LANE_L = 100, LANE_R = 220, BALL_R = 8, PIN_R = 4.5, HEAD_Y = 132, FOUL_Y = 360;
  function rack() {   // ten pins, head pin nearest the bowler
    var out = [];
    for (var r = 0; r < 4; r++) for (var i = 0; i <= r; i++) out.push({ x: 160 + (i - r / 2) * 18, y: HEAD_Y - r * 16 });
    return out;
  }
  // ---- scoring: rolls = pins knocked per ball, in order ----
  function score(rolls) {
    var frames = [], i = 0, total = 0;
    for (var f = 0; f < 10 && i < rolls.length; f++) {
      var a = rolls[i], b = rolls[i + 1], c = rolls[i + 2], fr = { rolls: [], total: null };
      if (f < 9) {
        if (a === 10) { fr.rolls = [10]; if (b != null && c != null) fr.total = total += 10 + b + c; i += 1; }
        else { fr.rolls = b == null ? [a] : [a, b]; if (b != null && (a + b < 10 || c != null)) fr.total = total += a + b + (a + b === 10 ? c : 0); i += 2; }
      } else {
        fr.rolls = rolls.slice(i, i + 3);
        var need = a === 10 || (b != null && a + b === 10) ? 3 : 2;
        if (fr.rolls.length >= need) fr.total = total += fr.rolls.slice(0, need).reduce(function (s, x) { return s + x; }, 0);
        i += 3;
      }
      frames.push(fr);
    }
    return { frames: frames, total: total };
  }
  // where the game stands: frame (0-9), ball in frame, whether the rack resets before the next ball, done
  function progress(rolls) {
    var i = 0;
    for (var f = 0; f < 9; f++) {
      if (i >= rolls.length) return { frame: f, ball: 0, fresh: true, done: false };
      if (rolls[i] === 10) { i += 1; continue; }
      if (i + 1 >= rolls.length) return { frame: f, ball: 1, fresh: false, done: false };
      i += 2;
    }
    var t = rolls.slice(i), n = t.length;
    if (n === 0) return { frame: 9, ball: 0, fresh: true, done: false };
    if (n === 1) return { frame: 9, ball: 1, fresh: t[0] === 10, done: false };
    if (n === 2) { var bonus = t[0] === 10 || t[0] + t[1] === 10; return { frame: 9, ball: 2, fresh: t[0] === 10 ? t[1] === 10 : t[0] + t[1] === 10, done: !bonus }; }
    return { frame: 9, ball: 3, fresh: false, done: true };
  }
  function mark(rolls, f) {   // how a frame's balls are written on the card: X, /, - or a number
    var fr = score(rolls).frames[f]; if (!fr) return [];
    var out = [], r = fr.rolls;
    for (var k = 0; k < r.length; k++) {
      var prev = k > 0 ? r[k - 1] : null, fresh = k === 0 || (f === 9 && (prev === 10 || (k === 2 && r[0] + r[1] === 10 && r[0] !== 10)));
      if (f === 9 && k === 2 && r[0] === 10 && r[1] !== 10) fresh = false;
      out.push(r[k] === 10 && fresh ? 'X' : !fresh && prev + r[k] === 10 ? '/' : r[k] === 0 ? '-' : String(r[k]));
    }
    return out;
  }
  // ---- the roll: ball and pins as circles; a pin that moves is down ----
  function makeRoll(standing, launch) {
    var pins = rack().map(function (p, i) { return { i: i, x: p.x, y: p.y, x0: p.x, y0: p.y, vx: 0, vy: 0, up: standing.indexOf(i) >= 0 }; }).filter(function (p) { return p.up; });
    return { t: 0, ball: { x: launch.x, y: FOUL_Y, vx: launch.vx, vy: launch.vy, spin: launch.spin || 0, gutter: false }, pins: pins, over: false };
  }
  function collide(a, b, ra, rb, ma, mb) {
    var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = ra + rb;
    if (d >= min || d === 0) return false;
    var nx = dx / d, ny = dy / d, push = (min - d) / 2; a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    var rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rel > 0) return true;
    var j = -(1 + 0.75) * rel / (1 / ma + 1 / mb);
    a.vx -= j * nx / ma; a.vy -= j * ny / ma; b.vx += j * nx / mb; b.vy += j * ny / mb;
    return true;
  }
  function stepRoll(R, dt) {
    var b = R.ball; R.t += dt;
    if (!b.gutter) { b.vx += b.spin * 140 * dt; if (b.x - BALL_R < LANE_L - 6 || b.x + BALL_R > LANE_R + 6) { b.gutter = true; b.vx = 0; b.x = b.x < 160 ? LANE_L - 8 : LANE_R + 8; } }
    b.x += b.vx * dt; b.y += b.vy * dt;
    var hits = 0;
    R.pins.forEach(function (p) {
      if (!b.gutter && b.y > -20 && collide(b, p, BALL_R, PIN_R, 6, 1)) hits++;
      p.x += p.vx * dt; p.y += p.vy * dt; var damp = Math.exp(-2.2 * dt); p.vx *= damp; p.vy *= damp;
    });
    for (var i = 0; i < R.pins.length; i++) for (var j = i + 1; j < R.pins.length; j++) if (collide(R.pins[i], R.pins[j], PIN_R, PIN_R, 1, 1)) hits++;
    var still = R.pins.every(function (p) { return Math.hypot(p.vx, p.vy) < 8; });
    if ((b.y < -30 && still) || R.t > 6) R.over = true;
    return hits;
  }
  function knocked(R) { return R.pins.filter(function (p) { return Math.hypot(p.x - p.x0, p.y - p.y0) > 3.5; }).map(function (p) { return p.i; }); }
  function simRoll(standing, launch) { var R = makeRoll(standing, launch); while (!R.over) stepRoll(R, 1 / 120); return knocked(R); }
  // a swipe (list of [x, y, t] points) -> launch, or null if it is not a roll
  function launchFrom(pts) {
    if (!pts || pts.length < 2) return null;
    var a = pts[0], z = pts[pts.length - 1], dx = z[0] - a[0], dy = z[1] - a[1], len = Math.hypot(dx, dy), dt = Math.max(0.05, z[2] - a[2]);
    if (dy > -30 || len < 40) return null;
    var speed = Math.max(220, Math.min(560, len / dt * 0.55)), dev = 0;
    pts.forEach(function (p) { var d = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len; if (Math.abs(d) > Math.abs(dev)) dev = d; });
    var spin = Math.max(-1, Math.min(1, dev / 40));   // a swipe that bows out to one side hooks back the other way
    return { x: Math.max(LANE_L + BALL_R, Math.min(LANE_R - BALL_R, a[0])), vx: speed * dx / len, vy: speed * dy / len, spin: spin };
  }
  var api = { rack: rack, score: score, progress: progress, mark: mark, makeRoll: makeRoll, stepRoll: stepRoll, knocked: knocked, simRoll: simRoll, launchFrom: launchFrom, LANE_L: LANE_L, LANE_R: LANE_R, FOUL_Y: FOUL_Y };
  if (typeof window !== 'undefined') window.PCBowling = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  PCMini.reg({
    id: 'bowling', name: 'Block Bowling', cat: 'skill', medals: [100, 160, 220], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Ten frames of bowling! Swipe up from where you want the ball to start. A faster swipe rolls harder, and a curved swipe makes the ball hook. Strikes and spares score bonus points.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      g.fillStyle = '#2a1e14'; g.fillRect(0, 0, w, h); g.fillStyle = '#c99a5a'; g.fillRect(18, 0, 28, h); g.fillStyle = '#a77a42'; for (var x = 20; x < 46; x += 6) g.fillRect(x, 0, 1, h);
      [[32, 6], [28, 11], [36, 11], [24, 16], [32, 16], [40, 16]].forEach(function (p) { g.fillStyle = '#fff'; g.fillRect(p[0] - 2, p[1] - 2, 4, 4); g.fillStyle = '#d8322b'; g.fillRect(p[0] - 2, p[1], 4, 1); });
      g.fillStyle = '#3f5fd0'; g.fillRect(28, 36, 8, 8); g.fillStyle = '#9fb8ff'; g.fillRect(29, 37, 3, 3);
    },
    make: function (c) {
      var W = c.W, H = c.H, B = window.PCBowling, rolls = [], standing = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], R = null, swipe = null, wait = 0, credited = 0, strikes = 0, spares = 0, lastKnock = 0, resetNext = false;
      function cardTotal() { return B.score(rolls).total; }
      function credit() { var t = cardTotal(); if (t > credited) { c.add(t - credited); credited = t; } }
      function endRoll() {
        var down = B.knocked(R), n = down.length, before = B.progress(rolls), wasFresh = standing.length === 10;
        rolls.push(n); lastKnock = n;
        standing = standing.filter(function (i) { return down.indexOf(i) < 0; });
        var strike = wasFresh && n === 10, spare = !wasFresh && standing.length === 0;
        if (strike) { strikes++; c.say('STRIKE!', null, 1.4); c.fx('boom'); c.buzz([30, 40, 60]); if (strikes % 2 === 1) c.ore(c.oreRoll(), W / 2, 200); }
        else if (spare) { spares++; c.say('SPARE!', null, 1.2); c.fx('extralife'); }
        else if (n === 0) c.say(R.ball.gutter ? 'GUTTER BALL' : 'MISS', null, 1);
        else c.say(n + (n === 1 ? ' PIN' : ' PINS'), null, 0.9);
        credit();
        var p = B.progress(rolls);
        if (p.done) { wait = 1.6; R = null; return; }
        resetNext = p.fresh; wait = 1.3;
      }
      function nextBall() {
        R = null; if (resetNext) standing = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; resetNext = false;
        if (B.progress(rolls).done) {
          var t = cardTotal();
          if (t === 300) c.ore('diamond', W / 2, 200);
          c.end(t >= 100, t === 300 ? 'PERFECT GAME!' : 'FINAL SCORE ' + t);
        }
      }
      function drawPin(g, x, y) { g.fillStyle = '#1a1420'; g.fillRect(x - 5, y - 5, 10, 10); g.fillStyle = '#f4f0e6'; g.fillRect(x - 4, y - 4, 8, 8); g.fillStyle = '#d8322b'; g.fillRect(x - 4, y - 1, 8, 2); g.fillStyle = '#fff'; g.fillRect(x - 3, y - 3, 2, 2); }
      return {
        tap: function (x, y) { if (R || wait > 0 || B.progress(rolls).done) return; if (y > 230) swipe = [[x, y, c.time]]; },
        drag: function (x, y) { if (swipe) swipe.push([x, y, c.time]); },
        up: function () {
          if (!swipe) return; var L = B.launchFrom(swipe); swipe = null;
          if (!L) { c.say('SWIPE UP TO ROLL', null, 0.9); return; }
          R = B.makeRoll(standing, L); c.fx('go');
        },
        lines: function () { return [['Strikes', String(strikes)], ['Spares', String(spares)]]; },
        label: function () { var p = B.progress(rolls); return p.done ? 'FINAL' : 'FRAME ' + (p.frame + 1) + ' BALL ' + (p.ball + 1); },
        update: function (dt) {
          if (wait > 0) { wait -= dt; if (wait <= 0) nextBall(); return; }
          if (R) { for (var k = 0; k < 4; k++) { var h = B.stepRoll(R, dt / 4); if (h && !R.hitSound) { R.hitSound = true; c.fx('bonk'); } if (R.over) break; } if (R.over) endRoll(); }
        },
        draw: function (g) {
          g.fillStyle = '#2a1e14'; g.fillRect(0, 0, W, H);
          g.fillStyle = '#1b1410'; g.fillRect(B.LANE_L - 16, 62, 16, 318); g.fillRect(B.LANE_R, 62, 16, 318);
          g.fillStyle = '#c99a5a'; g.fillRect(B.LANE_L, 62, B.LANE_R - B.LANE_L, 318);
          g.fillStyle = '#b5874c'; for (var x = B.LANE_L + 6; x < B.LANE_R; x += 10) g.fillRect(x, 62, 1, 318);
          g.fillStyle = '#6a3a1a'; for (var a = 0; a < 7; a++) g.fillRect(118 + a * 14, 250, 4, 8);   // aiming arrows
          g.fillStyle = '#d8322b'; g.fillRect(B.LANE_L, B.FOUL_Y + 8, B.LANE_R - B.LANE_L, 2);
          var pins = R ? R.pins : B.rack().map(function (p, i) { return { x: p.x, y: p.y, i: i }; }).filter(function (p) { return standing.indexOf(p.i) >= 0; });
          pins.forEach(function (p) { drawPin(g, Math.round(p.x), Math.round(p.y)); });
          var bx = R ? R.ball.x : swipe ? Math.max(B.LANE_L + 8, Math.min(B.LANE_R - 8, swipe[0][0])) : 160, by = R ? R.ball.y : B.FOUL_Y;
          if (!B.progress(rolls).done && (R || wait <= 0)) {
            g.fillStyle = '#1a1420'; g.beginPath(); g.arc(bx, by, 9, 0, Math.PI * 2); g.fill(); g.fillStyle = '#3f5fd0'; g.beginPath(); g.arc(bx, by, 8, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#9fb8ff'; g.fillRect(Math.round(bx) - 4, Math.round(by) - 4, 3, 3);
          }
          if (swipe && swipe.length > 1) { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.beginPath(); swipe.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); }
          // scorecard: ten boxes across the top
          var sc = B.score(rolls);
          for (var f = 0; f < 10; f++) {
            var x0 = 4 + f * 31.2, w = f === 9 ? 31 : 30, mk = B.mark(rolls, f), fr = sc.frames[f], cur = B.progress(rolls).frame === f && !B.progress(rolls).done;
            g.fillStyle = cur ? '#f7c936' : '#1a1420'; g.fillRect(x0, 24, w, 32); g.fillStyle = '#f4f0e6'; g.fillRect(x0 + 1, 25, w - 2, 30);
            g.fillStyle = '#1a1420'; g.fillRect(x0 + 1, 35, w - 2, 1);
            mk.forEach(function (m, k) { c.text(g, m, x0 + 3 + k * 9, 27, 1, m === 'X' || m === '/' ? '#d8322b' : '#1a1420'); });
            if (fr && fr.total != null) c.ctext(g, String(fr.total), x0 + w / 2, 41, 1, '#1a1420');
          }
          if (!R && wait <= 0 && !B.progress(rolls).done && !swipe) { c.ctext(g, 'SWIPE UP TO ROLL', W / 2, 392, 1, '#ffe680'); c.ctext(g, 'CURVE YOUR SWIPE TO HOOK', W / 2, 404, 1, '#bbb'); }
          c.text(g, 'TOTAL', 232, 66, 1, '#bbb'); c.text(g, String(sc.total), 232, 78, 2, '#ffe680');
        }
      };
    }
  });
})();
