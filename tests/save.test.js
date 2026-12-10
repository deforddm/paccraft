// v5.45 save audit: every top-level save key the code writes must be listed in defaults(), or shape() drops it on reload (the v5.44 chess bug).
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
function grab(name) {      // pull a top-level function out of app.js by brace matching
  const i = app.indexOf('function ' + name + '('); if (i < 0) throw new Error('no ' + name);
  let d = 0, j = app.indexOf('{', i);
  for (let k = j; k < app.length; k++) { if (app[k] === '{') d++; else if (app[k] === '}' && --d === 0) return app.slice(i, k + 1); }
}
global.PCTex = { LOOK_DEFAULT: { shirt: 'blue' } };
const defaults = new Function(grab('defaults') + '; return defaults;')();
const shape = new Function('defaults', grab('shape') + '; return shape;')(defaults);
const keys = Object.keys(defaults());
// scan the source for writes to top-level save keys
const files = [];
(function walk(d) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); }); })(path.join(root, 'src'));
const written = {};
const RE = /\b(?:save|SV|sv)\.([A-Za-z_]\w*)\s*=(?!=)|\.save\(\)\.([A-Za-z_]\w*)\s*=(?!=)/g;
files.forEach(f => { const src = fs.readFileSync(f, 'utf8'); let m; while ((m = RE.exec(src))) { const k = m[1] || m[2]; (written[k] = written[k] || new Set()).add(path.relative(root, f)); } });
const missing = Object.keys(written).filter(k => keys.indexOf(k) < 0);
ok(missing.length === 0, 'save keys written but missing from defaults(): ' + missing.map(k => k + ' (' + [...written[k]].join(', ') + ')').join('; '));
ok(['chessR', 'chessPuz', 'chessOpen', 'chessDay', 'tower', 'prog', 'stats', 'hi'].every(k => keys.indexOf(k) >= 0), 'known keys present');
// round trip: a full save goes through JSON + shape() with nothing lost
const full = defaults();
Object.assign(full, { chessR: { r: 950, games: 4 }, chessPuz: { solved: 7, stars: { 0: 3 } }, chessOpen: { stars: { 1: 2 } }, chessDay: { last: '2026-12-09', streak: 3, best: 5, solved: 9 },
  tower: { top: 10, rush: 118, nmWins: 1 }, prog: { total: 500, lvl: 4, trophies: { rush: '2026-12-09' } }, hi: { snake: 900 }, faves: ['snake'] });
Object.assign(full.stats, { maxLv: { racer: 16 }, seenHow: { snake: 1 }, secs: { snake: 60 }, days: { '2026-12-09': 60 }, log: [['snake', 900, 0, 1]], giftDay: '2026-12-09', plays: { snake: 3 } });
const back = shape(JSON.parse(JSON.stringify(full)));
ok(JSON.stringify(back) === JSON.stringify(full), 'full save survives JSON + shape()');
ok(shape(null).stats && shape(undefined).hi && shape({ junk: 1 }).junk === undefined, 'shape() fills defaults and ignores unknown keys');
// v5.57 a backup code of a save with every current key restores identically
{ const readBackup = new Function(grab('readBackup') + '; return readBackup;')();
  const backupCode = new Function('save', grab('backupCode') + '; return backupCode;');
  const all = JSON.parse(JSON.stringify(full));
  Object.assign(all, { chessR: { r: 1010, games: 9, best: 1040, wins: [1, 2, 1, 0], streak: 0, streakLv: -1, clockWins: 2 }, chessRush: { best: 12, runs: 4, total: 30 }, ggStages: [['................'], null],
    tower: { top: 10, rush: 118, rushWins: 2, nm: 240, nmWins: 1, rushSplits: [10, 20.5], nmSplits: [] } });
  all.prog.marHardBest = 520; all.prog.marHardRuns = 2; all.stats.lastBackup = '2026-12-09'; all.ores.diamond = 3; all.name = 'Max 🎮';
  const code = backupCode(all)(), got = readBackup('  ' + code.slice(0, 30) + '\n' + code.slice(30));
  ok(code.indexOf('BLOCKCADE1:') === 0 && got && JSON.stringify(shape(got)) === JSON.stringify(shape(all)), 'backup code round trip keeps every key (emoji too)');
  // v6.1 backup file: header line, Windows line endings, read back through the same path
  const fname = new Function(grab('backupFileName') + '; return backupFileName;')(), ftext = new Function(grab('backupFileName') + ';' + grab('backupFileText') + '; return backupFileText;')();
  const d = new Date(2026, 11, 10), file = ftext(code, 7, d);
  ok(fname(d) === 'blockcade-backup-2026-12-10.txt', 'backup file name');
  ok(/^Blockcade backup - level 7 - 2026-12-10 /.test(file) && file.indexOf('\r\n' + code + '\r\n') > 0, 'backup file text has a header line and the code');
  const fromFile = readBackup(file), fromCRLF = readBackup(file.replace(/\r\n/g, '\n') + '\n\n');
  ok(fromFile && JSON.stringify(shape(fromFile)) === JSON.stringify(shape(all)) && fromCRLF && JSON.stringify(shape(fromCRLF)) === JSON.stringify(shape(all)), 'backup file restores every key (CRLF or LF)');
  ok(readBackup('Blockcade backup - level 3\r\nnot a code\r\n') === null && readBackup('hello') === null, 'a file without a code is rejected');
  ok(readBackup('BLOCKCADE1:nonsense') === null && readBackup('') === null && readBackup(code.slice(0, 40)) === null, 'broken backup codes rejected');
}
console.log(fails ? fails + ' FAILED' : 'save audit passed (' + keys.length + ' default keys, ' + Object.keys(written).length + ' written keys checked in ' + files.length + ' files)'); process.exit(fails ? 1 : 0);
