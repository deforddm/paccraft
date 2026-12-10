// Rules of the Level Up layer: XP curve, chests, medals, daily quests, report() bookkeeping.
'use strict';
global.PCTex = { dataURL: () => '', wolf: () => ({ right: [0, 0] }) };
const Q = require('../src/quest.js'), R = Q._;
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const games = ['paccraft', 'dash', 'digger', 'breaker', 'invaders', 'crossing', 'snake', 'stack', 'tntmaze', 'cubehop', 'tower', 'caveworm', 'skyguard', 'meteor', 'minecart', 'bonk'].map(id => ({ id, name: id }));
games.forEach(g => ok(Q.MEDALS[g.id] && Q.MEDALS[g.id][0] < Q.MEDALS[g.id][1] && Q.MEDALS[g.id][1] < Q.MEDALS[g.id][2], 'medal ladder ' + g.id));
ok(R.need(1) === 80 && R.need(2) === 110, 'xp curve');
ok(R.rank(1) === 'Dirt Digger' && R.rank(5) === 'Stone Scout' && R.rank(31) === 'Emberite Legend', 'ranks');
ok(R.tierFor('snake', 149) === 0 && R.tierFor('snake', 150) === 1 && R.tierFor('snake', 99999) === 3, 'tiers');
// level-ups: several at once, chests add up, unlocks fire once, cap holds
let P = R.blank(); let g = R.gain(P, 80 + 110 + 5);
ok(g && g.from === 1 && g.to === 3 && P.xp === 5, 'double level-up');
ok(g.ores.coal === 4 && g.ores.iron === 2 && g.ores.gold === 1, 'chests merged');
ok(g.unlocks.some(u => u.pet === 'fox'), 'fox at 3');
P = R.blank(); g = R.gain(P, 1e7); ok(P.lvl === 99 && P.xp === 0, 'level cap'); ok(R.gain(P, 50) === null, 'no xp past cap');
ok(g.unlocks.filter(u => u.pet).length === 8 && g.unlocks.filter(u => u.rank).length === 5, 'all unlocks on the way up');
// quests: deterministic per day, three of them, distinct games for the first two
for (let d = 1; d <= 60; d++) {
  const key = '2026-12-' + d, a = R.roll(key, games, {}, {}), b = R.roll(key, games, {}, {});
  ok(JSON.stringify(a) === JSON.stringify(b), 'same day same quests');
  ok(a.length === 3 && a[0].t === 'play' && a[1].t === 'score' && a[0].game !== a[1].game, 'quest shape ' + key);
  ok(a[1].n === Q.MEDALS[a[1].game][0], 'fresh player gets the bronze target');
}
ok(R.roll('x', games, {}, { snake: 1000 }).concat(R.roll('y', games, {}, { snake: 1000 })).every(q => q.game !== 'snake' || q.t !== 'score' || q.n === 500), 'target scales with own best');
// report(): full flow with a fake app
const save = { ores: { coal: 0, iron: 0, gold: 0, diamond: 0, ember: 0 }, pets: ['none'], hi: {}, best: 0, stats: { games: 0 }, look: {} };
Q.init({ save: () => save, persist: () => { }, games: () => games, img: () => '', ICON: { ore: {} } });
const q = save.prog; ok(q && q.lvl === 1, 'prog created');
let out = Q.report({ game: 'snake', score: 700, ores: { coal: 2, iron: 1 }, seconds: 90, final: true, newBest: true });
ok(out.medals.join() === '1,2', 'bronze + silver in one run');
ok(out.parts.some(p => p[0] === 'Play time' && p[1] === 30), 'time xp');
ok(out.xp >= 10 + 30 + 20 + 90, 'xp sum ' + out.xp);
ok(out.level && save.prog.lvl === out.level.to && save.ores.coal >= out.level.ores.coal, 'levelled and chest paid');
ok(save.prog.today.ores === 3 && save.prog.today.plays.snake === 1, 'today counters');
out = Q.report({ game: 'snake', score: 700, ores: {}, seconds: 3, final: true });
ok(out.medals.length === 0, 'medal only once');
// finish every quest → bonus + streak
const before = save.ores.diamond; let all = false;
save.prog.quests.forEach(qq => { if (qq.game) { const o = Q.report({ game: qq.game, score: 999999, ores: { coal: 9 }, seconds: 9999, final: true }); all = all || o.all; } });
for (let i = 0; i < 4 && !all; i++) all = Q.report({ game: games[i].id, score: 1, ores: { coal: 9 }, seconds: 600, final: true }).all;
ok(all && save.prog.quests.every(qq => qq.done), 'all quests done');
ok(save.ores.diamond > before && save.prog.streak === 1, 'bonus diamond + streak');
ok(Q.hubHTML().indexOf('3/3') > 0, 'hub shows 3/3');
// Boss Tower XP (v5.0) and the Boss Rush (v5.1)
{
  let o = Q.report({ game: 'bosstower', score: 100, ores: {}, seconds: 60, final: true, boss: { floor: 3, win: true, first: true } });
  ok(o.parts.some(p => p[0] === 'Beat the floor 3 boss') && o.parts.some(p => p[0] === 'New tower floor'), 'floor win xp');
  o = Q.report({ game: 'bosstower', score: 100, ores: {}, seconds: 600, final: true, boss: { floor: 10, win: true, first: true, rush: true } });
  ok(o.parts.some(p => p[0] === 'BOSS RUSH CLEARED!') && o.parts.some(p => p[0] === 'Ember Sword won!') && !o.parts.some(p => /floor/.test(p[0])), 'rush win xp, no floor lines');
  o = Q.report({ game: 'bosstower', score: 100, ores: {}, seconds: 200, final: true, boss: { floor: 6, win: false, rush: true } });
  ok(!o.parts.some(p => /RUSH|floor/i.test(p[0])), 'rush loss has no boss xp');
}
// v5.6 trophies: every trophy has an id, name, desc, xp and test
ok(Q.TROPHIES.length >= 12 && Q.TROPHIES.every(t => t.id && t.name && t.desc && t.xp > 0 && typeof t.test === 'function'), 'trophy list shape');
ok(new Set(Q.TROPHIES.map(t => t.id)).size === Q.TROPHIES.length, 'trophy ids unique');
// v5.7 weekly challenge: Monday-based week keys, same game all week, Silver target for a fresh player
ok(R.weekKey(new Date(2026, 11, 9)) === '2026-12-07' && R.weekKey(new Date(2026, 11, 13)) === '2026-12-07' && R.weekKey(new Date(2026, 11, 14)) === '2026-12-14', 'week starts Monday');
{ const w1 = R.rollWeek('2026-12-07', games, {}), w2 = R.rollWeek('2026-12-07', games, {}); ok(w1 && w1.game === w2.game && w1.n === Q.MEDALS[w1.game][1], 'weekly is stable and Silver'); 
  const w3 = R.rollWeek('2026-12-07', games, { [w1.game]: Q.MEDALS[w1.game][1] * 2 }); ok(w3.n === Q.MEDALS[w1.game][2], 'weekly goes Gold for a strong player'); }
{ const w1 = R.rollWeek('2026-12-07', games, {}), G = Q.MEDALS[w1.game][2];
  const w4 = R.rollWeek('2026-12-07', games, { [w1.game]: G * 2 }), w5 = R.rollWeek('2026-12-07', games, { [w1.game]: G * 2 });
  ok(w4.pb && w4.n === w5.n && w4.n >= G * 2 * 1.15 && w4.n < G * 2 * 1.15 + 100 && w4.game === w1.game, 'past Gold: personal best challenge, stable');
  ok(!R.rollWeek('2026-12-07', games, { [w1.game]: G - 1 }).pb, 'not past Gold: no personal best challenge');
  ok(R.weekTarget(100) === 120 && R.weekTarget(1000) === 1150 && R.weekTarget(20000) === 23000 && R.weekTarget(8700) === 10100, 'tidy rounding'); }
