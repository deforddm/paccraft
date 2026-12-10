// v5.74 Creeper Defense (Puzzle): tower defense. Build arrow, TNT and frost turrets beside a winding path and stop
// every wave of Mudges before they reach your base. Gold from kills buys and upgrades turrets. Level = wave.
// The whole simulation is pure (window.PCDefense) so tests/defense.test.js can play it in node.
(function () {
  'use strict';
  var COLS = 10, ROWS = 11;
  var WAY = [[-1, 1], [8, 1], [8, 4], [1, 4], [1, 7], [8, 7], [8, 9], [-1, 9]];   // the path, cell centres
  var TYPES = {
    arrow: { name: 'ARROW', cost: 50, range: 2.2, dmg: 10, rate: 0.6, col: '#c9a56a' },
    tnt: { name: 'TNT', cost: 80, range: 2.0, dmg: 22, rate: 1.4, splash: 1.1, col: '#d8322b' },
    frost: { name: 'FROST', cost: 60, range: 1.9, dmg: 4, rate: 0.8, slow: 0.5, slowT: 1.6, col: '#7ec8ff' }
  };
  var KINDS = {
    mudge: { hp: 1, sp: 1.1, gold: 1, mon: 'mudge' },
    rumble: { hp: 0.6, sp: 1.8, gold: 1, mon: 'rumble' },
    frost: { hp: 3, sp: 0.7, gold: 2, mon: 'frost' },
    boss: { hp: 14, sp: 0.6, gold: 10, mon: 'fright', boss: true }
  };
  // path geometry: segment lengths and the cells the path covers
  var SEG = [], LEN = 0, PATHC = {};
  for (var i = 0; i < WAY.length - 1; i++) {
    var a = WAY[i], b = WAY[i + 1], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]); SEG.push(l); LEN += l;
    for (var k = 0; k <= l; k++) { var x = a[0] + Math.sign(b[0] - a[0]) * k, y = a[1] + Math.sign(b[1] - a[1]) * k; if (x >= 0 && x < COLS) PATHC[x + ',' + y] = 1; }
  }
  function posAt(d) {   // cell-space position d cells along the path
    for (var i = 0; i < SEG.length; i++) {
      if (d <= SEG[i] || i === SEG.length - 1) { var a = WAY[i], b = WAY[i + 1], f = Math.min(1, Math.max(0, d / SEG[i])); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
      d -= SEG[i];
    }
  }
  function buildable(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && !PATHC[x + ',' + y]; }
  function waveList(n) {   // what wave n sends, in order
    var out = [], count = 6 + 2 * n;
    for (var i = 0; i < count; i++) {
      var k = 'mudge';
      if (n >= 3 && i % 3 === 2) k = 'rumble';
      if (n >= 5 && i % 5 === 4) k = 'frost';
      out.push(k);
    }
    if (n % 5 === 0) out.push('boss');
    return out;
  }
  function hpFor(kind, n) { return Math.round(30 * Math.pow(1.22, n - 1) * KINDS[kind].hp); }
  function makeState() { return { gold: 120, lives: 10, wave: 0, towers: [], foes: [], queue: [], spawnT: 0, active: false, kills: 0, leaked: 0, events: [], score: 0 }; }
  function towerAt(st, x, y) { return st.towers.filter(function (t) { return t.x === x && t.y === y; })[0] || null; }
  function upCost(t) { return t.lv >= 3 ? 0 : Math.round(TYPES[t.type].cost * (t.lv === 1 ? 0.8 : 1.2)); }
  function place(st, x, y, type) {
    if (!TYPES[type] || !buildable(x, y) || towerAt(st, x, y) || st.gold < TYPES[type].cost) return false;
    st.gold -= TYPES[type].cost; st.towers.push({ x: x, y: y, type: type, lv: 1, cd: 0, fx: 0 }); return true;
  }
  function upgrade(st, x, y) {
    var t = towerAt(st, x, y); if (!t || t.lv >= 3 || st.gold < upCost(t)) return false;
    st.gold -= upCost(t); t.lv++; return true;
  }
  function stat(t, k) { var b = TYPES[t.type][k]; return k === 'dmg' ? b * Math.pow(1.6, t.lv - 1) : k === 'range' ? b + 0.3 * (t.lv - 1) : b; }
  function startWave(st) {
    if (st.active) return false;
    st.wave++; st.queue = waveList(st.wave); st.spawnT = 0; st.active = true; return true;
  }
  function step(st, dt) {
    st.events.length = 0;
    if (!st.active) return;
    st.spawnT -= dt;
    if (st.queue.length && st.spawnT <= 0) { var k = st.queue.shift(), hp = hpFor(k, st.wave); st.foes.push({ kind: k, hp: hp, max: hp, d: 0, slowT: 0 }); st.spawnT = k === 'boss' ? 1.6 : 0.8; }
    st.foes.forEach(function (f) { var sp = KINDS[f.kind].sp * (f.slowT > 0 ? 0.5 : 1); if (f.slowT > 0) f.slowT -= dt; f.d += sp * dt; });
    for (var i = st.foes.length - 1; i >= 0; i--) if (st.foes[i].d >= LEN) { st.lives -= KINDS[st.foes[i].kind].boss ? 3 : 1; st.leaked++; st.events.push({ t: 'leak' }); st.foes.splice(i, 1); }
    st.towers.forEach(function (t) {
      if (t.fx > 0) t.fx -= dt;
      t.cd -= dt; if (t.cd > 0) return;
      var r = stat(t, 'range'), best = null;
      st.foes.forEach(function (f) { if (f.hp <= 0) return; var p = posAt(f.d), dx = p[0] - t.x, dy = p[1] - t.y; if (dx * dx + dy * dy <= r * r && (!best || f.d > best.d)) best = f; });
      if (!best) return;
      t.cd = TYPES[t.type].rate; t.fx = 0.12; var dmg = stat(t, 'dmg'), bp = posAt(best.d); t.aim = bp;
      if (t.type === 'tnt') { st.foes.forEach(function (f) { var p = posAt(f.d); if (Math.hypot(p[0] - bp[0], p[1] - bp[1]) <= TYPES.tnt.splash) f.hp -= dmg; }); st.events.push({ t: 'boom', x: bp[0], y: bp[1] }); }
      else { best.hp -= dmg; if (t.type === 'frost') best.slowT = TYPES.frost.slowT; st.events.push({ t: t.type, x: bp[0], y: bp[1] }); }
    });
    for (var j = st.foes.length - 1; j >= 0; j--) {
      var f = st.foes[j]; if (f.hp > 0) continue;
      var g = (4 + st.wave) * KINDS[f.kind].gold, p = posAt(f.d); st.gold += g; st.kills++; st.score += 10 * st.wave * KINDS[f.kind].gold;
      st.events.push({ t: 'kill', x: p[0], y: p[1], gold: g, boss: !!KINDS[f.kind].boss }); st.foes.splice(j, 1);
    }
    if (!st.queue.length && !st.foes.length) { st.active = false; var bonus = 20 + 5 * st.wave; st.gold += bonus; st.events.push({ t: 'clear', bonus: bonus }); }
  }
  var api = { COLS: COLS, ROWS: ROWS, WAY: WAY, TYPES: TYPES, KINDS: KINDS, LEN: LEN, posAt: posAt, buildable: buildable, waveList: waveList, hpFor: hpFor,
    makeState: makeState, place: place, upgrade: upgrade, upCost: upCost, towerAt: towerAt, startWave: startWave, step: step, stat: stat };
  if (typeof window !== 'undefined') window.PCDefense = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  var CS = 30, OX = 10, OY = 48, BY = OY + ROWS * CS + 6, ORDER = ['arrow', 'tnt', 'frost'];
  PCMini.reg({
    id: 'defense', name: 'Creeper Defense', cat: 'puzzle', medals: [1500, 6000, 15000], music: 'forest', lives: 0, noLevel: true,
    w: 320, h: 420,
    blurb: 'Stop the Mudges before they reach your base! Pick a turret, tap a grass square to build it, and tap a turret to upgrade it. ARROW shoots fast, TNT hits a crowd, FROST slows them down. Tap GO to send the next wave.',
    controls: { dpad: false, a: 'GO', b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      for (var y = 0; y < h; y += 12) for (var x = 0; x < w; x += 12) g.drawImage(tex.blocks[T.GRASS].top, 0, 0, 16, 16, x, y, 12, 12);
      g.fillStyle = '#9a8566'; g.fillRect(0, 10, 50, 10); g.fillRect(40, 10, 10, 30); g.fillRect(8, 30, 42, 10);
      g.fillStyle = '#c9a56a'; g.fillRect(16, 22, 8, 8); g.fillStyle = '#d8322b'; g.fillRect(30, 22, 8, 8); g.fillStyle = '#7ec8ff'; g.fillRect(52, 24, 8, 8);
      g.drawImage(tex.mons.mudge[0], 2, 9, 11, 11);
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, D = window.PCDefense, st = D.makeState(), pick = 'arrow', autoT = 0, layer = null, blasts = [], sel = null;
      function cx(x) { return OX + x * CS + CS / 2; } function cy(y) { return OY + y * CS + CS / 2; }
      function buildLayer() {
        layer = document.createElement('canvas'); layer.width = W; layer.height = H; var g = layer.getContext('2d'); g.imageSmoothingEnabled = false;
        for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
          var path = !D.buildable(x, y);
          g.drawImage(c.tex.blocks[path ? T.DIRT : T.GRASS].top, 0, 0, 16, 16, OX + x * CS, OY + y * CS, CS, CS);
          if (path) { g.fillStyle = 'rgba(255,230,170,0.18)'; g.fillRect(OX + x * CS, OY + y * CS, CS, CS); }
        }
        var e = D.WAY[D.WAY.length - 1]; g.fillStyle = '#3f8fe0'; g.fillRect(OX, cy(e[1]) - CS / 2, 8, CS);   // the base at the exit
      }
      buildLayer(); autoT = 4;
      c.say('CREEPER DEFENSE', 'BUILD TURRETS - THEN TAP GO', 2);
      function go() { if (st.active) return; if (D.startWave(st)) { c.fx('go'); c.say('WAVE ' + st.wave, st.wave % 5 === 0 ? 'BOSS WAVE!' : null, 1.2); autoT = 0; } }
      function hitEvents() {
        st.events.forEach(function (e) {
          if (e.t === 'kill') { c.add(10 * st.wave * (e.boss ? 10 : 1), cx(e.x), cy(e.y) - 10, '#ffe680'); c.K.pop(cx(e.x), cy(e.y), '+' + e.gold, '#f7c936'); c.fx(e.boss ? 'boom' : 'bonk'); if (e.boss) c.ore(c.oreRoll(), cx(e.x), cy(e.y) - 30); }
          else if (e.t === 'boom') { blasts.push({ x: cx(e.x), y: cy(e.y), t: 0.3 }); c.fx('boom'); }
          else if (e.t === 'leak') { c.fx('shieldhit'); c.buzz([40, 30, 40]); c.shake = 0.25; }
          else if (e.t === 'clear') {
            c.levelUp(true); c.say('WAVE ' + st.wave + ' CLEAR!', '+' + e.bonus + ' GOLD', 1.6); c.fx('extralife'); autoT = 8;
            if (st.wave % 5 === 0) c.ore('diamond', W / 2, H / 2 - 30); else if (st.wave % 3 === 0) c.ore(c.oreRoll(), W / 2, H / 2 - 30);
          }
        });
      }
      return {
        a: go,
        tap: function (x, y) {
          if (y >= BY) {   // the picker row: three turrets and GO
            var b = Math.floor((x - 10) / 75);
            if (b >= 0 && b < 3) { pick = ORDER[b]; sel = null; c.fx('click'); } else if (b === 3) go();
            return;
          }
          var gx = Math.floor((x - OX) / CS), gy = Math.floor((y - OY) / CS);
          if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) { sel = null; return; }
          var t = D.towerAt(st, gx, gy);
          if (t) {
            if (sel && sel.x === gx && sel.y === gy) { if (D.upgrade(st, gx, gy)) { c.fx('unlock'); c.K.pop(cx(gx), cy(gy) - 12, 'LEVEL ' + t.lv, '#7dff8a'); } else { c.fx('nope'); c.K.pop(cx(gx), cy(gy) - 12, t.lv >= 3 ? 'MAX' : 'NEED ' + D.upCost(t), '#ff8a8a'); } }
            else { sel = { x: gx, y: gy }; c.fx('click'); }
            return;
          }
          sel = null;
          if (!D.buildable(gx, gy)) { c.fx('nope'); return; }
          if (D.place(st, gx, gy, pick)) { c.fx('place'); c.buzz(10); } else { c.fx('nope'); c.K.pop(cx(gx), cy(gy) - 12, 'NEED ' + D.TYPES[pick].cost, '#ff8a8a'); }
        },
        lines: function () { return [['Waves cleared', String(st.wave - (st.active ? 1 : 0))], ['Mudges stopped', String(st.kills)], ['Turrets built', String(st.towers.length)]]; },
        label: function () { return 'WAVE ' + Math.max(1, st.wave); },
        update: function (dt) {
          if (!st.active && autoT > 0) { autoT -= dt; if (autoT <= 0 && st.wave > 0) go(); }
          D.step(st, dt); hitEvents();
          for (var i = blasts.length - 1; i >= 0; i--) { blasts[i].t -= dt; if (blasts[i].t <= 0) blasts.splice(i, 1); }
          if (st.lives <= 0 && !c.done) { st.lives = 0; c.fx('death'); c.end(st.wave > 1, 'THE MUDGES GOT THROUGH!', [['Reached wave', String(st.wave)]]); }
        },
        draw: function (g) {
          g.fillStyle = '#1b1426'; g.fillRect(0, 0, W, H); g.drawImage(layer, 0, 0); g.imageSmoothingEnabled = false;
          st.towers.forEach(function (t) {
            var x = OX + t.x * CS, y = OY + t.y * CS, ty = D.TYPES[t.type];
            if (sel && sel.x === t.x && sel.y === t.y) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; g.beginPath(); g.arc(x + CS / 2, y + CS / 2, D.stat(t, 'range') * CS, 0, Math.PI * 2); g.stroke(); }
            g.fillStyle = '#1a1420'; g.fillRect(x + 3, y + 3, CS - 6, CS - 6); g.fillStyle = ty.col; g.fillRect(x + 5, y + 5, CS - 10, CS - 10);
            g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 5, y + CS - 11, CS - 10, 6);
            for (var p = 0; p < t.lv; p++) { g.fillStyle = '#ffe680'; g.fillRect(x + 7 + p * 6, y + 7, 4, 4); }
            if (t.fx > 0 && t.aim && t.type !== 'tnt') { g.strokeStyle = t.type === 'frost' ? '#bfe8ff' : '#fff0a0'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + CS / 2, y + CS / 2); g.lineTo(cx(t.aim[0]), cy(t.aim[1])); g.stroke(); }
          });
          st.foes.forEach(function (f) {
            var p = D.posAt(f.d), x = cx(p[0]), y = cy(p[1]), sz = D.KINDS[f.kind].boss ? 26 : 20;
            c.mon(g, D.KINDS[f.kind].mon, x - sz / 2, y - sz / 2, sz, 2);
            if (f.slowT > 0) { g.fillStyle = 'rgba(126,200,255,0.35)'; g.fillRect(x - sz / 2, y - sz / 2, sz, sz); }
            g.fillStyle = '#300'; g.fillRect(x - 10, y - sz / 2 - 5, 20, 3); g.fillStyle = '#5ef08a'; g.fillRect(x - 10, y - sz / 2 - 5, 20 * Math.max(0, f.hp) / f.max, 3);
          });
          blasts.forEach(function (b) { g.fillStyle = 'rgba(255,160,60,' + (b.t / 0.3 * 0.6) + ')'; g.beginPath(); g.arc(b.x, b.y, D.TYPES.tnt.splash * CS * (1.2 - b.t), 0, Math.PI * 2); g.fill(); });
          c.text(g, 'GOLD ' + st.gold, 8, 27, 2, '#ffe680');
          c.text(g, 'BASE ' + st.lives, 140, 27, 2, st.lives <= 3 ? '#ff7a6a' : '#7ec8ff');
          var nx = st.active ? 'WAVE ' + st.wave : 'NEXT ' + (st.wave + 1); c.text(g, nx, W - 8 - PCTex.textWidth(nx, 1), 31, 1, '#bbb');
          ORDER.forEach(function (k, i) {
            var ty = D.TYPES[k], x = 10 + i * 75, on = pick === k, can = st.gold >= ty.cost;
            g.fillStyle = on ? '#fff' : '#1a1420'; g.fillRect(x, BY, 70, 34); g.fillStyle = on ? '#3a2f48' : '#2a2236'; g.fillRect(x + 2, BY + 2, 66, 30);
            g.fillStyle = ty.col; g.fillRect(x + 6, BY + 8, 16, 16);
            c.text(g, ty.name, x + 26, BY + 7, 1, '#fff'); c.text(g, String(ty.cost), x + 26, BY + 19, 1, can ? '#ffe680' : '#ff7a6a');
          });
          var gx0 = 10 + 3 * 75; g.fillStyle = st.active ? '#2a2236' : '#3f9a4a'; g.fillRect(gx0, BY, 75, 34);
          c.ctext(g, st.active ? '...' : 'GO', gx0 + 37, BY + 6, 2, '#fff'); if (!st.active && st.wave > 0 && autoT > 0) c.ctext(g, 'IN ' + Math.ceil(autoT), gx0 + 37, BY + 24, 1, '#dfffe0');
          if (sel) { var t = D.towerAt(st, sel.x, sel.y); if (t) { var tip = t.lv >= 3 ? 'MAX LEVEL' : 'TAP AGAIN TO UPGRADE - ' + D.upCost(t) + ' GOLD'; g.fillStyle = 'rgba(16,12,30,0.85)'; g.fillRect(OX, OY, COLS * CS, 14); c.ctext(g, tip, W / 2, OY + 4, 1, '#7dff8a'); } }
        }
      };
    }
  });
})();
