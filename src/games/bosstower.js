/* Blockcade v5.0 — the Boss Tower: ten floors, ten bosses, one hero with a pickaxe.
 * A special card above the arcade tabs (not one of the 48 cabinets). Pick a floor, fight its
 * boss with the joystick, SWING (A) and DASH (B). Every boss shows its attack first — a red
 * circle, a stripe, an arrow — so a quick player can always get out of the way. Crafting Table
 * gear matters here: pickaxe tier = damage, Extra Hearts = hearts, Emberite Armor = shield,
 * Speedy Boots = speed, Crystal Power = critical hits, Gem Magnet = pull dropped hearts. An
 * adopted pet joins the fight and nips the boss. Beating a floor for the first time opens a
 * boss chest; beating floor 10 wins the Boss Horns helmet. Progress lives in save.tower.
 * v5.1: bosses hand out new weapons (Sword after floor 2, Bow after floor 4, Hammer after floor 7),
 * picked under the floor list, and the Boss Rush (all ten bosses in a row, opens after floor 10)
 * wins the Ember Sword. */
var PCBoss = (function () {
  // v5.30 Nightmare Rush (opens after the first Boss Rush win): tougher, quicker bosses, 2 hearts, 1 heart back between bosses
  var NIGHTMARE = { hp: 1.5, agg: 1.25, hearts: 2, heal: 1 };
  // v6.2 Endless (opens after the first Nightmare Rush win): bosses in a shuffled order that never ends, each loop of 10 tougher
  var ENDLESS = { hp: 1.2, agg: 1.15, hpStep: 0.4, aggStep: 0.15, heal: 1, trophy: 15 };   // tuned with the test bot: max gear reaches ~25-45 bosses
  function endScale(loop) { loop = Math.max(0, loop || 0); return { hp: ENDLESS.hp * (1 + ENDLESS.hpStep * loop), agg: ENDLESS.agg * (1 + ENDLESS.aggStep * loop) }; }
  function endOrder(seed, loop, n) {   // a shuffled list of boss indexes for this loop
    var a = []; for (var i = 0; i < (n || 10); i++) a.push(i);
    var x = ((seed >>> 0) ^ Math.imul(loop + 1, 2654435761)) >>> 0;
    for (var j = a.length - 1; j > 0; j--) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; var k = x % (j + 1), t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }
  function endBoss(seed, n, count) { count = count || 10; return endOrder(seed, Math.floor(n / count), count)[n % count]; }   // boss index for the (n+1)th fight
  'use strict';
  var queued = null;                         // floor to jump straight into (Next Boss / Try Again); null = floor picker
  var AX0 = 10, AY0 = 46, AX1 = 310, AY1 = 412;   // the arena, inside its wall

  // ---------------- the ten bosses ----------------
  var BOSSES = [
    { name: 'KING MUDGE', art: 'mon', kind: 'mudge', hat: 'crown', hp: 160, r: 20, speed: 42, floor: 'GRASS', edge: 'LOG', music: 'meadow', shot: 'mud', rain: 'rock', minion: 'mudge',
      moves: ['slam', 'summon', 'slam', 'aim'], moves2: ['slam', 'leap', 'summon', 'leap'],
      tip: ['A RED CIRCLE MEANS DANGER.', 'STEP OUT OF IT - THEN SWING BACK IN!'] },
    { name: 'RUMBLE ROCK', art: 'mon', kind: 'rumble', hat: 'horns', hp: 190, r: 23, speed: 52, floor: 'COBBLE', edge: 'STONE', music: 'caves', shot: 'rock', rain: 'rock',
      moves: ['charge', 'slam', 'charge', 'rain'], moves2: ['charge', 'charge', 'slam', 'rain'],
      tip: ['WHEN RUMBLE CRASHES INTO A WALL', 'HE GETS DIZZY. HIT HIM THEN!'] },
    { name: 'SLY THE SNEAK', art: 'mon', kind: 'sly', hat: 'hood', hp: 210, r: 18, speed: 55, move: 'hover', floor: 'MOSS', edge: 'LEAVES', music: 'forest', shot: 'shadow',
      moves: ['teleport', 'charge', 'aim', 'charge'], moves2: ['teleport', 'fan', 'charge', 'aim'],
      tip: ['SLY VANISHES AND POPS UP SOMEWHERE ELSE.', 'DASH THROUGH THE PURPLE BOLTS!'] },
    { name: 'FRIGHT KNIGHT', art: 'mon', kind: 'fright', hat: 'helm', hp: 240, r: 20, speed: 58, floor: 'BASALT', edge: 'COBBLE', music: 'caves', shot: 'ghost', minion: 'fright',
      moves: ['vanish', 'ring', 'summon', 'aim'], moves2: ['vanish', 'spiral', 'summon', 'charge'],
      tip: ['THE FRIGHT KNIGHT TURNS INVISIBLE.', 'WATCH FOR HIS SHADOW AND HIS EYES!'] },
    { name: 'THE FROST QUEEN', art: 'mon', kind: 'frost', hat: 'icecrown', hp: 260, r: 20, speed: 46, move: 'hover', floor: 'SNOW', edge: 'ICE', music: 'snow', shot: 'ice', rain: 'icicle', minion: 'frost',
      moves: ['fan', 'summon', 'rain', 'aim'], moves2: ['spiral', 'rain', 'summon', 'ring'],
      tip: ['ICICLES FALL WHERE THE SHADOWS ARE.', 'KEEP MOVING!'] },
    { name: 'THUNDER FLASH', art: 'mon', kind: 'flash', hat: 'bolt', hp: 280, r: 18, speed: 70, move: 'hover', floor: 'SANDSTONE', edge: 'SAND', music: 'desert', shot: 'spark',
      moves: ['beam', 'aim', 'teleport', 'beam'], moves2: ['beam', 'charge', 'beam', 'ring', 'teleport'],
      tip: ['LIGHTNING HITS THE GLOWING STRIPES.', 'STAND BETWEEN THEM!'] },
    { name: 'TNT TITAN', art: 'golem', block: 'tnt', hp: 320, r: 24, speed: 40, floor: 'SAND', edge: 'SANDSTONE', music: 'desert', shot: 'rock', rain: 'rock',
      moves: ['tnt', 'slam', 'tnt', 'aim'], moves2: ['tnt', 'leap', 'tnt', 'slam'],
      tip: ['BLINKING TNT GOES BOOM.', 'RUN BEFORE ITS CIRCLE FILLS UP!'] },
    { name: 'MAGMA BEAST', art: 'golem', block: 'MAGMA', hp: 330, r: 24, speed: 46, floor: 'BASALT', edge: 'MAGMA', music: 'lava', shot: 'fire', rain: 'fire', lava: true,
      moves: ['fan', 'rain', 'leap', 'aim'], moves2: ['spiral', 'rain', 'leap', 'charge'],
      tip: ['FIREBALLS LEAVE LAVA PUDDLES.', 'DO NOT STAND IN THE LAVA!'] },
    { name: 'CRYSTAL GUARDIAN', art: 'golem', block: 'CRYSTAL', hp: 340, r: 24, speed: 44, floor: 'STONE', edge: 'CRYSTAL', music: 'crystal', shot: 'crystal', orbs: true,
      moves: ['orbs', 'ring', 'beam', 'aim', 'fan'], moves2: ['orbs', 'spiral', 'beam', 'aim', 'ring'],
      tip: ['SMASH THE FLOATING CRYSTALS FIRST.', 'THEY SHIELD THE GUARDIAN!'] },
    { name: 'THE EMBERITE KING', art: 'golem', block: 'EMBER', hat: 'crown', hp: 600, r: 27, speed: 48, floor: 'BASALT', edge: 'MAGMA', music: 'lava', shot: 'fire', rain: 'fire', minion: 'rumble', lava: true,
      moves: ['charge', 'fan', 'summon', 'slam', 'tnt'], moves2: ['ring', 'rain', 'charge', 'spiral', 'leap', 'summon'],
      tip: ['THE LAST BOSS!', 'USE EVERYTHING YOU HAVE LEARNED.'] }
  ];
  var SHOT_COL = { mud: ['#9c5a22', '#f0ad63'], shadow: ['#4b2477', '#cf9af5'], ice: ['#2f9bc4', '#e9fbff'], rock: ['#5b5b62', '#a6a6ae'], spark: ['#f2c230', '#fff7c2'],
    ghost: ['#232e8f', '#8f9cff'], fire: ['#c4361f', '#ffd36a'], crystal: ['#8a5ad6', '#e8d6ff'] };

  function tower(save) {
    var t = save.tower;
    if (!t || typeof t !== 'object') t = save.tower = {};
    if (typeof t.top !== 'number') t.top = 0;                  // highest floor cleared
    if (!Array.isArray(t.wins)) t.wins = [];                   // wins per floor
    if (!Array.isArray(t.fast)) t.fast = [];                   // fastest win per floor (seconds)
    if (typeof t.weapon !== 'string') t.weapon = 'pick';       // v5.1: weapon picked in the tower
    if (typeof t.rush !== 'number') t.rush = 0;                // best Boss Rush time (seconds, 0 = never cleared)
    if (typeof t.rushWins !== 'number') t.rushWins = 0;        // Boss Rush clears
    if (typeof t.rushFar !== 'number') t.rushFar = 0;          // most bosses beaten in one rush
    if (!Array.isArray(t.seen)) t.seen = ['pick'];             // weapons already looked at (the rest blink NEW)
    if (typeof t.nm !== 'number') t.nm = 0;                    // v5.30 best Nightmare Rush time (seconds, 0 = never cleared)
    if (typeof t.nmWins !== 'number') t.nmWins = 0;
    if (typeof t.nmFar !== 'number') t.nmFar = 0;
    if (!Array.isArray(t.rushSplits)) t.rushSplits = [];       // v5.54 seconds at each boss of the reference (best) Boss Rush
    if (!Array.isArray(t.nmSplits)) t.nmSplits = [];           // v5.54 same for the Nightmare Rush
    if (typeof t.endBest !== 'number') t.endBest = 0;          // v6.2 most bosses beaten in one Endless run
    if (typeof t.endRuns !== 'number') t.endRuns = 0;
    return t;
  }
  // v5.54 splits: how far ahead (negative) or behind (positive) of the saved run after boss i, or null with nothing to compare
  function splitDiff(cur, ref, i) { return ref && typeof ref[i] === 'number' && typeof cur[i] === 'number' ? Math.round((cur[i] - ref[i]) * 10) / 10 : null; }
  function fmtDiff(d) { return d == null ? '' : (d > 0 ? '+' : d < 0 ? '-' : '') + Math.abs(d).toFixed(1); }
  // a cleared run's splits become the reference when it's the new best time, or when there is no reference yet
  function keepSplits(ref, isBest) { return !!isBest || !ref || !ref.length; }

  // ---------------- v5.1 weapons ----------------
  var WEAPONS = [
    { id: 'pick', name: 'PICKAXE', short: 'PICK', desc: 'STRONG AND STEADY', floor: 0 },
    { id: 'sword', name: 'SWORD', short: 'SWORD', desc: 'QUICK SWINGS', floor: 2, prize: 'Sword!' },
    { id: 'bow', name: 'BOW', short: 'BOW', desc: 'SHOOTS FROM FAR AWAY', floor: 4, prize: 'Bow and arrows!' },
    { id: 'hammer', name: 'HAMMER', short: 'HAMMER', desc: 'SMASHES ALL AROUND YOU', floor: 7, prize: 'Hammer!' },
    { id: 'ember', name: 'EMBER SWORD', short: 'EMBER', desc: 'FAST AND FIERY', rush: true, prize: 'Ember Sword!' }
  ];
  function wdef(id) { for (var i = 0; i < WEAPONS.length; i++) if (WEAPONS[i].id === id) return WEAPONS[i]; return WEAPONS[0]; }
  function hasWeapon(t, w) { return w.rush ? (t.rushWins || 0) > 0 : (t.top || 0) >= w.floor; }
  function weaponOf(save) { var t = tower(save), w = wdef(t.weapon); return hasWeapon(t, w) ? w : WEAPONS[0]; }
  // how each weapon hits: damage, time between swings, swing length; bow shoots arrows, hammer hits all around
  function wstats(G, id) {
    if (id === 'sword') return { dmg: Math.max(3, Math.round(G.dmg * 0.7)), cd: 0.2, sw: 0.12 };
    if (id === 'bow') return { dmg: Math.max(3, Math.round(G.dmg * 0.75)), cd: 0.34, sw: 0.14, bow: true };
    if (id === 'hammer') return { dmg: G.dmg * 2, cd: 0.6, sw: 0.24, area: 42 };
    if (id === 'ember') return { dmg: G.dmg, cd: 0.2, sw: 0.12, fire: true };
    return { dmg: G.dmg, cd: 0.3, sw: 0.16 };
  }
  // 12x12 pixel sprites, drawn like the pickaxe: handle bottom-left, business end top-right
  var wspr = {};
  function wsprite(id) {
    if (wspr[id]) return wspr[id];
    var cv = PCTex.mk(12, 12), g = cv.getContext('2d');
    function p(x, y, col) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x > 11 || y > 11) return; g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    var i, t;
    if (id === 'sword' || id === 'ember') {
      var e = id === 'ember', lt = e ? '#ff8a1f' : '#eef1f6', dk = e ? '#4a3238' : '#a8adb6', gd = e ? '#c4361f' : '#f7c936';
      for (i = 0; i <= 6; i++) { p(4 + i, 7 - i, lt); if (i < 6) p(5 + i, 7 - i, dk); }
      p(11, 0, e ? '#ffd23b' : '#fff');
      [[1, 6], [2, 7], [3, 8], [4, 9], [5, 10]].forEach(function (q, k) { p(q[0], q[1], k === 0 || k === 4 ? (e ? '#7a1f14' : '#c99a10') : gd); });
      p(2, 9, '#7a5530'); p(1, 10, '#5a3c20'); p(0, 11, gd);
      if (e) { p(7, 5, '#ffd23b'); p(9, 3, '#ffd23b'); }
    } else if (id === 'bow') {
      for (t = -5; t <= 5; t += 0.25) p(5 + t * 0.7, 6 + t * 0.7, '#e9e2cf');                                   // string
      for (t = -5; t <= 5; t += 0.25) { var b = 2.6 * (1 - (t / 5) * (t / 5)); p(5 + (t + b) * 0.7, 6 + (t - b) * 0.7, Math.abs(t) < 1.2 ? '#5a3c20' : '#9c6a35'); }
    } else if (id === 'hammer') {
      for (i = 0; i <= 5; i++) p(1 + i, 10 - i, i % 2 ? '#5a3c20' : '#7a5530');
      for (var s = -3; s <= 3; s += 0.5) for (var r = 0; r <= 3; r += 0.5) p(7.5 + (s + r) * 0.707, 3.5 + (s - r) * 0.707, r < 0.6 ? '#c9ccd4' : r > 2.4 ? '#5b5f6a' : '#8b92a1');
    }
    return (wspr[id] = PCTex.outline ? PCTex.outline(cv) : cv);
  }
  // first clear of a floor opens a chest
  function chest(f) {
    var o = { coal: 2 + f, iron: 1 + Math.floor(f / 2) };
    if (f >= 3) o.gold = 1 + Math.floor(f / 4);
    if (f >= 5) o.diamond = f >= 9 ? 2 : 1;
    if (f >= 8) o.ember = f >= 10 ? 3 : 1;
    return o;
  }
  function gear(save) {
    var u = save.up || {};
    return {
      dmg: 4 + Math.min(4, u.pick || 0), hearts: 3 + Math.min(2, u.hearts || 0), shield: Math.min(2, u.armor || 0),
      speed: 108 * (1 + 0.07 * Math.min(4, u.boots || 0)), crit: 0.06 + 0.06 * Math.min(3, u.power || 0), magnet: 16 + 40 * Math.min(1, u.magnet || 0),
      pick: Math.min(4, u.pick || 0)
    };
  }

  // ---------------- drawing helpers (also used by the hub card) ----------------
  function hatOn(g, hat, x, y, s, t) {
    // x,y = top-left of the 16x16 body sprite drawn at scale s
    function r(a, b, w, h, col) { g.fillStyle = col; g.fillRect(Math.round(x + a * s), Math.round(y + b * s), Math.ceil(w * s), Math.ceil(h * s)); }
    if (hat === 'crown') { r(3, -3, 10, 3, '#f7c936'); r(3, -5, 2, 2, '#f7c936'); r(7, -6, 2, 3, '#f7c936'); r(11, -5, 2, 2, '#f7c936'); r(3, -1, 10, 1, '#c99a10'); r(5, -2, 1, 1, '#e0392f'); r(8, -2, 1, 1, '#3fb8e8'); r(10, -2, 1, 1, '#3fcf6b'); }
    else if (hat === 'hood') { r(2, 1, 12, 3, '#3b1d5e'); r(4, -1, 8, 2, '#3b1d5e'); r(6, -2, 4, 1, '#3b1d5e'); r(5, -1, 2, 1, '#5a2f8a'); }
    else if (hat === 'icecrown') { r(3, -2, 10, 2, '#bff0ff'); [[3, -5], [6, -6], [9, -6], [12, -5]].forEach(function (p, i) { r(p[0], p[1], 1, i % 3 ? 4 : 3, '#e9fbff'); }); r(7, -1, 2, 1, '#3fb8e8'); }
    else if (hat === 'horns') { r(1, 1, 2, 2, '#f4ecd8'); r(0, -1, 2, 2, '#f4ecd8'); r(0, -3, 1, 2, '#ffe680'); r(13, 1, 2, 2, '#f4ecd8'); r(14, -1, 2, 2, '#f4ecd8'); r(15, -3, 1, 2, '#ffe680'); }
    else if (hat === 'bolt') { r(9, -5, 3, 2, '#f2c230'); r(7, -3, 3, 2, '#f2c230'); r(8, -2, 3, 1, '#fff7c2'); r(6, -1, 2, 2, '#f2c230'); if (Math.floor((t || 0) * 6) % 2) r(12, -6, 1, 1, '#fff'); }
    else if (hat === 'helm') { r(2, 0, 12, 4, '#8b92a1'); r(3, -1, 10, 1, '#b4bac6'); r(3, 0, 3, 1, '#eef1f6'); r(7, -4, 2, 3, '#e0392f'); r(6, -3, 1, 2, '#b02a22'); }
  }
  // a golem built out of block textures: legs, body, arms, head; (x,y) = feet centre
  function golem(g, tex, T, b, x, y, sz, t, swing) {
    var img = b.block === 'tnt' ? tex.tnt[Math.floor(t * 4) % 2] : tex.blocks[T[b.block]].top;
    var u = sz / 4, step = Math.sin(t * 6) * u * 0.25, iw = img.width || 16, ih = img.height || 16;   // TNT sprites are 12x12, blocks 16x16
    function blk(cx, cy, w, h) { g.drawImage(img, 0, 0, iw, ih, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h)); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(Math.round(cx - w / 2), Math.round(cy + h / 2 - 2), Math.round(w), 2); }
    blk(x - u * 0.7, y - u * 0.6 + step, u * 1.1, u * 1.2);       // legs
    blk(x + u * 0.7, y - u * 0.6 - step, u * 1.1, u * 1.2);
    blk(x, y - u * 2, u * 2.6, u * 1.8);                            // body
    var arm = swing ? -u * 0.9 : Math.sin(t * 3) * u * 0.2;
    blk(x - u * 1.85, y - u * 2.1 + arm, u * 0.9, u * 1.6);          // arms
    blk(x + u * 1.85, y - u * 2.1 + arm, u * 0.9, u * 1.6);
    blk(x, y - u * 3.55, u * 1.7, u * 1.4);                         // head
    var ex = x - u * 0.55, ey = y - u * 3.75, es = Math.max(2, Math.round(u * 0.3));
    g.fillStyle = b.block === 'CRYSTAL' ? '#fff' : '#1b1822'; g.fillRect(Math.round(ex - 1), Math.round(ey - 1), es + 2, es + 2); g.fillRect(Math.round(ex + u * 0.8 - 1), Math.round(ey - 1), es + 2, es + 2);
    g.fillStyle = b.block === 'MAGMA' || b.block === 'EMBER' ? '#ffd36a' : b.block === 'CRYSTAL' ? '#8a5ad6' : '#ff5a4a';
    g.fillRect(Math.round(ex), Math.round(ey), es, es); g.fillRect(Math.round(ex + u * 0.8), Math.round(ey), es, es);
    if (b.hat === 'crown') hatOn(g, 'crown', x - u * 0.85, y - u * 4.25, u * 1.7 / 16 * 1.0, t);
  }
  // draw a boss with its feet at (x, y); sz ≈ body width
  function drawBossArt(g, tex, T, b, x, y, sz, t, face, swing) {
    if (b.art === 'golem') { golem(g, tex, T, b, x, y, sz, t, swing); return; }
    var s = sz / 16, bx = x - sz / 2, by = y - sz;
    g.drawImage(tex.mons[b.kind][Math.floor(t * 4) % 2], Math.round(bx), Math.round(by), Math.round(sz), Math.round(sz));
    PCTex.drawEyes(g, Math.round(bx), Math.round(by), s, face == null ? 2 : face, false);
    // angry brows on every boss
    g.fillStyle = '#1b1822'; g.fillRect(Math.round(bx + 4 * s), Math.round(by + 4 * s), Math.ceil(3 * s), Math.ceil(s)); g.fillRect(Math.round(bx + 9 * s), Math.round(by + 4 * s), Math.ceil(3 * s), Math.ceil(s));
    hatOn(g, b.hat, bx, by, s, t);
  }

  // ---------------- the cabinet ----------------
  function make(c) {
    var W = c.W, H = c.H, T = c.T, tex = c.tex, K = c.K, ctx = c.ctx, save = ctx.save, TW = tower(save), G = gear(save), WPN = weaponOf(save), WS = wstats(G, WPN.id);
    var mode = 'pick', sel = TW.top >= BOSSES.length ? BOSSES.length + 1 : TW.top + 1, floor = 0, B = null, bg = null, fightT = 0, hitsTaken = 0, dealt = 0, tipT = 0;
    var P = { x: W / 2, y: 360, face: 0, inv: 0, dash: 0, dashCd: 0, dvx: 0, dvy: 0, swing: 0, swingCd: 0, moving: false, anim: 0, shield: G.shield, vx: 0, vy: 0 };
    var shots = [], rings = [], zones = [], mins = [], drops = [], puddles = [], orbs = [], tnts = [], arrows = [], booms = [];
    var pet = ctx.pet, petBite = 2, rush = null;   // rush = { t: seconds } while a Boss Rush is on
    c.lives = G.hearts;
    c.level = 1;

    if (queued === 'rush' || queued === 'nm' || queued === 'end') { var qn = queued === 'nm' ? true : queued === 'end' ? 'end' : false; queued = null; startRush(true, qn); }
    else if (queued) { floor = queued; queued = null; begin(floor); }

    function unlocked(f) { return f <= TW.top + 1; }
    function endLoop() { return rush && rush.end ? Math.floor(rush.n / BOSSES.length) : 0; }
    function begin(f) {
      if (rush && rush.end) f = endBoss(rush.seed, rush.n, BOSSES.length) + 1;   // v6.2 Endless picks the next boss itself
      floor = Math.max(1, Math.min(BOSSES.length, f)); c.level = floor;
      var d = BOSSES[floor - 1];
      var bhp = Math.round(d.hp * (rush && rush.nm ? NIGHTMARE.hp : rush && rush.end ? endScale(endLoop()).hp : 1));
      B = { d: d, x: W / 2, y: 140, hp: bhp, max: bhp, r: d.r, state: 'intro', t: 0, next: null, i: 0, flash: 0, angry: false, face: 2, vx: 0, vy: 0, alpha: 1,
        tgx: 0, tgy: 0, cdx: 0, cdy: 0, wp: null, last: null, z: 0, spin: 0, swing: 0 };
      bg = null; mode = 'intro'; fightT = 0; hitsTaken = 0; dealt = 0; tipT = rush || TW.wins[floor - 1] ? 0 : 6;
      P.x = W / 2; P.y = AY1 - 46; P.face = 0; P.inv = 0; P.dash = 0; P.shield = G.shield;
      shots = []; rings = []; zones = []; mins = []; drops = []; puddles = []; orbs = []; tnts = []; arrows = []; booms = [];
      if (pet.on) pet.reset(P.x - 24, P.y + 6, 0);
      c.say(d.name, rush && rush.end ? 'ENDLESS BOSS ' + (rush.n + 1) + (endLoop() ? ' - LOOP ' + (endLoop() + 1) : '') : rush ? (rush.nm ? 'NIGHTMARE ' : 'BOSS ') + floor + ' OF ' + BOSSES.length : 'FLOOR ' + floor, 2.2);
      ctx.fx('ready');
      if (d.music && ctx.A && ctx.A.startMusic) ctx.A.startMusic(d.music);
    }

    function startRush(quiet, nm) {
      if (TW.top < BOSSES.length) { ctx.fx('nope'); c.say('LOCKED', 'BEAT FLOOR ' + BOSSES.length + ' FIRST', 1.4); return; }
      if (nm === 'end' && !TW.nmWins) { ctx.fx('nope'); c.say('LOCKED', 'CLEAR THE NIGHTMARE FIRST', 1.4); return; }
      if (nm && !TW.rushWins) { ctx.fx('nope'); c.say('LOCKED', 'CLEAR THE BOSS RUSH FIRST', 1.4); return; }
      if (!quiet) ctx.fx('click');
      if (nm === 'end') { rush = { t: 0, nm: false, end: true, n: 0, seed: (Math.random() * 4294967296) >>> 0, splits: [], diff: null }; c.lives = maxLives(); begin(1); return; }   // v6.2
      rush = { t: 0, nm: !!nm, splits: [], diff: null }; c.lives = maxLives(); begin(1);
    }
    function maxLives() { return rush && rush.nm ? Math.min(G.hearts, NIGHTMARE.hearts) : G.hearts; }
    function mmss(n) { n = Math.max(0, Math.round(n)); var m = Math.floor(n / 60), x = n % 60; return m + ':' + (x < 10 ? '0' : '') + x; }

    // ---------- arena background, drawn once per fight ----------
    function arena() {
      if (bg) return bg;
      var d = B.d;
      bg = PCTex.mk(W, H); var g = bg.getContext('2d'); g.imageSmoothingEnabled = false;
      g.fillStyle = '#120e16'; g.fillRect(0, 0, W, H);
      var ft = tex.blocks[T[d.floor]].top, et = tex.blocks[T[d.edge]].top;
      for (var y = AY0; y < AY1; y += 20) for (var x = AX0; x < AX1; x += 20) g.drawImage(ft, 0, 0, 16, 16, x, y, 20, 20);
      g.fillStyle = 'rgba(10,6,16,0.42)'; g.fillRect(AX0, AY0, AX1 - AX0, AY1 - AY0);
      for (var x2 = 0; x2 < W; x2 += 10) { g.drawImage(et, 0, 0, 16, 16, x2, AY0 - 10, 10, 10); g.drawImage(et, 0, 0, 16, 16, x2, AY1, 10, 10); }
      for (var y2 = AY0; y2 < AY1; y2 += 10) { g.drawImage(et, 0, 0, 16, 16, 0, y2, 10, 10); g.drawImage(et, 0, 0, 16, 16, AX1, y2, 10, 10); }
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(AX0, AY0, AX1 - AX0, 4); g.fillRect(AX0, AY0, 4, AY1 - AY0);
      return bg;
    }

    // ---------- helpers ----------
    function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
    function inArena(o, pad) { o.x = c.clamp(o.x, AX0 + pad, AX1 - pad); o.y = c.clamp(o.y, AY0 + pad, AY1 - pad); }
    function hurt(x, y) {           // the hero gets hit by something
      if (P.inv > 0 || c.done || B.state === 'dead') return;
      hitsTaken++;
      if (P.shield > 0) { P.shield--; P.inv = 1.0; c.shake = 0.2; ctx.fx('shieldhit'); c.buzz(30); K.burst(P.x, P.y - 8, '#7df9ff', 12, 160); K.pop(P.x, P.y - 30, 'SHIELD!', '#7df9ff'); return; }
      P.inv = 1.3;
      if (c.hit(P.x, P.y - 8)) return;
      // knock the hero away from the hit
      var a = Math.atan2(P.y - y, P.x - x); P.x += Math.cos(a) * 14; P.y += Math.sin(a) * 14; inArena(P, 10);
    }
    function phase() { return B.angry ? 1 : 0; }
    function agg() { return (1 + (floor - 1) * 0.05 + (B.angry ? 0.18 : 0)) * (rush && rush.nm ? NIGHTMARE.agg : rush && rush.end ? endScale(endLoop()).agg : 1); }   // bosses higher up (and angry ones) move and shoot quicker
    function shoot(x, y, ang, sp, kind, r) { shots.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: r || 5, kind: kind || B.d.shot, t: 0 }); }
    function toHero(x, y) { return Math.atan2(P.y - 8 - y, P.x - x); }

    // ---------- the boss's brain ----------
    var WIND = { slam: 0.85, leap: 0.75, aim: 0.5, fan: 0.6, ring: 0.6, spiral: 0.45, charge: 0.85, summon: 0.6, rain: 0.25, teleport: 0.35, beam: 0.25, tnt: 0.45, vanish: 0.3, orbs: 0.6 };
    function chooseNext() {
      var list = B.angry ? B.d.moves2 : B.d.moves, m = list[B.i % list.length]; B.i++;
      if (m === 'summon' && mins.length >= 3) m = B.d.shot ? 'aim' : 'slam';
      if (m === 'orbs' && (orbs.length || fightT - (B.orbT || -99) < 12)) m = 'ring';
      return m;
    }
    function setState(s, t) { B.state = s; B.t = 0; if (s === 'rest') B.restT = t || 0.6; if (s === 'walk') B.walkT = t || 1.2; }
    function startAttack(m) {
      B.next = m; setState('wind'); B.windT = WIND[m] / Math.min(1.35, agg());
      if (m === 'slam') { B.windT = 0.85 / Math.min(1.2, agg()); zones.push({ k: 'circle', x: B.x, y: B.y, r: B.r + 44, t: 0, at: B.windT, boss: true }); }
      else if (m === 'leap') { B.tgx = P.x; B.tgy = P.y; zones.push({ k: 'circle', x: P.x, y: P.y, r: 36, t: 0, at: B.windT + 0.55, boss: true }); }
      else if (m === 'charge') { var a = Math.atan2(P.y - B.y, P.x - B.x); B.cdx = Math.cos(a); B.cdy = Math.sin(a); zones.push({ k: 'line', x: B.x, y: B.y, a: a, len: 420, w: B.r * 2, t: 0, at: B.windT, boss: true, ghost: true }); }
      else if (m === 'rain') {
        var n = 3 + Math.floor(floor / 3) + phase() * 2, at = 1.1 / Math.min(1.25, agg());
        zones.push({ k: 'drop', x: P.x, y: P.y, r: 18, t: 0, at: at, kind: B.d.rain });
        for (var i = 0; i < n; i++) zones.push({ k: 'drop', x: c.rnd(AX0 + 20, AX1 - 20), y: c.rnd(AY0 + 20, AY1 - 20), r: 18, t: -i * 0.08, at: at, kind: B.d.rain });
      }
      else if (m === 'beam') {
        var cols = 2 + phase(), at2 = 1.0 / Math.min(1.25, agg()), used = [P.x];
        zones.push({ k: 'col', x: P.x, w: 26, t: 0, at: at2 });
        for (var j = 0; j < cols; j++) { var bx, bt = 0; do { bx = c.rnd(AX0 + 16, AX1 - 16); bt++; } while (bt < 40 && used.some(function (u) { return Math.abs(u - bx) < 46; })); if (bt >= 40) break; used.push(bx); zones.push({ k: 'col', x: bx, w: 26, t: 0, at: at2 }); }
        if (B.angry) zones.push({ k: 'row', y: P.y, w: 26, t: -0.35, at: at2 });
      }
      else if (m === 'tnt') {
        var k2 = 2 + phase() + (floor >= 10 ? 1 : 0);
        for (var q = 0; q < k2; q++) { var tx = c.clamp(P.x + c.rnd(-70, 70), AX0 + 20, AX1 - 20), ty = c.clamp(P.y + c.rnd(-60, 60), AY0 + 20, AY1 - 20); if (q === 0) { tx = P.x; ty = P.y; } tnts.push({ sx: B.x, sy: B.y - B.r, x: tx, y: ty, t: -q * 0.18, fly: 0.6, fuse: 1.3, r: 32, done: false }); }
      }
      else if (m === 'teleport' || m === 'vanish') { K.burst(B.x, B.y - B.r, '#cf9af5', 14, 140); ctx.fx('crumble'); }
      else if (m === 'summon') { ctx.fx('ready'); }
    }
    function doAttack(m) {
      var d = B.d, a, i, sp = (72 + floor * 4.5) * Math.min(1.15, agg()), cy = B.y - B.r;
      if (m === 'slam') { setState('rest', 0.7); if (floor >= 3 || B.angry) rings.push({ x: B.x, y: B.y, r: B.r + 44, max: B.r + 110, sp: 110, hit: false }); c.shake = 0.3; ctx.fx('boom'); c.buzz([30, 20, 30]); K.burst(B.x, B.y, '#c9ccd4', 16, 200); if (dist(P.x, P.y, B.x, B.y) < B.r + 44) hurt(B.x, B.y); }
      else if (m === 'leap') { setState('air', 0.55); B.sx = B.x; B.sy = B.y; ctx.fx('hop'); }
      else if (m === 'aim') { var n = 2 + (floor >= 3 ? 1 : 0) + (floor >= 6 ? 1 : 0) + phase(); a = toHero(B.x, cy); for (i = 0; i < n; i++) (function (k) { B.queue = B.queue || []; B.queue.push({ t: k * 0.14, fn: function () { shoot(B.x, B.y - B.r, toHero(B.x, B.y - B.r) + c.rnd(-0.08, 0.08), sp * 1.1); ctx.fx('shoot'); } }); })(i); setState('rest', 0.5 + n * 0.14); }
      else if (m === 'fan') { var nf = 3 + (floor >= 5 ? 2 : 0) + phase() * 2, spread = 0.5 + nf * 0.12; a = toHero(B.x, cy); for (i = 0; i < nf; i++) shoot(B.x, cy, a - spread / 2 + spread * i / (nf - 1), sp * 0.95); ctx.fx('shoot'); setState('rest', 0.75); }
      else if (m === 'ring') { var nr = 6 + floor + phase() * 3, off = Math.random() * 6; for (i = 0; i < nr; i++) shoot(B.x, cy, off + Math.PI * 2 * i / nr, sp * 0.8); ctx.fx('shoot'); setState('rest', 0.85); }
      else if (m === 'spiral') { setState('spin', 1.7); B.spin = Math.random() * 6; B.spinT = 0; }
      else if (m === 'charge') { setState('charge', 0); ctx.fx('go'); }
      else if (m === 'summon') {
        var ns = (floor >= 6 ? 3 : 2) + phase() - (mins.length >= 2 ? 1 : 0), kind = d.minion || 'mudge';
        for (i = 0; i < ns; i++) { var sx, sy, tries = 0; do { sx = c.rnd(AX0 + 20, AX1 - 20); sy = c.rnd(AY0 + 20, AY1 - 60); tries++; } while (dist(sx, sy, P.x, P.y) < 110 && tries < 20); mins.push({ x: sx, y: sy, hp: 3, kind: kind, sp: 40 + floor * 3, r: 9, spawn: 0.6, flash: 0, face: 2 }); K.burst(sx, sy, '#c9ccd4', 8, 100); }
        setState('rest', 0.8);
      }
      else if (m === 'rain') { setState('rest', 1.4); }
      else if (m === 'beam') { setState('rest', 1.3); }
      else if (m === 'tnt') { setState('rest', 1.6); ctx.fx('place'); }
      else if (m === 'teleport') {
        var tx, ty, tr = 0; do { tx = c.rnd(AX0 + 40, AX1 - 40); ty = c.rnd(AY0 + 50, AY1 - 120); tr++; } while (dist(tx, ty, P.x, P.y) < 120 && tr < 30);
        B.x = tx; B.y = ty; B.alpha = 0; setState('appear', 0.4); K.burst(B.x, B.y - B.r, '#cf9af5', 14, 140);
      }
      else if (m === 'vanish') { setState('walk', 2.6); B.hidden = 2.6; }
      else if (m === 'orbs') { orbs = []; B.orbT = fightT; for (i = 0; i < 3; i++) orbs.push({ a: i * Math.PI * 2 / 3, hp: 1, fire: 1.4 + i * 0.7 }); ctx.fx('crystal'); setState('rest', 0.6); }
    }
    function bossUpdate(dt) {
      var d = B.d, sp = d.speed * agg();
      B.t += dt; if (B.flash > 0) B.flash -= dt; if (B.swing > 0) B.swing -= dt;
      if (B.queue && B.queue.length) { B.queue.forEach(function (q) { q.t -= dt; if (q.t <= 0 && !q.done) { q.done = true; q.fn(); } }); B.queue = B.queue.filter(function (q) { return !q.done; }); }
      if (B.hidden > 0) { B.hidden -= dt; B.alpha = Math.max(0.12, B.alpha - dt * 3); } else if (B.state !== 'appear') B.alpha = Math.min(1, B.alpha + dt * 3);
      var dx = P.x - B.x, dy = P.y - B.y, dd = Math.hypot(dx, dy) || 1;
      if (Math.abs(dx) > Math.abs(dy)) B.face = dx > 0 ? 3 : 1; else B.face = dy > 0 ? 2 : 0;
      switch (B.state) {
        case 'intro': if (B.t > 2.0) setState('walk', 1.2); return;
        case 'walk':
          if (d.move === 'hover') {            // keep a middle distance and circle the hero
            var want = 95, ax = -dy / dd, ay = dx / dd, k = dd > want + 20 ? 1 : dd < want - 20 ? -1 : 0;
            B.x += (dx / dd * k * sp + ax * sp * 0.7 * (B.i % 2 ? 1 : -1)) * dt; B.y += (dy / dd * k * sp + ay * sp * 0.7 * (B.i % 2 ? 1 : -1)) * dt;
          } else if (dd > B.r + 18) { B.x += dx / dd * sp * dt; B.y += dy / dd * sp * dt; }
          inArena(B, B.r);
          if (B.t >= (B.walkT || 1.5)) { if (B.hidden > 0) { B.hidden = 0; } startAttack(chooseNext()); }
          return;
        case 'wind': if (B.t >= B.windT) doAttack(B.next); return;
        case 'air':
          var f = Math.min(1, B.t / 0.55); B.x = B.sx + (B.tgx - B.sx) * f; B.y = B.sy + (B.tgy - B.sy) * f; B.z = Math.sin(f * Math.PI) * 70;
          if (B.t >= 0.55) {
            B.z = 0; inArena(B, B.r); c.shake = 0.3; ctx.fx('boom'); c.buzz([30, 20, 30]); K.burst(B.x, B.y, '#c9ccd4', 18, 220);
            if (dist(P.x, P.y, B.x, B.y) < 38) hurt(B.x, B.y);
            if (d.lava) puddles.push({ x: B.x, y: B.y, r: 26, t: 0, life: 3 });
            if (floor >= 5) rings.push({ x: B.x, y: B.y, r: 30, max: 100, sp: 110, hit: false });
            setState('rest', 0.9);
          }
          return;
        case 'charge':
          var cs = (270 + floor * 7) * Math.min(1.25, agg());
          B.x += B.cdx * cs * dt; B.y += B.cdy * cs * dt;
          if (dist(P.x, P.y, B.x, B.y) < B.r + 8) hurt(B.x, B.y);
          if (B.x <= AX0 + B.r || B.x >= AX1 - B.r || B.y <= AY0 + B.r || B.y >= AY1 - B.r || B.t > 2) {
            inArena(B, B.r); c.shake = 0.35; ctx.fx('boom'); K.burst(B.x, B.y - B.r, '#c9ccd4', 14, 180);
            if (d.rain === 'rock' && floor >= 4) for (var i = 0; i < 2 + phase(); i++) zones.push({ k: 'drop', x: c.rnd(AX0 + 20, AX1 - 20), y: c.rnd(AY0 + 20, AY1 - 20), r: 18, t: -i * 0.1, at: 0.95, kind: 'rock' });
            setState('stun', 1.5); K.pop(B.x, B.y - B.r * 2 - 10, 'DIZZY!', '#ffe680');
          }
          return;
        case 'spin':
          B.spinT -= dt;
          if (B.spinT <= 0) { B.spinT = 0.13 / Math.min(1.25, agg()); B.spin += 0.42; for (var s2 = 0; s2 < 2; s2++) shoot(B.x, B.y - B.r, B.spin + s2 * Math.PI, (85 + floor * 3)); ctx.fx('shoot'); }
          if (B.t >= 1.7) setState('rest', 0.6);
          return;
        case 'appear': B.alpha = Math.min(1, B.t / 0.4); if (B.t >= 0.4) { startAttack('aim'); } return;
        case 'stun': if (B.t >= 1.5) setState('walk', 0.8); return;
        case 'rest': if (B.t >= B.restT) setState('walk', c.rnd(0.9, 1.6) / agg()); return;
        case 'dead':
          if (Math.random() < dt * 14) K.burst(B.x + c.rnd(-B.r, B.r), B.y - c.rnd(0, B.r * 2), c.pick(['#ffe680', '#ff7a6a', '#fff']), 6, 160);
          if (B.t >= 1.8) win();
          return;
      }
    }

    function damage(n, x, y, crit, quiet) {
      if (B.state === 'dead' || B.state === 'intro' || B.state === 'air' || B.state === 'appear') return false;
      if (orbs.length) { if (!quiet) { K.pop(B.x, B.y - B.r * 2 - 6, 'SHIELDED!', '#e8d6ff'); ctx.fx('nope'); } return false; }
      if (B.state === 'stun') n = Math.round(n * 1.5);
      if (crit) n *= 2;
      B.hp -= n; B.flash = 0.12; dealt += n;
      c.add(n * 10, x, y - 6, crit ? '#7df9ff' : '#ffe680');
      if (crit) K.pop(x, y - 22, 'CRIT!', '#7df9ff');
      K.burst(x, y, '#fff', 6, 140);
      if (!B.angry && B.hp <= B.max / 2) {
        B.angry = true; c.say('IT IS ANGRY!', null, 1.4); ctx.fx('levelup'); c.shake = 0.25;
        drops.push({ x: B.x, y: B.y, k: 'heart', t: 0 });
      }
      if (!B.low && B.hp <= B.max / 4 && B.hp > 0) { B.low = true; drops.push({ x: B.x, y: B.y, k: 'heart', t: 0 }); }
      if (B.hp <= 0) {
        B.hp = 0; setState('dead', 0); B.queue = []; shots = []; zones = []; tnts = []; rings = []; orbs = []; ctx.fx('clear'); c.shake = 0.5;
        mins.forEach(function (m) { K.burst(m.x, m.y, '#c9ccd4', 8, 120); }); mins = [];
      }
      return true;
    }
    function faceTo(dx, dy) { P.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : (dy > 0 ? 2 : 0); }
    function breakOrb(o, p) { o.hp = 0; K.burst(p.x, p.y, '#e8d6ff', 12, 160); ctx.fx('crystal'); c.add(50, p.x, p.y); }
    function hitMin(m, n) {
      m.hp -= n; m.flash = 0.12;
      if (m.hp <= 0 && !m.dead) { m.dead = true; K.burst(m.x, m.y, '#c9ccd4', 10, 140); c.add(30, m.x, m.y - 10); ctx.fx('bonk'); if (Math.random() < 0.18) drops.push({ x: m.x, y: m.y, k: Math.random() < 0.5 ? 'heart' : c.oreRoll(), t: 0 }); }
    }
    function hitFx(x, y) { ctx.fx('hit'); c.buzz(12); if (WS.fire) K.burst(x, y, c.pick(['#ff8a1f', '#ffd23b', '#c4361f']), 7, 130); }
    function swing() {
      if (P.swingCd > 0 || mode !== 'fight') return;
      P.swingCd = WS.cd; P.swing = WS.sw;
      if (WS.bow) { shootArrow(); return; }
      if (WS.area) { smash(); return; }
      ctx.fx('mined', { tile: WPN.id === 'pick' ? T.STONE : WS.fire ? T.MAGMA : T.ICE });
      // turn toward whatever is close enough to hit
      var reach = 30, tgt = null, best = 1e9;
      if (B.state !== 'dead' && dist(P.x, P.y - 8, B.x, B.y - B.r) < B.r + reach + 8) { tgt = B; best = 0; }
      mins.forEach(function (m) { var dm = dist(P.x, P.y, m.x, m.y); if (dm < m.r + reach && dm < best + 40) { best = dm; if (!tgt || tgt !== B) tgt = m; } });
      var ox = 0, oy = 0, tx = null, ty = null;
      if (tgt) { tx = tgt === B ? B.x : tgt.x; ty = tgt === B ? B.y - B.r : tgt.y; faceTo(tx - P.x, ty - (P.y - 8)); }
      ox = [0, -1, 0, 1][P.face]; oy = [-1, 0, 1, 0][P.face];
      var hx = P.x + ox * 16, hy = P.y - 8 + oy * 16, crit = Math.random() < G.crit, hit = false;
      // orbs first: they are the shield
      orbs.forEach(function (o) { var p = orbPos(o); if (o.hp > 0 && dist(hx, hy, p.x, p.y) < 26) { breakOrb(o, p); hit = true; } });
      orbs = orbs.filter(function (o) { return o.hp > 0; });
      if (dist(hx, hy, B.x, B.y - B.r) < B.r + 22 && B.alpha > 0.05) hit = damage(WS.dmg, B.x + c.rnd(-6, 6), B.y - B.r, crit) || hit;
      mins.forEach(function (m) { if (m.spawn <= 0 && dist(hx, hy, m.x, m.y) < m.r + 18) { hitMin(m, WS.dmg); hit = true; } });
      mins = mins.filter(function (m) { return !m.dead; });
      if (hit) hitFx(hx, hy);
    }
    // Hammer: one big smash that hits everything around the hero
    function smash() {
      var cx = P.x, cy = P.y - 8, R = WS.area, crit = Math.random() < G.crit, hit = false;
      ctx.fx('place'); c.shake = Math.max(c.shake || 0, 0.12); c.buzz(18);
      booms.push({ x: P.x, y: P.y - 4, r: 10, max: R + 10, t: 0 });
      K.burst(P.x, P.y - 2, '#c9ccd4', 10, 170);
      orbs.forEach(function (o) { var p = orbPos(o); if (o.hp > 0 && dist(cx, cy, p.x, p.y) < R + 10) { breakOrb(o, p); hit = true; } });
      orbs = orbs.filter(function (o) { return o.hp > 0; });
      if (B.state !== 'dead' && B.alpha > 0.05 && dist(cx, cy, B.x, B.y - B.r) < B.r + R) {
        faceTo(B.x - P.x, B.y - B.r - cy);
        hit = damage(WS.dmg, B.x + c.rnd(-6, 6), B.y - B.r, crit) || hit;
      }
      mins.forEach(function (m) {
        var dm = dist(cx, cy, m.x, m.y);
        if (m.spawn <= 0 && dm < m.r + R) { hitMin(m, WS.dmg); hit = true; if (!m.dead && dm > 1) { m.x += (m.x - cx) / dm * 18; m.y += (m.y - cy) / dm * 18; inArena(m, 10); } }
      });
      mins = mins.filter(function (m) { return !m.dead; });
      if (hit) hitFx(cx, cy);
    }
    // Bow: shoot an arrow at the nearest crystal, a close minion, or the boss
    function shootArrow() {
      var sx = P.x, sy = P.y - 10, tgt = null, best = 1e9, SPD = 330;
      orbs.forEach(function (o) { var p = orbPos(o), d = dist(sx, sy, p.x, p.y); if (d < best) { best = d; tgt = orbPos({ a: o.a + d / SPD }); } });   // aim where it will be
      if (!tgt) mins.forEach(function (m) { if (m.spawn > 0) return; var d = dist(sx, sy, m.x, m.y); if (d < 90 && d < best) { best = d; tgt = { x: m.x, y: m.y }; } });
      if (!tgt && B.state !== 'dead' && B.alpha > 0.05) tgt = { x: B.x, y: B.y - B.r };
      var a = tgt ? Math.atan2(tgt.y - sy, tgt.x - sx) : [-Math.PI / 2, Math.PI, Math.PI / 2, 0][P.face];
      if (tgt) faceTo(Math.cos(a), Math.sin(a));
      arrows.push({ x: sx, y: sy, vx: Math.cos(a) * SPD, vy: Math.sin(a) * SPD, a: a, t: 0, crit: Math.random() < G.crit });
      ctx.fx('hop');
    }
    function arrowUpdate(dt) {
      arrows.forEach(function (ar) {
        ar.t += dt; ar.x += ar.vx * dt; ar.y += ar.vy * dt;
        if (ar.x < AX0 || ar.x > AX1 || ar.y < AY0 - 6 || ar.y > AY1 || ar.t > 1.5) { ar.dead = true; return; }
        orbs.forEach(function (o) { if (ar.dead || o.hp <= 0) return; var p = orbPos(o); if (dist(ar.x, ar.y, p.x, p.y) < 13) { breakOrb(o, p); ar.dead = true; } });
        orbs = orbs.filter(function (o) { return o.hp > 0; });
        if (ar.dead) return;
        mins.forEach(function (m) { if (!ar.dead && m.spawn <= 0 && dist(ar.x, ar.y, m.x, m.y) < m.r + 4) { hitMin(m, WS.dmg); ar.dead = true; hitFx(ar.x, ar.y); } });
        mins = mins.filter(function (m) { return !m.dead; });
        if (ar.dead || B.state === 'dead' || B.alpha <= 0.05) return;
        if (dist(ar.x, ar.y, B.x, B.y - B.r) < B.r + 3) {
          if (damage(WS.dmg, ar.x, ar.y, ar.crit)) { ar.dead = true; hitFx(ar.x, ar.y); }
          else if (orbs.length) ar.dead = true;              // bounced off the crystal shield
        }
      });
      arrows = arrows.filter(function (ar) { return !ar.dead; });
      booms.forEach(function (b) { b.t += dt; b.r += (b.max - b.r) * Math.min(1, dt * 14); if (b.t > 0.28) b.dead = true; });
      booms = booms.filter(function (b) { return !b.dead; });
    }
    function dash() {
      if (mode !== 'fight' || P.dashCd > 0) return;
      var h = ctx.held || {}, mx = h.dir >= 0 ? h.dx : [0, -1, 0, 1][P.face], my = h.dir >= 0 ? h.dy : [-1, 0, 1, 0][P.face];
      if (c.touching && mode === 'fight') { var tx = c.tx - P.x, ty = c.ty - P.y, tl = Math.hypot(tx, ty); if (tl > 6) { mx = tx / tl; my = ty / tl; } }
      var l = Math.hypot(mx, my) || 1; P.dvx = mx / l * 330; P.dvy = my / l * 330; P.dash = 0.2; P.dashCd = 0.85; P.inv = Math.max(P.inv, 0.38);
      ctx.fx('hop'); K.burst(P.x, P.y, '#d8cbb0', 8, 90);
    }
    function orbPos(o) { return { x: B.x + Math.cos(o.a) * (B.r + 30), y: B.y - B.r + Math.sin(o.a) * (B.r + 30) * 0.8 }; }

    function win() {
      if (c.done) return;
      var first = !rush && floor > TW.top, secs = Math.round(fightT), lines;
      if (rush && rush.end) {   // v6.2 Endless: count it, heal 1, straight on to the next boss
        rush.n++; TW.endBest = Math.max(TW.endBest || 0, rush.n);
        c.add((500 + 100 * rush.n) * (1 + endLoop()) + (hitsTaken === 0 ? 1000 : 0));
        if (rush.n % BOSSES.length === 0) { c.say('LOOP ' + (endLoop() + 1) + '!', 'THE BOSSES GET TOUGHER', 1.6); ctx.addOre('diamond', 1); }
        var eh = Math.min(ENDLESS.heal, maxLives() - c.lives);
        if (eh > 0) { c.lives += eh; K.pop(P.x, P.y - 30, '+1 HEART', '#ff7a6a'); ctx.fx('extralife'); }
        begin(); return;
      }
      if (rush) {
        if (rush.nm) TW.nmFar = Math.max(TW.nmFar || 0, floor); else TW.rushFar = Math.max(TW.rushFar || 0, floor);
        rush.splits[floor - 1] = Math.round(rush.t * 10) / 10;     // v5.54 split for this boss, and how it compares with the saved run
        var sd = splitDiff(rush.splits, rush.nm ? TW.nmSplits : TW.rushSplits, floor - 1);
        if (sd != null) { rush.diff = sd; rush.msgT = 3.5; }
        c.add((500 * floor + (hitsTaken === 0 ? 1000 : 0)) * (rush.nm ? 2 : 1));
        if (floor < BOSSES.length) {            // on to the next boss, with up to 2 hearts back
          var heal = Math.min(rush.nm ? NIGHTMARE.heal : 2, maxLives() - c.lives);
          if (heal > 0) { c.lives += heal; K.pop(P.x, P.y - 30, '+' + heal + ' HEART' + (heal > 1 ? 'S' : ''), '#ff7a6a'); ctx.fx('extralife'); }
          begin(floor + 1);
          return;
        }
        var rs = Math.round(rush.t), ch2 = chest(BOSSES.length), got2 = [];
        if (rush.nm) {      // v5.30 Nightmare Rush cleared: double prizes, its own best time
          var nbest = !TW.nm || rs < TW.nm, firstN = !TW.nmWins, nsplit = rush.diff != null ? ['Vs saved splits', (rush.diff <= 0 ? 'ahead ' : 'behind ') + fmtDiff(rush.diff) + 's'] : null; TW.nmWins = (TW.nmWins || 0) + 1; if (nbest) TW.nm = rs;
          if (keepSplits(TW.nmSplits, nbest)) TW.nmSplits = rush.splits.slice();
          c.add(15000 + Math.max(0, 1200 - rs) * 20);
          Object.keys(ch2).forEach(function (k) { ctx.addOre(k, ch2[k] * 2); got2.push(ch2[k] * 2 + ' ' + k); });
          queued = null;
          c.end(true, 'NIGHTMARE RUSH CLEARED!', [['Time', mmss(rs) + (nbest ? ' (best!)' : '')]].concat(nsplit ? [nsplit] : [], [['Hearts left', c.lives], ['Nightmare chest', got2.join(', ')]]), { boss: { rush: true, nm: true, win: true, first: firstN, floor: BOSSES.length }, again: 'Back to the Tower' });
          return;
        }
        var firstR = !TW.rushWins, best = !TW.rush || rs < TW.rush, rsplit = rush.diff != null ? ['Vs saved splits', (rush.diff <= 0 ? 'ahead ' : 'behind ') + fmtDiff(rush.diff) + 's'] : null;
        TW.rushWins = (TW.rushWins || 0) + 1; if (best) TW.rush = rs;
        if (keepSplits(TW.rushSplits, best)) TW.rushSplits = rush.splits.slice();
        c.add(5000 + Math.max(0, 900 - rs) * 10);
        Object.keys(ch2).forEach(function (k) { ctx.addOre(k, ch2[k]); got2.push(ch2[k] + ' ' + k); });
        lines = [['Time', mmss(rs) + (best ? ' (best!)' : '')]].concat(rsplit ? [rsplit] : []).concat([['Hearts left', c.lives], ['Rush chest', got2.join(', ')]]);
        if (firstR) lines.push(['NEW WEAPON', wdef('ember').prize]);
        queued = null;
        c.end(true, 'BOSS RUSH CLEARED!', lines, { boss: { rush: true, win: true, first: firstR, floor: BOSSES.length }, again: 'Back to the Tower' });
        return;
      }
      lines = [['Boss', B.d.name], ['Time', secs + 's'], ['Hits taken', hitsTaken]];
      TW.wins[floor - 1] = (TW.wins[floor - 1] || 0) + 1;
      if (!TW.fast[floor - 1] || secs < TW.fast[floor - 1]) TW.fast[floor - 1] = secs;
      c.add(500 * floor + Math.max(0, 120 - secs) * 5 * floor + (hitsTaken === 0 ? 1000 : 0));
      if (hitsTaken === 0) lines.push(['Not a scratch!', '+1000']);
      if (first) {
        TW.top = floor;
        var ch = chest(floor), got = [];
        Object.keys(ch).forEach(function (k) { ctx.addOre(k, ch[k]); got.push(ch[k] + ' ' + k); });
        lines.push(['Boss chest', got.join(', ')]);
        WEAPONS.forEach(function (w) { if (!w.rush && w.floor === floor) lines.push(['NEW WEAPON', w.prize]); });
        if (floor === BOSSES.length && save.hats && save.hats.indexOf('horns') < 0) { save.hats.push('horns'); lines.push(['NEW HAT', 'Boss Horns!']); }
        if (floor === BOSSES.length) lines.push(['NEW', 'Boss Rush!']);
      } else c.ore(null, B.x, B.y - 20);
      queued = floor < BOSSES.length ? floor + 1 : null;
      c.end(true, first ? 'FLOOR ' + floor + ' CLEARED!' : 'BOSS BEATEN!', lines, {
        boss: { floor: floor, win: true, first: first, champion: first && floor === BOSSES.length },
        again: floor < BOSSES.length ? 'Next Boss ▶' : 'Back to the Tower'
      });
    }
    function lose() {
      if (rush && rush.end) { TW.endRuns = (TW.endRuns || 0) + 1; TW.endBest = Math.max(TW.endBest || 0, rush.n); queued = 'end'; return { boss: { floor: floor, win: false, rush: true, end: true, n: rush.n }, again: 'Try Again', title: B.d.name + ' WINS! ' + rush.n + (rush.n === 1 ? ' BOSS' : ' BOSSES') }; }
      if (rush && rush.nm) { TW.nmFar = Math.max(TW.nmFar || 0, floor - 1); queued = 'nm'; return { boss: { floor: floor, win: false, rush: true, nm: true }, again: 'Try Again', title: B.d.name + ' WINS!' }; }
      if (rush) { TW.rushFar = Math.max(TW.rushFar || 0, floor - 1); queued = 'rush'; return { boss: { floor: floor, win: false, rush: true }, again: 'Try Again', title: B.d.name + ' WINS!' }; }
      queued = floor;
      return { boss: { floor: floor, win: false }, again: 'Try Again', title: B.d.name + ' WINS!' };
    }

    // ---------- update ----------
    function update(dt) {
      if (mode === 'pick') return;
      fightT += dt; if (tipT > 0) tipT -= dt; if (rush && !c.done) { rush.t += dt; if (rush.msgT > 0) rush.msgT -= dt; }
      if (mode === 'intro') { bossUpdate(dt); if (B.state !== 'intro') mode = 'fight'; heroMove(dt); petMove(dt); arrowUpdate(dt); return; }
      heroMove(dt);
      if (c.a && P.swingCd <= 0) swing();
      arrowUpdate(dt);
      bossUpdate(dt);
      petMove(dt);
      // boss body pushes the hero out (no damage unless it is charging)
      if (B.state !== 'dead' && B.state !== 'air' && B.alpha > 0.3) {
        var dx = P.x - B.x, dy = P.y - B.y, dd = Math.hypot(dx, dy) || 1, mn = B.r + 10;
        if (dd < mn) { P.x = B.x + dx / dd * mn; P.y = B.y + dy / dd * mn; inArena(P, 10); }
      }
      // projectiles
      shots.forEach(function (s) {
        s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.x < AX0 - 10 || s.x > AX1 + 10 || s.y < AY0 - 10 || s.y > AY1 + 10) s.dead = true;
        if (!s.dead && dist(s.x, s.y, P.x, P.y - 8) < s.r + 5) { s.dead = true; hurt(s.x, s.y); }
      });
      shots = shots.filter(function (s) { return !s.dead; });
      rings.forEach(function (r) { r.r += r.sp * dt; var dd = dist(P.x, P.y, r.x, r.y); if (!r.hit && Math.abs(dd - r.r) < 8) { r.hit = true; hurt(r.x, r.y); } if (r.r > r.max) r.dead = true; });
      rings = rings.filter(function (r) { return !r.dead; });
      zones.forEach(function (z) {
        z.t += dt;
        if (z.k === 'drop' && !z.done && z.t >= z.at) {
          z.done = true; z.life = 0.25; K.burst(z.x, z.y, z.kind === 'icicle' ? '#e9fbff' : z.kind === 'fire' ? '#ffb13b' : '#a6a6ae', 10, 150); ctx.fx('crumble');
          if (dist(P.x, P.y - 4, z.x, z.y) < z.r + 6) hurt(z.x, z.y);
          if (z.kind === 'fire' && B.d.lava) puddles.push({ x: z.x, y: z.y, r: 15, t: 0, life: 2.2 });
        }
        if ((z.k === 'col' || z.k === 'row') && !z.done && z.t >= z.at) {
          z.done = true; z.life = 0.3; c.shake = 0.15; ctx.fx('boom');
          if ((z.k === 'col' && Math.abs(P.x - z.x) < z.w / 2 + 5) || (z.k === 'row' && Math.abs(P.y - 6 - z.y) < z.w / 2 + 5)) hurt(z.k === 'col' ? z.x : P.x, z.k === 'row' ? z.y : P.y);
        }
        if (z.done) { z.life -= dt; if (z.life <= 0) z.dead = true; }
        else if ((z.k === 'circle' || z.k === 'line') && z.t >= z.at) z.dead = true;
      });
      zones = zones.filter(function (z) { return !z.dead; });
      tnts.forEach(function (t) {
        t.t += dt;
        if (!t.done && t.t >= t.fly + t.fuse) {
          t.done = true; t.dead = true; c.shake = 0.3; ctx.fx('boom'); c.buzz([40, 20, 40]); K.burst(t.x, t.y, '#ffb13b', 18, 220); K.burst(t.x, t.y, '#fff', 8, 160);
          if (dist(P.x, P.y - 4, t.x, t.y) < t.r) hurt(t.x, t.y);
        }
      });
      tnts = tnts.filter(function (t) { return !t.dead; });
      puddles.forEach(function (p) { p.t += dt; if (p.t > 0.4 && p.t < p.life && dist(P.x, P.y, p.x, p.y) < p.r - 4) hurt(p.x, p.y); });
      puddles = puddles.filter(function (p) { return p.t < p.life; });
      // minions chase the hero
      mins.forEach(function (m) {
        if (m.flash > 0) m.flash -= dt;
        if (m.spawn > 0) { m.spawn -= dt; return; }
        var mx = P.x - m.x, my = P.y - m.y, ml = Math.hypot(mx, my) || 1;
        m.x += mx / ml * m.sp * dt; m.y += my / ml * m.sp * dt; m.face = Math.abs(mx) > Math.abs(my) ? (mx > 0 ? 3 : 1) : (my > 0 ? 2 : 0);
        if (ml < m.r + 8) hurt(m.x, m.y);
      });
      // crystal orbs circle the guardian and spit shards
      orbs.forEach(function (o) { o.a += dt * 1.0; o.fire -= dt; if (o.fire <= 0 && B.state !== 'dead') { o.fire = 4.2 - phase() * 0.9; var p = orbPos(o); shoot(p.x, p.y, toHero(p.x, p.y), 95, 'crystal', 4); } });
      // pick-ups (the Gem Magnet pulls them in)
      drops.forEach(function (d2) {
        d2.t += dt; var dd2 = dist(P.x, P.y - 6, d2.x, d2.y);
        if (dd2 < G.magnet + 30 && dd2 > 1) { var pull = G.magnet > 20 ? 160 : 60; d2.x += (P.x - d2.x) / dd2 * pull * dt; d2.y += (P.y - 6 - d2.y) / dd2 * pull * dt; }
        if (dd2 < 14) {
          d2.dead = true;
          if (d2.k === 'heart') { if (c.lives < maxLives()) { c.lives++; K.pop(P.x, P.y - 28, '+1 HEART', '#ff7a6a'); ctx.fx('extralife'); } else { c.add(100, P.x, P.y - 24); ctx.fx('gem'); } }
          else c.ore(d2.k, P.x, P.y - 24);
        }
        if (d2.t > 12) d2.dead = true;
      });
      drops = drops.filter(function (d2) { return !d2.dead; });
    }
    function heroMove(dt) {
      if (P.inv > 0) P.inv -= dt; if (P.swing > 0) P.swing -= dt; if (P.swingCd > 0) P.swingCd -= dt; if (P.dashCd > 0) P.dashCd -= dt;
      var h = ctx.held || {}, mx = 0, my = 0;
      if (h.dir >= 0) { mx = h.dx; my = h.dy; }
      else if (c.touching && mode === 'fight') { var tx = c.tx - P.x, ty = c.ty + 6 - P.y, tl = Math.hypot(tx, ty); if (tl > 6) { mx = tx / tl; my = ty / tl; } }
      if (mode === 'intro') { mx = 0; my = 0; }
      if (P.dash > 0) { P.dash -= dt; P.x += P.dvx * dt; P.y += P.dvy * dt; if (Math.random() < 0.6) K.burst(P.x, P.y, '#d8cbb0', 1, 30); }
      else { P.x += mx * G.speed * dt; P.y += my * G.speed * dt; }
      P.moving = Math.hypot(mx, my) > 0.1 || P.dash > 0;
      if (P.moving) { P.anim += dt; if (P.swing <= 0 && P.dash <= 0 && Math.hypot(mx, my) > 0.1) P.face = Math.abs(mx) > Math.abs(my) ? (mx > 0 ? 3 : 1) : (my > 0 ? 2 : 0); }
      inArena(P, 10); if (P.y < AY0 + 18) P.y = AY0 + 18;
    }
    function petMove(dt) {
      if (!pet.on) return;
      var tx = B && B.state !== 'dead' && B.state !== 'intro' ? B.x + (B.x < P.x ? B.r + 6 : -B.r - 6) : P.x - 20, ty = B && B.state !== 'dead' && B.state !== 'intro' ? B.y : P.y + 4;
      pet.follow(tx, ty, dt, { dist: 6, speed: 95, snap: 400 });
      petBite -= dt;
      if (petBite <= 0 && B && B.alpha > 0.3 && dist(pet.x, pet.y, B.x, B.y) < B.r + 22) {
        petBite = 2.4;
        if (damage(1, B.x, B.y - B.r, false, true)) { pet.bark(c.pick(['GRR!', 'CHOMP!', 'WOOF!'])); pet.hop(); }
      }
    }

    // ---------- floor picker (v5.1: Boss Rush row on top, weapons underneath) ----------
    var ROW = 27, LIST_Y = 48, RUSH = BOSSES.length + 1, SLOT_Y = 357, SLOT_W = 54, SLOT_H = 34, SLOT_X = 15;
    function rowY(f) { return LIST_Y + (RUSH - f) * ROW; }   // the Boss Rush at the top, floor 10 under it, floor 1 at the bottom
    function rushOpen() { return TW.top >= BOSSES.length; }
    function startFloor(f) {
      if (f === RUSH) { startRush(); return; }
      if (!unlocked(f)) { ctx.fx('nope'); c.say('LOCKED', 'BEAT FLOOR ' + (f - 1) + ' FIRST', 1.4); return; }
      ctx.fx('click'); begin(f);
    }
    function slotX(i) { return SLOT_X + i * (SLOT_W + 5); }
    function pickWeapon(w) {
      if (!hasWeapon(TW, w)) { ctx.fx('nope'); c.say('LOCKED', w.rush ? 'CLEAR THE BOSS RUSH' : 'BEAT FLOOR ' + w.floor, 1.4); return; }
      WPN = w; WS = wstats(G, w.id); TW.weapon = w.id;
      if (TW.seen.indexOf(w.id) < 0) TW.seen.push(w.id);
      ctx.fx('click');
    }
    function cycleWeapon(step) {
      var own = WEAPONS.filter(function (w) { return hasWeapon(TW, w); }), i = own.indexOf(WPN);
      if (own.length > 1) pickWeapon(own[(i + step + own.length) % own.length]);
    }
    function wIcon(g, w, x, y, s) {   // a weapon picture, s = size in pixels
      var img = w.id === 'pick' ? tex.picks[G.pick] : wsprite(w.id);
      g.drawImage(img, Math.round(x), Math.round(y), s, s);
    }
    function drawPicker(g) {
      g.fillStyle = '#16122a'; g.fillRect(0, 0, W, H);
      var st = tex.blocks[T.STONE].top;
      for (var y = 22; y < H; y += 20) for (var x = 0; x < W; x += 20) g.drawImage(st, 0, 0, 16, 16, x, y, 20, 20);
      g.fillStyle = 'rgba(12,8,22,0.72)'; g.fillRect(0, 22, W, H - 22);
      c.ctext(g, 'BOSS TOWER', W / 2, 30, 2, '#ffe680');
      var blink = Math.floor(c.time * 3) % 2;
      for (var f = RUSH; f >= 1; f--) {
        var y0 = rowY(f), isSel = f === sel, isRush = f === RUSH, open = isRush ? rushOpen() : unlocked(f), done = isRush ? TW.rushWins > 0 : f <= TW.top;
        g.fillStyle = isSel ? 'rgba(255,230,128,0.22)' : isRush && open ? 'rgba(196,54,31,0.32)' : 'rgba(0,0,0,0.35)'; g.fillRect(12, y0, W - 24, ROW - 3);
        if (isSel) { g.fillStyle = '#ffe680'; g.fillRect(12, y0, W - 24, 2); g.fillRect(12, y0 + ROW - 5, W - 24, 2); g.fillRect(12, y0, 2, ROW - 3); g.fillRect(W - 14, y0, 2, ROW - 3); }
        var sub, name;
        if (isRush) {
          name = 'BOSS RUSH';
          sub = done ? 'CLEARED x' + TW.rushWins + ' - ' + mmss(TW.rush) : open ? (TW.rushFar ? 'ALL 10 IN A ROW - BEST ' + TW.rushFar + '/10' : 'ALL 10 BOSSES IN A ROW') : 'BEAT FLOOR 10 TO OPEN';
          if (TW.nmWins > 0) { name = 'RUSH'; sub = mmss(TW.rush); }   // v6.2: two chips on this row, so keep the text short
          if (open) { drawBossArt(g, tex, T, BOSSES[0], 28, y0 + 22, 16, c.time, 2); drawBossArt(g, tex, T, BOSSES[BOSSES.length - 1], 58, y0 + 22, 14, c.time + 3, 2); }
          else { g.fillStyle = '#000'; g.fillRect(48, y0 + 3, 20, 19); c.ctext(g, '?', 58, y0 + 6, 2, '#6a6274'); }
        } else {
          var b = BOSSES[f - 1]; name = open ? b.name : '? ? ?';
          sub = done ? 'BEATEN x' + (TW.wins[f - 1] || 1) + ' - BEST ' + (TW.fast[f - 1] || 0) + 'S' : open ? 'NOT BEATEN YET' : 'LOCKED';
          c.text(g, String(f), 20, y0 + 5, 2, open ? '#fff' : '#6a6274');
          if (open) drawBossArt(g, tex, T, b, 58, y0 + 22, b.art === 'golem' ? 16 : 18, c.time + f, 2);
          else { g.fillStyle = '#000'; g.fillRect(48, y0 + 3, 20, 19); c.ctext(g, '?', 58, y0 + 6, 2, '#6a6274'); }
        }
        c.text(g, name, 80, y0 + 4, 1, open ? (isRush ? '#ffb13b' : '#fff') : '#6a6274');
        c.text(g, sub, 80, y0 + 14, 1, done ? '#7dff8a' : open ? '#ffe680' : '#6a6274');
        if (isRush && TW.rushWins > 0) {      // v5.30 Nightmare chip on the Boss Rush row
          g.fillStyle = '#1a0a10'; g.fillRect(W - 104, y0 + 2, 88, ROW - 7); g.fillStyle = blink ? '#a3122a' : '#7a0e20'; g.fillRect(W - 102, y0 + 4, 84, ROW - 11);
          c.ctext(g, 'NIGHTMARE', W - 60, y0 + 5, 1, '#fff'); c.ctext(g, TW.nm ? 'BEST ' + mmss(TW.nm) : TW.nmFar ? TW.nmFar + '/10' : 'TAP HERE', W - 60, y0 + 13, 1, '#ffb0b8');
        }
        if (isRush && TW.nmWins > 0) {      // v6.2 Endless chip, left of the Nightmare one
          g.fillStyle = '#0a0a1a'; g.fillRect(W - 196, y0 + 2, 88, ROW - 7); g.fillStyle = blink ? '#4a2ab0' : '#35208a'; g.fillRect(W - 194, y0 + 4, 84, ROW - 11);
          c.ctext(g, 'ENDLESS', W - 152, y0 + 5, 1, '#fff'); c.ctext(g, TW.endBest ? 'BEST ' + TW.endBest : 'TAP HERE', W - 152, y0 + 13, 1, '#c9b8ff');
        }
        if (isRush && TW.rushWins > 0) {}
        else if (done) trophy(g, W - 36, y0 + 4, 1);
        else if (open && blink) c.text(g, 'GO!', W - 44, y0 + 6, 2, '#ffe680');
      }
      // weapons
      c.ctext(g, 'WEAPON: ' + WPN.name + ' - ' + WPN.desc, W / 2, SLOT_Y - 10, 1, '#fff');
      WEAPONS.forEach(function (w, i) {
        var x0 = slotX(i), own = hasWeapon(TW, w), on = w === WPN;
        g.fillStyle = on ? 'rgba(255,230,128,0.25)' : 'rgba(0,0,0,0.4)'; g.fillRect(x0, SLOT_Y, SLOT_W, SLOT_H);
        if (on) { g.fillStyle = '#ffe680'; g.fillRect(x0, SLOT_Y, SLOT_W, 2); g.fillRect(x0, SLOT_Y + SLOT_H - 2, SLOT_W, 2); g.fillRect(x0, SLOT_Y, 2, SLOT_H); g.fillRect(x0 + SLOT_W - 2, SLOT_Y, 2, SLOT_H); }
        if (own) {
          wIcon(g, w, x0 + SLOT_W / 2 - 12, SLOT_Y + 2, 24);
          c.ctext(g, w.short, x0 + SLOT_W / 2, SLOT_Y + 26, 1, on ? '#ffe680' : '#fff');
          if (TW.seen.indexOf(w.id) < 0 && blink) { g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(x0 + SLOT_W / 2 - 12, SLOT_Y + 2, 24, 10); c.ctext(g, 'NEW', x0 + SLOT_W / 2, SLOT_Y + 3, 1, '#7dff8a'); }
        } else {
          g.globalAlpha = 0.25; wIcon(g, w, x0 + SLOT_W / 2 - 12, SLOT_Y + 2, 24); g.globalAlpha = 1;
          c.ctext(g, w.rush ? 'RUSH' : 'FLOOR ' + w.floor, x0 + SLOT_W / 2, SLOT_Y + 26, 1, '#6a6274');
        }
      });
      var gy = SLOT_Y + SLOT_H + 5;
      c.ctext(g, 'DAMAGE ' + WS.dmg + '   HEARTS ' + G.hearts + (G.shield ? '   SHIELD ' + G.shield : ''), W / 2, gy, 1, '#c9ccd4');
      var tips = ['TAP A FLOOR TO FIGHT!', 'TAP A WEAPON TO PICK IT!', 'CRAFT GEAR TO HIT HARDER!'];
      c.ctext(g, tips[Math.floor(c.time / 1.5) % 3], W / 2, gy + 11, 1, '#ffe680');
    }
    function trophy(g, x, y, s) {
      g.fillStyle = '#9c7410'; g.fillRect(x + 2 * s, y + 13 * s, 12 * s, 3 * s);
      g.fillStyle = '#f7c936'; g.fillRect(x + 3 * s, y, 10 * s, 7 * s); g.fillRect(x + 5 * s, y + 7 * s, 6 * s, 2 * s); g.fillRect(x + 7 * s, y + 9 * s, 2 * s, 4 * s);
      g.fillRect(x, y + s, 3 * s, 2 * s); g.fillRect(x + 13 * s, y + s, 3 * s, 2 * s); g.fillRect(x, y + s, s, 4 * s); g.fillRect(x + 15 * s, y + s, s, 4 * s);
      g.fillStyle = '#fff0a0'; g.fillRect(x + 4 * s, y + s, 2 * s, 4 * s);
    }

    // ---------- drawing the fight ----------
    function drawZone(g, z) {
      var f = Math.max(0, Math.min(1, z.t / z.at)), pulse = 0.25 + 0.2 * Math.abs(Math.sin(c.time * 10));
      if (z.k === 'circle') {
        g.globalAlpha = pulse; g.fillStyle = '#ff3b2f'; g.beginPath(); g.arc(z.x, z.y, z.r, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 0.55; g.beginPath(); g.arc(z.x, z.y, z.r * f, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1; g.strokeStyle = '#ff7a6a'; g.lineWidth = 2; g.beginPath(); g.arc(z.x, z.y, z.r, 0, Math.PI * 2); g.stroke();
      } else if (z.k === 'line') {
        g.save(); g.translate(z.x, z.y); g.rotate(z.a);
        g.globalAlpha = pulse; g.fillStyle = '#ff3b2f'; g.fillRect(0, -z.w / 2, z.len, z.w);
        g.globalAlpha = 0.9; g.fillStyle = '#ff7a6a'; for (var i = 1; i < 6; i++) { var ax = i * 60 + (c.time * 120) % 60; g.beginPath(); g.moveTo(ax, -9); g.lineTo(ax + 12, 0); g.lineTo(ax, 9); g.fill(); }
        g.restore(); g.globalAlpha = 1;
      } else if (z.k === 'drop') {
        if (z.done) { g.globalAlpha = Math.max(0, z.life / 0.25); g.fillStyle = z.kind === 'fire' ? '#ffb13b' : '#fff'; g.beginPath(); g.arc(z.x, z.y, z.r + 4, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; return; }
        if (z.t < 0) return;
        g.globalAlpha = 0.25 + 0.45 * f; g.fillStyle = '#000'; g.beginPath(); g.ellipse(z.x, z.y, z.r * (0.4 + 0.6 * f), z.r * (0.3 + 0.45 * f), 0, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1; g.strokeStyle = '#ff7a6a'; g.lineWidth = 1; g.beginPath(); g.arc(z.x, z.y, z.r, 0, Math.PI * 2); g.stroke();
        // the falling thing
        var fy = z.y - (1 - f) * 220;
        if (z.kind === 'icicle') { g.fillStyle = '#bff0ff'; g.beginPath(); g.moveTo(z.x - 6, fy - 18); g.lineTo(z.x + 6, fy - 18); g.lineTo(z.x, fy); g.fill(); g.fillStyle = '#fff'; g.fillRect(z.x - 2, fy - 16, 2, 8); }
        else if (z.kind === 'fire') { g.fillStyle = '#ff6a2a'; g.fillRect(z.x - 7, fy - 14, 14, 14); g.fillStyle = '#ffd36a'; g.fillRect(z.x - 4, fy - 11, 8, 8); }
        else c.block(g, T.COBBLE, z.x - 8, fy - 16, 16);
      } else if (z.k === 'col' || z.k === 'row') {
        var vert = z.k === 'col';
        if (z.done) {
          g.globalAlpha = Math.max(0, z.life / 0.3); g.fillStyle = '#fff7c2';
          if (vert) g.fillRect(z.x - z.w / 2, AY0, z.w, AY1 - AY0); else g.fillRect(AX0, z.y - z.w / 2, AX1 - AX0, z.w);
          g.fillStyle = '#f2c230'; if (vert) g.fillRect(z.x - 3, AY0, 6, AY1 - AY0); else g.fillRect(AX0, z.y - 3, AX1 - AX0, 6);
          g.globalAlpha = 1; return;
        }
        if (z.t < 0) return;
        g.globalAlpha = 0.15 + 0.35 * f * (0.6 + 0.4 * Math.abs(Math.sin(c.time * 14))); g.fillStyle = '#f2c230';
        if (vert) g.fillRect(z.x - z.w / 2, AY0, z.w, AY1 - AY0); else g.fillRect(AX0, z.y - z.w / 2, AX1 - AX0, z.w);
        g.globalAlpha = 1;
      }
    }
    function drawShot(g, s) {
      var col = SHOT_COL[s.kind] || SHOT_COL.rock, r = s.r;
      g.fillStyle = col[0]; g.fillRect(Math.round(s.x - r - 1), Math.round(s.y - r - 1), r * 2 + 2, r * 2 + 2);
      g.fillStyle = col[1]; g.fillRect(Math.round(s.x - r + 1), Math.round(s.y - r + 1), r * 2 - 2, r * 2 - 2);
      if (s.kind === 'fire' && Math.floor(s.t * 12) % 2) { g.fillStyle = '#fff'; g.fillRect(Math.round(s.x - 1), Math.round(s.y - 1), 2, 2); }
    }
    function drawHero(g) {
      if (P.inv > 0 && P.dash <= 0 && Math.floor(c.time * 14) % 2) return;
      var view = ['up', 'left', 'down', 'right'][P.face], frame = P.moving ? 1 + Math.floor(P.anim * 8) % 2 : 0;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(Math.round(P.x - 8), Math.round(P.y - 1), 16, 3);
      if (P.face === 0) weapon(g);
      c.hero(g, P.x - 11, P.y - 22, 22, view, frame);
      if (P.face !== 0) weapon(g);
      if (P.shield > 0) { g.globalAlpha = 0.35 + 0.15 * Math.sin(c.time * 6); g.strokeStyle = '#7df9ff'; g.lineWidth = 2; g.beginPath(); g.arc(P.x, P.y - 11, 15, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
    }
    function weapon(g) {
      var img = WPN.id === 'pick' ? tex.picks[G.pick] : wsprite(WPN.id), ang = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][P.face];
      g.save(); g.translate(P.x, P.y - 10);
      if (WS.bow) {   // the bow points where the hero faces and kicks back a little when it shoots
        var kick = P.swing > 0 ? P.swing / WS.sw * 3 : 0;
        g.rotate(ang + Math.PI / 4); g.drawImage(img, 2 - kick, -14 + kick, 14, 14); g.restore(); return;
      }
      var sw = P.swing > 0 ? (1 - P.swing / WS.sw) : -0.15, a = ang - 1.1 + sw * 2.2, sz = WS.area ? 18 : 14;
      g.rotate(a + Math.PI / 4); g.drawImage(img, 3, -sz, sz, sz); g.restore();
      if (P.swing > 0 && !WS.area) { g.globalAlpha = 0.5 * (P.swing / WS.sw); g.strokeStyle = WS.fire ? '#ff8a1f' : '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(P.x, P.y - 10, 19, ang - 1.1, ang + 1.1); g.stroke(); g.globalAlpha = 1; }
    }
    function drawBoss(g) {
      var d = B.d, sz = d.art === 'golem' ? B.r * 1.7 : B.r * 2.4, wob = B.state === 'wind' ? Math.sin(c.time * 40) * 2 : 0;
      // shadow
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(B.x, B.y, B.r * (B.z > 0 ? 0.7 : 1), B.r * 0.35, 0, 0, Math.PI * 2); g.fill();
      if (B.state === 'dead' && Math.floor(c.time * 10) % 2) return;
      if (B.flash > 0 && Math.floor(c.time * 40) % 2) g.globalAlpha = 0.45;
      if (B.alpha < 1) g.globalAlpha = Math.min(g.globalAlpha, B.alpha);
      drawBossArt(g, tex, T, d, B.x + wob, B.y - B.z, sz, c.time, B.face, B.state === 'wind');
      g.globalAlpha = 1;
      if (B.alpha < 0.5 && d.art === 'mon') { var s = sz / 16; PCTex.drawEyes(g, Math.round(B.x - sz / 2), Math.round(B.y - B.z - sz), s, B.face, false); }   // the eyes always show
      if (B.state === 'stun') for (var i = 0; i < 3; i++) { var a = c.time * 5 + i * 2.1; c.text(g, '+', B.x + Math.cos(a) * B.r * 0.8 - 3, B.y - sz - 10 + Math.sin(a) * 4, 1, '#ffe680'); }
      if (B.angry && B.state !== 'dead' && Math.random() < 0.15) K.burst(B.x + c.rnd(-B.r, B.r), B.y - c.rnd(B.r, B.r * 2), '#ff5a4a', 1, 40);
    }
    function drawFight(g) {
      g.drawImage(arena(), 0, 0);
      puddles.forEach(function (p) { var f = p.t < 0.4 ? p.t / 0.4 : 1; g.globalAlpha = 0.85 * f * Math.min(1, (p.life - p.t) * 2); g.fillStyle = '#c4361f'; g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.7, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ff8a1f'; g.beginPath(); g.ellipse(p.x, p.y, p.r * 0.6, p.r * 0.4, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; });
      zones.forEach(function (z) { drawZone(g, z); });
      rings.forEach(function (r) { g.globalAlpha = Math.max(0.2, 1 - r.r / r.max); g.strokeStyle = '#ffe680'; g.lineWidth = 5; g.beginPath(); g.arc(r.x, r.y, r.r, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; });
      drops.forEach(function (d2) { var bob = Math.sin(d2.t * 5) * 2; if (d2.k === 'heart') g.drawImage(tex.heart[1], Math.round(d2.x - 7), Math.round(d2.y - 7 + bob), 14, 13); else c.oreIcon(g, d2.k, d2.x - 7, d2.y - 7 + bob, 14); });
      // everything with feet, sorted top to bottom
      var list = [{ y: P.y, fn: drawHero }, { y: B.y, fn: drawBoss }];
      mins.forEach(function (m) { list.push({ y: m.y + 8, fn: function (g2) { if (m.spawn > 0) g2.globalAlpha = 1 - m.spawn / 0.6; if (m.flash > 0 && Math.floor(c.time * 40) % 2) g2.globalAlpha = 0.4; c.mon(g2, m.kind, m.x - 9, m.y - 10, 18, m.face); g2.globalAlpha = 1; } }); });
      if (pet.on) list.push({ y: pet.y, fn: function (g2) { pet.draw(g2, pet.x, pet.y, 18); } });
      list.sort(function (a, b) { return a.y - b.y; }).forEach(function (o) { o.fn(g); });
      tnts.forEach(function (t) {
        var f = Math.min(1, t.t / t.fly); if (t.t < 0) return;
        var x = t.sx + (t.x - t.sx) * f, y = t.sy + (t.y - t.sy) * f - Math.sin(f * Math.PI) * 60;
        if (f >= 1) { var ff = Math.min(1, (t.t - t.fly) / t.fuse); g.globalAlpha = 0.18 + 0.25 * ff; g.fillStyle = '#ff3b2f'; g.beginPath(); g.arc(t.x, t.y, t.r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 0.5; g.beginPath(); g.arc(t.x, t.y, t.r * ff, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
        g.drawImage(tex.tnt[f >= 1 && Math.floor(t.t * (6 + t.t * 4)) % 2 ? 1 : 0], Math.round(x - 9), Math.round(y - 14), 18, 18);
      });
      orbs.forEach(function (o) { var p = orbPos(o); g.drawImage(tex.crystal, Math.round(p.x - 7), Math.round(p.y - 9), 14, 17); });
      shots.forEach(function (s) { drawShot(g, s); });
      booms.forEach(function (b) { g.globalAlpha = Math.max(0, 1 - b.t / 0.28); g.strokeStyle = '#e6e0d0'; g.lineWidth = 4; g.beginPath(); g.ellipse(b.x, b.y, b.r, b.r * 0.75, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; });
      arrows.forEach(function (ar) {
        g.save(); g.translate(Math.round(ar.x), Math.round(ar.y)); g.rotate(ar.a);
        g.fillStyle = '#9c6a35'; g.fillRect(-9, -1, 11, 2);
        g.fillStyle = ar.crit ? '#7df9ff' : '#c9ccd4'; g.fillRect(2, -2, 3, 4); g.fillRect(5, -1, 1, 2);
        g.fillStyle = '#fff'; g.fillRect(-11, -3, 3, 2); g.fillRect(-11, 1, 3, 2);
        g.restore();
      });
      // boss health bar
      var bw = W - 20, f2 = B.hp / B.max;
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(8, 24, bw + 4, 18);
      g.fillStyle = '#3a2d36'; g.fillRect(10, 33, bw, 7);
      g.fillStyle = B.angry ? '#ff5a4a' : '#ff8a1f'; g.fillRect(10, 33, Math.round(bw * f2), 7);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(10, 33, Math.round(bw * f2), 2);
      c.text(g, B.d.name, 12, 25, 1, '#fff');
      if (P.shield > 0) c.text(g, 'SHIELD ' + P.shield, W - 12 - PCTex.textWidth('SHIELD ' + P.shield, 1), 25, 1, '#7df9ff');
      if (orbs.length) c.ctext(g, 'SMASH THE CRYSTALS!', W / 2, AY1 - 14, 1, '#e8d6ff');
      if (rush && rush.msgT > 0 && rush.diff != null) {     // v5.54 split vs the saved run, under the boss bar for a few seconds
        var sm = (rush.diff <= 0 ? 'AHEAD ' : 'BEHIND ') + fmtDiff(rush.diff) + 'S', sw = PCTex.textWidth(sm, 2) + 16;
        g.globalAlpha = Math.min(1, rush.msgT); g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(W / 2 - sw / 2, AY0 + 214, sw, 22);
        c.ctext(g, sm, W / 2, AY0 + 218, 2, rush.diff <= 0 ? '#7dff8a' : '#ff6a6a'); g.globalAlpha = 1;
      }
      if (tipT > 0 && B.d.tip) { g.globalAlpha = Math.min(1, tipT); g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(14, AY1 - 34, W - 28, 26); B.d.tip.forEach(function (l, i) { c.ctext(g, l, W / 2, AY1 - 30 + i * 11, 1, '#ffe680'); }); g.globalAlpha = 1; }
    }

    function beaten() { return floor - (B && B.hp > 0 ? 1 : 0); }
    return {
      lines: function () {
        if (mode === 'pick') return [];
        if (rush && rush.end) return [['Bosses beaten', rush.n], ['Endless best', TW.endBest], ['Loop', endLoop() + 1], ['Run time', mmss(rush.t)]];
        if (rush) return [['Bosses beaten', beaten() + ' / ' + BOSSES.length]].concat(B && B.hp > 0 ? [['Rush time', mmss(rush.t)]] : [], rush.diff != null && B && B.hp > 0 ? [['Vs saved splits', (rush.diff <= 0 ? 'ahead ' : 'behind ') + fmtDiff(rush.diff) + 's at boss ' + rush.splits.length]] : []);
        return [['Floor', floor], ['Damage dealt', dealt]];
      },
      label: function () { return mode === 'pick' ? 'TOWER' : rush && rush.end ? 'ENDLESS ' + (rush.n + 1) : rush ? (rush.nm ? 'NIGHTMARE ' : 'RUSH ') + floor + '/' + BOSSES.length : 'FLOOR ' + floor; },
      over: function (won) { return won || mode === 'pick' ? null : lose(); },
      update: update,
      draw: function (g) { if (mode === 'pick') drawPicker(g); else drawFight(g); },
      a: function () { if (mode === 'pick') startFloor(sel); else swing(); },
      b: function () { if (mode === 'pick') return; dash(); },
      dir: function (d) {
        if (mode !== 'pick') return;
        if (d === 0 && sel < RUSH && (sel + 1 === RUSH ? rushOpen() : unlocked(sel + 1))) { sel++; ctx.fx('click'); }
        else if (d === 2 && sel > 1) { sel--; ctx.fx('click'); }
        else if (d === 1) cycleWeapon(-1);
        else if (d === 3) cycleWeapon(1);
      },
      tap: function (x, y) {
        if (mode !== 'pick') return;
        if (y >= SLOT_Y && y < SLOT_Y + SLOT_H) { for (var i = 0; i < WEAPONS.length; i++) if (x >= slotX(i) && x < slotX(i) + SLOT_W) { pickWeapon(WEAPONS[i]); return; } return; }
        for (var f = 1; f <= RUSH; f++) { var y0 = rowY(f); if (y >= y0 && y < y0 + ROW) { if (f === RUSH ? rushOpen() : unlocked(f)) sel = f; if (f === RUSH && TW.rushWins > 0 && x > W - 108) { startRush(false, true); return; } if (f === RUSH && TW.nmWins > 0 && x > W - 196 && x <= W - 108) { startRush(false, 'end'); return; } startFloor(f); return; } }
      },
      _s: function () { return { mode: mode, P: P, B: B, shots: shots, rings: rings, zones: zones, mins: mins, tnts: tnts, puddles: puddles, orbs: orbs, drops: drops, arrows: arrows, G: G, WS: WS, WPN: WPN, rush: rush, floor: floor, fightT: fightT, AX0: AX0, AY0: AY0, AX1: AX1, AY1: AY1, orbPos: orbPos }; },
      _begin: begin,
      _rush: function (nm) { startRush(true, nm); },   // nm: true = Nightmare, 'end' = Endless
      _pick: function (id) { pickWeapon(wdef(id)); }
    };
  }

  var DEF = {
    id: 'bosstower', name: 'Boss Tower', cat: 'tower', special: true, lives: 3, w: 320, h: 420, music: 'title',
    blurb: 'Ten floors, ten bosses! Dodge their attacks and swing your pickaxe.',
    controls: { dpad: true, a: 'SWING', b: 'DASH' }, pet: [-99, -99], noLevel: true,
    thumb: function (g, w, h, tex, T) { thumb(g, w, h, tex, T, null); },
    make: make
  };
  // the hub card: the tower's next boss looming over the hero
  function thumb(g, w, h, tex, T, save) {
    var top = save ? tower(save).top : 0, b = BOSSES[Math.min(BOSSES.length - 1, top)];
    g.fillStyle = '#16122a'; g.fillRect(0, 0, w, h);
    var st = tex.blocks[T.STONE].top;
    for (var y = 0; y < h; y += 8) for (var x = 0; x < 30; x += 8) g.drawImage(st, 0, 0, 16, 16, x, y, 8, 8);
    for (var y2 = 0; y2 < h; y2 += 8) for (var x2 = w - 30; x2 < w; x2 += 8) g.drawImage(st, 0, 0, 16, 16, x2, y2, 8, 8);
    g.fillStyle = 'rgba(12,8,22,0.45)'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 5; i++) { g.fillStyle = '#ffd36a'; g.fillRect(10 + (i % 2) * 6, 4 + i * 8, 3, 3); g.fillRect(w - 16 - (i % 2) * 6, 4 + i * 8, 3, 3); }
    g.fillStyle = 'rgba(255,59,47,0.35)'; g.beginPath(); g.ellipse(w / 2, h - 7, 20, 5, 0, 0, Math.PI * 2); g.fill();
    drawBossArt(g, tex, T, b, w / 2, h - 6, b.art === 'golem' ? 18 : 28, 0, 2);
    g.drawImage(PCTex.hero(save ? save.look : PCTex.LOOK_DEFAULT).up[0], 34, h - 18, 16, 16);
    var wp = save ? weaponOf(save) : WEAPONS[0];
    g.drawImage(wp.id === 'pick' ? tex.picks[save ? Math.min(4, (save.up && save.up.pick) || 0) : 0] : wsprite(wp.id), 44, h - 22, 10, 10);
  }

  return {
    ENDLESS: ENDLESS, endScale: endScale, endOrder: endOrder, endBoss: endBoss, splitDiff: splitDiff, fmtDiff: fmtDiff, keepSplits: keepSplits, NIGHTMARE: NIGHTMARE, DEF: DEF, BOSSES: BOSSES, WEAPONS: WEAPONS, chest: chest, gear: gear, tower: tower, thumb: thumb, weapon: weaponOf, hasWeapon: hasWeapon, wstats: wstats,
    open: function () { queued = null; PCCab.start('bosstower'); },
    floor: function (save) { return tower(save).top; },
    _queue: function (f) { queued = f; }
  };
})();
if (typeof PCMini !== 'undefined') PCMini.reg(PCBoss.DEF);
if (typeof module !== 'undefined') module.exports = PCBoss;
