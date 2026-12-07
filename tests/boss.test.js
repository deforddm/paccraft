// Boss Tower (v5.0) headless tests: every floor loads, a bot can climb it, fights end, nothing throws.
// Uses the real PCMini framework + bosstower.js with a no-op canvas. Run: node tests/boss.test.js [--report]
'use strict';
const Wd = require('../src/world.js');
const T = Wd.TILE;
const noop = () => {};
const g2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : noop), set: (o, k, v) => { o[k] = v; return true; } });
const fakeCanvas = () => ({ width: 16, height: 16, getContext: () => g2d });
global.window = { PCWorld: Wd };
global.PCWorld = Wd;
const heroSet = { up: [1, 1, 1], down: [1, 1, 1], left: [1, 1, 1], right: [1, 1, 1] };
global.PCTex = {
  drawText: noop, textWidth: (s, sz) => String(s).length * 6 * (sz || 1), mk: fakeCanvas, hero: () => heroSet, drawEyes: noop,
  LOOK_DEFAULT: {}, wolf: () => ({ up: [1, 1, 1, 1], down: [1, 1, 1, 1], left: [1, 1, 1, 1], right: [1, 1, 1, 1] })
};
global.PCQuest = { MEDALS: {} };
const defs = {};
global.PCCab = { register: d => { defs[d.id] = d; }, kit: () => ({ burst: noop, pop: noop, tick: noop, draw: noop, banner: noop, hearts: noop, clear: noop }), start: noop };
const vm = require('vm'), fs = require('fs'), path = require('path');
const load = f => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), { filename: f });
load('src/pet.js'); load('src/mini.js'); load('src/games/bosstower.js');

let fails = 0;
function ok(c, msg) { if (!c) { fails++; console.log('FAIL', msg); } }

const blocks = {}; Object.values(T).forEach(v => { blocks[v] = { top: 1 }; });
const tex = { blocks, mons: { rumble: [1, 1], sly: [1, 1], frost: [1, 1], mudge: [1, 1], fright: [1, 1], flash: [1, 1] }, picks: [1, 1, 1, 1, 1], heart: [1, 1], tnt: [1, 1], crystal: 1, ores: { coal: 1, iron: 1, gold: 1, diamond: 1, ember: 1 } };

function newSave(up, pet) {
  return { up: Object.assign({ pick: 0, boots: 0, hearts: 0, power: 0, magnet: 0, bag: 0, armor: 0 }, up || {}), ores: { coal: 0, iron: 0, gold: 0, diamond: 0, ember: 0 }, hats: ['miner', 'cap', 'none'], look: { pet: pet || 'none' }, hi: {}, stats: {}, tower: null };
}

// one fight on `floor`; returns { win, secs, info }
function fight(save, floor, skill, maxSecs) {
  let info = null;
  const held = { dir: -1, dx: 0, dy: 0 };
  const ctx = { tex, save, held, look: save.look, A: { startMusic: noop }, fx: noop, buzz: noop, score: noop, toast: noop,
    addOre: (k, n) => { save.ores[k] = (save.ores[k] || 0) + n; }, over: i => { info = i; }, pet: PCPet.make(save.look, noop) };
  const inst = defs.bosstower.create(ctx);
  const game = inst.game, c = inst.S;
  inst.start();
  game._begin(floor);
  const dt = 1 / 60;
  let t = 0, react = skill.react, dashCd = 0, aim = { x: 0, y: 0 }, think = 0, mv = [0, 0];
  while (!info && t < maxSecs) {
    const s = game._s();
    think -= dt;
    if (think <= 0 && s.mode === 'fight') {
      think = skill.think;
      mv = choose(s, skill);
    }
    if (s.mode === 'fight') {
      held.dir = mv[0] || mv[1] ? 0 : -1; held.dx = mv[0]; held.dy = mv[1];
      // swing when something is in reach
      const B = s.B, P = s.P;
      const near = (Math.hypot(P.x - B.x, P.y - 8 - (B.y - B.r)) < B.r + 34 && B.state !== 'dead') || s.mins.some(m => Math.hypot(P.x - m.x, P.y - m.y) < 30) || s.orbs.some(o => { const q = s.orbPos(o); return Math.hypot(P.x - q.x, P.y - 8 - q.y) < 34; });
      const want = near && Math.random() < skill.swing;
      if (want && !c.a) inst.input({ type: 'a', down: true }); else if (!want && c.a) inst.input({ type: 'a', down: false });
      dashCd -= dt;
      if (mv[2] && dashCd <= 0 && Math.random() < skill.dash) { inst.input({ type: 'b', down: true }); inst.input({ type: 'b', down: false }); dashCd = 0.9; }
    }
    inst.update(dt);
    if (t % 1 < dt) inst.draw(g2d);
    t += dt;
  }
  const end = game._s();
  return { win: !!(info && info.win), secs: t, info, lives: c.lives, bhp: end.B ? end.B.hp / (end.B.max || end.B.d.hp) : 0, orbs: end.orbs ? end.orbs.length : 0 };
}

