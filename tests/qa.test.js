// v5.37 the ?qaLevel QA hook only works on a local dev server.
'use strict';
const Wd = require('../src/world.js');
global.window = { PCWorld: Wd }; global.PCWorld = Wd;
global.PCCab = { register: () => {}, kit: () => ({}) };
global.PCTex = { hero: () => ({}) };
const vm = require('vm'), fs = require('fs'), path = require('path');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/mini.js'), 'utf8'));
const q = PCMini.qaLevel;
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
ok(q({ hostname: 'localhost', search: '?qaLevel=7' }) === 7, 'localhost works');
ok(q({ hostname: '127.0.0.1', search: '?x=1&qaLevel=4' }) === 4, '127.0.0.1 works');
ok(q({ hostname: 'deforddm.github.io', search: '?qaLevel=9' }) === 0, 'live site ignores it');
ok(q({ hostname: 'localhost.evil.com', search: '?qaLevel=9' }) === 0, 'look-alike host ignored');
ok(q({ hostname: '', search: '?qaLevel=9' }) === 0 && q(null) === 0 && q({ hostname: 'localhost', search: '' }) === 0, 'no host / no param ignored');
ok(q({ hostname: 'localhost', search: '?qaLevel=99' }) === 30 && q({ hostname: 'localhost', search: '?qaLevel=0' }) === 1, 'clamped 1..30');
console.log(fails ? fails + ' FAILED' : 'qa hook tests passed'); process.exit(fails ? 1 : 0);