// v5.16: two-player games never show up in quests or the weekly challenge
{ Q.MEDALS.duel = [150, 400, 900]; const g2 = games.concat([{ id: 'duel', name: 'Pong Duel', twoP: true }]); let bad = 0;
  for (let d = 1; d <= 60; d++) { const k = '2027-01-' + d; if (R.roll(k, g2, {}, {}).some(q => q.game === 'duel')) bad++; if (R.rollWeek(k, g2, {}).game === 'duel') bad++; }
  ok(bad === 0, 'no 2-player games in quests'); delete Q.MEDALS.duel; }
// v5.40 highest level per game
{ const st = {}; ok(R.bumpMax(st, 'snake', 3) && st.maxLv.snake === 3, 'first max'); ok(!R.bumpMax(st, 'snake', 2) && st.maxLv.snake === 3, 'lower does not replace');
  ok(R.bumpMax(st, 'snake', 7) && st.maxLv.snake === 7, 'higher replaces'); ok(!R.bumpMax(st, 'x', 0) && !R.bumpMax(st, 'x', 'abc') && !R.bumpMax(null, 'x', 4) && !st.maxLv.x, 'bad input ignored'); }
// v5.42 strong-player daily quests
{ const GS = Q.MEDALS.snake[2], hi = { snake: GS * 3 };
  let sawBeat = 0, okBeat = true, okScore = true, stable = true;
  for (let d = 1; d <= 90; d++) {
    const k = '2027-03-' + d, a = R.roll(k, games, {}, hi), b = R.roll(k, games, {}, hi);
    if (JSON.stringify(a) !== JSON.stringify(b)) stable = false;
    a.forEach(q => { if (q.beat) { sawBeat++; if (!(q.game === 'snake' && q.n > hi.snake && q.n === R.beatTarget(hi.snake) && q.t === 'score')) okBeat = false; }
      else if (q.t === 'score' && q.game === 'snake' && !(q.n >= GS && q.n <= hi.snake)) okScore = false; });
  }
  ok(stable, 'strong-player quests stable per day'); ok(sawBeat >= 15 && sawBeat <= 50 && okBeat, 'beat-your-best quest about a third of days (' + sawBeat + '/90)'); ok(okScore, 'Gold game score target between Gold and his best');
  let none = 0; for (let d = 1; d <= 60; d++) none += R.roll('2027-04-' + d, games, {}, {}).filter(q => q.beat).length; ok(none === 0, 'no beat quest without a Gold');
  ok(R.beatTarget(1000) === 1100 && R.beatTarget(400) === 450 && R.beatTarget(20000) === 21000, 'beat target rounding'); }
