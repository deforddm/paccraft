/* Blockcade v5.93 — Block Darts: hold to aim (the aim drifts a little), flick up to throw. 301 or 501 against Rumble
   (EASY / HARD) or a friend. Land on exactly zero to win; going below zero is a BUST and the turn's darts don't count.
   Scoring, Rumble's aim and the records are pure (window.PCDarts) and checked by tests/darts.test.js. */
(function () {
  'use strict';
  var ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];   // clockwise from the top
  var BULL = 0.06, OUTER = 0.13, T0 = 0.50, T1 = 0.58, D0 = 0.90;   // ring edges as a fraction of the board radius (bigger than a real board, for kids)
  var RING_MID = { S: (OUTER + T0) / 2, T: (T0 + T1) / 2, D: (D0 + 1) / 2, O: (T1 + D0) / 2 };
  var CX = 160, CY = 186, R = 108;   // board centre and radius in the 320x420 cabinet
  var DRIFT = 16;                     // how far the aim sways, in pixels
  var SIGMA = { easy: 0.30, hard: 0.13, you: 5 };   // Rumble's scatter (fraction of R) and your hand's (pixels)

  // what a dart at (dx, dy) from the centre scores; r = board radius
  function score(dx, dy, r) {
    var d = Math.sqrt(dx * dx + dy * dy) / r;
    if (d > 1) return { n: 0, mult: 0, pts: 0, label: 'MISS' };
    if (d < BULL) return { n: 50, mult: 1, pts: 50, label: 'BULL' };
    if (d < OUTER) return { n: 25, mult: 1, pts: 25, label: '25' };
    var th = Math.atan2(dx, -dy); if (th < 0) th += Math.PI * 2;
    var n = ORDER[Math.floor((th + Math.PI / 20) / (Math.PI / 10)) % 20];
    var mult = d >= T0 && d < T1 ? 3 : d >= D0 ? 2 : 1;
    return { n: n, mult: mult, pts: n * mult, label: (mult === 3 ? 'T' : mult === 2 ? 'D' : '') + n };
  }
  // the middle of a target: ring 'S' (inner single), 'O' (outer single), 'T', 'D', 'BULL' or '25'
  function targetPoint(n, ring, r) {
    if (ring === 'BULL') return { x: 0, y: 0 };
    if (ring === '25') return { x: 0, y: -r * (BULL + OUTER) / 2 };
    var th = ORDER.indexOf(n) * Math.PI / 10, d = RING_MID[ring] * r;
    return { x: Math.sin(th) * d, y: -Math.cos(th) * d };
  }
  function aimValue(a) { return a.ring === 'BULL' ? 50 : a.ring === '25' ? 25 : a.n * (a.ring === 'T' ? 3 : a.ring === 'D' ? 2 : 1); }
  // Rumble's choice: big trebles while far away, then a dart that finishes (or sets up a finish)
  function rumbleAim(rem) {
    if (rem >= 62) return { n: 20, ring: 'T' };
    if (rem === 50) return { ring: 'BULL' };
    if (rem === 25) return { ring: '25' };
    if (rem <= 20) return { n: rem, ring: 'S' };
    if (rem <= 40 && rem % 2 === 0) return { n: rem / 2, ring: 'D' };
    if (rem <= 60 && rem % 3 === 0) return { n: rem / 3, ring: 'T' };
    if (rem <= 40) return { n: Math.min(19, rem - 2), ring: 'S' };    // odd: leave an even number for a double
    return { n: Math.min(20, rem - 40), ring: 'S' };                  // 41-61: leave 40 or so
  }
  function gauss(rnd) { var u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  // where Rumble's dart lands, relative to the centre
  function rumbleThrow(rem, hard, rnd, r) {
    var a = rumbleAim(rem), p = targetPoint(a.n, a.ring, r), s = (hard ? SIGMA.hard : SIGMA.easy) * r;
    return { x: p.x + gauss(rnd) * s, y: p.y + gauss(rnd) * s, aim: a };
  }
  // the sway of your aim at time t (pixels)
  function drift(t) { return { x: DRIFT * (Math.sin(t * 1.7) * 0.75 + Math.sin(t * 3.3 + 1) * 0.25), y: DRIFT * (Math.cos(t * 1.3) * 0.75 + Math.sin(t * 2.9) * 0.25) }; }
  // one dart for a player { rem, start }: 'win' on exactly zero, 'bust' below zero (back to the turn's start), else 'ok'
  function applyDart(P, pts) {
    var left = P.rem - pts;
    if (left < 0) { P.rem = P.start; return 'bust'; }
    P.rem = left; return left === 0 ? 'win' : 'ok';
  }
  function newPlayer(n) { return { rem: n, start: n, darts: 0, best: 0, turn: 0 }; }
  // 1-player records in save.stats.darts
  function record(stats, r) {
    var d = stats.darts || (stats.darts = { games: 0, wins: 0, hardWins: 0, bestTurn: 0, fewest: 0 });
    d.bestTurn = Math.max(d.bestTurn || 0, r.bestTurn || 0);
    if (r.done) {
      d.games++;
      if (r.win) { d.wins++; if (r.hard) d.hardWins++; if (r.start === 301 && r.darts && (!d.fewest || r.darts < d.fewest)) d.fewest = r.darts; }
    }
    return d;
  }
  var api = { ORDER: ORDER, score: score, targetPoint: targetPoint, aimValue: aimValue, rumbleAim: rumbleAim, rumbleThrow: rumbleThrow, drift: drift, applyDart: applyDart, newPlayer: newPlayer, record: record, gauss: gauss, CX: CX, CY: CY, R: R, DRIFT: DRIFT, RINGS: { BULL: BULL, OUTER: OUTER, T0: T0, T1: T1, D0: D0 } };
  if (typeof window !== 'undefined') window.PCDarts = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  var boardCache = null;
  function boardCanvas() {
    if (boardCache) return boardCache;
    var s = R * 2 + 4, cv = document.createElement('canvas'); cv.width = cv.height = s; var g = cv.getContext('2d'), c0 = s / 2;
    function wedge(i, r0, r1, col) { var a0 = -Math.PI / 2 + (i - 0.5) * Math.PI / 10, a1 = a0 + Math.PI / 10; g.fillStyle = col; g.beginPath(); g.arc(c0, c0, r1 * R, a0, a1); g.arc(c0, c0, r0 * R, a1, a0, true); g.closePath(); g.fill(); }
    g.fillStyle = '#111'; g.beginPath(); g.arc(c0, c0, R + 2, 0, 7); g.fill();
    for (var i = 0; i < 20; i++) {
      var even = i % 2 === 0;
      wedge(i, OUTER, T0, even ? '#2b2b2b' : '#ead9b0'); wedge(i, T1, D0, even ? '#2b2b2b' : '#ead9b0');
      wedge(i, T0, T1, even ? '#d8322b' : '#3a9a40'); wedge(i, D0, 1, even ? '#d8322b' : '#3a9a40');
    }
    g.fillStyle = '#3a9a40'; g.beginPath(); g.arc(c0, c0, OUTER * R, 0, 7); g.fill();
    g.fillStyle = '#d8322b'; g.beginPath(); g.arc(c0, c0, BULL * R, 0, 7); g.fill();
    g.strokeStyle = 'rgba(200,200,200,0.35)'; g.lineWidth = 1;
    for (var k = 0; k < 20; k++) { var a = -Math.PI / 2 + (k - 0.5) * Math.PI / 10; g.beginPath(); g.moveTo(c0 + Math.cos(a) * OUTER * R, c0 + Math.sin(a) * OUTER * R); g.lineTo(c0 + Math.cos(a) * R, c0 + Math.sin(a) * R); g.stroke(); }
    boardCache = cv; return cv;
  }

  PCMini.reg({
    id: 'darts', name: 'Block Darts', cat: 'skill', twoP: true, medals: [400, 800, 1300], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Hold your finger down to aim - the aim sways a little, so wait for the right moment - then flick up to throw! Count down from 301 or 501 and land on exactly zero to win. Go below zero and it is a BUST. Play Rumble or a friend.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h) {
      g.fillStyle = '#3b2a1c'; g.fillRect(0, 0, w, h);
      var cx = w / 2, cy = h / 2, rr = Math.min(w, h) / 2 - 4;
      [['#111', 1], ['#d8322b', 0.95], ['#ead9b0', 0.88], ['#3a9a40', 0.58], ['#2b2b2b', 0.5], ['#3a9a40', 0.16], ['#d8322b', 0.08]].forEach(function (r) { g.fillStyle = r[0]; g.beginPath(); g.arc(cx, cy, rr * r[1], 0, 7); g.fill(); });
      g.strokeStyle = '#f7c936'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + 3, cy - 3); g.lineTo(cx + 16, cy - 16); g.stroke(); g.lineWidth = 1;
    },
    make: function (c) {
      var K = window.PCDarts, mode = PCDuelMode.start('darts'), startN = PCDuelMode.hard.dartsStart || 301;
      var SV = window.PacCraft && PacCraft.save ? PacCraft.save() : { stats: {} }; SV.stats = SV.stats || {};
      var P = [], cur = 0, inTurn = 0, turnPts = 0, onBoard = [], flying = null, wait = 0, over = false, aim = null, hist = [], last = [], bestTurn = 0, msgT = 0, rumbleT = 0, hint = 0, endFn = null, endT = 0;
      function names() { return mode === 1 ? ['YOU', 'RUMBLE'] : ['GOLD', 'BLUE']; }
      function begin() { startN = PCDuelMode.hard.dartsStart || 301; P = [K.newPlayer(startN), K.newPlayer(startN)]; cur = 0; inTurn = 0; turnPts = 0; onBoard = []; last = []; wait = 0.6; rumbleT = 0.9; }
      if (mode) begin();
      function isRumble() { return mode === 1 && cur === 1; }
      function nextTurn() {
        var p = P[cur]; p.best = Math.max(p.best, turnPts);
        if (cur === 0 && mode === 1) bestTurn = Math.max(bestTurn, turnPts);
        cur = 1 - cur; P[cur].start = P[cur].rem; inTurn = 0; turnPts = 0; onBoard = []; last = []; wait = 0.5; rumbleT = 0.9;
      }
      function land(x, y) {   // board-relative landing point
        var p = P[cur], s = K.score(x, y, K.R), res = K.applyDart(p, s.pts);
        p.darts++; inTurn++; onBoard.push({ x: x, y: y, who: cur }); last.push(res === 'bust' ? 'BUST' : s.label);
        if (res === 'bust') { c.fx('shieldhit'); c.buzz([40, 30, 40]); c.say('BUST!', names()[cur] + ' BACK TO ' + p.rem, 1.3); turnPts = 0; wait = 1.3; inTurn = 3; return; }
        turnPts += s.pts;
        if (s.pts) { c.fx(s.mult === 3 || s.n === 50 ? 'extralife' : 'bonk'); if (mode === 1 && cur === 0) c.add(s.pts, K.CX + x, K.CY + y - 10, '#f7c936'); }
        else c.fx('hop');
        if (s.mult === 3 || s.n === 50) c.say(s.n === 50 ? 'BULLSEYE!' : 'TREBLE ' + s.n + '!', '+' + s.pts, 0.9);
        if (res === 'win') {
          over = true; var w = cur; P[cur].best = Math.max(P[cur].best, turnPts); if (cur === 0 && mode === 1) bestTurn = Math.max(bestTurn, turnPts);
          var hard = PCDuelMode.isHard('darts'), rec = null;
          if (mode === 1) { rec = K.record(SV.stats, { done: true, win: w === 0, hard: hard, start: startN, darts: P[0].darts, bestTurn: bestTurn }); if (window.PacCraft && PacCraft.persist) PacCraft.persist(); }
          if (mode === 1 && w === 0) { c.add(hard ? 900 : 500); c.ore(c.oreRoll(), c.W / 2, 200); }
          c.fx('extralife'); c.buzz([30, 40, 30, 40, 60]);
          var lines = [['Game', startN], [names()[0] + ' darts', P[0].darts], ['Best turn', P[0].best + ' - ' + P[1].best]];
          if (rec) lines = lines.concat([['Rumble', hard ? 'Hard' : 'Easy'], ['Record', rec.wins + (rec.wins === 1 ? ' win' : ' wins') + ' in ' + rec.games + (rec.games === 1 ? ' game' : ' games')], ['Best turn ever', rec.bestTurn]]);
          endFn = function () { c.end(mode === 1 ? w === 0 : true, mode === 1 ? (w === 0 ? 'YOU WIN! CHECKED OUT!' : 'RUMBLE WINS!') : names()[w] + ' WINS!', lines, { winner: w }); }; endT = 0.7;
          return;
        }
        if (inTurn >= 3) { if (turnPts >= 100) c.say(turnPts === 180 ? 'ONE HUNDRED AND EIGHTY!' : 'A TON! ' + turnPts, names()[cur], 1.3); wait = 1.1; }
      }
      function throwAt(px, py) {   // screen point where the dart should go (before hand wobble)
        var e = SIGMA.you;   // a tiny shake of the hand
        flying = { x0: c.W / 2, y0: c.H + 10, x: px - K.CX + K.gauss(Math.random) * e, y: py - K.CY + K.gauss(Math.random) * e, t: 0 }; c.fx('click');
      }
      function canThrow() { return mode && !over && !flying && wait <= 0 && inTurn < 3 && !isRumble(); }
      function aimPoint(t) { var d = K.drift(t); return { x: aim.x + d.x, y: aim.y + d.y }; }
      return {
        tap: function (x, y) {
          if (!mode) {
            var ry = c.H / 2 + 92; if (y > ry && y < ry + 34 && x > 24 && x < c.W - 24) { PCDuelMode.hard.dartsStart = (PCDuelMode.hard.dartsStart || 301) === 301 ? 501 : 301; c.fx('click'); return; }
            mode = PCDuelMode.pick(c, x, y, 'darts'); if (mode) begin(); return;
          }
          if (!canThrow()) return;
          aim = { x: x, y: y - 56 }; hist = [[c.time, x, y]];
        },
        drag: function (x, y) { if (!aim) return; aim.x = x; aim.y = y - 56; hist.push([c.time, x, y]); while (hist.length > 40) hist.shift(); },
        up: function () {
          if (!aim) return;
          var now = c.time, recent = hist.filter(function (h) { return now - h[0] <= 0.3; });
          var low = recent.reduce(function (m, h) { return Math.max(m, h[2]); }, -1e9), lastY = hist[hist.length - 1][2];
          if (recent.length >= 2 && low - lastY >= 14 && canThrow()) {
            var before = hist.filter(function (h) { return h[0] <= now - 0.12; }), h0 = before.length ? before[before.length - 1] : hist[0];   // aim from just before the flick
            var d = K.drift(now); throwAt(h0[1] + d.x, h0[2] - 56 + d.y);
          } else if (canThrow()) hint = 1.6;
          aim = null;
        },
        lines: function () { return mode ? [[names()[0] + ' left', P[0].rem], [names()[1] + ' left', P[1].rem]] : []; },
        label: function () { return mode ? names()[cur] + ' TO THROW' : 'WHO IS PLAYING?'; },
        update: function (dt) {
          if (!mode) { if (c.a) { mode = PCDuelMode.easy1P('darts'); begin(); } return; }
          if (hint > 0) hint -= dt;
          if (flying) { flying.t += dt; if (flying.t >= 0.22) { var f = flying; flying = null; land(f.x, f.y); } return; }
          if (over) { if (endFn) { endT -= dt; if (endT <= 0) { var ef = endFn; endFn = null; ef(); } } return; }
          if (wait > 0) { wait -= dt; if (wait <= 0 && inTurn >= 3) nextTurn(); return; }
          if (isRumble()) {
            rumbleT -= dt;
            if (rumbleT <= 0) { var th = K.rumbleThrow(P[1].rem, PCDuelMode.isHard('darts'), Math.random, K.R); flying = { x0: c.W / 2, y0: -10, x: th.x, y: th.y, t: 0 }; rumbleT = 0.75; }
            return;
          }
          if (c.a && !aim && canThrow()) { var d0 = K.drift(c.time); throwAt(K.CX + d0.x, K.CY - K.R * 0.54 + d0.y); }   // keyboard: aim at the treble 20
        },
        draw: function (g) {
          var W = c.W, H = c.H;
          g.fillStyle = '#3b2a1c'; g.fillRect(0, 0, W, H);
          g.fillStyle = '#4a3624'; for (var yy = 0; yy < H; yy += 16) g.fillRect(0, yy, W, 1);
          g.fillStyle = '#6b6b6b'; g.fillRect(K.CX - K.R - 18, K.CY - K.R - 18, K.R * 2 + 36, K.R * 2 + 36); g.fillStyle = '#4c4c4c'; g.fillRect(K.CX - K.R - 14, K.CY - K.R - 14, K.R * 2 + 28, K.R * 2 + 28);
          g.drawImage(boardCanvas(), K.CX - K.R - 2, K.CY - K.R - 2);
          for (var i = 0; i < 20; i++) { var th = i * Math.PI / 10, rr = K.R + 8; c.ctext(g, K.ORDER[i], K.CX + Math.sin(th) * rr, K.CY - Math.cos(th) * rr - 3, 1, '#fff'); }
          onBoard.forEach(function (d) { var x = K.CX + d.x, y = K.CY + d.y; g.strokeStyle = d.who ? '#c9a0ff' : '#f7c936'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 7, y + 9); g.stroke(); g.lineWidth = 1; g.fillStyle = '#fff'; g.fillRect(x - 1, y - 1, 3, 3); });
          if (flying) { var k = Math.min(1, flying.t / 0.22), fx = flying.x0 + (K.CX + flying.x - flying.x0) * k, fy = flying.y0 + (K.CY + flying.y - flying.y0) * k, sz = 14 - 9 * k; g.fillStyle = flying.y0 < 0 ? '#c9a0ff' : '#f7c936'; g.fillRect(fx - sz / 4, fy - sz / 4, sz / 2, sz / 2); }
          if (!mode) {
            PCDuelMode.draw(c, g);
            var ry = H / 2 + 94, n = PCDuelMode.hard.dartsStart || 301;
            g.fillStyle = '#1a1420'; g.fillRect(24, ry, W - 48, 34); g.fillStyle = '#ff9a3a'; g.fillRect(27, ry + 3, W - 54, 28);
            c.ctext(g, 'GAME: ' + n + ' - TAP TO SWITCH', W / 2, ry + 7, 1, '#fff'); c.ctext(g, n === 301 ? 'SHORTER GAME' : 'LONGER GAME', W / 2, ry + 19, 1, '#1a1420');
            return;
          }
          if (aim) { var p = aimPoint(c.time); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.stroke(); g.beginPath(); g.moveTo(p.x - 11, p.y); g.lineTo(p.x + 11, p.y); g.moveTo(p.x, p.y - 11); g.lineTo(p.x, p.y + 11); g.stroke(); g.lineWidth = 1; }
          // the scoreboard
          var by = 318;
          [0, 1].forEach(function (k) {
            var x = k ? W / 2 + 4 : 8, w = W / 2 - 12, on = cur === k && !over;
            g.fillStyle = '#1a1420'; g.fillRect(x, by, w, 54); g.fillStyle = on ? (k ? '#7a4ad0' : '#c89614') : '#3a3040'; g.fillRect(x + 2, by + 2, w - 4, 50);
            c.ctext(g, names()[k], x + w / 2, by + 6, 1, '#fff'); c.ctext(g, P[k].rem, x + w / 2, by + 18, 3, '#fff');
            if (k === 1 && mode === 1) c.mon(g, 'rumble', x + w - 22, by + 4, 16, 2);
          });
          var lab = last.concat(['-', '-', '-']).slice(0, 3).join('  ');
          c.ctext(g, names()[cur] + ': ' + lab + (inTurn && last[last.length - 1] !== 'BUST' ? '  = ' + turnPts : ''), W / 2, by + 60, 1, '#ffe680');
          if (hint > 0) c.ctext(g, 'FLICK UP TO THROW!', W / 2, by + 74, 1, '#ff9a3a');
          else if (!isRumble() && !over && P[0].darts + P[1].darts === 0) c.ctext(g, 'HOLD TO AIM - FLICK UP TO THROW', W / 2, by + 74, 1, '#fff');
          else if (isRumble()) c.ctext(g, 'RUMBLE IS THROWING...', W / 2, by + 74, 1, '#c9a0ff');
          else if (mode === 2 && inTurn === 0 && wait <= 0) c.ctext(g, 'PASS THE PHONE TO ' + names()[cur], W / 2, by + 74, 1, '#fff');
        }
      };
    }
  });
})();
