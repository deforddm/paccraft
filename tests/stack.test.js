// v5.58 Block Stack Sprint 40 helpers
'use strict';
global.window = {}; global.PCCab = { register: function () {} };
require('../src/games/stack.js');
const K = window.PCStack; let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
ok(K.SPRINT === 40 && !K.sprintDone(39) && K.sprintDone(40) && K.sprintDone(43), 'sprint ends at 40 lines (a tetris past 40 still counts)');
ok(K.betterTime(0, 95.2) && K.betterTime(undefined, 95.2) && K.betterTime(100, 95.2) && !K.betterTime(90, 95.2) && !K.betterTime(90, 90) && !K.betterTime(0, 0), 'best time only improves');
ok(K.clockText(59.97) === '1:00.0' && K.clockText(65.27) === '1:05.3' && K.clockText(0) === '0:00.0' && K.clockText(9.94) === '0:09.9' && K.clockText(600) === '10:00.0', 'sprint clock text');
const a = K.holdSwap({ name: 'T', ore: { cell: 1, kind: 'gold' } }, null, true);
ok(a && a.held.name === 'T' && a.held.ore.kind === 'gold' && a.cur === null && a.canHold === false, 'first hold banks the piece and takes the next');
const b = K.holdSwap({ name: 'I', ore: null }, a.held, true);
ok(b && b.held.name === 'I' && b.cur.name === 'T' && b.cur.ore.kind === 'gold', 'later hold swaps, keeping the ore');
ok(K.holdSwap({ name: 'O' }, a.held, false) === null && K.holdSwap(null, null, true) === null, 'only once per piece');
ok(K.peekNext('T', ['I', 'O', 'S'], 3).join() === 'T,S,O' && K.peekNext('T', ['S'], 3).join() === 'T,S' && K.peekNext('T', [], 1).join() === 'T', 'peek reads the bag from its end');
{ const b = K.shuffled(); ok(b.length === 7 && new Set(b).size === 7, 'a fresh bag has all 7 pieces'); }
console.log(fails ? fails + ' FAILED' : 'block stack sprint tests passed'); process.exit(fails ? 1 : 0);