// v5.53 Marathon Hard
{ const _ = Q._;
  ok(_.marCfg(false).n === 5 && _.marCfg(false).secs === 60 && !_.marCfg(false).lv, 'normal marathon config');
  ok(_.marCfg(true).n === 8 && _.marCfg(true).secs === 45 && _.marCfg(true).lv === 8, 'hard marathon config');
  ok(!_.hardUnlocked({}) && !_.hardUnlocked({ marBest: 399 }) && _.hardUnlocked({ marBest: 400 }) && _.hardUnlocked({ marBest: 10, marHardRuns: 1 }), 'hard unlocks at 400');
}
// v5.43 expert trophies
{ const T = id => Q.TROPHIES.find(t => t.id === id), P0 = R.blank();
  { const st17 = {}; for (let i = 0; i < 18; i++) st17[i] = 3; const st = Object.assign({}, st17); st[17] = 2;
    ok(!T('crate3').test({ cratePush: { stars: st } }, P0) && T('crate3').test({ cratePush: { stars: st17 } }, P0) && !T('crate3').test({}, P0), 'crate master trophy'); }
  ok(!T('sprint120').test({ stats: { sprint40: 0 } }, P0) && !T('sprint120').test({ stats: { sprint40: 120.1 } }, P0) && T('sprint120').test({ stats: { sprint40: 120 } }, P0) && !T('sprint120').test({}, P0), 'speed stacker trophy');
  ok(!T('marhard500').test({}, { marHardBest: 499 }) && T('marhard500').test({}, { marHardBest: 500 }) && !T('marhard500').test({}, P0), 'marathon hard trophy');
  ok(!T('nm180').test({ tower: { nm: 0 } }, P0) && !T('nm180').test({ tower: { nm: 181 } }, P0) && T('nm180').test({ tower: { nm: 180 } }, P0) && !T('nm180').test({}, P0), 'nightmare sprint trophy');
  ok(!T('surv25').test({ chessRush: { survBest: 24 } }, P0) && T('surv25').test({ chessRush: { best: 3, survBest: 25 } }, P0) && !T('surv25').test({}, P0), 'survivor trophy');
  ok(!T('rush20').test({ chessRush: { best: 19 } }, P0) && T('rush20').test({ chessRush: { best: 20 } }, P0), 'puzzle machine trophy');
  ok(!T('clockwin').test({ chessR: { r: 900 } }, P0) && T('clockwin').test({ chessR: { clockWins: 1 } }, P0), 'beat the clock trophy');
  ok(T('rush10') && !T('rush10').test({ chessRush: { best: 9 } }, P0) && T('rush10').test({ chessRush: { best: 10 } }, P0) && !T('rush10').test({}, P0), 'rush trophy');
  ok(['nightmare', 'chess1200', 'puzzles', 'daily10', 'openings', 'lv15'].every(id => T(id)), 'expert trophies exist');
  ok(!T('nightmare').test({ tower: { nmWins: 0 } }, P0) && T('nightmare').test({ tower: { nmWins: 1 } }, P0), 'nightmare trophy');
  ok(!T('chess1200').test({ chessR: { r: 1100, best: 1150 } }, P0) && T('chess1200').test({ chessR: { r: 1000, best: 1210 } }, P0), 'chess 1200 trophy uses best');
  ok(!T('puzzles').test({ chessPuz: { solved: 40 } }, P0) && T('puzzles').test({ chessPuz: { solved: 41 } }, P0), 'all puzzles trophy');
  ok(!T('daily10').test({ chessDay: { best: 9 } }, P0) && T('daily10').test({ chessDay: { best: 10 } }, P0), 'daily streak trophy');
  const st = {}; for (let i = 0; i < 11; i++) st[i] = 3;
  ok(T('openings').test({ chessOpen: { stars: st } }, P0) && !T('openings').test({ chessOpen: { stars: Object.assign({}, st, { 4: 2 }) } }, P0), 'openings trophy');
  ok(!T('lv15').test({ stats: { maxLv: { snake: 14 } } }, P0) && T('lv15').test({ stats: { maxLv: { snake: 3, racer: 15 } } }, P0), 'level 15 trophy');
  ok(['nightmare', 'chess1200', 'puzzles', 'daily10', 'openings', 'lv15'].every(id => { try { return T(id).test({}, P0) === false; } catch (e) { return false; } }), 'empty save earns none and never throws'); }
// v5.44 Up next picker
{ const N = R.pickNext, gs = [{ id: 'chessday', name: 'Daily Puzzle' }, { id: 'bosstower', name: 'Boss Tower' }, { id: 'snake', name: 'Snake' }, { id: 'stack', name: 'Stack' }, { id: 'chessopen', name: 'Opening School' }], today = '2026-12-09';
  ok(N({}, {}, today, gs).game === 'chessday', 'daily puzzle first');
  const done = { chessDay: { last: today, streak: 3 } };
  ok(N(Object.assign({ tower: { rushWins: 1, nmWins: 0 } }, done), {}, today, gs).game === 'bosstower', 'nightmare next after rush');
  const S1 = Q.MEDALS.snake, S2 = Q.MEDALS.stack;
  const near = N(Object.assign({ hi: { snake: S1[1] - 10, stack: Math.floor(S2[0] / 4) } }, done), { medals: { snake: 1 } }, today, gs);
  ok(near.game === 'snake' && /SILVER/.test(near.title) && /10 more/.test(near.sub), 'closest medal (' + near.title + ' / ' + near.sub + ')');
  const op = N(Object.assign({ hi: { stack: 1 } }, done), {}, today, gs);
  ok(op.game === 'chessopen', 'opening school when no medal is close');
  const st = {}; for (let i = 0; i < 11; i++) st[i] = 3;
  ok(N(Object.assign({ hi: { stack: 1 }, chessOpen: { stars: st } }, done), {}, today, gs).game === 'stack', 'far medal as fallback');
  ok(N(Object.assign({ chessOpen: { stars: st } }, done), {}, today, gs).game === 'snake', 'untried game last');
  const allGold = { snake: 3, stack: 3 }; ok(N(Object.assign({ hi: { snake: 1e6, stack: 1e6 }, chessOpen: { stars: st }, stats: { plays: { snake: 1, stack: 1, chessday: 1, bosstower: 1, chessopen: 1 }, sprint40: 100 } }, done), { medals: allGold }, today, gs) === null, 'nothing left gives null'); }
