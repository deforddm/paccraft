// Gold Grab: every gold block on every stage (and its mirror) must be reachable without digging.
global.window = {};
global.PCMini = { reg: function () {}, swipe: function () {}, DX: [0, -1, 0, 1], DY: [-1, 0, 1, 0] };
require('../src/games/pack-v58.js');
var G = window.PCGoldGrab, fails = 0;
for (var i = 0; i < G.levels; i++) { var r = G.reachableGold(i); if (r.got !== r.gold || r.gold < 5) { fails++; console.log('FAIL stage ' + (i + 1) + ': ' + r.got + '/' + r.gold + ' gold reachable'); } }
// v5.47 home-made stages
var C = G.checkStage, b = G.blankStage();
function bad(m) { fails++; console.log('FAIL ' + m); }
if (!C(b).ok) bad('blank stage is playable ' + JSON.stringify(C(b)));
var noHero = b.map(function (r) { return r.replace('P', '.'); }); if (C(noHero).ok || C(noHero).why !== 'PLACE THE HERO') bad('no hero rejected');
var twoHero = b.slice(); twoHero[14] = '.P...P........$.'; if (C(twoHero).ok) bad('two heroes rejected');
var walled = b.slice(); walled[14] = '.P.....#......$.'; walled[13] = '.......#........'; for (var y = 0; y < 13; y++) walled[y] = '.......#........';
if (C(walled).ok || !/OUT OF REACH/.test(C(walled).why)) bad('walled-off gold rejected ' + JSON.stringify(C(walled)));
var ladder = walled.slice(); ladder[13] = '......H#........'; ladder[12] = '......H#........'; for (var y2 = 0; y2 < 12; y2++) ladder[y2] = '......H.........'; ladder[0] = '......H.........'; ladder[14] = '.P....H#......$.';
if (!C(ladder).ok) bad('ladder over the wall makes it reachable ' + JSON.stringify(C(ladder)));
if (C(b.slice(0, 15)).ok || C(b.map(function (r) { return r.replace('.', 'Z'); })).ok) bad('bad size / tile rejected');
var many = b.slice(); many[10] = 'EEEEE...........'; if (C(many).ok) bad('too many mudges rejected');
// v5.48 share codes
var code = G.stageCode(ladder), back = G.readStageCode(code);
if (!(code.indexOf('GG1:') === 0 && code.length < 200 && back && back.join('') === ladder.join(''))) bad('share code round trip (' + code.length + ' chars)');
if (G.readStageCode(code.replace('GG1:', 'GG2:')) || G.readStageCode(code.slice(0, code.length - 3)) || G.readStageCode('GG1:Z') || G.readStageCode('') || G.readStageCode(null)) bad('broken codes rejected');
if (G.readStageCode(G.stageCode(walled))) bad('a code for an unplayable stage is rejected');
if (!G.readStageCode(' ' + code.slice(0, 20) + '\n' + code.slice(20) + ' ')) bad('spaces and line breaks in a pasted code are ignored');
console.log(fails ? fails + ' FAILED' : 'gold grab tests passed (' + G.levels + ' stages + builder checks)'); process.exit(fails ? 1 : 0);
