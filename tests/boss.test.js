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

// one fight on `floor` (or a whole Boss Rush with opts.rush); returns { win, secs, info }
function fight(save, floor, skill, maxSecs, opts) {
  opts = opts || {};
  if (opts.weapon) { PCBoss.tower(save); save.tower.weapon = opts.weapon; }
  let info = null;
  const held = { dir: -1, dx: 0, dy: 0 };
  const ctx = { tex, save, held, look: save.look, A: { startMusic: noop }, fx: noop, buzz: noop, score: noop, toast: noop,
    addOre: (k, n) => { save.ores[k] = (save.ores[k] || 0) + n; }, over: i => { info = i; }, pet: PCPet.make(save.look, noop) };
  const inst = defs.bosstower.create(ctx);
  const game = inst.game, c = inst.S;
  inst.start();
  if (opts.rush) game._rush(opts.nightmare === 'end' ? 'end' : !!opts.nightmare); else game._begin(floor);
  if (opts.peek) { opts.peek(game._s(), c); return { win: false, secs: 0, info: null }; }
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
      const B = s.B, P = s.P, WS = s.WS, R = WS.area ? WS.area - 2 : 34;
      const near = WS.bow ? (B.state !== 'dead' && (s.orbs.length || Math.hypot(P.x - B.x, P.y - B.y) < 220 || s.mins.some(m => Math.hypot(P.x - m.x, P.y - m.y) < 85)))
        : (Math.hypot(P.x - B.x, P.y - 8 - (B.y - B.r)) < B.r + R && B.state !== 'dead') || s.mins.some(m => Math.hypot(P.x - m.x, P.y - m.y) < (WS.area ? WS.area : 30)) || s.orbs.some(o => { const q = s.orbPos(o); return Math.hypot(P.x - q.x, P.y - 8 - q.y) < (WS.area ? WS.area + 6 : 34); });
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
  return { win: !!(info && info.win), secs: t, info, lives: c.lives, bhp: end.B ? end.B.hp / (end.B.max || end.B.d.hp) : 0, orbs: end.orbs ? end.orbs.length : 0, floor: end.floor, wpn: end.WPN.id };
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
  if (s.WS.bow) ty = B.y < (s.AY0 + s.AY1) / 2 ? Math.min(s.AY1 - 20, B.y + 100) : Math.max(s.AY0 + 24, B.y - B.r * 2 - 90);   // archers keep their distance
  else if (s.orbs.length) { const q = s.orbPos(s.orbs[0]); tx = q.x; ty = q.y + 20; }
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
// --- 3. v5.1 weapons: unlocks, stats, every weapon can win, the Boss Rush ---
{
  const t = { top: 0, rushWins: 0 }, has = id => PCBoss.hasWeapon(t, PCBoss.WEAPONS.find(w => w.id === id));
  ok(has('pick') && !has('sword') && !has('bow') && !has('hammer') && !has('ember'), 'only the pickaxe at the start');
  t.top = 2; ok(has('sword') && !has('bow'), 'floor 2 gives the sword');
  t.top = 4; ok(has('bow') && !has('hammer'), 'floor 4 gives the bow');
  t.top = 7; ok(has('hammer') && !has('ember'), 'floor 7 gives the hammer');
  t.top = 10; t.rushWins = 1; ok(has('ember'), 'a Boss Rush win gives the Ember Sword');
  const sv = newSave(); sv.tower = { top: 1, weapon: 'hammer' }; ok(PCBoss.weapon(sv).id === 'pick', 'a weapon you have not won falls back to the pickaxe');
  const old = newSave(); old.tower = { top: 3, wins: [1, 1, 1], fast: [9, 9, 9] }; PCBoss.tower(old); ok(old.tower.weapon === 'pick' && old.tower.rush === 0 && old.tower.seen.length === 1, 'v5.0 saves get the new fields');
  const G = PCBoss.gear(newSave());
  PCBoss.WEAPONS.forEach(w => { const st = PCBoss.wstats(G, w.id); ok(st.dmg >= 2 && st.cd > 0, w.id + ' has stats'); });
}
// a fight ending on a first clear of floor 2 / 4 / 7 names the new weapon
for (const f of [2, 4, 7]) {
  const sv = newSave(GEARS.max); sv.tower = { top: f - 1, wins: [], fast: [] }; let won = null;
  for (let i = 0; i < 6 && !won; i++) { const r = fight(sv, f, GOOD, 400); if (r.win) won = r; }
  ok(won && won.info.lines.some(l => l[0] === 'NEW WEAPON'), 'floor ' + f + ' first clear says NEW WEAPON');
}
const wrows = [];
for (const wid of ['sword', 'bow', 'hammer', 'ember']) {
  const res = {};
  for (const f of report ? [1, 3, 5, 7, 9, 10] : [3, 9]) {
    for (const [gname, up] of Object.entries(report ? { none: GEARS.none, some: GEARS.some, max: GEARS.max } : { max: GEARS.max })) for (const [sname, sk] of Object.entries(report ? { kid: KID, good: GOOD } : { good: GOOD })) {
      let wins = 0, wsecs = 0; const n = report ? Math.max(10, N / 2) : 4;
      for (let i = 0; i < n; i++) {
        const sv = newSave(up, i % 2 ? 'wolf' : 'none'); sv.tower = { top: Math.max(f - 1, 10), wins: [], fast: [], rushWins: 1 };
        const r = fight(sv, f, sk, 400, { weapon: wid });
        ok(r.info && r.wpn === wid, wid + ' fight on floor ' + f + ' ended with the ' + wid);
        if (r.win) { wins++; wsecs += r.secs; }
      }
      res[f + ':' + gname + '/' + sname] = Math.round(wins / n * 100) + '% ' + Math.round(wsecs / Math.max(1, wins)) + 's';
      if (gname === 'max' && sname === 'good') ok(wins / n >= 0.5, wid + ' wins floor ' + f + ' with max gear (' + wins + '/' + n + ')');
    }
  }
  wrows.push([wid, res]);
}
// the Boss Rush: ten fights in a row, hearts carry over, a win gives the Ember Sword
{
  let cleared = null, tries = 0, far = 0;
  for (; tries < (report ? 10 : 6) && !cleared; tries++) {
    const sv = newSave(GEARS.max); sv.tower = { top: 10, wins: [], fast: [] };
    const r = fight(sv, 1, GOOD, 4000, { rush: true, weapon: 'sword' });
    ok(r.info && r.info.boss && r.info.boss.rush, 'rush ends with a rush card');
    far = Math.max(far, sv.tower.rushFar);
    if (r.win) { cleared = { r, sv }; } else ok(r.info.again === 'Try Again' && r.info.boss.win === false, 'rush loss card');
  }
  if (report) console.log('boss rush (max gear, good bot, sword): cleared after ' + tries + ' tries, furthest ' + far + '/10');
  ok(cleared, 'a good player with max gear can clear the Boss Rush');
  if (cleared) {
    const { r, sv } = cleared;
    ok(sv.tower.rushWins === 1 && sv.tower.rush > 0 && r.info.boss.first && r.info.lines.some(l => l[0] === 'NEW WEAPON'), 'rush win is recorded and gives the Ember Sword');
    ok(PCBoss.hasWeapon(sv.tower, PCBoss.WEAPONS.find(w => w.id === 'ember')), 'Ember Sword owned after the rush');
    ok(sv.tower.rushSplits.length === 10 && sv.tower.rushSplits.every((x, i, a) => !i || x >= a[i - 1]) && Math.abs(sv.tower.rushSplits[9] - sv.tower.rush) <= 1, 'a cleared rush saves 10 rising splits ending at the rush time');
    ok(sv.tower.top === 10 && (sv.tower.wins || []).every(x => !x), 'a rush does not change floor records');
  }
  const locked = newSave(GEARS.max); locked.tower = { top: 9, wins: [], fast: [] };
  const lr = fight(locked, 1, GOOD, 5, { rush: true });
  ok(!lr.info, 'the Boss Rush stays locked until floor 10 is beaten');
}
if (report) wrows.forEach(r => console.log(r[0].padEnd(8) + Object.entries(r[1]).map(([k, v]) => k + ' ' + v).join('  ')));
if (process.argv.includes('--rush')) {   // how far players get in the Boss Rush
  for (const [gname, up] of Object.entries({ some: GEARS.some, max: GEARS.max })) for (const [sname, sk] of Object.entries({ kid: KID, good: GOOD })) for (const wid of ['pick', 'bow', 'hammer']) {
    const out = []; let wins = 0;
    for (let i = 0; i < 8; i++) { const sv = newSave(up, i % 2 ? 'wolf' : 'none'); sv.tower = { top: 10, wins: [], fast: [] }; const r = fight(sv, 1, sk, 4000, { rush: true, weapon: wid }); if (r.win) wins++; out.push(r.win ? 'WIN' : sv.tower.rushFar); }
    console.log(('rush ' + gname + '/' + sname + ' ' + wid).padEnd(24) + wins + '/8   ' + out.join(' '));
  }
}
if (process.argv.includes('--diag')) {
  for (const f of [8, 9]) { const out = []; for (let i = 0; i < 20; i++) { const sv = newSave(GEARS.some, i % 2 ? 'wolf' : 'none'); sv.tower = { top: f - 1, wins: [], fast: [] }; const r = fight(sv, f, KID, 400); out.push((r.win ? 'W' : 'L') + Math.round(r.bhp * 100) + '/' + Math.round(r.secs) + 's/o' + r.orbs); } console.log('floor', f, out.join(' ')); }
}
if (report) {
  console.log('floor  boss                 ' + Object.keys(rows[0][2]).map(k => k.padEnd(14)).join(''));
  rows.forEach(r => console.log(String(r[0]).padEnd(7) + r[1].padEnd(21) + Object.values(r[2]).map(v => (Math.round(v.win * 100) + '% ' + v.secs + 's').padEnd(14)).join('')));
}
if (fails) { console.log(fails + ' boss test failures'); process.exit(1); }
// v5.30 Nightmare Rush: locked until a Boss Rush win, then bosses have 1.5x health, 2 hearts, quicker attacks
{
  const NM = PCBoss.NIGHTMARE;
  ok(NM.hp > 1 && NM.agg > 1 && NM.hearts <= 3, 'nightmare is tougher');
  const sv = newSave({ hearts: 2 }); sv.tower = { top: 10, wins: [], fast: [], rushWins: 0 };
  let seen = null; fight(sv, 1, GOOD, 1, { rush: true, nightmare: true, peek: (s, c) => { seen = { mode: s.mode, rush: s.rush }; } });
  ok(seen && !seen.rush, 'nightmare is locked before the first Boss Rush win');
  const sv2 = newSave({ hearts: 2 }); sv2.tower = { top: 10, wins: [], fast: [], rushWins: 1 };
  let got = null; fight(sv2, 1, GOOD, 1, { rush: true, nightmare: true, peek: (s, c) => { got = { max: s.B.max, lives: c.lives, nm: s.rush && s.rush.nm }; } });
  ok(got && got.nm && got.max === Math.round(PCBoss.BOSSES[0].hp * NM.hp) && got.lives === NM.hearts, 'nightmare boss health ' + (got && got.max) + ' and hearts ' + (got && got.lives));
  const sv3 = newSave(); PCBoss.tower(sv3); ok(sv3.tower.nm === 0 && sv3.tower.nmWins === 0, 'new tower saves get nightmare fields');
}
// v5.54 Boss Rush splits
ok(PCBoss.splitDiff([30, 61.5], [32, 60], 0) === -2 && PCBoss.splitDiff([30, 61.5], [32, 60], 1) === 1.5 && PCBoss.splitDiff([30], [], 0) === null && PCBoss.splitDiff([], [30], 0) === null, 'split diff (negative = ahead)');
ok(PCBoss.fmtDiff(-2) === '-2.0' && PCBoss.fmtDiff(1.5) === '+1.5' && PCBoss.fmtDiff(0) === '0.0' && PCBoss.fmtDiff(null) === '', 'split text');
ok(PCBoss.keepSplits([], false) && PCBoss.keepSplits([1, 2], true) && !PCBoss.keepSplits([1, 2], false), 'splits kept for a new best or when none are saved');
{ const sv4 = newSave(); PCBoss.tower(sv4); ok(Array.isArray(sv4.tower.rushSplits) && Array.isArray(sv4.tower.nmSplits), 'tower saves get split lists'); }
// v6.2 Endless
var ENDLESS_N = 0;
{ const o = PCBoss.endOrder(12345, 0), o2 = PCBoss.endOrder(12345, 0), o3 = PCBoss.endOrder(12345, 1);
  ok(o.slice().sort((a, b) => a - b).join() === '0,1,2,3,4,5,6,7,8,9' && o.join() === o2.join(), 'endless order is a stable shuffle of all 10 bosses');
  ok(o.join() !== o3.join() || PCBoss.endOrder(12345, 2).join() !== o.join(), 'endless order changes between loops');
  let allLoops = true; for (let loop = 0; loop < 4; loop++) { const seen = new Set(); for (let i = 0; i < 10; i++) seen.add(PCBoss.endBoss(777, loop * 10 + i)); if (seen.size !== 10) allLoops = false; }
  ok(allLoops, 'every loop meets every boss once');
  const e0 = PCBoss.endScale(0), e2 = PCBoss.endScale(2);
  ok(Math.abs(e0.hp - 1.2) < 1e-9 && Math.abs(e0.agg - 1.15) < 1e-9 && Math.abs(e2.hp - 2.16) < 1e-9 && Math.abs(e2.agg - 1.495) < 1e-9, 'endless loops get tougher (+40% health, +15% speed a loop)');
  const sv5 = newSave(); PCBoss.tower(sv5); ok(sv5.tower.endBest === 0 && sv5.tower.endRuns === 0, 'tower saves get endless fields');
  const sv6 = newSave(); sv6.tower = { top: 10, wins: [], fast: [], rushWins: 1, nmWins: 0 };
  let g6 = 'x'; fight(sv6, 1, GOOD, 1, { rush: true, nightmare: 'end', peek: s => { g6 = s.rush; } });
  ok(!g6, 'endless is locked before the Nightmare is cleared');
  const sv7 = newSave(); sv7.tower = { top: 10, wins: [], fast: [], rushWins: 1, nmWins: 1 };
  let g7 = null; fight(sv7, 1, GOOD, 1, { rush: true, nightmare: 'end', peek: (s, c) => { g7 = { end: s.rush && s.rush.end, max: s.B.max, floor: s.floor, lives: c.lives, G: s.G.hearts, seed: s.rush && s.rush.seed }; } });
  ok(g7 && g7.end && g7.floor === PCBoss.endBoss(g7.seed, 0) + 1 && g7.max === Math.round(PCBoss.BOSSES[g7.floor - 1].hp * 1.2) && g7.lives === g7.G, 'endless starts with a shuffled boss at 1.2x health and full hearts');
  let sv8 = null, r8 = null;
  for (let tr = 0; tr < 4 && !(sv8 && sv8.tower.endBest >= 2); tr++) { sv8 = newSave(GEARS.max); sv8.tower = { top: 10, wins: [], fast: [], rushWins: 1, nmWins: 1 }; r8 = fight(sv8, 1, GOOD, 5000, { rush: true, nightmare: 'end', weapon: 'sword' }); }
  ok(r8.info && /WINS!/.test(r8.info.title) && sv8.tower.endRuns === 1 && sv8.tower.endBest >= 2 && r8.info.boss && r8.info.boss.end && r8.info.boss.n === sv8.tower.endBest, 'an endless run counts bosses and ends with a loss (beat ' + sv8.tower.endBest + ')');
  ENDLESS_N = sv8.tower.endBest;
}
console.log('boss tower tests passed (endless bot beat ' + ENDLESS_N + ' bosses)');