// v5.56 Up next: Marathon Hard (unlocked, never played) and Puzzle Rush (never played or best under 10) come after Daily and Nightmare
{ const N = R.pickNext, today = '2026-12-09', done = { chessDay: { last: today, streak: 1 } };
  const gs = [{ id: 'chessday', name: 'Daily Puzzle' }, { id: 'bosstower', name: 'Boss Tower' }, { id: 'chessrush', name: 'Puzzle Rush' }, { id: 'snake', name: 'Snake' }];
  ok(N({}, { marBest: 450 }, today, gs).game === 'chessday', 'daily still first');
  ok(N(Object.assign({ tower: { rushWins: 1, nmWins: 0 } }, done), { marBest: 450 }, today, gs).game === 'bosstower', 'nightmare still before marathon hard');
  ok(N(done, { marBest: 450 }, today, gs).game === 'marhard', 'marathon hard once unlocked');
  ok(N(done, { marBest: 450, marHardRuns: 1 }, today, gs).game === 'chessrush', 'puzzle rush after a hard run');
  ok(N(done, { marBest: 100 }, today, gs).game === 'chessrush', 'locked marathon hard is skipped');
  const r9 = N(Object.assign({ chessRush: { best: 9 }, stats: { plays: { chessrush: 2 } } }, done), {}, today, gs);
  ok(r9.game === 'chessrush' && /best is 9/.test(r9.sub), 'puzzle rush best under 10');
  ok(N(Object.assign({ chessRush: { best: 10 }, stats: { plays: { chessrush: 2 } } }, done), {}, today, gs).game === 'snake', 'puzzle rush skipped at 10, never-played game next');
  ok(N(done, {}, today, gs.filter(g => g.id !== 'chessrush')).game === 'snake', 'no puzzle rush cabinet, no puzzle rush step');
}
// v5.57 backup reminder
{ const D = R.backupDue, today = '2026-12-09';
  ok(!D({}, today, false), 'no reminder without progress');
  ok(D({}, today, true), 'never backed up: due');
  ok(!D({ lastBackup: '2026-12-03' }, today, true) && D({ lastBackup: '2026-12-02' }, today, true), 'due after 7 days');
  ok(!D({ backupSnooze: '2026-12-16' }, today, true) && D({ backupSnooze: '2026-12-09' }, today, true), 'snooze hides it until the date');
  ok(D({ lastBackup: '2026-11-28' }, '2027-01-02', true) && R.addDays('2026-12-28', 7) === '2027-01-04', 'across the new year');
  ok(!R.realProgress({}, { lvl: 2 }) && R.realProgress({}, { lvl: 3 }) && R.realProgress({ tower: { top: 1 } }, {}) && R.realProgress({ chessR: { games: 1 } }, {}), 'what counts as real progress');
}
// v5.60 Sprint step in Up next
{ const N = R.pickNext, today = '2026-12-09', done = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } };
  const gs = [{ id: 'chessday', name: 'Daily Puzzle' }, { id: 'chessrush', name: 'Puzzle Rush' }, { id: 'stack', name: 'Block Stack' }, { id: 'snake', name: 'Snake' }];
  const st = (o) => Object.assign({}, done, { stats: Object.assign({ plays: { chessrush: 3 } }, o) });
  ok(N(st({ plays: { chessrush: 3, stack: 2 } }), {}, today, gs).title === 'Sprint 40', 'sprint suggested after playing block stack');
  ok(N(st({ plays: { chessrush: 3 } }), {}, today, gs).game !== 'stack' || N(st({ plays: { chessrush: 3 } }), {}, today, gs).title !== 'Sprint 40', 'not before block stack was played');
  ok(N(st({ plays: { chessrush: 3, stack: 2 }, sprint40: 150 }), {}, today, gs).title !== 'Sprint 40', 'not once a sprint is finished');
}
// v5.62 Crate Push step in Up next
{ const N = R.pickNext, today = '2026-12-09', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } };
  const gs = [{ id: 'chessday', name: 'Daily Puzzle' }, { id: 'crate', name: 'Crate Push' }, { id: 'snake', name: 'Snake' }];
  const mk = (pl, cp) => Object.assign({}, base, { stats: { plays: pl }, cratePush: cp });
  const r1 = N(mk({ crate: 2 }, { solved: 4, stars: {} }), {}, today, gs);
  ok(r1.game === 'crate' && /Level 5/.test(r1.sub), 'crate push next level suggested');
  ok(N(mk({}, null), {}, today, gs).game !== 'crate', 'not before crate push was played');
  ok(N(mk({ crate: 2, snake: 1 }, { solved: 18, stars: {} }), {}, today, gs) === null, 'not once every level is solved');
}
// v5.99 Rumble's Chess Challenge
{ const PZ = []; for (let i = 0; i < 40; i++) PZ.push(['fen' + i, 1 + (i % 3)]);
  const a = R.chessWeekPick('2026-12-07', PZ), b = R.chessWeekPick('2026-12-07', PZ);
  ok(a.length === 5 && a.join() === b.join(), 'chess week: 5 puzzles, the same all week');
  ok(a.map(j => PZ[j][1]).join() === '1,1,2,2,3', 'chess week: mate in 1, 1, 2, 2, 3');
  ok(new Set(a).size === 5, 'chess week: no puzzle twice');
  const seen = new Set(); ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'].forEach(k => seen.add(R.chessWeekPick(k, PZ).join()));
  ok(seen.size >= 5, 'chess week: puzzles change from week to week');
  const CW = R.newChessWeek('2026-12-07', PZ);
  ok(R.chessWeekNext(CW) === 0 && !R.chessWeekPay(CW), 'chess week: starts at puzzle 1 and pays nothing yet');
  ok(R.chessWeekSolve(CW, 0) && !R.chessWeekSolve(CW, 0) && R.chessWeekNext(CW) === 1, 'chess week: a solve counts once');
  ok(!R.chessWeekSolve(CW, 9) && !R.chessWeekSolve(null, 0), 'chess week: bad input is ignored');
  [1, 2, 3].forEach(i => R.chessWeekSolve(CW, i)); ok(!R.chessWeekPay(CW), 'chess week: 4 of 5 pays nothing');
  R.chessWeekSolve(CW, 4); ok(R.chessWeekNext(CW) === -1 && R.chessWeekPay(CW) && !R.chessWeekPay(CW), 'chess week: all 5 pays once');
  ok(R.chessWeekPick('2026-12-07', []).length === 0 && R.chessWeekPick('x', null).length === 0, 'chess week: no puzzles, no list'); }
