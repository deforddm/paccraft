// v5.69 Cart Kart Time Trial: records per track, the best-lap ghost, and the clock text.
global.window = {}; global.PCMini = { reg: function () {} };
require('../src/games/pack-v511.js');
var K = window.PCCartKart, fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL ' + m); } }
var st = {}, g1 = [[10, 20, 0], [12, 20, 5]], g2 = [[11, 21, 3]];
var a = K.ttRecord(st, 2, [9.4, 8.7, 8.9], 27.0, g1);
ok(a.total && a.lap && st.kartTT[2].total === 27 && st.kartTT[2].lap === 8.7 && st.kartTT[2].ghost === g1 && st.kartTT[2].runs === 1, 'first run sets the record, best lap and ghost');
var b = K.ttRecord(st, 2, [9.0, 9.1, 9.2], 27.3, g2);
ok(!b.total && !b.lap && st.kartTT[2].total === 27 && st.kartTT[2].ghost === g1 && st.kartTT[2].runs === 2, 'a slower run keeps the record and the ghost');
var c = K.ttRecord(st, 2, [9.6, 8.5, 9.6], 27.7, g2);
ok(!c.total && c.lap && st.kartTT[2].lap === 8.5 && st.kartTT[2].ghost === g2 && st.kartTT[2].total === 27, 'a faster lap replaces the ghost even without a record total');
ok(!st.kartTT[0] && K.ttRecord(st, 0, [10, 10, 10], 30, g1).total && st.kartTT[2].total === 27, 'tracks are kept apart');
ok(K.ghostAt(g1, 0)[0] === 10 && K.ghostAt(g1, 0.06)[2] === 0.05 && K.ghostAt(g1, 0.2) === null && K.ghostAt(null, 1) === null, 'ghost position by time');
ok(K.clock(27) === '0:27.0' && K.clock(65.43) === '1:05.4' && K.clock(9.96) === '0:10.0', 'clock text (' + K.clock(9.96) + ')');
ok(JSON.stringify(st).length < 4000, 'saved records stay small');
console.log(fails ? fails + ' kart test(s) failed' : 'cart kart time trial tests passed');
process.exit(fails ? 1 : 0);
