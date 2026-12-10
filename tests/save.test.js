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
console.log(fails ? fails + ' FAILED' : 'save audit passed (' + keys.length + ' default keys, ' + Object.keys(written).length + ' written keys checked in ' + files.length + ' files)'); process.exit(fails ? 1 : 0);