// v6.3 Endless Up next step
{ const N = R.pickNext, today = '2026-12-10', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } }, gs = [{ id: 'bosstower', name: 'Boss Tower' }, { id: 'snake', name: 'Snake' }];
  const tw = t => Object.assign({}, base, { tower: Object.assign({ top: 10, rushWins: 1, nmWins: 1 }, t) });
  const e1 = N(tw({ endBest: 7 }), { medals: {} }, today, gs);
  ok(e1 && e1.title === 'Boss Tower ENDLESS' && /best is 7/.test(e1.sub), 'up next: endless with the best so far');
  const e2 = N(tw({}), { medals: {} }, today, gs);
  ok(e2 && e2.title === 'Boss Tower ENDLESS' && /ENDLESS on the Boss Rush/.test(e2.sub), 'up next: endless never tried');
  const e3 = N(tw({ endBest: 15 }), { medals: {} }, today, gs);
  ok(!e3 || e3.title !== 'Boss Tower ENDLESS', 'up next: endless gone at 15');
  const e4 = N(tw({ nmWins: 0 }), { medals: {} }, today, gs);
  ok(e4 && e4.title === 'Nightmare Rush', 'up next: nightmare still comes first'); }
// v6.2 Endless Hero
{ const T = id => Q.TROPHIES.find(t => t.id === id), P0 = R.blank();
  ok(T('endless15').test({ tower: { endBest: 15 } }, P0) && !T('endless15').test({ tower: { endBest: 14 } }, P0) && !T('endless15').test({}, P0), 'endless hero trophy'); }
// v6.0 Chess Challenge: Up next step and Chess Champ
{ const T = id => Q.TROPHIES.find(t => t.id === id), N = R.pickNext, today = '2026-12-10', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } }, gs = [{ id: 'chessweek', name: 'Chess Challenge' }, { id: 'snake', name: 'Snake' }];
  const cw = (done, key) => ({ medals: {}, chessWeek: { key: key || '2026-12-07', list: [1, 2, 3, 4, 5], done: done, paid: false } });
  const c1 = N(base, cw([true, true, false, false, false]), today, gs);
  ok(c1 && c1.game === 'chessweek' && /Puzzle 3 of 5/.test(c1.sub), 'up next: chess challenge next puzzle');
  const c2 = N(base, cw([true, true, true, true, true]), today, gs);
  ok(!c2 || c2.game !== 'chessweek', 'up next: gone when the week is cleared');
  const c3 = N(base, cw([false, false, false, false, false], '2026-11-30'), today, gs);
  ok(!c3 || c3.game !== 'chessweek', 'up next: an old week does not count');
  const c4 = N({ chessDay: { last: '2026-12-09' } }, cw([false, false, false, false, false]), today, [{ id: 'chessday', name: 'Daily Puzzle' }].concat(gs));
  ok(c4 && c4.game === 'chessday', 'up next: the daily puzzle still comes first');
  ok(T('chesschamp').test({}, { chessWeeksWon: 4 }) && !T('chesschamp').test({}, { chessWeeksWon: 3 }) && !T('chesschamp').test({}, {}), 'chess champ trophy'); }
// v5.98 Knight's Tour: trophies and Up next step
{ const T = id => Q.TROPHIES.find(t => t.id === id), P0 = R.blank(), nine = {}, all = {};
  for (let i = 0; i < 10; i++) { all[i] = 3; if (i < 9) nine[i] = 2; }
  ok(T('tourguide').test({ stats: { knight: { stars: { 8: 1 } } } }, P0) && !T('tourguide').test({ stats: { knight: { stars: { 7: 3 } } } }, P0) && !T('tourguide').test({}, P0), 'tour guide trophy');
  ok(T('tourmaster').test({ stats: { knight: { stars: all } } }, P0) && !T('tourmaster').test({ stats: { knight: { stars: Object.assign({}, all, { 4: 2 }) } } }, P0) && !T('tourmaster').test({}, P0), 'tour master trophy');
  const N = R.pickNext, today = '2026-12-09', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } }, gs = [{ id: 'knight', name: "Knight's Tour" }, { id: 'snake', name: 'Snake' }];
  const mk = (pl, kn) => Object.assign({}, base, { stats: { plays: pl, knight: kn } });
  const k1 = N(mk({ knight: 2 }, { stars: { 0: 3, 1: 2 }, best: {} }), {}, today, gs);
  ok(k1 && k1.game === 'knight' && /Board 3/.test(k1.sub), "up next: knight's tour next board");
  const k2 = N(mk({ knight: 2 }, { stars: nine, best: {} }), {}, today, gs);
  ok(k2 && /Board 10/.test(k2.sub), 'up next: last board');
  const k3 = N(mk({ knight: 2 }, { stars: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1 }, best: {} }), {}, today, gs);
  ok(k3 && /8x8/.test(k3.sub), 'up next: calls out the full 8x8');
  const k0 = N(mk({}, null), {}, today, gs);
  ok(!k0 || !/is waiting/.test(k0.sub), 'no board step before it was played');
  ok(N(mk({ knight: 2, snake: 1 }, { stars: all, best: {} }), {}, today, gs) === null, 'gone once every board is done'); }
