// Gold Grab: every gold block on every stage (and its mirror) must be reachable without digging.
global.window = {};
global.PCMini = { reg: function () {}, swipe: function () {}, DX: [0, -1, 0, 1], DY: [-1, 0, 1, 0] };
require('../src/games/pack-v58.js');
var G = window.PCGoldGrab, fails = 0;
for (var i = 0; i < G.levels; i++) { var r = G.reachableGold(i); if (r.got !== r.gold || r.gold < 5) { fails++; console.log('FAIL stage ' + (i + 1) + ': ' + r.got + '/' + r.gold + ' gold reachable'); } }
console.log(fails ? fails + ' FAILED' : 'gold grab tests passed (' + G.levels + ' stages)'); process.exit(fails ? 1 : 0);
