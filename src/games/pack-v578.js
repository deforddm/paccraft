// v5.78 Block Golf (Skill): nine holes of mini golf. Drag back from anywhere and let go to putt - the longer the
// pull, the harder the shot. Walls bounce the ball, sand slows it, water costs a stroke. The physics is pure
// (window.PCGolf) and tests/golf.test.js replays a stored solution for every hole to prove it can be made in par.
(function () {
  'use strict';
  var STEP = 1 / 240, BALL_R = 4,   // the game and the tests both step the physics at exactly 240 Hz, so a shot rolls the same on any phone
       CUP_R = 6, MAXV = 520, FRICTION = 230, SAND = 800, SINK_V = 170, STOP_V = 4, MAX_STROKES = 8;
  var X0 = 20, Y0 = 72, X1 = 300, Y1 = 404;   // the green
  // each hole: tee, cup, solid wall blocks, sand and water patches (all rectangles [x, y, w, h])
  var HOLES = [
    { name: 'STRAIGHT IN', tee: [160, 370], cup: [160, 112], walls: [], sand: [], water: [] },
    { name: 'THE WALL', tee: [160, 370], cup: [160, 112], walls: [[96, 222, 128, 16]], sand: [], water: [] },
    { name: 'AROUND THE BEND', tee: [60, 370], cup: [60, 112], walls: [[20, 200, 210, 16]], sand: [], water: [] },
    { name: 'THE POND', tee: [160, 370], cup: [160, 112], walls: [], sand: [], water: [[20, 190, 214, 70]] },
    { name: 'SAND TRAP', tee: [160, 370], cup: [160, 118], walls: [[132, 244, 56, 14]], sand: [[104, 90, 112, 70]], water: [] },
    { name: 'ZIG ZAG', tee: [250, 372], cup: [250, 110], walls: [[20, 160, 200, 14], [100, 270, 200, 14]], sand: [], water: [] },
    { name: 'THE POCKET', tee: [260, 370], cup: [90, 108], walls: [[20, 150, 180, 14], [200, 112, 14, 52]], sand: [], water: [] },
    { name: 'ISLAND', tee: [160, 372], cup: [160, 140], walls: [[136, 262, 48, 16]], sand: [],
      water: [[96, 88, 128, 20], [96, 88, 20, 104], [204, 88, 20, 104], [96, 172, 44, 20], [180, 172, 44, 20]] },
    { name: 'THE FINALE', tee: [60, 372], cup: [250, 112], walls: [[20, 300, 150, 14], [150, 200, 150, 14]],
      sand: [[200, 84, 100, 22], [20, 220, 60, 50]], water: [[20, 100, 110, 60]] }
  ];
  // v5.79 the back nine: movers slide back and forth ({ r: [x, y, w, h], ax, ay, p: period in seconds }) and
  // bumpers are round posts ([x, y, radius]) that kick the ball away
  var BACK = [
    { name: 'WINDMILL', tee: [160, 372], cup: [160, 112], walls: [[148, 222, 24, 30]], sand: [], water: [], movers: [{ r: [90, 228, 140, 14], ax: 70, ay: 0, p: 2.4 }] },
    { name: 'BUMPER ALLEY', tee: [160, 372], cup: [160, 100], walls: [], sand: [], water: [], bumpers: [[110, 250, 12], [210, 250, 12], [160, 180, 12]] },
    { name: 'THE GATE', tee: [160, 372], cup: [160, 112], walls: [[20, 220, 110, 14], [190, 220, 110, 14]], sand: [], water: [], movers: [{ r: [130, 220, 60, 14], ax: 60, ay: 0, p: 2.0 }] },
    { name: 'THE MOAT', tee: [160, 380], cup: [160, 112], walls: [], sand: [], water: [[20, 190, 120, 50], [180, 190, 120, 50]], bumpers: [[160, 300, 10]] },
    { name: 'PINBALL', tee: [260, 372], cup: [52, 100], walls: [], sand: [], water: [], bumpers: [[120, 140, 10], [200, 200, 12], [100, 260, 10], [240, 300, 10], [60, 180, 8]] },
    { name: 'SLIDING DOORS', tee: [60, 372], cup: [240, 110], walls: [[20, 160, 120, 14], [180, 160, 120, 14]], sand: [[200, 80, 90, 56]], water: [], movers: [{ r: [140, 160, 40, 14], ax: 40, ay: 0, p: 1.6 }] },
    { name: 'S BEND', tee: [60, 372], cup: [240, 112], walls: [[20, 290, 210, 14], [90, 180, 210, 14]], sand: [], water: [], movers: [{ r: [145, 222, 30, 30], ax: 100, ay: 0, p: 3.0 }] },
    { name: 'CASTLE', tee: [160, 372], cup: [160, 160], walls: [], sand: [], bumpers: [[60, 250, 12], [260, 250, 12]],
      water: [[96, 120, 44, 16], [180, 120, 44, 16], [96, 120, 16, 96], [208, 120, 16, 96], [96, 200, 128, 16]] },
    { name: 'GRAND FINALE', tee: [60, 372], cup: [250, 100], walls: [[20, 290, 200, 14]], sand: [[200, 76, 100, 12]], water: [[200, 120, 100, 40]], bumpers: [[80, 150, 12]],
      movers: [{ r: [110, 200, 100, 14], ax: 90, ay: 0, p: 2.6 }] }
  ];
  var BACK_PARS = [3, 3, 2, 3, 2, 3, 4, 3, 3];   // one more than the search's best (qa/golf/search2.js), 2 where it found an ace
  BACK.forEach(function (h, i) { h.par = BACK_PARS[i]; });
  HOLES.concat(BACK).forEach(function (h) { h.movers = h.movers || []; h.bumpers = h.bumpers || []; });
  // par = one more than the fewest strokes a full search found (qa/golf/search.js), so 27 for the course; a hole that can be aced is par 2
  var PARS = [2, 3, 3, 3, 3, 3, 3, 3, 4];
  HOLES.forEach(function (h, i) { h.par = PARS[i]; });
  function inRect(x, y, r) { return x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]; }
  function moverRect(m, t) { var k = Math.sin(2 * Math.PI * t / m.p); return [m.r[0] + k * m.ax, m.r[1] + k * m.ay, m.r[2], m.r[3]]; }
  function blocks(h) {   // walls plus the four edges of the green
    return h.walls.concat([[X0 - 20, Y0 - 20, X1 - X0 + 40, 20], [X0 - 20, Y1, X1 - X0 + 40, 20], [X0 - 20, Y0, 20, Y1 - Y0], [X1, Y0, 20, Y1 - Y0]]);
  }
  function makeBall(h, pos, clock) { return { x: pos[0], y: pos[1], vx: 0, vy: 0, moving: false, sunk: false, wet: false, t: 0, bounces: 0, clock: clock || 0 }; }
  function shoot(b, angle, power) {   // angle in radians (0 = right, -PI/2 = up), power 0..1
    var v = Math.max(0.05, Math.min(1, power)) * MAXV; b.vx = Math.cos(angle) * v; b.vy = Math.sin(angle) * v; b.moving = true; b.t = 0; b.bounces = 0;
  }
  function step(h, b, dt, bl) {
    if (!b.moving) return;
    bl = bl || blocks(h); b.t += dt; b.clock += dt;
    if (h.movers && h.movers.length) bl = bl.concat(h.movers.map(function (m) { return moverRect(m, b.clock); }));
    var sp = Math.hypot(b.vx, b.vy), inSand = h.sand.some(function (r) { return inRect(b.x, b.y, r); });
    var ns = Math.max(0, sp - (inSand ? SAND : FRICTION) * dt);
    if (sp > 0) { b.vx *= ns / sp; b.vy *= ns / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (var i = 0; i < bl.length; i++) {
      var r = bl[i], cx = Math.max(r[0], Math.min(r[0] + r[2], b.x)), cy = Math.max(r[1], Math.min(r[1] + r[3], b.y));
      var dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
      if (d < BALL_R) {
        var nx, ny;
        if (d > 1e-6) { nx = dx / d; ny = dy / d; }
        else {   // centre inside the block: push out the nearest side
          var L = b.x - r[0], R = r[0] + r[2] - b.x, T = b.y - r[1], Bt = r[1] + r[3] - b.y, m = Math.min(L, R, T, Bt);
          nx = m === L ? -1 : m === R ? 1 : 0; ny = m === T ? -1 : m === Bt ? 1 : 0; d = -m;
        }
        b.x += nx * (BALL_R - d); b.y += ny * (BALL_R - d);
        var vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; b.vx *= 0.9; b.vy *= 0.9; b.bounces++; }   // a bounce keeps 60% of the speed into the wall and loses a little along it
      }
    }
    for (var q = 0; h.bumpers && q < h.bumpers.length; q++) {   // bumpers kick the ball off at 260 or more
      var u = h.bumpers[q], ex = b.x - u[0], ey = b.y - u[1], ed = Math.hypot(ex, ey);
      if (ed < u[2] + BALL_R && ed > 1e-6) {
        var ux = ex / ed, uy = ey / ed; b.x = u[0] + ux * (u[2] + BALL_R); b.y = u[1] + uy * (u[2] + BALL_R);
        var un = b.vx * ux + b.vy * uy; if (un < 0) { b.vx -= 2 * un * ux; b.vy -= 2 * un * uy; }
        var out = b.vx * ux + b.vy * uy; if (out < 260) { b.vx += (260 - out) * ux; b.vy += (260 - out) * uy; }
        b.bounces++; b.bumped = true;
      }
    }
    var cd = Math.hypot(b.x - h.cup[0], b.y - h.cup[1]);
    if (cd < CUP_R && Math.hypot(b.vx, b.vy) < SINK_V) { b.sunk = true; b.moving = false; b.x = h.cup[0]; b.y = h.cup[1]; return; }
    if (h.water.some(function (r) { return inRect(b.x, b.y, r); })) { b.wet = true; b.moving = false; return; }
    if (Math.hypot(b.vx, b.vy) < STOP_V || b.t > 8) { b.moving = false; b.vx = b.vy = 0; }
  }
  // play one shot to the end: { sunk, wet, x, y }
  function simShot(h, pos, angle, power, clock) {
    var b = makeBall(h, pos, clock), bl = blocks(h); shoot(b, angle, power);
    while (b.moving) step(h, b, STEP, bl);
    return { sunk: b.sunk, wet: b.wet, x: b.x, y: b.y, clock: b.clock };
  }
  // play a list of [angle, power, clock] shots from the tee (clock = when it is hit, for holes with movers); water puts the ball back where it was hit from (plus a stroke)
  function playLine(h, shots) {
    var pos = h.tee.slice(), strokes = 0;
    for (var i = 0; i < shots.length; i++) {
      var r = simShot(h, pos, shots[i][0], shots[i][1], shots[i][2] || 0); strokes++;
      if (r.wet) { strokes++; continue; }
      pos = [r.x, r.y]; if (r.sunk) return { sunk: true, strokes: strokes };
    }
    return { sunk: false, strokes: strokes, pos: pos };
  }
  // a drag (from where the finger went down to where it is) -> shot, pulling back like a slingshot
  function aimFrom(dx, dy) {
    var len = Math.hypot(dx, dy); if (len < 10) return null;
    return { angle: Math.atan2(-dy, -dx), power: Math.min(1, len / 130) };
  }
  function holePoints(strokes, par) {   // cabinet points for one hole
    var d = strokes - par;
    if (strokes === 1) return 700;
    return d <= -2 ? 700 : d === -1 ? 450 : d === 0 ? 250 : d === 1 ? 120 : d === 2 ? 50 : 20;
  }
  function holeName(strokes, par) {
    var d = strokes - par;
    return strokes === 1 ? 'HOLE IN ONE!' : d <= -2 ? 'EAGLE!' : d === -1 ? 'BIRDIE!' : d === 0 ? 'PAR' : d === 1 ? 'BOGEY' : d === 2 ? 'DOUBLE BOGEY' : '+' + d;
  }
  function recordRound(stats, cards, key) {   // save.stats.golf (front) / golfB (back): rounds, best (fewest strokes for 9), aces, best per hole
    key = key || 'golf';
    var g = stats[key] = stats[key] || { rounds: 0, best: 0, aces: 0, holes: [] }, t = 0;
    cards.forEach(function (s, i) { t += s; if (s === 1) g.aces++; if (!g.holes[i] || s < g.holes[i]) g.holes[i] = s; });
    if (cards.length === 9) { g.rounds++; if (!g.best || t < g.best) g.best = t; if (t <= (key === 'golfB' ? api.BACK_PAR : api.PAR)) g.parRounds = (g.parRounds || 0) + 1; }   // v5.90 rounds at or under par
    return g;
  }
  var api = { STEP: STEP, HOLES: HOLES, BACK: BACK, BACK_PAR: BACK.reduce(function (a, h) { return a + h.par; }, 0), moverRect: moverRect, PAR: PARS.reduce(function (a, b) { return a + b; }, 0), MAX_STROKES: MAX_STROKES, BALL_R: BALL_R, CUP_R: CUP_R, X0: X0, Y0: Y0, X1: X1, Y1: Y1,
    inRect: inRect, blocks: blocks, makeBall: makeBall, shoot: shoot, step: step, simShot: simShot, playLine: playLine, aimFrom: aimFrom,
    holePoints: holePoints, holeName: holeName, recordRound: recordRound };
  if (typeof window !== 'undefined') window.PCGolf = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  PCMini.reg({
    id: 'golf', name: 'Block Golf', cat: 'skill', medals: [1600, 2400, 3300], music: 'meadow', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Mini golf - pick the front nine or the back nine! Put your finger down anywhere, pull back and let go to putt - pull further for a harder shot. Bounce off walls and bumpers, time the sliding blocks, stay out of the water and try to beat par.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h) {
      g.fillStyle = '#2f7a34'; g.fillRect(0, 0, w, h); g.fillStyle = '#3f9a44'; for (var y = 0; y < h; y += 8) g.fillRect(0, y, w, 4);
      g.fillStyle = '#7a5530'; g.fillRect(6, 20, 30, 5); g.fillStyle = '#e8d38a'; g.fillRect(40, 30, 16, 10);
      g.fillStyle = '#111'; g.beginPath(); g.arc(48, 10, 4, 0, 7); g.fill(); g.fillStyle = '#ddd'; g.fillRect(48, 0, 1, 10); g.fillStyle = '#d8322b'; g.fillRect(49, 0, 6, 4);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(14, 50, 3, 0, 7); g.fill();
    },
    make: function (c) {
      var W = c.W, H = c.H, G = window.PCGolf;
      var SV = window.PacCraft && PacCraft.save ? PacCraft.save() : { stats: {} }; SV.stats = SV.stats || {};
      var hi = 0, hole, ball, last, strokes = 0, cards = [], aim = null, wait = 0, over = false, bl, aces = 0, trail = [], clk = 0, acc = 0;
      var DM = window.PCDuelMode || { last: {} }, inMar = !!(window.PCQuest && PCQuest.marathonFor && PCQuest.marathonFor('golf'));
      var course = inMar ? 'front' : DM.last && DM.last.golf, picking = !course, list = G.HOLES, off = 0;   // v5.79 FRONT NINE or BACK NINE
      function start(i) {
        hi = i; hole = list[i]; bl = G.blocks(hole); ball = G.makeBall(hole, hole.tee, clk); last = hole.tee.slice(); strokes = 0; aim = null; trail = [];
        c.say('HOLE ' + (i + 1 + off) + ' - PAR ' + hole.par, hole.name, 1.6);
      }
      function begin(cs) {
        course = cs; picking = false; if (DM.last && !inMar) DM.last.golf = cs;
        list = cs === 'back' ? G.BACK : G.HOLES; off = cs === 'back' ? 9 : 0; start(0);
      }
      if (course) begin(course);
      function coursePar() { return course === 'back' ? G.BACK_PAR : G.PAR; }
      function total() { return cards.reduce(function (a, b) { return a + b; }, 0); }
      function parSoFar() { var p = 0; for (var i = 0; i < cards.length; i++) p += list[i].par; return p; }
      function holeDone(picked) {
        cards.push(strokes); var pts = picked ? 0 : G.holePoints(strokes, hole.par);
        if (pts) c.add(pts);
        if (strokes === 1) { aces++; c.ore(c.oreRoll(), ball.x, ball.y); c.ore(c.oreRoll(), ball.x, ball.y); c.buzz([40, 50, 80]); c.fx('levelup'); }
        else if (strokes < hole.par) { c.ore(c.oreRoll(), ball.x, ball.y); c.fx('extralife'); }
        else c.fx(picked ? 'nope' : 'coin');
        c.say(picked ? 'PICKED UP' : G.holeName(strokes, hole.par), strokes + (strokes === 1 ? ' STROKE' : ' STROKES'), 1.6);
        wait = 1.8;
      }
      function finish() {
        over = true;
        var P = coursePar(), t = total(), d = t - P, g = G.recordRound(SV.stats, cards, course === 'back' ? 'golfB' : 'golf'); if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        var rel = d === 0 ? 'even par' : d < 0 ? -d + ' under par' : d + ' over par';
        c.end(d <= 0, (g.best === t && g.rounds > 1 ? 'NEW BEST ROUND! ' : 'ROUND OVER - ') + t + ' STROKES', [['Course', course === 'back' ? 'Back nine' : 'Front nine'], ['Strokes', t + ' - ' + rel + ' ' + P], ['Holes in one', String(aces)], ['Best round', g.best + ' strokes']]);
      }
      function rectFill(g, r, col) { g.fillStyle = col; g.fillRect(r[0], r[1], r[2], r[3]); }
      return {
        tap: function (x, y) {
          if (picking) { if (x > 30 && x < W - 30 && y > 130 && y < 200) { c.fx('click'); begin('front'); } else if (x > 30 && x < W - 30 && y > 214 && y < 284) { c.fx('click'); begin('back'); } return; }
          if (over || wait > 0 || ball.moving) return; aim = { x0: x, y0: y, x: x, y: y }; },
        drag: function (x, y) { if (aim) { aim.x = x; aim.y = y; } },
        up: function () {
          if (!aim) return; var s = G.aimFrom(aim.x - aim.x0, aim.y - aim.y0); aim = null;
          if (!s) { c.say('PULL BACK AND LET GO', null, 0.9); return; }
          last = [ball.x, ball.y]; ball.clock = clk; G.shoot(ball, s.angle, s.power); strokes++; trail = []; c.fx('bonk');
        },
        a: function () { if (picking) begin('front'); },
        b: function () { if (picking) begin('back'); },
        lines: function () { return []; },
        label: function () { if (picking) return 'PICK A COURSE'; return 'HOLE ' + (hi + 1 + off) + ' PAR ' + hole.par + ' - STROKE ' + strokes; },
        update: function (dt) {
          if (over || picking) return;
          clk += dt;
          if (wait > 0) { wait -= dt; if (wait <= 0) { if (cards.length >= list.length) finish(); else start(hi + 1); } return; }
          if (!ball.moving) {   // a sliding block that reaches a resting ball nudges it along (no stroke)
            if (!hole.movers.some(function (m) { var r = G.moverRect(m, clk); return ball.x > r[0] - G.BALL_R && ball.x < r[0] + r[2] + G.BALL_R && ball.y > r[1] - G.BALL_R && ball.y < r[1] + r[3] + G.BALL_R; })) return;
            ball.moving = true; ball.clock = clk;
          }
          var b0 = ball.bounces; acc += Math.min(dt, 0.1);
          while (acc >= G.STEP && ball.moving) { G.step(hole, ball, G.STEP, bl); acc -= G.STEP; }
          if (!ball.moving) acc = 0;
          if (ball.bounces > b0) c.fx(ball.bumped ? 'boom' : 'click'); ball.bumped = false;
          trail.push([ball.x, ball.y]); if (trail.length > 14) trail.shift();
          if (ball.sunk) { c.fx('coin'); holeDone(false); }
          else if (ball.wet) {
            strokes++; c.say('SPLASH!', 'PLUS ONE STROKE', 1.2); c.fx('nope');
            ball = G.makeBall(hole, last, clk); trail = [];
            if (strokes >= G.MAX_STROKES) holeDone(true);
          } else if (!ball.moving && strokes >= G.MAX_STROKES) holeDone(true);
        },
        draw: function (g) {
          g.fillStyle = '#1d3a1f'; g.fillRect(0, 0, W, H);
          if (picking) {
            c.ctext(g, 'BLOCK GOLF', W / 2, 70, 3, '#fff');
            var gf = SV.stats.golf, gb = SV.stats.golfB;
            [['FRONT NINE', 'PAR ' + G.PAR + (gf && gf.best ? ' - BEST ' + gf.best : ' - WALLS SAND AND WATER'), '#3f9a4a', 130], ['BACK NINE', 'PAR ' + G.BACK_PAR + (gb && gb.best ? ' - BEST ' + gb.best : ' - WINDMILLS AND BUMPERS'), '#b0522a', 214]].forEach(function (b) {
              g.fillStyle = b[2]; g.fillRect(30, b[3], W - 60, 70); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(30, b[3] + 64, W - 60, 6);
              c.ctext(g, b[0], W / 2, b[3] + 14, 3, '#fff'); c.ctext(g, b[1], W / 2, b[3] + 46, 1, '#fff');
            });
            c.ctext(g, 'PULL BACK AND LET GO TO PUTT', W / 2, 304, 1, '#ffe680');
            return;
          }
          g.fillStyle = '#3f9a44'; g.fillRect(G.X0, G.Y0, G.X1 - G.X0, G.Y1 - G.Y0);
          g.fillStyle = '#46a54b'; for (var y = G.Y0; y < G.Y1; y += 16) g.fillRect(G.X0, y, G.X1 - G.X0, 8);
          hole.sand.forEach(function (r) { rectFill(g, r, '#e8d38a'); g.fillStyle = '#d4bd72'; for (var k = r[0] + 3; k < r[0] + r[2]; k += 7) g.fillRect(k, r[1] + ((k * 3) % Math.max(1, r[3] - 2)), 2, 2); });
          hole.water.forEach(function (r) { rectFill(g, r, '#2b6fd0'); g.fillStyle = '#6fa8ff'; for (var k = r[1] + 4; k < r[1] + r[3] - 2; k += 9) g.fillRect(r[0] + 3, k, Math.max(2, r[2] - 6), 1); });
          g.fillStyle = '#5a3a1e'; g.fillRect(G.X0 - 6, G.Y0 - 6, G.X1 - G.X0 + 12, 6); g.fillRect(G.X0 - 6, G.Y1, G.X1 - G.X0 + 12, 6); g.fillRect(G.X0 - 6, G.Y0, 6, G.Y1 - G.Y0); g.fillRect(G.X1, G.Y0, 6, G.Y1 - G.Y0);
          hole.walls.forEach(function (r) { rectFill(g, r, '#7a5530'); g.fillStyle = '#9a7040'; g.fillRect(r[0], r[1], r[2], 3); g.fillStyle = '#5a3a1e'; g.fillRect(r[0], r[1] + r[3] - 2, r[2], 2); });
          hole.bumpers.forEach(function (u) {
            g.fillStyle = '#5a1a14'; g.beginPath(); g.arc(u[0], u[1] + 1, u[2], 0, 7); g.fill(); g.fillStyle = '#d8322b'; g.beginPath(); g.arc(u[0], u[1], u[2] - 1, 0, 7); g.fill();
            g.fillStyle = '#ff8a7a'; g.beginPath(); g.arc(u[0] - u[2] / 3, u[1] - u[2] / 3, u[2] / 3, 0, 7); g.fill();
          });
          hole.movers.forEach(function (m) {
            var r = G.moverRect(m, clk); rectFill(g, r, '#6a6f78'); g.fillStyle = '#f7c936';
            for (var k = 2; k < r[2] - 4; k += 10) g.fillRect(r[0] + k, r[1] + 2, 5, r[3] - 4);
            g.fillStyle = '#3a3e45'; g.fillRect(r[0], r[1] + r[3] - 2, r[2], 2);
          });
          g.fillStyle = '#c9e8b0'; g.fillRect(hole.tee[0] - 6, hole.tee[1] - 2, 12, 4);   // tee mat
          g.fillStyle = '#0d1a0e'; g.beginPath(); g.arc(hole.cup[0], hole.cup[1], G.CUP_R - 1, 0, 7); g.fill();
          g.fillStyle = '#ddd'; g.fillRect(hole.cup[0], hole.cup[1] - 24, 1, 22); g.fillStyle = '#d8322b'; g.fillRect(hole.cup[0] + 1, hole.cup[1] - 24, 9, 6);
          trail.forEach(function (p, i) { g.fillStyle = 'rgba(255,255,255,' + (i / trail.length * 0.4) + ')'; g.fillRect(p[0] - 1, p[1] - 1, 2, 2); });
          if (!ball.sunk) {
            g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(ball.x + 1, ball.y + 2, G.BALL_R, 0, 7); g.fill();
            g.fillStyle = '#fff'; g.beginPath(); g.arc(ball.x, ball.y, G.BALL_R, 0, 7); g.fill();
          }
          if (aim) {
            var s = G.aimFrom(aim.x - aim.x0, aim.y - aim.y0);
            if (s) {
              var col = s.power > 0.8 ? '#ff6a4a' : s.power > 0.5 ? '#ffd23a' : '#ffffff', len = 20 + s.power * 90;
              for (var d = 10; d < len; d += 8) { g.fillStyle = col; g.fillRect(ball.x + Math.cos(s.angle) * d - 1.5, ball.y + Math.sin(s.angle) * d - 1.5, 3, 3); }
              g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(W / 2 - 52, 388, 104, 10); g.fillStyle = col; g.fillRect(W / 2 - 50, 390, 100 * s.power, 6);
            }
          }
          // scorecard strip
          for (var i = 0; i < 9; i++) {
            var x0 = 22 + i * 31, on = i === hi && !over;
            g.fillStyle = on ? '#f7c936' : '#0d1a0e'; g.fillRect(x0, 26, 28, 30); g.fillStyle = '#f4f0e6'; g.fillRect(x0 + 1, 27, 26, 28);
            c.ctext(g, String(i + 1 + off), x0 + 14, 29, 1, '#888');
            if (cards[i] != null) { var dd = cards[i] - list[i].par; c.ctext(g, String(cards[i]), x0 + 14, 40, 2, dd < 0 ? '#d8322b' : dd === 0 ? '#1a1420' : '#3f5fd0'); }
          }
          var dp = total() - parSoFar();
          c.text(g, cards.length ? (dp === 0 ? 'EVEN' : dp < 0 ? String(dp) : '+' + dp) : '', 4, 60, 1, dp < 0 ? '#ff9a8a' : '#ffe680');
          if (!ball.moving && !aim && wait <= 0 && !over && strokes === 0) c.ctext(g, 'PULL BACK AND LET GO TO PUTT', W / 2, 410, 1, '#ffe680');
        }
      };
    }
  });
})();