// v5.66 Endgame School: trophy and Up next step
{ const T = id => Q.TROPHIES.find(t => t.id === id), P0 = R.blank(), all = { 0: 3, 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 3 };
  ok(T('endgame3').test({ chessEnd: { stars: all } }, P0) && !T('endgame3').test({ chessEnd: { stars: Object.assign({}, all, { 7: 2 }) } }, P0) && !T('endgame3').test({}, P0), 'endgame expert trophy');
  const N = R.pickNext, today = '2026-12-09', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } };
  const gs = [{ id: 'chessday', name: 'Daily Puzzle' }, { id: 'chessend', name: 'Endgame School' }, { id: 'snake', name: 'Snake' }];
  const r1 = N(Object.assign({ chessEnd: { stars: { 0: 3, 1: 2 } } }, base), {}, today, gs);
  ok(r1.game === 'chessend' && /3 stars/.test(r1.sub), 'endgame step points at the first drill under 3 stars');
  ok(N(Object.assign({}, base), {}, today, gs).game === 'chessend', 'endgame suggested before it is played');
  ok(N(Object.assign({ chessEnd: { stars: all }, stats: { plays: { snake: 1 } } }, base), {}, today, gs) === null, 'not once every drill has 3 stars, and never in the untried list');
}
// v5.73 score history and trends
{ const st = {}; for (let i = 1; i <= 15; i++) R.pushHist(st, 'snake', i * 10);
  ok(st.hist.snake.length === 12 && st.hist.snake[0] === 40 && st.hist.snake[11] === 150, 'history keeps the last 12 runs, oldest first');
  R.pushHist(st, 'snake', NaN); R.pushHist(st, '', 5); R.pushHist(null, 'x', 5); ok(st.hist.snake.length === 12 && !st.hist[''], 'bad input ignored');
  const T = R.trendOf;
  ok(T([]).n === 0 && T([5]).dir === '' && T([1, 2, 3, 4]).dir === '', 'no trend under 5 runs');
  ok(T([100, 100, 100, 200, 220, 210]).dir === 'up' && T([300, 320, 310, 100, 90, 120]).dir === 'down' && T([100, 104, 98, 101, 99, 103]).dir === 'flat', 'trend up, down and flat');
  const t = T([10, 30, 20]); ok(t.last === 20 && t.best === 30 && t.avg === 20, 'last, best and average');
  ok(T([0, 0, 0, 1, 1, 1]).dir === 'flat', 'tiny scores do not flip-flop'); }
// v5.75 Defender trophy and Creeper Defense step
{ const T = id => Q.TROPHIES.find(t => t.id === id), P0 = R.blank();
  ok(T('defender').test({ stats: { defBest: { 1: 15 } } }, P0) && !T('defender').test({ stats: { defBest: { 0: 14, 1: 3 } } }, P0) && !T('defender').test({}, P0), 'defender trophy');
  const N = R.pickNext, today = '2026-12-09', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } };
  const gs = [{ id: 'chessday', name: 'Daily Puzzle' }, { id: 'defense', name: 'Creeper Defense' }, { id: 'snake', name: 'Snake' }];
  const r1 = N(Object.assign({ stats: { plays: { defense: 2 }, defBest: { 0: 9 } } }, base), {}, today, gs);
  ok(r1 && r1.game === 'defense' && /wave 9/.test(r1.sub), 'defense step shows the best wave');
  ok(N(Object.assign({ stats: { plays: { defense: 2, snake: 1 }, defBest: { 0: 15 } } }, base), {}, today, gs) === null, 'no defense step once wave 15 is reached'); }
// v5.90 Sports Week
{ const RS = R.rollSports, HIT = R.sportsHit;
  const s0 = { stats: { bowl: { big: 2 }, golf: { parRounds: 1 }, pool: { hardWins: 0 }, hockey: { hardWins: 3 }, poolTricks: { stars: { 0: 3 } } } };
  const a = RS('2026-12-07', s0), b = RS('2026-12-07', s0), keys = new Set();
  ok(a && b && a.id === b.id && a.base === b.base && !a.done, 'sports week pick is stable for the week');
  for (let w = 0; w < 30; w++) { const d = new Date(2026, 0, 5 + w * 7); keys.add(RS(R.dayKey(d), s0).id); }
  ok(keys.size >= 5, 'sports week rotates through the goals (' + keys.size + ' seen)');
  const all8 = { stats: { poolTricks: { stars: { 0: 3, 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 3 } } } }; let trick = 0;
  for (let w = 0; w < 30; w++) if (RS(R.dayKey(new Date(2026, 0, 5 + w * 7)), all8).id === 'trick3') trick++;
  ok(trick === 0, 'no trick-shot goal once all 8 are at 3 stars');
  const SPd = R.SPORTS.find(d => d.id === 'hockeyHard'), SP = { key: 'k', id: 'hockeyHard', base: SPd.count(s0), done: false };
  ok(SP.base === 3 && !HIT(SP, s0), 'old wins do not count');
  const s1 = JSON.parse(JSON.stringify(s0)); s1.stats.hockey.hardWins = 4;
  ok(HIT(SP, s1), 'a new HARD win this week completes it');
  SP.done = true; ok(!HIT(SP, s1), 'it pays only once');
  const B = R.SPORTS.find(d => d.id === 'bowl170'), T3 = R.SPORTS.find(d => d.id === 'trick3');
  ok(B.count({}) === 0 && T3.count(s0) === 1 && R.SPORTS.every(d => /^[A-Z]/.test(d.text)), 'goal counters read save.stats safely'); }