// how dangerous is standing at (x, y) soon?
const seenMap = new WeakMap();
function noticed(o, skill) { if (!seenMap.has(o)) seenMap.set(o, Math.random() >= (skill.miss || 0)); return seenMap.get(o); }
function danger(s, x, y, skill) {
  const P = s.P, B = s.B; let d = 0;
  const seen = z => z.t >= skill.react * (z.at || 1) * 0.6 || z.t >= skill.react;
  s.zones.forEach(z => {
    if (z.done || z.t < 0 || !seen(z) || !noticed(z, skill)) return;
    if (z.k === 'circle' && Math.hypot(x - z.x, y - z.y) < z.r + 12) d += 50;
    else if (z.k === 'drop' && Math.hypot(x - z.x, y - 4 - z.y) < z.r + 10) d += 40;
    else if (z.k === 'col' && Math.abs(x - z.x) < z.w / 2 + 9) d += 40;
    else if (z.k === 'row' && Math.abs(y - 6 - z.y) < z.w / 2 + 9) d += 40;
    else if (z.k === 'line') { const ux = Math.cos(z.a), uy = Math.sin(z.a), rx = x - z.x, ry = y - z.y, along = rx * ux + ry * uy, perp = Math.abs(-rx * uy + ry * ux); if (along > -10 && perp < z.w / 2 + 14) d += 45; }
  });
  if (B.state === 'wind' && B.next === 'slam' && (s.floor >= 3 || B.angry)) { const z = s.zones.find(q => q.boss); if (z && noticed(z, skill) && Math.hypot(x - B.x, y - B.y) < B.r + 128) d += 20; }
  if (B.state === 'charge') { const rx = x - B.x, ry = y - B.y, along = rx * B.cdx + ry * B.cdy, perp = Math.abs(-rx * B.cdy + ry * B.cdx); if (along > -10 && perp < B.r + 14) d += 60; }
  s.tnts.forEach(t => { if (t.t >= t.fly * 0.5 && Math.hypot(x - t.x, y - 4 - t.y) < t.r + 10) d += 40; });
  s.puddles.forEach(p => { if (Math.hypot(x - p.x, y - p.y) < p.r + 4) d += 30; });
  s.shots.forEach(b => { if (b.t < skill.react * 0.5 || !noticed(b, skill)) return; for (let k = 0; k <= 4; k++) { const tt = k * 0.08, bx = b.x + b.vx * tt, by = b.y + b.vy * tt; if (Math.hypot(x - bx, y - 8 - by) < b.r + 10) { d += 30 - k * 4; break; } } });
  s.rings.forEach(r => { const dd = Math.hypot(x - r.x, y - r.y); if (dd > r.r - 6 && dd < r.r + r.sp * 0.25 + 10) d += 25; });
  s.mins.forEach(m => { if (m.spawn <= 0 && Math.hypot(x - m.x, y - m.y) < 26) d += 12; });
  return d;
}
function choose(s, skill) {
  const P = s.P, B = s.B, step = 20;
  // target: stand at swing reach from the boss (or the nearest crystal / minion)
  let tx = B.x, ty = B.y + B.r + 8, want = 0;
  if (s.orbs.length) { const q = s.orbPos(s.orbs[0]); tx = q.x; ty = q.y + 20; }
  else if (s.mins.length && s.mins.some(m => Math.hypot(P.x - m.x, P.y - m.y) < 70)) { const m = s.mins.reduce((a, b) => Math.hypot(P.x - a.x, P.y - a.y) < Math.hypot(P.x - b.x, P.y - b.y) ? a : b); tx = m.x; ty = m.y + 14; }
  let best = null;
  for (let k = -1; k < 16; k++) {
    const mx = k < 0 ? 0 : Math.cos(k * Math.PI / 8), my = k < 0 ? 0 : Math.sin(k * Math.PI / 8);
    const x = Math.max(s.AX0 + 10, Math.min(s.AX1 - 10, P.x + mx * step)), y = Math.max(s.AY0 + 18, Math.min(s.AY1 - 10, P.y + my * step));
    let score = danger(s, x, y, skill) * 10 + Math.hypot(x - tx, y - ty) * 0.5 + Math.random() * skill.noise;
    if (B.state === 'wind' || B.state === 'spin') score += Math.max(0, 70 - Math.hypot(x - B.x, y - B.y)) * 0.6;
    if (!best || score < best.score) best = { mx, my, score };
  }
  const here = danger(s, P.x, P.y, skill);
  return [best.mx, best.my, here >= 25 && best.score > 200];
}

