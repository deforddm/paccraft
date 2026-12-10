// v5.58 Block Stack Sprint 40 helpers
'use strict';
global.window = {}; global.PCCab = { register: function () {} };
require('../src/games/stack.js');
const K = window.PCStack; let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
ok(K.SPRINT === 40 && !K.sprintDone(39) && K.sprintDone(40) && K.sprintDone(43), 'sprint ends at 40 lines (a tetris past 40 still counts)');
ok(K.betterTime(0, 95.2) && K.betterTime(undefined, 95.2) && K.betterTime(100, 95.2) && !K.betterTime(90, 95.2) && !K.betterTime(90, 90) && !K.betterTime(0, 0), 'best time only improves');
ok(K.clockText(59.97) === '1:00.0' && K.clockText(65.27) === '1:05.3' && K.clockText(0) === '0:00.0' && K.clockText(9.94) === '0:09.9' && K.clockText(600) === '10:00.0', 'sprint clock text');
console.log(fails ? fails + ' FAILED' : 'block stack sprint tests passed'); process.exit(fails ? 1 : 0);