// v5.80 Up next for Block Bowling and Block Golf
{ const N = R.pickNext, today = '2026-12-10', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } }, gs = [{ id: 'snake', name: 'Snake' }];
  const d1 = N(Object.assign({ stats: { darts: { games: 2, wins: 1, hardWins: 0 } } }, base), { medals: {} }, today, gs);
  ok(d1 && d1.game === 'darts' && /1 win on Easy/.test(d1.sub), 'up next: darts until a HARD win (2P game not in the list)');
  const d2 = N(Object.assign({ stats: { darts: { games: 2, wins: 1, hardWins: 1 } } }, base), { medals: {} }, today, gs);
  ok(!d2 || d2.game !== 'darts', 'up next: darts gone after a HARD win');
  const d3 = N(Object.assign({ stats: { darts: { atc: 40, atcRuns: 1 } } }, base), { medals: {} }, today, gs);
  ok(!d3 || d3.game !== 'darts', 'up next: around the clock alone does not count as a darts game');
  const h1 = N(Object.assign({ stats: { plays: { hockey: 2 }, hockey: { games: 2, wins: 0, hardWins: 0 } } }, base), { medals: {} }, today, gs);
  ok(h1 && h1.game === 'hockey', 'up next: hockey step shows even though hockey is filtered out of the list');
  const SPd = R.SPORTS.find(d => d.id === 'dartsHard');
  ok(SPd && SPd.game === 'darts' && SPd.count({ stats: { darts: { hardWins: 3 } } }) === 3 && SPd.count({}) === 0, 'sports week: darts goal');
  // v6.5 Darts CRICKET step, trophy and sports goal
  const c1 = N(Object.assign({ stats: { darts: { games: 0, wins: 0, hardWins: 0, cricket: { games: 2, wins: 1, hardWins: 0 } } } }, base), { medals: {} }, today, gs);
  ok(c1 && c1.game === 'darts' && c1.title === 'Darts CRICKET' && /1 win on Easy/.test(c1.sub), 'up next: cricket until a HARD cricket win');
  const c0 = N(Object.assign({ stats: { darts: { cricket: { games: 1, wins: 0, hardWins: 0 } } } }, base), { medals: {} }, today, gs);
  ok(c0 && c0.title === 'Darts CRICKET' && /close 15 to 20/.test(c0.sub), 'up next: cricket before any win');
  const c2 = N(Object.assign({ stats: { darts: { cricket: { games: 3, wins: 2, hardWins: 1 } } } }, base), { medals: {} }, today, gs);
  ok(!c2 || c2.title !== 'Darts CRICKET', 'up next: cricket gone after a HARD cricket win');
  const c3 = N(Object.assign({ stats: { darts: { games: 1, wins: 0, hardWins: 0, cricket: { games: 1, wins: 0, hardWins: 0 } } } }, base), { medals: {} }, today, gs);
  ok(c3 && c3.title === 'Block Darts', 'up next: the 301 step comes first');
  const CC = Q.TROPHIES.find(t => t.id === 'cricketchamp');
  ok(CC && CC.test({ stats: { darts: { cricket: { hardWins: 1 } } } }, {}) && !CC.test({ stats: { darts: { cricket: { hardWins: 0, wins: 4 } } } }, {}) && !CC.test({ stats: { darts: { hardWins: 3 } } }, {}) && !CC.test({}, {}), 'cricket champ trophy');
  const SPc = R.SPORTS.find(d => d.id === 'cricketHard');
  ok(SPc && SPc.game === 'darts' && SPc.count({ stats: { darts: { hardWins: 5, cricket: { hardWins: 2 } } } }) === 2 && SPc.count({ stats: { darts: { hardWins: 5 } } }) === 0 && SPc.count({}) === 0, 'sports week: cricket goal counts cricket HARD wins only'); }
{ const N = R.pickNext, today = '2026-12-10', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } }, gs = [{ id: 'hockey', name: 'Air Hockey' }, { id: 'snake', name: 'Snake' }];
  const r = N(base, { medals: {}, sports: { id: 'hockeyHard', done: false } }, today, gs);
  ok(r && r.title === 'Sports Week' && r.game === 'hockey', 'up next: sports week goal');
  const r2 = N(base, { medals: {}, sports: { id: 'hockeyHard', done: true } }, today, gs);
  ok(!r2 || r2.title !== 'Sports Week', 'up next: sports week gone when done');
  const r3 = N(base, { medals: {}, sports: { id: 'hockeyHard', done: false } }, today, [{ id: 'snake', name: 'Snake' }]);
  ok(r3 && r3.game === 'hockey', 'up next: sports week even when the 2P game is filtered out');
  const r5 = N(base, { medals: {}, sports: { id: 'nope', done: false } }, today, gs);
  ok(!r5 || r5.title !== 'Sports Week', 'up next: unknown sports id ignored');
  const r4 = N({ chessDay: { last: '2026-12-09' } }, { medals: {}, sports: { id: 'hockeyHard', done: false } }, today, [{ id: 'chessday', name: 'Daily Puzzle' }].concat(gs));
  ok(r4 && r4.game === 'chessday', 'up next: daily puzzle still first'); }
{ const N = R.pickNext, today = '2026-12-10', base = { chessDay: { last: today, streak: 1 }, chessRush: { best: 12 } };
  const gs = [{ id: 'chessday', name: 'Daily Puzzle' }, { id: 'bowling', name: 'Block Bowling' }, { id: 'golf', name: 'Block Golf' }];
  const b1 = N(Object.assign({ stats: { plays: { bowling: 1, golf: 1 }, bowl: { games: 1, best: 147, total: 147, run: 2 }, golf: { rounds: 1, best: 31, aces: 0, holes: [] } } }, base), {}, today, gs);
  ok(b1 && b1.game === 'bowling' && /Turkey/.test(b1.sub) && /147/.test(b1.sub), 'bowling step chases the turkey');
  const g1 = N(Object.assign({ stats: { plays: { bowling: 1, golf: 1 }, bowl: { games: 1, best: 200, total: 200, run: 3 }, golf: { rounds: 1, best: 31, aces: 0, holes: [] } } }, base), {}, today, gs);
  ok(g1 && g1.game === 'golf' && /31/.test(g1.sub) && /par 27/.test(g1.sub), 'golf step shows the best front nine');
  const g2 = N(Object.assign({ stats: { plays: { golf: 1, bowling: 1 }, bowl: { games: 1, best: 200, total: 200, run: 3 }, golfB: { rounds: 1, best: 28, aces: 0, holes: [] } } }, base), {}, today, gs);
  ok(g2 && g2.game === 'golf' && /back nine is 28/.test(g2.sub), 'golf step uses the back nine when only that is played');
  const g3 = N(Object.assign({ stats: { plays: { golf: 1, bowling: 1 }, bowl: { games: 1, best: 200, total: 200, run: 3 }, golf: { rounds: 0, best: 0, aces: 0, holes: [3, 3] } } }, base), {}, today, gs);
  ok(g3 && g3.game === 'golf' && /Finish all nine/.test(g3.sub), 'golf step before a finished round');
  ok(N(Object.assign({ stats: { plays: { golf: 1, bowling: 1 }, bowl: { games: 1, best: 200, total: 200, run: 3 }, golf: { rounds: 1, best: 26, aces: 0, holes: [] } } }, base), {}, today, gs) === null, 'no golf or bowling step once both are done');
  ok(N(Object.assign({ stats: { plays: { golf: 1, bowling: 1 }, bowl: { games: 2, best: 90, total: 150, run: 0 }, golf: { rounds: 1, best: 26, aces: 0, holes: [] } } }, base), {}, today, gs).game === 'bowling', 'bowling step until the turkey');
  // v5.82 pool step comes before golf, until Pool Shark
  const gp = gs.concat([{ id: 'pool', name: 'Block Pool' }]), done = { bowl: { games: 1, best: 200, total: 200, run: 3 }, golf: { rounds: 1, best: 26, aces: 0, holes: [] } };
  const p1 = N(Object.assign({ stats: Object.assign({ plays: { golf: 1, bowling: 1, pool: 2 }, pool: { games: 2, wins: 2, streak: 2, best: 2, potted: 14 } }, done) }, base), {}, today, gp);
  ok(p1 && p1.game === 'pool' && /won 2 in a row/.test(p1.sub), 'pool step shows the current streak');
  const p2 = N(Object.assign({ stats: Object.assign({ plays: { golf: 1, bowling: 1, pool: 2 }, pool: { games: 4, wins: 2, streak: 0, best: 2, potted: 14 } }, done) }, base), {}, today, gp);
  ok(p2 && p2.game === 'pool' && /best streak is 2/.test(p2.sub), 'pool step shows the best streak');
  ok(N(Object.assign({ stats: Object.assign({ plays: { golf: 1, bowling: 1, pool: 5 }, pool: { games: 5, wins: 3, streak: 3, best: 3, potted: 21 } }, done) }, base), {}, today, gp) === null, 'no pool step after Pool Shark');
  // v5.87 air hockey step comes first, until a HARD win
  const gh = gp.concat([{ id: 'hockey', name: 'Air Hockey' }]), done2 = Object.assign({ pool: { games: 5, wins: 3, streak: 3, best: 3, potted: 21 } }, done);
  const h1 = N(Object.assign({ stats: Object.assign({ plays: { golf: 1, bowling: 1, pool: 5, hockey: 2 }, hockey: { games: 2, wins: 1, hardWins: 0, bestMargin: 3, bestRunHard: 1 } }, done2) }, base), {}, today, gh);
  ok(h1 && h1.game === 'hockey' && /1 win on Easy/.test(h1.sub), 'hockey step until a HARD win');
  ok(N(Object.assign({ stats: Object.assign({ plays: { golf: 1, bowling: 1, pool: 5, hockey: 3 }, hockey: { games: 3, wins: 2, hardWins: 1, bestMargin: 3, bestRunHard: 2 } }, done2) }, base), {}, today, gh) === null, 'no hockey step after a HARD win'); }