const KID = { react: 0.5, think: 0.15, swing: 0.7, dash: 0.3, noise: 40, miss: 0.25 };
const GOOD = { react: 0.15, think: 0.05, swing: 1, dash: 0.9, noise: 4 };
const report = process.argv.includes('--report');
const N = report ? 30 : (process.argv.includes('--diag') ? 1 : 6);
const GEARS = { none: {}, some: { pick: 1, hearts: 1, boots: 1 }, max: { pick: 4, hearts: 2, boots: 4, power: 3, magnet: 1, armor: 2 } };

// --- 1. tower bookkeeping: chests, gear, save migration ---
const s0 = newSave(); PCBoss.tower(s0); ok(s0.tower.top === 0 && Array.isArray(s0.tower.wins), 'tower() fills in a fresh save');
ok(PCBoss.gear(newSave(GEARS.max)).dmg === 8 && PCBoss.gear(newSave()).dmg === 4, 'pickaxe tiers = 4 to 8 damage');
ok(PCBoss.gear(newSave()).hearts === 3 && PCBoss.gear(newSave({ hearts: 2 })).hearts === 5, 'extra hearts count');
for (let f = 1; f <= 10; f++) { const ch = PCBoss.chest(f); ok(ch.coal > 0 && ch.iron > 0, 'chest ' + f); }
ok(PCBoss.BOSSES.length === 10, 'ten bosses');

// --- 2. every floor: the good bot with max gear wins; fights end; win bookkeeping ---
const rows = [];
for (let f = 1; f <= 10; f++) {
  const res = {};
  for (const [gname, up] of Object.entries(report ? GEARS : { max: GEARS.max, none: GEARS.none })) for (const [sname, sk] of Object.entries({ kid: KID, good: GOOD })) {
    let wins = 0, secs = 0, wsecs = 0;
    for (let i = 0; i < N; i++) {
      const sv = newSave(up, i % 2 ? 'wolf' : 'none'); sv.tower = { top: f - 1, wins: [], fast: [] };
      const r = fight(sv, f, sk, 400);
      ok(r.info, 'floor ' + f + ' fight ended (' + gname + '/' + sname + ')');
      if (r.win) { wins++; wsecs += r.secs; ok(sv.tower.top === f, 'win records floor ' + f); ok(r.info.boss && r.info.boss.first, 'first clear flagged ' + f); }
      else ok(r.info && r.info.boss && r.info.boss.win === false && r.info.again === 'Try Again', 'loss card info ' + f);
      secs += r.secs;
    }
    res[gname + '/' + sname] = { win: wins / N, secs: Math.round(wsecs / Math.max(1, wins)) };
  }
  rows.push([f, PCBoss.BOSSES[f - 1].name, res]);
  ok(res['max/good'].win >= 0.5, 'floor ' + f + ': a good player with max gear wins most fights (' + res['max/good'].win + ')');
}
// floor 10 beaten for the first time gives the Boss Horns
{
  const sv = newSave(GEARS.max); sv.tower = { top: 9, wins: [], fast: [] }; let won = null;
  for (let i = 0; i < 12 && !won; i++) { const r = fight(sv, 10, GOOD, 500); if (r.win) won = r; }
  ok(won && sv.hats.indexOf('horns') >= 0 && won.info.boss.champion, 'floor 10 win gives the Boss Horns');
}
if (process.argv.includes('--diag')) {
  for (const f of [8, 9]) { const out = []; for (let i = 0; i < 20; i++) { const sv = newSave(GEARS.some, i % 2 ? 'wolf' : 'none'); sv.tower = { top: f - 1, wins: [], fast: [] }; const r = fight(sv, f, KID, 400); out.push((r.win ? 'W' : 'L') + Math.round(r.bhp * 100) + '/' + Math.round(r.secs) + 's/o' + r.orbs); } console.log('floor', f, out.join(' ')); }
}
if (report) {
  console.log('floor  boss                 ' + Object.keys(rows[0][2]).map(k => k.padEnd(14)).join(''));
  rows.forEach(r => console.log(String(r[0]).padEnd(7) + r[1].padEnd(21) + Object.values(r[2]).map(v => (Math.round(v.win * 100) + '% ' + v.secs + 's').padEnd(14)).join('')));
}
if (fails) { console.log(fails + ' boss test failures'); process.exit(1); }
console.log('boss tower tests passed');