// v5.77 Turkey trophy
{ const T = id => Q.TROPHIES.find(t => t.id === id), P0 = R.blank();
  ok(T('turkey').test({ stats: { bowl: { run: 3 } } }, P0) && !T('turkey').test({ stats: { bowl: { run: 2 } } }, P0) && !T('turkey').test({}, P0), 'turkey trophy');
  ok(T('ace').test({ stats: { golf: { aces: 1 } } }, P0) && !T('ace').test({ stats: { golf: { aces: 0 } } }, P0) && !T('ace').test({}, P0) && T('ace').test({ stats: { golfB: { aces: 2 } } }, P0), 'ace trophy');
  ok(T('golfpro').test({ stats: { golf: { best: 26 } } }, P0) && !T('golfpro').test({ stats: { golf: { best: 27 } } }, P0) && !T('golfpro').test({ stats: { golf: { best: 0 } } }, P0) && T('golfpro').test({ stats: { golfB: { best: 20 } } }, P0) && !T('golfpro').test({ stats: { golfB: { best: 26 } } }, P0), 'golf pro trophy');
  ok(T('poolshark').test({ stats: { pool: { best: 3 } } }, P0) && !T('poolshark').test({ stats: { pool: { best: 2 } } }, P0) && !T('poolshark').test({}, P0), 'pool shark trophy');
  const st8 = {}; for (let k = 0; k < 8; k++) st8[k] = 3;
  ok(T('trickshot').test({ stats: { poolTricks: { stars: st8 } } }, P0) && !T('trickshot').test({ stats: { poolTricks: { stars: Object.assign({}, st8, { 5: 2 }) } } }, P0) && !T('trickshot').test({}, P0), 'trick shot trophy');
  ok(T('ton').test({ stats: { darts: { bestTurn: 100 } } }, {}) && !T('ton').test({ stats: { darts: { bestTurn: 99 } } }, {}) && !T('ton').test({}, {}), 'ton trophy');
  ok(T('sportsfan').test({}, { sportsWon: 3 }) && !T('sportsfan').test({}, { sportsWon: 2 }) && !T('sportsfan').test({}, {}), 'sports fan trophy');
  ok(T('hattrick').test({ stats: { hockey: { bestRunHard: 3 } } }, P0) && !T('hattrick').test({ stats: { hockey: { bestRunHard: 2 } } }, P0) && !T('hattrick').test({}, P0), 'hat trick trophy'); }
// v5.63 What's new pop-up
{ const D = R.whatsNewDue;
  ok(D({}, '5.63', true) === 'show' && D({ seenVersion: '5.40' }, '5.63', true) === 'show', 'shown once to players with progress');
  ok(D({}, '5.63', false) === 'silent', 'a fresh save is just marked seen');
  ok(D({ seenVersion: '5.63' }, '5.63', true) === null && D(undefined, '5.63', false) === 'silent', 'not shown again');
}
console.log(fails ? fails + ' FAILED' : 'quest tests passed'); process.exit(fails ? 1 : 0);
