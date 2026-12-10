/* PacCraft — app shell: screens, save data, input, HUD, crafting, hero, builder wiring, game loop. */
(function () {
  'use strict';
  var VERSION = '6.8.0';
  var Wd = PCWorld, TILE = Wd.TILE, W = Wd.W, H = Wd.H, A = PCAudio;
  var $ = function (id) { return document.getElementById(id); };
  var tex = PCTex.build();

  // ================= save data =================
  // v5.1.1 save guard. Progress lives in localStorage under SAVE_KEY, with a second "safe" copy
  // under SAFE_KEY. Lifetime XP (prog.total) only ever goes up, so it tells which copy is newer:
  // - a stale copy of the game (another tab, the installed app plus a browser tab, an old version
  //   left open) can no longer write an older save over a newer one;
  // - other open copies pick up a newer save straight away (storage event);
  // - if the main record is ever rolled back or unreadable, the next start restores the safe copy.
  var SAVE_KEY = 'paccraft-save-v1', SAFE_KEY = 'paccraft-save-safe';
  function defaults() {
    return {
      v: 1, rev: 0, resetAt: 0, name: 'Max', look: Object.assign({ pet: 'none' }, PCTex.LOOK_DEFAULT), hats: ['miner', 'cap', 'none'], pets: ['none'],
      ores: { coal: 0, iron: 0, gold: 0, diamond: 0, ember: 0 },
      up: { pick: 0, boots: 0, hearts: 0, power: 0, magnet: 0, bag: 0, armor: 0 }, tnt: 1,
      best: 0, maxLevel: 1, difficulty: 'easy',
      settings: { sfx: true, music: true, haptics: true, dpad: true, lefty: false, pushDig: true, sfxVol: 1, musicVol: 1 },
      levels: [], stats: { gems: 0, bonks: 0, mined: 0, games: 0 }, tips: 0, hi: {}, prog: null, tower: null, faves: [],
      chessR: null, chessPuz: null, chessOpen: null, chessDay: null, chessRush: null, cratePush: null, chessEnd: null, chessGame: null, ggStages: []   // v5.44 fix: shape() keeps only keys listed here, so chess progress was lost on reload
    };
  }
  function xpOf(s) { return (s && s.prog && s.prog.total) || 0; }
  // is save a newer than save b? A reset or restore (resetAt) beats any older save; otherwise more lifetime XP wins
  function newer(a, b) { var ra = (a && a.resetAt) || 0, rb = (b && b.resetAt) || 0; return ra !== rb ? ra > rb : xpOf(a) > xpOf(b); }
  function readKey(key) { try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function shape(s) {
    var d = defaults();
    if (s && typeof s === 'object') Object.keys(d).forEach(function (k) {
      if (s[k] === undefined) return;
      if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) d[k] = Object.assign(d[k], s[k]); else d[k] = s[k];
    });
    return d;
  }
  var restoredFromSafe = false;
  function load() {
    var main = readKey(SAVE_KEY), safe = readKey(SAFE_KEY);
    if (safe && (!main || newer(safe, main))) { restoredFromSafe = !!main || xpOf(safe) > 0; return shape(safe); }
    return shape(main);
  }
  var save = load();
  var saveTimer = null, saveWarned = false;
  // replace the save in place, so every screen and game holding a reference sees the new data
  function adopt(s) {
    var n = shape(s);
    Object.keys(save).forEach(function (k) { delete save[k]; });
    Object.assign(save, n);
    try { applySettings(); renderer.setLook(save.look); } catch (e) { }
    try { if (current === 'hub') enterHub(); } catch (e) { }
  }
  function writeNow(force) {
    saveTimer = null;
    try {
      if (!force) {
        var stored = readKey(SAVE_KEY);
        if (stored && newer(stored, save)) { adopt(stored); return; }   // this copy is stale — never write it over newer progress
      }
      save.rev = (save.rev || 0) + 1;
      var json = JSON.stringify(save);
      localStorage.setItem(SAVE_KEY, json);
      var safe = force ? null : readKey(SAFE_KEY);
      if (force || !safe || !newer(safe, save)) localStorage.setItem(SAFE_KEY, json);
    } catch (e) {
      if (!saveWarned) { saveWarned = true; try { toast('Could not save! Storage is full or blocked.', 4000); } catch (e2) { } }
    }
  }
  function persist(now, force) {
    if (saveTimer) clearTimeout(saveTimer);
    if (now || force) writeNow(force); else saveTimer = setTimeout(function () { writeNow(false); }, 400);
  }
  // another copy of the game (tab / installed app) just saved
  window.addEventListener('storage', function (e) {
    if (e.key !== SAVE_KEY || !e.newValue) return;
    var s; try { s = JSON.parse(e.newValue); } catch (er) { return; }
    if (newer(save, s)) { persist(true, true); return; }   // an older copy rolled the save back — put ours back
    adopt(s);
  });
  function syncFromStorage() { var s = readKey(SAVE_KEY); if (s && newer(s, save)) adopt(s); }
  window.addEventListener('pagehide', function () { persist(true); });
  // ask the browser not to clear the game's storage when the device runs low on space
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(function (p) { if (!p) return navigator.storage.persist(); }).catch(function () { }); } catch (e) { }

  // ---- backup codes: copy progress out, paste it back (rescue, or move to another device/address) ----
  function backupCode() { return 'BLOCKCADE1:' + btoa(unescape(encodeURIComponent(JSON.stringify(save)))); }
  // v5.10 level share codes: "PCLVL1:" + base64 of { n: name, b: biome, s: [x, y], c: crystals, t: run-length tiles }
  var LVL_TAG = 'PCLVL1:';
  function levelCode(lv) {
    var t = lv.tiles, runs = [], i = 0;
    while (i < t.length) { var v = t[i] | 0, n = 1; while (i + n < t.length && (t[i + n] | 0) === v) n++; runs.push(n > 1 ? v + '*' + n : String(v)); i += n; }
    var o = { n: (lv.name || 'My Level').slice(0, 24), b: lv.biome || 'meadow', s: lv.start ? [lv.start.x, lv.start.y] : null, c: lv.crystals || [], t: runs.join(',') };
    return LVL_TAG + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  }
  function readLevelCode(code) {
    code = String(code || '').replace(/\s+/g, ''); var i = code.indexOf(LVL_TAG); if (i < 0) return null;
    try {
      var o = JSON.parse(decodeURIComponent(escape(atob(code.slice(i + LVL_TAG.length))))), tiles = [], ok = {};
      Object.keys(Wd.TILE).forEach(function (k) { ok[Wd.TILE[k]] = 1; });
      String(o.t).split(',').forEach(function (r) { var p = r.split('*'), v = +p[0], n = p[1] ? +p[1] : 1; if (!ok[v] || !(n > 0) || n > W * H) throw 0; for (var k = 0; k < n; k++) tiles.push(v); });
      if (tiles.length !== W * H) return null;
      var inB = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H && x === (x | 0) && y === (y | 0); };
      var crystals = (o.c || []).filter(function (c) { return c && inB(c[0], c[1]); }).slice(0, 12);
      var lv = { name: String(o.n || 'Shared Level').slice(0, 24), tiles: tiles, crystals: crystals, biome: typeof o.b === 'string' ? o.b : 'meadow', start: o.s && inB(o.s[0], o.s[1]) ? { x: o.s[0], y: o.s[1] } : null };
      if (!lv.start) delete lv.start;
      Wd.makeCustomLevel(lv);           // throws if the maze can't be built
      return lv;
    } catch (e) { return null; }
  }
  window.PCLevelCode = { encode: levelCode, decode: readLevelCode };
  // v6.1 backup as a file: a header line, then the BLOCKCADE1 code (readBackup skips everything before the code)
  function backupFileName(d) { d = d || new Date(); return 'blockcade-backup-' + d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + '.txt'; }
  function backupFileText(code, lvl, d) { return 'Blockcade backup - level ' + (lvl || 1) + ' - ' + backupFileName(d).slice(17, 27) + ' - load it with Settings > Load Backup File\r\n' + code + '\r\n'; }
  function readBackup(code) {
    code = String(code || '').replace(/\s+/g, '');
    var i = code.indexOf('BLOCKCADE1:'); if (i < 0) return null;
    try { var s = JSON.parse(decodeURIComponent(escape(atob(code.slice(i + 11))))); return s && typeof s === 'object' && s.ores ? s : null; } catch (e) { return null; }
  }
  function applySettings() {
    A.setSfxVol(save.settings.sfxVol == null ? 1 : save.settings.sfxVol); A.setMusicVol(save.settings.musicVol == null ? 1 : save.settings.musicVol);
    A.setSfx(save.settings.sfx); A.setMusic(save.settings.music); A.setHaptics(save.settings.haptics);
    var c = $('controls');
    c.classList.toggle('lefty', !!save.settings.lefty);
    c.classList.toggle('nodpad', !save.settings.dpad);
    ['controls', 'cab-controls'].forEach(function (id) { var el = $(id); if (el) { el.classList.toggle('big', !!save.settings.bigBtns); el.classList.toggle('lefty', !!save.settings.lefty); } });   // v5.18 big buttons, v5.19 left-handed in every cabinet
  }

  // ================= icons =================
  function pix(rows, pal, scale) {
    var h = rows.length, w = rows[0].length, c = PCTex.mk(w, h), g = c.getContext('2d');
    rows.forEach(function (r, y) { for (var x = 0; x < w; x++) if (pal[r[x]]) { g.fillStyle = pal[r[x]]; g.fillRect(x, y, 1, 1); } });
    return PCTex.outline(c);
  }
  var ICON = {};
  function buildIcons() {
    var play = pix(['..........', '.XX.......', '.XXXX.....', '.XXXXXX...', '.XXXXXXXX.', '.XXXXXX...', '.XXXX.....', '.XX.......', '..........'], { X: '#ffffff' });
    var pause = pix(['.........', '.XX...XX.', '.XX...XX.', '.XX...XX.', '.XX...XX.', '.XX...XX.', '.........'], { X: '#ffffff' });
    var gear = pix(['....XX....', '.X.XXXX.X.', '..XXXXXX..', '.XXX..XXX.', 'XXX....XXX', 'XXX....XXX', '.XXX..XXX.', '..XXXXXX..', '.X.XXXX.X.', '....XX....'], { X: '#e8e8ee' });
    var help = pix(['..XXXX..', '.XX..XX.', '.....XX.', '....XX..', '...XX...', '...XX...', '........', '...XX...'], { X: '#ffe680' });
    var craftTable = PCTex.mk(16, 16), cg = craftTable.getContext('2d');
    cg.drawImage(tex.blocks[TILE.PLANKS].top, 0, 0);
    cg.fillStyle = '#6b4f2c'; cg.fillRect(0, 0, 16, 2); cg.fillRect(0, 0, 2, 16); cg.fillRect(14, 0, 2, 16); cg.fillRect(0, 14, 16, 2);
    cg.fillStyle = '#4e381f'; cg.fillRect(5, 2, 1, 12); cg.fillRect(10, 2, 1, 12); cg.fillRect(2, 5, 12, 1); cg.fillRect(2, 10, 12, 1);
    var tableCube = PCTex.cubeIcon({ top: craftTable, sideFull: tex.blocks[TILE.LOG].sideFull }, 48);
    ICON.play = PCTex.dataURL(play, 4); ICON.pause = PCTex.dataURL(pause, 4); ICON.gear = PCTex.dataURL(gear, 4); ICON.help = PCTex.dataURL(help, 4);
    ICON.craft = PCTex.dataURL(tableCube, 1);
    ICON.arcade = PCTex.dataURL(tex.tnt[0], 4);
    ICON.hero = PCTex.dataURL(PCTex.hero(save.look).down[0], 4);
    ICON.build = PCTex.dataURL(PCTex.cubeIcon(tex.blocks[TILE.GRASS], 48), 1);
    ICON.ore = {}; ['coal', 'iron', 'gold', 'diamond', 'ember'].forEach(function (k) { ICON.ore[k] = PCTex.dataURL(tex.ores[k], 4); });
    ICON.heart = [PCTex.dataURL(tex.heart[0], 4), PCTex.dataURL(tex.heart[1], 4)];
    ICON.pick = tex.picks.map(function (p) { return PCTex.dataURL(p, 4); });
    ICON.planks = PCTex.dataURL(PCTex.cubeIcon(tex.blocks[TILE.PLANKS], 48), 1);
    ICON.tnt = PCTex.dataURL(tex.tnt[0], 4);
    ICON.boot = PCTex.dataURL(tex.boot, 4); ICON.magnet = PCTex.dataURL(tex.magnet, 4); ICON.bag = PCTex.dataURL(tex.bag, 4);
    ICON.crystal = PCTex.dataURL(tex.crystal, 4);
    ICON.cube = {};
    Object.keys(tex.blocks).forEach(function (t) { ICON.cube[t] = PCTex.dataURL(PCTex.cubeIcon(tex.blocks[t], 48), 1); });
    ICON.blockTop = {};
    Object.keys(tex.blocks).forEach(function (t) { ICON.blockTop[t] = PCTex.dataURL(tex.blocks[t].top, 4); });
    ICON.floor = {};
    Object.keys(tex.floors).forEach(function (b) { ICON.floor[b] = PCTex.dataURL(tex.floors[b][0], 4); });
    document.querySelectorAll('[data-ico]').forEach(function (el) { var k = el.getAttribute('data-ico'); if (ICON[k]) el.style.backgroundImage = 'url(' + ICON[k] + ')'; });
    // tiled page background
    var bg = PCTex.mk(32, 32), bgg = bg.getContext('2d');
    bgg.drawImage(tex.blocks[TILE.STONE].top, 0, 0); bgg.drawImage(tex.blocks[TILE.COBBLE].top, 16, 0); bgg.drawImage(tex.blocks[TILE.DIRT].top, 0, 16); bgg.drawImage(tex.blocks[TILE.STONE].top, 16, 16);
    $('app').style.setProperty('--bgtex', 'url(' + PCTex.dataURL(bg, 2) + ')');
    $('act-mine').querySelector('img').src = ICON.pick[save.up.pick];
    $('act-block').querySelector('img').src = ICON.planks;
    $('act-tnt').querySelector('img').src = ICON.tnt;
  }
  function img(src, cls) { return '<img src="' + src + '" alt=""' + (cls ? ' class="' + cls + '"' : '') + '>'; }

  // ================= screens =================
  var current = 'hub', history = [];
  function show(id, noPush) {
    if (id === current) return;
    if (!noPush) history.push(current);
    $('screen-' + current).classList.remove('active');
    current = id;
    $('screen-' + id).classList.add('active');
    $('app').classList.toggle('in-game', id === 'game' || id === 'cab');
    if (id === 'hub') { history = []; PCQuest.clearBonus(); enterHub(); }
    if (id === 'quests') PCQuest.render();
    if (id === 'title') enterTitle();
    if (id === 'play') renderPlay();
    if (id === 'craft') renderCraft();
    if (id === 'arcade') renderArcade();
    if (id === 'hero') renderHero();
    if (id === 'settings') renderSettings();
    if (id === 'stats') renderStats();
    if (id === 'help') renderHelp();
    if (id !== 'game' && id !== 'cab') { A.sirenOff(); if (id === 'title' || id === 'hub') A.startMusic('title'); }
    if (id !== 'cab' && PCCab.isRunning()) PCCab.stop();
    requestAnimationFrame(layout);
  }
  function back() {
    var prev = history.pop() || 'hub';
    if (current === 'craft' && craftThen) { var f = craftThen; craftThen = null; f(); return; }
    if (current === 'arcade' && arcadeThen) { var fa = arcadeThen; arcadeThen = null; fa(); return; }
    show(prev, true);
  }
  document.querySelectorAll('[data-back]').forEach(function (b) { b.addEventListener('click', function () { A.play('click'); back(); }); });

  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, ms || 1800);
  }
  function modal(title, text, buttons) {
    $('modal-code').hidden = true;
    $('modal-title').textContent = title; $('modal-text').textContent = text;
    var box = $('modal-btns'); box.innerHTML = '';
    buttons.forEach(function (b) {
      var el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.textContent = b.label;
      el.addEventListener('click', function () { $('modal').hidden = true; A.play('click'); if (b.fn) b.fn(); });
      box.appendChild(el);
    });
    $('modal').hidden = false;
  }

  // ================= title =================
  var titleT = 0;
  function drawLogo() {
    var c = $('logo'), word = 'PACCRAFT', cols = word.length * 6 - 1, B = 10, side = Math.round(B * 0.4);
    c.width = cols * B + 8; c.height = 7 * B + side + 8;
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    var pac = tex.goldBlock, craft = tex.blocks[TILE.GRASS];
    for (var row = 0; row < 7; row++) {
      for (var i = 0; i < word.length; i++) {
        var gl = PCTex.GLYPH[word[i]], b = i < 3 ? pac : craft;
        for (var cx = 0; cx < 5; cx++) {
          if (gl[row * 5 + cx] !== '1') continue;
          var x = 4 + (i * 6 + cx) * B, y = 4 + row * B;
          var below = row < 6 && gl[(row + 1) * 5 + cx] === '1';
          g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + 3, y + 4, B, B + side);
          if (!below) g.drawImage(b.side, 0, 0, 16, 6, x, y + B, B, side);
          g.drawImage(b.top, 0, 0, 16, 16, x, y, B, B);
          g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + B - 1, y, 1, B); g.fillRect(x, y + B - 1, B, 1);
        }
      }
    }
  }
  // Title strip, one continuous story: the monsters chase the hero right while he eats gems;
  // he grabs the Power Crystal, they turn blue and flee left, and he chases them off screen.
  function drawTitleScene(dt) {
    var c = $('title-scene'); if (!c.width) { c.width = 230; c.height = 42; }
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    titleT += dt;
    g.clearRect(0, 0, c.width, c.height);
    var gb = tex.blocks[TILE.GRASS];
    for (var x = 0; x < c.width; x += 12) { g.drawImage(gb.side, 0, 0, 16, 6, x, 34, 12, 5); g.drawImage(gb.top, 0, 0, 16, 16, x, 30, 12, 4); }
    var v = 62, CX = c.width - 34, legA = (CX + 20) / v, legB = (CX + 24) / v, rest = 0.5;
    var t = titleT % (legA + legB + rest), chase = t < legA, t2 = t - legA;
    var set = PCTex.hero(save.look), frame = 1 + Math.floor(titleT * 8) % 2;
    var hx = chase ? -20 + v * t : CX - v * t2;
    var kinds = ['rumble', 'sly', 'frost', 'mudge'];
    if (chase) {
      for (var gx = 8; gx < CX - 8; gx += 14) if (gx > hx + 8) { g.fillStyle = '#1d6b4a'; g.fillRect(gx, 23, 3, 3); g.fillStyle = '#5ef0a8'; g.fillRect(gx, 22, 3, 3); }
      var bob = Math.sin(titleT * 6) * 1;
      g.drawImage(tex.crystal, CX - 4, Math.round(12 + bob), 9, 11);
    } else if (t2 < 0.35) { // pickup flash
      g.strokeStyle = 'rgba(227,107,255,' + (1 - t2 / 0.35) + ')'; g.lineWidth = 2;
      g.beginPath(); g.arc(CX, 20, 4 + t2 * 40, 0, Math.PI * 2); g.stroke();
    }
    if (hx > -20 && hx < c.width + 20) g.drawImage(chase ? set.right[frame] : set.left[frame], Math.round(hx) - 8, 14, 16, 16);
    if (save.look.pet && save.look.pet !== 'none') {
      var pw = PCTex.wolf(save.look.shirt, save.look.pet), px = chase ? hx - 13 : hx + 13;
      if (px > -16 && px < c.width + 16) g.drawImage(pw[chase ? 'right' : 'left'][1 + Math.floor(titleT * 9) % 2], Math.round(px) - 8, 17, 14, 14);
    }
    kinds.forEach(function (k, i) {
      var start = CX - 26 - i * 19;                  // where each monster is when the crystal is grabbed
      var mx = chase ? hx - 26 - i * 19 : start - v * 1.12 * t2;
      if (mx < -20 || mx > c.width + 20) return;
      var hop = Math.abs(Math.sin(titleT * 9 + i)) * 3;
      var ending = !chase && t2 > legB - 1.6;         // power running out: flash white
      var kind = chase ? k : (ending && Math.floor(titleT * 7) % 2 ? 'flash' : 'fright');
      g.drawImage(tex.mons[kind][Math.floor(titleT * 6 + i) % 2], Math.round(mx) - 8, Math.round(14 - hop), 16, 16);
      PCTex.drawEyes(g, Math.round(mx) - 8, Math.round(14 - hop), 1, chase ? 3 : 1, !chase);
    });
  }
  function enterTitle() {
    $('hello').textContent = 'Hi, ' + (save.name || 'Max') + '!';
    var st = '<span class="st">' + img(ICON.heart[1]) + 'Best ' + save.best + '</span><span class="st">Level ' + save.maxLevel + '</span>';
    ['coal', 'iron', 'gold', 'diamond', 'ember'].forEach(function (k) { st += '<span class="st">' + img(ICON.ore[k]) + save.ores[k] + '</span>'; });
    $('title-stats').innerHTML = st;
    var hi = document.querySelector('#btn-hero .ico'); if (hi) hi.style.backgroundImage = 'url(' + PCTex.dataURL(PCTex.hero(save.look).down[0], 4) + ')';
  }

  $('btn-title-hub').addEventListener('click', function () { A.play('click'); show('hub', true); });
  $('btn-play').addEventListener('click', function () { A.unlock(); A.play('click'); show('play'); });
  $('btn-craft').addEventListener('click', function () { A.play('click'); craftThen = null; show('craft'); });
  $('btn-hero').addEventListener('click', function () { A.play('click'); show('hero'); });
  $('btn-build').addEventListener('click', function () { A.play('click'); openBuilder(null); });
  $('btn-help').addEventListener('click', function () { A.play('click'); show('help'); });
  $('btn-settings').addEventListener('click', function () { A.play('click'); show('settings'); });

  // ================= arcade hub =================
  function drawSign() {
    var c = $('hub-sign'), word = 'BLOCKCADE', cols = word.length * 6 - 1, B = 9, side = Math.round(B * 0.4);
    c.width = cols * B + 8; c.height = 7 * B + side + 8;
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    var golden = PCQuest.level() >= 10;   // Level 10 reward: a solid-gold sign
    var blocks = golden ? [tex.blocks[TILE.GOLD], tex.blocks[TILE.GOLD], tex.blocks[TILE.DIAMOND]] : [tex.blocks[TILE.GRASS], tex.blocks[TILE.GOLD], tex.blocks[TILE.DIAMOND], tex.blocks[TILE.MAGMA], tex.blocks[TILE.CRYSTAL], tex.blocks[TILE.IRON], tex.blocks[TILE.EMBER], tex.blocks[TILE.SAND], tex.blocks[TILE.LEAVES]];
    for (var row = 0; row < 7; row++) for (var i = 0; i < word.length; i++) {
      var gl = PCTex.GLYPH[word[i]], b = blocks[i % blocks.length];
      for (var cx = 0; cx < 5; cx++) {
        if (gl[row * 5 + cx] !== '1') continue;
        var x = 4 + (i * 6 + cx) * B, y = 4 + row * B, below = row < 6 && gl[(row + 1) * 5 + cx] === '1';
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + 3, y + 4, B, B + side);
        if (!below) g.drawImage(b.side, 0, 0, 16, 6, x, y + B, B, side);
        g.drawImage(b.top, 0, 0, 16, 16, x, y, B, B);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + B - 1, y, 1, B); g.fillRect(x, y + B - 1, B, 1);
      }
    }
    if (golden) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,196,30,0.62)'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; }
  }
  var CABINETS = [
    { id: 'paccraft', cls: 'pac', name: 'PacCraft', blurb: 'Gobble gems, dig tunnels, bonk cube monsters.', start: function () { show('title'); },
      best: function () { return save.best; },
      thumb: function (g, w, h) {
        var gb = tex.blocks[TILE.GRASS], f = tex.floors.meadow[0];
        for (var y = 0; y < h; y += 16) for (var x = 0; x < w; x += 16) g.drawImage(f, x, y, 16, 16);
        [[0, 0], [16, 0], [32, 0], [48, 0], [0, 32], [48, 32]].forEach(function (p) { g.drawImage(gb.top, p[0], p[1], 16, 16); });
        for (var gx = 8; gx < w; gx += 16) { g.fillStyle = '#5ef0a8'; g.fillRect(gx - 1, 22, 3, 3); }
        g.drawImage(PCTex.hero(save.look).right[1], 14, 12, 16, 16);
        g.drawImage(tex.mons.rumble[0], 40, 12, 16, 16); PCTex.drawEyes(g, 40, 12, 1, 1);
        g.drawImage(tex.crystal, 4, 30, 9, 11);
      } }
  ];
  var thumbCache = {};
  $('hub-search').addEventListener('input', function () { var st = document.querySelector('.hub-wrap').scrollTop; enterHub(); document.querySelector('.hub-wrap').scrollTop = st; });
  // v5.12 daily gift: a small ore chest on the first visit each day; a visit streak makes it bigger (tops out at day 7)
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function giftFor(day) { var c = { coal: 2 + day, iron: 1 + Math.floor(day / 2) }; if (day >= 3) c.gold = day >= 5 ? 2 : 1; if (day >= 7) c.diamond = 1; return c; }
  var giftTries = 0;
  function dailyGift() {
    var t = today(); if (save.stats.giftDay === t) return;
    if (!$('modal').hidden || current !== 'hub') { if (giftTries++ < 20) setTimeout(dailyGift, 1500); return; }   // wait for other pop-ups to close
    var y = new Date(); y.setDate(y.getDate() - 1);
    var yk = y.getFullYear() + '-' + ('0' + (y.getMonth() + 1)).slice(-2) + '-' + ('0' + y.getDate()).slice(-2);
    var streak = save.stats.giftDay === yk ? (save.stats.giftStreak || 0) + 1 : 1, day = Math.min(7, streak), gift = giftFor(day);
    save.stats.giftDay = t; save.stats.giftStreak = streak; persist(true);
    var list = ['coal', 'iron', 'gold', 'diamond'].filter(function (k) { return gift[k]; }).map(function (k) { return gift[k] + ' ' + k; }).join(', ');
    modal('🎁 Daily Gift — Day ' + day + '!', 'Welcome back, ' + (save.name || 'Max') + '! Your chest has ' + list + '.' + (day < 7 ? ' Come back tomorrow for an even bigger one!' : ' Max streak — a diamond every day you visit!'), [
      { label: 'Open it!', cls: 'btn-green', fn: function () { Object.keys(gift).forEach(function (k) { save.ores[k] = (save.ores[k] || 0) + gift[k]; }); persist(true); A.play('extralife'); toast('Ores added to your bag!'); if (current === 'hub') { var st = document.querySelector('.hub-wrap').scrollTop; enterHub(); document.querySelector('.hub-wrap').scrollTop = st; } } }]);
  }
  window.PCDailyGift = giftFor;
  // v5.63 What's new: one pop-up per list (WN_KEY), only for players who already have progress; waits for the daily gift and other pop-ups
  var WN_KEY = '6.8', WHATS_NEW = [
    ['♟', 'Opening School', 'NEW QUIZ - name that opening! Plus 6 new openings', 'chessopen'],
    ['🎯', 'Block Darts CRICKET', 'NEW! Close 15 to 20 and the bull before Rumble - tap GAME to switch', 'darts'],
    ['👑', 'Boss Tower ENDLESS', 'NEW! Beat the Nightmare to unlock - how many bosses can you beat?', 'bosstower'],
    ['♟', "Rumble's Chess Challenge", '5 mate puzzles every week - solve all 5 for 2 diamonds', 'chessweek'],
    ['♞', "Knight's Tour", 'Jump a chess knight to every square - 10 boards', 'knight'],
    ['♟', 'Block Chess', 'SHUFFLE START mixes up the back row - 960 starts', 'chess'],
  ];
  var wnTries = 0;
  function whatsNew() {
    var due = PCQuest.whatsNewDue ? PCQuest.whatsNewDue(WN_KEY) : null; if (!due) return;
    if (due === 'silent') { save.stats.seenVersion = WN_KEY; persist(true); return; }
    if (!$('modal').hidden || current !== 'hub' || save.stats.giftDay !== today()) { if (wnTries++ < 40) setTimeout(whatsNew, 1500); return; }   // after the daily gift, never on top of another pop-up
    save.stats.seenVersion = WN_KEY; persist(true);
    var go = function (id) { return function () { if (id === 'marhard') PCQuest.marathonStart(true); else if (id === 'quests') show('quests'); else PCCab.start(id); }; };
    modal('✨ What\'s new in Blockcade', '', WHATS_NEW.map(function (w) { return { label: w[0] + ' ' + w[1], cls: 'btn-sm', fn: go(w[3]) }; }).concat([{ label: 'Cool!', cls: 'btn-green btn-sm' }]));
    $('modal-btns').classList.add('wn-btns'); var mo = new MutationObserver(function () { if ($('modal').hidden) { $('modal-btns').classList.remove('wn-btns'); mo.disconnect(); } }); mo.observe($('modal'), { attributes: true, attributeFilter: ['hidden'] });
    $('modal-text').innerHTML = WHATS_NEW.map(function (w) { return '<div class="wn-row"><b>' + w[0] + ' ' + w[1] + '</b><br><small>' + w[2] + '</small></div>'; }).join('');
  }
  function enterHub() {
    $('hub-hello').textContent = 'Hi, ' + (save.name || 'Max') + '!';
    PCQuest.welcome();   // first visit after the v3.0 update: medals for old high scores + a hello
    drawSign();
    $('hub-level').innerHTML = PCQuest.hubHTML();
    var nx = null; try { nx = PCQuest.upNext ? PCQuest.upNext() : null; } catch (e) { nx = null; }   // v5.44 Up next card
    var nb = $('hub-next'); nb.hidden = !nx;
    var bk = $('hub-backup'); if (bk) bk.hidden = !(PCQuest.backupDue && PCQuest.backupDue());   // v5.57 backup reminder
    if (nx) { nb.setAttribute('data-go', nx.game); nb.innerHTML = '<span class="hn-tag">UP NEXT</span><span class="hn-mid"><b>' + nx.title + '</b><small>' + nx.sub + '</small></span><span class="hn-go">▶</span>'; }
    var bank = '';
    ['coal', 'iron', 'gold', 'diamond', 'ember'].forEach(function (k) { bank += '<span>' + img(ICON.ore[k]) + save.ores[k] + '</span>'; });
    $('hub-bank').innerHTML = bank;
    var box = $('cabinets'); box.innerHTML = '';
    var all = CABINETS.map(function (c) { c.cat = 'classic'; return c; }).concat(PCCab.list().filter(function (d) { return !d.special; }).map(function (d) {
      return { id: d.id, cls: d.id, cat: d.cat || 'classic', twoP: !!d.twoP, isNew: !!d.isNew, name: d.name, blurb: d.blurb, thumb: d.thumb, start: function () { PCCab.start(d.id); }, best: function () { return save.hi[d.id] || 0; } };
    }));
    var lookKey = JSON.stringify(save.look);
    function makeCard(c) {
      var card = document.createElement('button'); card.className = 'cab-card ' + c.cls + (c.cat ? ' cat-' + c.cat : '');
      var tw = c.tw || 64, th = c.th || 48;
      // v5.2: cabinet thumbnails only change with the hero's look, so they're drawn once and reused.
      // v5.51: the cached canvas itself goes into the card (the grid is rebuilt from scratch, so it's never in two places),
      // instead of making a new canvas and copying it every time a tab is tapped.
      var tk = c.cat ? c.id + '|' + lookKey : null, hit = tk && thumbCache[c.id], cv;
      if (hit && hit.k === tk) cv = hit.c;
      else {
        cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
        var g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#1a1420'; g.fillRect(0, 0, tw, th);
        try { c.thumb(g, tw, th, tex, save.look); } catch (e) { if (window.console) console.error('thumb ' + c.id, e); }
        if (tk) thumbCache[c.id] = { k: tk, c: cv };
      }
      card.appendChild(cv);
      var m = document.createElement('div'); m.className = 'cab-marquee'; m.textContent = c.name; card.appendChild(m);
      var b = document.createElement('div'); b.className = 'cab-blurb'; b.textContent = c.blurb; card.appendChild(b);
      var best = document.createElement('div'); best.className = 'cab-best'; best.textContent = c.best ? 'BEST ' + c.best() : c.tag; card.appendChild(best);
      if (c.cat) PCQuest.decorate(card, c.id, c.isNew);
      if (c.twoP) { var tp = document.createElement('div'); tp.className = 'cab-2p'; tp.textContent = '👥 2P'; card.appendChild(tp); }   // v5.16
      if (c.cat) {     // v5.2 favourites: tap the star to pin a game to the Faves tab
        var fav = save.faves.indexOf(c.id) >= 0, st = document.createElement('span');
        st.className = 'cab-fav' + (fav ? ' on' : ''); st.setAttribute('role', 'button'); st.setAttribute('aria-label', fav ? 'Remove from favourites' : 'Add to favourites');
        st.textContent = fav ? '★' : '☆';
        st.addEventListener('click', function (e) {
          e.stopPropagation(); A.unlock();
          var i = save.faves.indexOf(c.id);
          if (i >= 0) { save.faves.splice(i, 1); A.play('click'); } else { save.faves.push(c.id); A.play('gem'); toast(c.name + ' added to Faves!'); }
          persist(); var sc = document.querySelector('.hub-wrap').scrollTop; enterHub(); document.querySelector('.hub-wrap').scrollTop = sc;
        });
        card.appendChild(st);
      }
      card.addEventListener('click', function () { A.unlock(); A.play('click'); c.start(); });
      return card;
    }
    // the specials sit above the tabs: the Boss Tower (full width), Arcade Marathon and the Mystery Box
    var sp = $('hub-specials'); sp.innerHTML = '';
    var btop = PCBoss.floor(save), bn = PCBoss.BOSSES.length, bnew = PCBoss.WEAPONS.some(function (w) { return PCBoss.hasWeapon(save.tower, w) && save.tower.seen.indexOf(w.id) < 0; });
    var bcard = makeCard({ id: 'bosstower', cls: 'boss', name: 'Boss Tower', tw: 128, th: 40,
      blurb: btop >= bn ? (save.tower.rushWins ? 'Boss Rush cleared! Best time ' + Math.floor(save.tower.rush / 60) + ':' + ('0' + save.tower.rush % 60).slice(-2) + '. Beat it again!' : 'Tower Champion! Now try the Boss Rush: all ten bosses in a row.') : 'Ten floors, ten bosses. Next up: ' + PCBoss.BOSSES[btop].name.toLowerCase().replace(/(^|\s)\S/g, function (m) { return m.toUpperCase(); }) + '!',
      tag: btop >= bn ? '★ ALL ' + bn + ' FLOORS BEATEN ★' : 'FLOOR ' + (btop + 1) + ' / ' + bn, start: function () { PCBoss.open(); },
      thumb: function (g, w, h) { PCBoss.thumb(g, w, h, tex, TILE, save); } });
    if (!(save.stats.plays && save.stats.plays.bosstower) || bnew) { var rb = document.createElement('div'); rb.className = 'cab-ribbon new'; rb.textContent = 'NEW'; bcard.appendChild(rb); }
    sp.appendChild(bcard);
    sp.appendChild(makeCard({ id: 'marathon', cls: 'marathon', name: 'Arcade Marathon', blurb: '5 random games in a row, 60 seconds each. Rack up points!', tag: 'BEST ' + PCQuest.marBest() + ' / 500', start: function () { PCQuest.marathonStart(); },
      thumb: function (g, w, h) {
        g.fillStyle = '#16122a'; g.fillRect(0, 0, w, h);
        for (var y = 0; y < 3; y++) for (var x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#fbf7ff' : '#1b1822'; g.fillRect(x * 4, y * 4, 4, 4); }
        [TILE.GRASS, TILE.GOLD, TILE.DIAMOND, TILE.MAGMA, TILE.CRYSTAL].forEach(function (t, i) { g.drawImage(tex.blocks[t].top, 0, 0, 16, 16, 3 + i * 12, 18 + (i % 2) * 4, 10, 10); });
        PCTex.drawText(g, '5 GAMES', 11, 37, 1, '#ffe680', '#000');
      } }));
    var MH = PCQuest.marHard();   // v5.53 Marathon Hard card, locked until a 400+ normal Marathon
    sp.appendChild(makeCard({ id: 'marhard', cls: 'marathon marhard' + (MH.open ? '' : ' locked'), name: 'Marathon Hard', blurb: MH.open ? '8 games, 45 seconds each, starting at level 8. For real arcade pros!' : 'Score ' + MH.need + ' in Arcade Marathon to unlock. Your best: ' + PCQuest.marBest() + '.', tag: MH.open ? 'BEST ' + MH.best + ' / ' + MH.max : '🔒 LOCKED', start: function () { PCQuest.marathonStart(true); },
      thumb: function (g, w, h) {
        g.fillStyle = '#2a0e14'; g.fillRect(0, 0, w, h);
        for (var y = 0; y < 3; y++) for (var x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#ff5a5a' : '#1b1822'; g.fillRect(x * 4, y * 4, 4, 4); }
        [TILE.MAGMA, TILE.DIAMOND, TILE.MAGMA, TILE.DIAMOND].forEach(function (t, i) { g.drawImage(tex.blocks[t].top, 0, 0, 16, 16, 6 + i * 13, 17 + (i % 2) * 4, 10, 10); });
        PCTex.drawText(g, '8 HARD', 14, 37, 1, MH.open ? '#ff8a8a' : '#777', '#000');
      } }));
    sp.appendChild(makeCard({ id: 'mystery', cls: 'mystery', name: 'Mystery Box', blurb: 'A surprise game — and it pays DOUBLE XP!', tag: '2× XP', start: function () { PCQuest.mystery(); },
      thumb: function (g, w, h) {
        var d = tex.blocks[TILE.STONE].top;
        for (var y = 0; y < h; y += 16) for (var x = 0; x < w; x += 16) g.drawImage(d, x, y, 16, 16);
        g.fillStyle = 'rgba(10,6,16,0.6)'; g.fillRect(0, 0, w, h);
        // a taped-up wooden crate with a question mark stencilled on it
        g.fillStyle = '#0c080f'; g.fillRect(15, 7, 34, 34);
        g.drawImage(tex.blocks[TILE.PLANKS].top, 0, 0, 16, 16, 16, 8, 32, 32);
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(16, 36, 32, 4); g.fillRect(44, 8, 4, 32);
        g.fillStyle = '#8a5ad6'; g.fillRect(16, 21, 32, 6); g.fillStyle = '#b48cf0'; g.fillRect(16, 21, 32, 2);
        PCTex.drawText(g, '?', 32 - Math.round(PCTex.textWidth('?', 3) / 2), 14, 3, '#ffe680', '#000');
      } }));
    // tabs: the 48 cabinets sorted onto floors
    var TABS = [['fav', '★ Faves'], ['recent', 'Recent'], ['all', 'All'], ['classic', 'Classics'], ['action', 'Action'], ['skill', 'Skill'], ['puzzle', 'Puzzle'], ['brain', 'Brain'], ['2p', '👥 2 Players']];
    var recent = save.stats.recent || [];
    function inTab(c, t) { return t === 'all' || (t === 'fav' ? save.faves.indexOf(c.id) >= 0 : t === 'recent' ? recent.indexOf(c.id) >= 0 : t === '2p' ? !!c.twoP : c.cat === t); }
    var tab = save.settings.hubTab || 'all'; if (!TABS.some(function (t) { return t[0] === tab; })) tab = 'all';
    var tb = $('hub-tabs'); tb.innerHTML = '';
    TABS.forEach(function (t) {
      var n = all.filter(function (c) { return inTab(c, t[0]); }).length;
      var b = document.createElement('button'); b.className = 'hub-tab' + (t[0] === tab ? ' active' : ''); b.innerHTML = t[1] + ' <small>' + n + '</small>';
      b.addEventListener('click', function () { A.play('click'); save.settings.hubTab = t[0]; persist(); var st = document.querySelector('.hub-wrap').scrollTop; enterHub(); document.querySelector('.hub-wrap').scrollTop = st; });
      tb.appendChild(b);
    });
    var q = ($('hub-search').value || '').trim().toLowerCase();   // v5.14 search box: matches game names across every tab
    var shown = all.filter(function (c) { return q ? c.name.toLowerCase().indexOf(q) >= 0 : inTab(c, tab); });
    $('hub-tabs').classList.toggle('dim', !!q);
    if (tab === 'fav') shown.sort(function (a, b) { return save.faves.indexOf(a.id) - save.faves.indexOf(b.id); });
    if (tab === 'recent') shown.sort(function (a, b) { return recent.indexOf(a.id) - recent.indexOf(b.id); });
    shown.forEach(function (c) { box.appendChild(makeCard(c)); });
    if (!shown.length && q) { var nm = document.createElement('div'); nm.className = 'hub-empty'; nm.textContent = 'No games match "' + q + '".'; box.appendChild(nm); }
    else if (!shown.length && (tab === 'fav' || tab === 'recent')) { var em = document.createElement('div'); em.className = 'hub-empty'; em.textContent = tab === 'fav' ? 'No faves yet! Tap the ☆ on any game to pin it here.' : 'Games you play show up here, newest first.'; box.appendChild(em); }
    var hi = document.querySelector('#hub-hero .ico'); if (hi) hi.style.backgroundImage = 'url(' + PCTex.dataURL(PCTex.hero(save.look).down[0], 4) + ')';
    hubPet = PCPet.make(save.look, function (n) { A.play(n); });
    dailyGift(); whatsNew();
    if (!save.stats.saw55 && PCQuest.level() >= 5) { save.stats.saw55 = 1; persist(); setTimeout(function () { toast('New pets! The Cat' + (PCQuest.level() >= 9 ? ' and the Parrot are' : ' is') + ' waiting on the Hero screen.', 4000); }, 700); }
    if (!hubPetRaf) { hubPetLast = performance.now(); hubPetRaf = requestAnimationFrame(hubPetLoop); }
  }
  // the wolf sits by the greeting and barks when tapped; before adoption it's a shadow that leads to the Hero screen
  var hubPet = null, hubPetRaf = 0, hubPetLast = 0, hubPetT = 0;
  function hubPetLoop(now) {
    if (current !== 'hub' || !hubPet) { hubPetRaf = 0; return; }
    var dt = Math.min(0.05, (now - hubPetLast) / 1000); hubPetLast = now; hubPetT += dt;
    var c = $('hub-pet'), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height);
    if (hubPet.on) {
      hubPet.sit(dt); if (hubPet.wagT <= 0 && Math.floor(hubPetT) % 7 === 0 && Math.floor(hubPetT * 3) % 3 === 0) hubPet.wagT = 0.6;
      hubPet.draw(g, 24, 46, 22, 3);
    } else {
      g.globalAlpha = 0.3; g.drawImage(PCTex.wolf("#888").right[3], 13, 24, 22, 22); g.globalAlpha = 1;
      PCTex.drawText(g, "?", 34, 14, 2, "#ffe680", "#000");
    }
    hubPetRaf = requestAnimationFrame(hubPetLoop);
  }
  $('hub-pet').addEventListener('click', function () {
    if (!hubPet) return;
    if (hubPet.on) { A.unlock(); hubPet.bark(Math.random() < 0.3 ? 'YIP!' : 'WOOF!'); hubPet.hop(); A.buzz(10); }
    else { A.play('click'); toast('Pick a pet on the Hero screen!'); show('hero'); }
  });
  $('hub-arcade').addEventListener('click', function () { A.unlock(); A.play('click'); arcadeThen = null; show('arcade'); });
  $('hub-craft').addEventListener('click', function () { A.play('click'); craftThen = null; show('craft'); });
  $('hub-hero').addEventListener('click', function () { A.play('click'); show('hero'); });
  $('hub-level').addEventListener('click', function () { A.play('click'); show('quests'); });
  // v5.57 backup reminder row: tap opens the backup code, "Later" hides it for a week
  $('hub-backup').addEventListener('click', function (e) {
    A.unlock && A.unlock();
    if (e.target && e.target.classList.contains('hb-later')) { save.stats.backupSnooze = PCQuest.addDays(today(), 7); persist(true); A.play('click'); this.hidden = true; return; }
    A.play('click'); $('btn-backup').click(); this.hidden = true;
  });
  $('hub-next').addEventListener('click', function () { var id = this.getAttribute('data-go'); if (!id) return; A.unlock && A.unlock(); A.play('click'); if (id === 'paccraft') show('title'); else if (id === 'marhard') PCQuest.marathonStart(true); else PCCab.start(id); });   // v5.56 marhard
  $('hub-settings').addEventListener('click', function () { A.play('click'); show('settings'); });

  // ================= play / level select =================
  var DIFF_DESC = {
    easy: 'Slow monsters, 5 hearts, long power-ups. Great for learning!',
    normal: 'The real deal: 3 hearts and sneaky monsters.',
    hard: 'Fast monsters and short power-ups. Good luck!'
  };
  function renderPlay() {
    document.querySelectorAll('#diff-seg button').forEach(function (b) { b.classList.toggle('active', b.dataset.diff === save.difficulty); });
    $('diff-desc').textContent = DIFF_DESC[save.difficulty];
    var grid = $('tab-adventure'); grid.innerHTML = '';
    var shown = Math.max(7, Math.ceil((save.maxLevel + 1) / 7) * 7);
    for (var n = 1; n <= shown; n++) {
      var bio = Wd.biomeFor(n), wallT = bio.walls[0][0];
      var b = document.createElement('button');
      b.className = 'lvl-btn' + (n > save.maxLevel ? ' locked' : '') + (n === save.maxLevel ? ' next' : '');
      b.style.backgroundImage = 'url(' + ICON.blockTop[wallT] + ')';
      b.innerHTML = '<span class="n">' + n + '</span><span class="b">' + bio.name + '</span>';
      (function (lv, locked) {
        b.addEventListener('click', function () {
          if (locked) { A.play('nope'); toast('Beat level ' + (lv - 1) + ' to unlock!'); return; }
          A.play('click'); startAdventure(lv);
        });
      })(n, n > save.maxLevel);
      grid.appendChild(b);
    }
    renderMyLevels();
  }
  document.querySelectorAll('#diff-seg button').forEach(function (b) {
    b.addEventListener('click', function () { A.play('click'); save.difficulty = b.dataset.diff; persist(); renderPlay(); });
  });
  document.querySelectorAll('#play-tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      A.play('click');
      document.querySelectorAll('#play-tabs button').forEach(function (x) { x.classList.toggle('active', x === b); });
      $('tab-adventure').hidden = b.dataset.tab !== 'adventure'; $('tab-mine').hidden = b.dataset.tab !== 'mine';
    });
  });
  function renderMyLevels() {
    var box = $('tab-mine'); box.innerHTML = '';
    var nb = document.createElement('button'); nb.className = 'btn btn-green'; nb.innerHTML = '<span class="ico" style="background-image:url(' + ICON.build + ')"></span>Build a New Level';
    nb.addEventListener('click', function () { A.play('click'); openBuilder(null); });
    box.appendChild(nb);
    var pb = document.createElement('button'); pb.className = 'btn'; pb.textContent = 'Paste a Level Code';
    pb.addEventListener('click', function () {
      A.play('click');
      modal('Paste a level code', 'Got a code from a friend? Paste it here to add their maze to My Levels.', [
        { label: 'Cancel', cls: 'btn-sm' },
        { label: 'Add Level', cls: 'btn-green btn-sm', fn: function () {
          var lv = readLevelCode($('modal-code').value);
          if (!lv) { A.play('nope'); toast('That code didn\'t work. Check it was copied in full.', 3500); return; }
          save.levels.unshift(lv); persist(true); A.play('craft'); toast('Added "' + lv.name + '"!'); renderMyLevels();
        } }]);
      var bx = $('modal-code'); bx.value = ''; bx.readOnly = false; bx.hidden = false; bx.placeholder = 'PCLVL1:...';
    });
    box.appendChild(pb);
    if (!save.levels.length) { var e = document.createElement('div'); e.className = 'empty'; e.textContent = 'No levels yet. Build your own maze, then play it here!'; box.appendChild(e); return; }
    save.levels.forEach(function (lv, idx) {
      var card = document.createElement('div'); card.className = 'my-card';
      var th = PCBuilder.thumbnail(lv, 4);
      card.appendChild(th);
      var right = document.createElement('div');
      right.innerHTML = '<div class="nm"></div><div class="row"><button class="btn btn-sm btn-green">Play</button><button class="btn btn-sm">Edit</button><button class="btn btn-sm">Share</button><button class="btn btn-sm btn-red">✕</button></div>';
      right.querySelector('.nm').textContent = lv.name || 'My Level';
      var bs = right.querySelectorAll('button');
      bs[0].addEventListener('click', function () { A.play('click'); startCustom(lv, 'play'); });
      bs[1].addEventListener('click', function () { A.play('click'); openBuilder(idx); });
      bs[2].addEventListener('click', function () {
        A.play('click'); var code = levelCode(lv);
        modal('Share "' + (lv.name || 'My Level') + '"', 'Send this code to a friend. They tap Paste a Level Code in My Levels to play your maze.', [
          { label: 'Copy', cls: 'btn-sm', fn: function () { var bx = $('modal-code'); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { toast('Level code copied!'); }, function () { bx.hidden = false; bx.select(); document.execCommand('copy'); toast('Level code copied!'); }); else { bx.hidden = false; bx.select(); document.execCommand('copy'); toast('Level code copied!'); } } },
          { label: 'Close', cls: 'btn-sm' }]);
        var bx = $('modal-code'); bx.value = code; bx.readOnly = true; bx.hidden = false;
      });
      bs[3].addEventListener('click', function () {
        modal('Delete level?', '"' + (lv.name || 'My Level') + '" will be gone for good.', [
          { label: 'Keep', cls: 'btn-sm' }, { label: 'Delete', cls: 'btn-red btn-sm', fn: function () { save.levels.splice(idx, 1); persist(); renderMyLevels(); } }]);
      });
      card.appendChild(right);
      box.appendChild(card);
    });
  }

  // ================= game session =================
  var renderer = new PCRender.Renderer($('board'));
  renderer.setLook(save.look);
  var session = null; // { game, mode:'adventure'|'custom', levelNum, custom, from }
  function seedFor(n) { return (n * 2654435761 + 12345) >>> 0; }

  function newGame(level, levelNum, carry) {
    carry = carry || {};
    var g = new PCGame.Game(level, {
      difficulty: save.difficulty, levelNum: levelNum, upgrades: save.up, settings: { pushDig: save.settings.pushDig },
      score: carry.score || 0, hearts: carry.hearts, blocks: carry.blocks, tnt: save.tnt, extraLifeGiven: carry.extraLifeGiven
    });
    return g;
  }
  function startAdventure(n, carry) {
    var level = Wd.makeLevel(n, seedFor(n));
    session = { mode: 'adventure', levelNum: n, game: newGame(level, n, carry), t0: performance.now(), score0: carry ? (carry.score || 0) : 0 };
    save.stats.games++;
    var rec = save.stats.recent = (save.stats.recent || []).filter(function (x) { return x !== 'paccraft'; }); rec.unshift('paccraft'); if (rec.length > 8) rec.length = 8;
    persist();
    beginSession();
  }
  function startCustom(data, from) {
    var level = Wd.makeCustomLevel(data);
    session = { mode: 'custom', levelNum: 0, custom: data, from: from, game: newGame(level, 1, null) };
    beginSession();
  }
  function beginSession() {
    ['ov-pause', 'ov-clear', 'ov-over'].forEach(function (id) { $(id).hidden = true; });
    renderer.setLook(save.look);
    renderer.setGame(session.game);
    lastHud = {};
    $('act-mine').querySelector('img').src = ICON.pick[save.up.pick];
    show('game', true);
    history = ['title', 'play'];
    A.unlock();
    A.startMusic(session.game.L.biome);
    A.play('ready');
    layout();
  }

  function pauseGame(on) {
    if (!session || current !== 'game') return;
    var g = session.game;
    if (g.state === 'over' || g.state === 'done') return;
    g.paused = on;
    $('ov-pause').hidden = !on;
    if (on) { A.sirenOff(); A.stopMusic(); updatePauseToggles(); }
    else { A.startMusic(g.L.biome); if (g.powerT > 0) A.sirenOn(); }
  }
  function updatePauseToggles() {
    $('pause-sfx').textContent = 'Sound: ' + (save.settings.sfx ? 'On' : 'Off');
    $('pause-music').textContent = 'Music: ' + (save.settings.music ? 'On' : 'Off');
  }
  $('btn-pause').addEventListener('click', function () { A.play('click'); pauseGame(true); });
  $('btn-resume').addEventListener('click', function () { A.play('click'); pauseGame(false); });
  $('btn-restart').addEventListener('click', function () {
    A.play('click');
    if (session.mode === 'adventure') startAdventure(session.levelNum); else startCustom(session.custom, session.from);
  });
  $('btn-quit').addEventListener('click', function () { A.play('click'); quitSession(); });
  $('pause-sfx').addEventListener('click', function () { save.settings.sfx = !save.settings.sfx; applySettings(); persist(); updatePauseToggles(); A.play('click'); });
  $('pause-music').addEventListener('click', function () { save.settings.music = !save.settings.music; applySettings(); persist(); updatePauseToggles(); A.play('click'); });
  function quitSession() {
    A.sirenOff(); A.stopMusic();
    var from = session && session.mode === 'custom' && session.from === 'builder';
    session = null;
    if (from) { show('builder', true); layout(); } else { show('title', true); }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pauseGame(true); persist(true); } else if (current !== 'game' && current !== 'cab') syncFromStorage(); });
  window.addEventListener('blur', function () { pauseGame(true); });

  // ---- events from the game ----
  function handleEvents(events) {
    var g = session.game;
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      switch (e.type) {
        case 'gem': A.play('gem'); save.stats.gems++; break;
        case 'crystal': A.play('crystal'); A.sirenOn(); A.buzz(30); break;
        case 'power-end': A.sirenOff(); break;
        case 'mine-hit': A.play('hit', e); A.buzz(8); break;
        case 'mined':
          A.play('mined', e); if (e.byPlayer) A.buzz(18);
          save.stats.mined++;
          if (e.drop) { save.ores[e.drop]++; persist(); }
          break;
        case 'bonk': A.play('bonk'); break;
        case 'place': A.play('place'); A.buzz(15); break;
        case 'noblock': A.play('nope'); toastSoft('No blocks! Dig some walls first.'); break;
        case 'noplace': A.play('nope'); break;
        case 'notnt': A.play('nope'); toastSoft('No TNT! Craft some at the Crafting Table.'); break;
        case 'tnt-drop': A.play('tnt'); save.tnt = Math.max(0, save.tnt - 1); persist(); break;
        case 'boom': A.play('boom'); A.buzz([40, 30, 60]); break;
        case 'crumble': A.play('crumble'); break;
        case 'eat': A.play('eat'); A.buzz(25); save.stats.bonks++; break;
        case 'shield': A.play('shieldhit'); A.buzz([50, 40, 50]); toastSoft('Your armor took the hit!'); break;
        case 'food': A.play('food'); break;
        case 'food-spawn': A.play('foodspawn'); break;
        case 'extralife': A.play('extralife'); break;
        case 'go': A.play('go'); showTip(); break;
        case 'death': A.sirenOff(); A.play('death'); A.buzz([60, 40, 120]); break;
        case 'clear': A.sirenOff(); A.stopMusic(); A.play('clear'); break;
        case 'levelclear': onLevelClear(); break;
        case 'gameover': onGameOver(); break;
      }
    }
  }
  var TIPS = [
    'Move with the joystick — or swipe on the maze!',
    'Push into a wall (or tap DIG) to dig a shortcut!',
    'Grab a purple Power Crystal, then chase the monsters!',
    'Tap the block button to drop a wall behind you!',
    'Dig ore blocks for points and crafting stuff!'
  ];
  function showTip() {
    var n = save.tips || 0;
    if (n >= TIPS.length || session.mode !== 'adventure') return;
    save.tips = n + 1; persist();
    toast(TIPS[n], 3800);
  }
  var softT = 0;
  function toastSoft(m) { var n = performance.now(); if (n - softT > 2500) { softT = n; toast(m); } }

  function oreSummary(o) {
    var s = '';
    ['coal', 'iron', 'gold', 'diamond', 'ember'].forEach(function (k) { if (o[k]) s += '<span>' + img(ICON.ore[k]) + ' ×' + o[k] + '</span>'; });
    return s || '<span style="color:var(--muted)">No ores this time — try digging ore blocks!</span>';
  }
  function onLevelClear() {
    var g = session.game;
    var best = g.score > save.best; if (best) save.best = g.score;
    var html = '<div class="line"><span>Score</span><span>' + g.score + '</span></div>';
    html += '<div class="line"><span>Ores found</span></div><div class="ores">' + oreSummary(g.orestaken) + '</div>';
    if (best) html += '<div class="best">★ New best score! ★</div>';
    var earned = questReport(false, best);
    if (earned) html += PCQuest.resultHTML(earned);
    if (session.mode === 'adventure') {
      var nx = session.levelNum + 1;
      if (nx > save.maxLevel) save.maxLevel = nx;
      html += '<div class="line"><span>Next</span><span>Level ' + nx + ' · ' + Wd.biomeFor(nx).name + '</span></div>';
      $('btn-next').textContent = 'Next Level ▶';
      document.querySelector('#ov-clear h2').textContent = 'Level Clear!';
    } else {
      $('btn-next').textContent = 'Play Again';
      document.querySelector('#ov-clear h2').textContent = 'You Beat It!';
    }
    persist(true);
    $('clear-stats').innerHTML = html;
    $('ov-clear').hidden = false;
    if (earned && earned.level) PCQuest.celebrate(earned);
  }
  function onGameOver() {
    var g = session.game;
    var best = g.score > save.best; if (best) save.best = g.score;
    persist(true);
    A.stopMusic(); A.play('over');
    var html = '<div class="line"><span>Score</span><span>' + g.score + '</span></div>';
    html += '<div class="line"><span>Best</span><span class="best">' + save.best + '</span></div>';
    html += '<div class="line"><span>Ores found</span></div><div class="ores">' + oreSummary(g.orestaken) + '</div>';
    if (best) html += '<div class="best">★ New best score! ★</div>';
    var earned = questReport(true, best);
    if (earned) html += PCQuest.resultHTML(earned);
    html += '<div class="hint">Your ores are saved. Craft upgrades to get stronger!</div>';
    $('over-stats').innerHTML = html;
    logRun('paccraft', g.score, false);
    $('ov-over').hidden = false;
    if (earned && earned.level) PCQuest.celebrate(earned);
  }
  // PacCraft adventure levels pay into the Arcade Level too (custom mazes don't, so they can't be farmed)
  function questReport(final, best) {
    if (!session || session.mode !== 'adventure') return null;
    var g = session.game, secs = (performance.now() - (session.t0 || performance.now())) / 1000;
    return PCQuest.report({ game: 'paccraft', score: g.score, ores: g.orestaken, seconds: secs, final: final, newBest: best });
  }
  $('btn-next').addEventListener('click', function () {
    A.play('click');
    if (session.mode === 'adventure') startAdventure(session.levelNum + 1, session.game.carry()); else startCustom(session.custom, session.from);
  });
  $('btn-retry').addEventListener('click', function () {
    A.play('click');
    if (session.mode === 'adventure') startAdventure(session.levelNum); else startCustom(session.custom, session.from);
  });
  var craftThen = null, arcadeThen = null;
  $('btn-clear-craft').addEventListener('click', function () {
    A.play('click');
    var s = session, carry = s.game.carry();
    craftThen = function () { if (s.mode === 'adventure') startAdventure(s.levelNum + 1, carry); else startCustom(s.custom, s.from); };
    show('craft', true);
  });
  $('btn-over-craft').addEventListener('click', function () {
    A.play('click');
    var s = session;
    craftThen = function () { if (s.mode === 'adventure') startAdventure(s.levelNum); else startCustom(s.custom, s.from); };
    show('craft', true);
  });
  $('btn-clear-arcade').addEventListener('click', function () {
    A.play('click');
    var s = session, carry = s.game.carry();
    arcadeThen = function () { if (s.mode === 'adventure') startAdventure(s.levelNum + 1, carry); else startCustom(s.custom, s.from); };
    show('arcade', true);
  });
  $('btn-over-arcade').addEventListener('click', function () {
    A.play('click');
    var s = session;
    arcadeThen = function () { if (s.mode === 'adventure') startAdventure(s.levelNum); else startCustom(s.custom, s.from); };
    show('arcade', true);
  });
  $('btn-clear-menu').addEventListener('click', function () { A.play('click'); quitSession(); });
  $('btn-over-menu').addEventListener('click', function () { A.play('click'); quitSession(); });

  // ---- HUD ----
  var lastHud = {};
  function updateHUD() {
    var g = session.game;
    if (lastHud.hearts !== g.hearts || lastHud.maxH !== g.maxHearts) {
      var h = '';
      for (var i = 0; i < g.maxHearts; i++) h += img(ICON.heart[i < g.hearts ? 1 : 0], lastHud.hearts != null && i === g.hearts - 1 && g.hearts > lastHud.hearts ? 'pop' : '');
      $('hud-hearts').innerHTML = h; lastHud.hearts = g.hearts; lastHud.maxH = g.maxHearts;
    }
    if (lastHud.shield !== g.shield) {
      var sh = '';
      for (var si = 0; si < (g.up.armor || 0); si++) sh += '<img src="' + ICON.ore.ember + '" alt="" class="' + (si < g.shield ? 'on' : 'off') + '">';
      $('hud-armor').innerHTML = sh; lastHud.shield = g.shield;
    }
    if (lastHud.score !== g.score) { $('hud-score').textContent = g.score; lastHud.score = g.score; }
    if (lastHud.gems !== g.gemsLeft) { $('hud-gems').textContent = g.gemsLeft; lastHud.gems = g.gemsLeft; }
    if (lastHud.blocks !== g.blocks) { $('cnt-block').textContent = g.blocks; $('act-block').classList.toggle('empty', g.blocks <= 0); lastHud.blocks = g.blocks; }
    if (lastHud.tnt !== g.tnt) { $('cnt-tnt').textContent = g.tnt; $('act-tnt').classList.toggle('empty', g.tnt <= 0); lastHud.tnt = g.tnt; }
    var ok = JSON.stringify(g.orestaken);
    if (lastHud.ores !== ok) {
      var s = '';
      ['coal', 'iron', 'gold', 'diamond', 'ember'].forEach(function (k) { if (g.orestaken[k]) s += '<span class="oc">' + img(ICON.ore[k]) + g.orestaken[k] + '</span>'; });
      $('hud-ores').innerHTML = s; lastHud.ores = ok;
    }
    var lv = session.mode === 'adventure' ? 'LV ' + session.levelNum : 'MY LEVEL';
    if (lastHud.lv !== lv) { $('hud-level').textContent = lv; $('hud-biome').textContent = session.mode === 'adventure' ? Wd.biomeById(g.L.biome).name : (session.custom.name || ''); lastHud.lv = lv; }
    var pw = g.powerT > 0;
    if (lastHud.pw !== pw) { $('hud-power').hidden = !pw; $('hud-biome').hidden = pw; lastHud.pw = pw; }
    if (pw) $('hud-power-fill').style.width = Math.max(0, g.powerT / g.powerDuration() * 100) + '%';
  }

  // ================= input =================
  var KEYS = { ArrowUp: 0, KeyW: 0, ArrowLeft: 1, KeyA: 1, ArrowDown: 2, KeyS: 2, ArrowRight: 3, KeyD: 3 };
  var keyHeld = -1;
  document.addEventListener('keydown', function (e) {
    if (current !== 'game' || !session) return;
    if (e.target && e.target.tagName === 'INPUT') return;
    var g = session.game;
    if (e.code in KEYS) {
      e.preventDefault();
      if (!e.repeat) { g.setWant(KEYS[e.code], true); keyHeld = KEYS[e.code]; g.setHeld(keyHeld); }
    } else if (e.code === 'Space' || e.code === 'KeyJ') { e.preventDefault(); g.mine(); }
    else if (e.code === 'KeyB' || e.code === 'KeyK') g.place();
    else if (e.code === 'KeyT' || e.code === 'KeyL') g.dropTnt();
    else if (e.code === 'KeyP' || e.code === 'Escape') pauseGame(!g.paused);
  });
  document.addEventListener('keyup', function (e) {
    if (!session) return;
    if (e.code in KEYS && KEYS[e.code] === keyHeld) { keyHeld = -1; session.game.setHeld(-1); }
  });
  document.addEventListener('pointerdown', function () { A.unlock(); }, { passive: true });

  // swipe anywhere on the maze
  (function () {
    var st = $('stage'), sx = 0, sy = 0, active = false, pid = null;
    st.addEventListener('pointerdown', function (e) { active = true; pid = e.pointerId; sx = e.clientX; sy = e.clientY; try { st.setPointerCapture(e.pointerId); } catch (x) { } });
    st.addEventListener('pointermove', function (e) {
      if (!active || e.pointerId !== pid || !session) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (dx * dx + dy * dy < 18 * 18) return;
      var d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : (dy > 0 ? 2 : 0);
      session.game.setWant(d, true);
      sx = e.clientX; sy = e.clientY;
    });
    function end() { active = false; }
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  })();

  // joystick d-pad
  (function () {
    var pad = $('dpad'), knob = $('dpad-knob'), arrows = pad.querySelectorAll('.dpad-arrow'), pid = null, curDir = -1;
    function setDir(d) {
      arrows.forEach(function (a, i) { a.classList.toggle('lit', [0, 1, 2, 3][i] === d); });
      if (d !== curDir) {
        curDir = d;
        if (session) { if (d >= 0) { session.game.setWant(d, true); A.buzz(6); } session.game.setHeld(d); }
      }
    }
    function track(e) {
      var r = pad.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var dx = e.clientX - cx, dy = e.clientY - cy, rad = r.width / 2, len = Math.hypot(dx, dy);
      var k = Math.min(1, len / (rad * 0.55));
      knob.style.transform = 'translate(calc(-50% + ' + (len ? dx / len * k * rad * 0.42 : 0) + 'px), calc(-50% + ' + (len ? dy / len * k * rad * 0.42 : 0) + 'px))';
      if (len < rad * 0.16) return;
      setDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : (dy > 0 ? 2 : 0));
    }
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); pid = e.pointerId; try { pad.setPointerCapture(pid); } catch (x) { } curDir = -2; track(e); });
    pad.addEventListener('pointermove', function (e) { if (e.pointerId === pid) track(e); });
    function end(e) { if (e.pointerId !== pid) return; pid = null; knob.style.transform = ''; setDir(-1); }
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  })();

  function actBtn(id, fn) {
    var b = $(id);
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.classList.add('pressed'); if (session) fn(session.game); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { b.addEventListener(ev, function () { b.classList.remove('pressed'); }); });
  }
  actBtn('act-mine', function (g) { g.mine(); });
  actBtn('act-block', function (g) { g.place(); });
  actBtn('act-tnt', function (g) { g.dropTnt(); });

  // ================= layout =================
  function layout() {
    if (current === 'game') {
      var st = $('stage'), r = st.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) renderer.resize(r.width - 6, r.height - 6);
    } else if (current === 'cab') {
      PCCab.resize();
    } else if (current === 'builder' && builder) {
      var b = $('bld-stage').getBoundingClientRect();
      if (b.width > 0) builder.resize(b.width - 6, b.height - 6);
    }
  }
  window.addEventListener('resize', function () { requestAnimationFrame(layout); });
  window.addEventListener('orientationchange', function () { setTimeout(layout, 250); });

  // ================= main loop =================
  var last = performance.now();
  function frame(now) {
    var dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    if (current === 'game' && session) {
      var g = session.game;
      g.update(dt);
      var ev = g.drain();
      if (ev.length) { handleEvents(ev); renderer.onEvents(ev); }
      renderer.draw(g.paused ? 0 : dt);
      updateHUD();
    } else if (current === 'title') {
      drawTitleScene(dt);
    } else if (current === 'hero') {
      drawHeroPreview(dt);
    }
    requestAnimationFrame(frame);
  }

  // ================= crafting table =================
  var RECIPES = [
    { id: 'pick', max: 4, names: ['Stone Pickaxe', 'Iron Pickaxe', 'Diamond Pickaxe', 'Emberite Pickaxe'], desc: 'Dig through blocks faster. Ember Ore is so tough you need a good pickaxe for it.',
      cost: [{ coal: 4 }, { iron: 6, coal: 2 }, { diamond: 4, gold: 2 }, { ember: 3, diamond: 2 }], icon: function (lv) { return ICON.pick[Math.min(4, lv + 1)]; } },
    { id: 'boots', max: 4, names: ['Speedy Boots', 'Speedy Boots', 'Speedy Boots', 'Emberite Boots'], desc: 'Run a little faster than before.',
      cost: [{ iron: 3 }, { iron: 3, gold: 3 }, { gold: 3, diamond: 2 }, { ember: 2, gold: 4 }], icon: function () { return ICON.boot; } },
    { id: 'hearts', max: 2, names: ['Extra Heart'], desc: 'Start every level with one more heart.',
      cost: [{ iron: 3, gold: 4 }, { gold: 4, diamond: 3 }], icon: function () { return ICON.heart[1]; } },
    { id: 'power', max: 3, names: ['Crystal Power'], desc: 'Monsters stay scared 1.5 seconds longer.',
      cost: [{ coal: 3, iron: 1 }, { iron: 4, gold: 1 }, { gold: 4, diamond: 1 }], icon: function () { return ICON.crystal; } },
    { id: 'bag', max: 3, names: ['Block Bag'], desc: 'Carry 3 more blocks and start levels with extras.',
      cost: [{ coal: 2 }, { coal: 4, iron: 2 }, { iron: 4, gold: 2 }], icon: function () { return ICON.bag; } },
    { id: 'armor', max: 2, names: ['Emberite Armor'], desc: 'Tough ember plating soaks up one monster hit each level, then you flash and get a moment to run.',
      cost: [{ ember: 2, iron: 4 }, { ember: 4, diamond: 3 }], icon: function () { return ICON.ore.ember; } },
    { id: 'magnet', max: 1, names: ['Gem Magnet'], desc: 'Scoop up gems right next to you, too!',
      cost: [{ iron: 5, gold: 3 }], icon: function () { return ICON.magnet; } },
    { id: 'tnt', max: 5, consumable: true, names: ['TNT'], desc: 'Drop it and run! Blasts walls and bonks monsters. It won\'t hurt you.',
      cost: [{ coal: 3, iron: 1 }], icon: function () { return ICON.tnt; } }
  ];
  function canAfford(cost) { return Object.keys(cost).every(function (k) { return save.ores[k] >= cost[k]; }); }
  function renderCraft() {
    var bank = '';
    ['coal', 'iron', 'gold', 'diamond', 'ember'].forEach(function (k) { bank += '<span>' + img(ICON.ore[k]) + save.ores[k] + '</span>'; });
    $('ore-bank').innerHTML = bank;
    $('craft-foot').hidden = !craftThen;
    var box = $('recipes'); box.innerHTML = '';
    RECIPES.forEach(function (rc) {
      var lv = rc.consumable ? save.tnt : save.up[rc.id];
      var maxed = lv >= rc.max, cost = rc.consumable ? rc.cost[0] : rc.cost[Math.min(lv, rc.cost.length - 1)];
      var name = rc.names[Math.min(lv, rc.names.length - 1)];
      if (maxed && !rc.consumable) name = rc.names[rc.names.length - 1];
      var el = document.createElement('div'); el.className = 'recipe';
      var pips = '';
      if (!rc.consumable) { for (var i = 0; i < rc.max; i++) pips += '<span class="pip' + (i < lv ? ' on' : '') + '"></span>'; }
      else pips = '<span style="font-weight:900;color:var(--gold)">×' + lv + '</span>';
      var cs = '';
      Object.keys(cost).forEach(function (k) { cs += '<span class="' + (save.ores[k] < cost[k] ? 'short' : '') + '">' + img(ICON.ore[k]) + cost[k] + '</span>'; });
      el.innerHTML = '<div class="ric">' + img(rc.icon(lv)) + '</div><div><div class="rn">' + name + '<span class="pips">' + pips + '</span></div><div class="rd">' + rc.desc + '</div>' +
        '<div class="rbot"><span class="cost">' + (maxed ? '<span style="color:var(--gold)">' + (rc.consumable ? 'Bag full!' : 'Maxed out!') + '</span>' : cs) + '</span></div></div>';
      var btn = document.createElement('button');
      btn.className = 'btn btn-sm btn-gold'; btn.textContent = 'Craft';
      btn.disabled = maxed || !canAfford(cost);
      btn.addEventListener('click', function () {
        if (maxed || !canAfford(cost)) return;
        Object.keys(cost).forEach(function (k) { save.ores[k] -= cost[k]; });
        if (rc.consumable) save.tnt++; else save.up[rc.id]++;
        persist(true); A.play('craft'); A.buzz(20);
        toast('Crafted ' + (rc.consumable ? 'TNT' : name) + '!');
        renderCraft();
        var n = box.children[RECIPES.indexOf(rc)]; if (n) n.classList.add('flash');
      });
      el.querySelector('.rbot').appendChild(btn);
      box.appendChild(el);
    });
  }
  $('btn-craft-continue').addEventListener('click', function () { A.play('click'); var f = craftThen; craftThen = null; if (f) f(); });

  // ================= Lucky Mine (between-level arcade) =================
  // Two booths, both paid for with ores. Payouts are tuned to return a bit less than
  // they take on average (~85-95%), with big swings, so it's a gamble rather than a farm.
  var STAKES = [
    { id: 'coal', cost: { coal: 3 } }, { id: 'iron', cost: { iron: 2 } }, { id: 'gold', cost: { gold: 2 } },
    { id: 'diamond', cost: { diamond: 1 } }, { id: 'ember', cost: { ember: 1 } }
  ];
  // Boom Blocks prizes per stake: [weight, {ore: n}]
  var BOOM_PRIZES = {
    coal:    [[25, { coal: 2 }], [30, { coal: 3 }], [22, { iron: 1 }], [13, { coal: 5 }], [10, { iron: 2 }]],
    iron:    [[28, { iron: 1 }], [30, { iron: 2 }], [24, { gold: 1 }], [10, { iron: 3 }], [8, { gold: 2 }]],
    gold:    [[32, { gold: 1 }], [30, { gold: 2 }], [24, { diamond: 1 }], [10, { gold: 3 }], [4, { diamond: 2 }]],
    diamond: [[32, { gold: 2 }], [46, { diamond: 1 }], [12, { diamond: 2 }], [10, { ember: 1 }]],
    ember:   [[42, { ember: 1 }], [30, { diamond: 2 }], [16, { diamond: 3 }], [12, { ember: 2 }]]
  };
  var BOOM_BOMBS = 3;
  // Ore Slots outcomes: [weight, kind]; payouts per stake
  var SLOT_ODDS = [[62, 'miss'], [22, 'pair'], [10, 'triple'], [4, 'big'], [2, 'jackpot']];
  var SLOT_BIG = { coal: { iron: 3 }, iron: { gold: 2 }, gold: { diamond: 2 }, diamond: { ember: 1, diamond: 1 }, ember: { ember: 3 } };
  var NEXT_ORE = { coal: 'iron', iron: 'gold', gold: 'diamond', diamond: 'ember', ember: 'ember' };
  var arcade = { game: 'boom', stake: null, boom: null, spinning: false };

  function pickWeighted(list) {
    var total = 0, i; for (i = 0; i < list.length; i++) total += list[i][0];
    var r = Math.random() * total;
    for (i = 0; i < list.length; i++) { r -= list[i][0]; if (r < 0) return list[i][1]; }
    return list[list.length - 1][1];
  }
  function canPay(cost) { return Object.keys(cost).every(function (k) { return save.ores[k] >= cost[k]; }); }
  function renderBank() {
    var bank = '';
    ['coal', 'iron', 'gold', 'diamond', 'ember'].forEach(function (k) { bank += '<span>' + img(ICON.ore[k]) + save.ores[k] + '</span>'; });
    $('arcade-bank').innerHTML = bank;
  }
  function pay(cost) { Object.keys(cost).forEach(function (k) { save.ores[k] -= cost[k]; }); save.stats.arcadeSpent = (save.stats.arcadeSpent || 0) + 1; persist(); renderBank(); }
  function award(prize) { Object.keys(prize).forEach(function (k) { save.ores[k] += prize[k]; }); persist(true); renderBank(); }
  function prizeHTML(prize) { return Object.keys(prize).map(function (k) { return '<span>' + img(ICON.ore[k]) + '×' + prize[k] + '</span>'; }).join(' '); }
  function mergePrize(into, prize) { Object.keys(prize).forEach(function (k) { into[k] = (into[k] || 0) + prize[k]; }); }
  function stakeLabel(st) { var k = Object.keys(st.cost)[0]; return st.cost[k] + ' ' + k; }

  function renderArcade() {
    renderBank();
    $('arcade-foot').hidden = !arcadeThen;
    renderChips();
    $('arcade-boom').hidden = arcade.game !== 'boom';
    $('arcade-slots').hidden = arcade.game !== 'slots';
    document.querySelectorAll('#arcade-tabs button').forEach(function (b) { b.classList.toggle('active', b.dataset.game === arcade.game); });
    if (arcade.game === 'boom') renderBoom(); else renderSlots();
  }
  function renderChips() {
    var box = $('arcade-chips'); box.innerHTML = '';
    var busy = (arcade.boom && !arcade.boom.done) || arcade.spinning;
    STAKES.forEach(function (st) {
      var b = document.createElement('button'); b.className = 'chip-btn' + (arcade.stake === st.id ? ' active' : '');
      var k = Object.keys(st.cost)[0];
      b.innerHTML = img(ICON.ore[k]) + st.cost[k] + ' ' + k;
      b.disabled = busy || !canPay(st.cost);
      b.addEventListener('click', function () {
        A.play('click'); arcade.stake = st.id; renderChips();
        if (arcade.game === 'boom') renderBoom(); else renderSlots();
      });
      box.appendChild(b);
    });
    if (arcade.stake && !canPay(STAKES.filter(function (s) { return s.id === arcade.stake; })[0].cost)) arcade.stake = null;
  }
  document.querySelectorAll('#arcade-tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      if ((arcade.boom && !arcade.boom.done) || arcade.spinning) { A.play('nope'); toast('Finish this round first!'); return; }
      A.play('click'); arcade.game = b.dataset.game; renderArcade();
    });
  });

  // ---- Boom Blocks: press your luck ----
  function newBoomRound() {
    var st = STAKES.filter(function (s) { return s.id === arcade.stake; })[0];
    var cells = [];
    for (var i = 0; i < 9; i++) cells.push(i < BOOM_BOMBS ? null : pickWeighted(BOOM_PRIZES[st.id]));
    Wd.shuffle(cells, Math.random);
    arcade.boom = { stake: st, cells: cells, open: [], haul: {}, done: false, dug: 0 };
  }
  function renderBoom() {
    var b = arcade.boom, grid = $('boom-grid'), take = $('boom-take');
    grid.innerHTML = '';
    var haulEl = $('boom-haul');
    if (!b || b.done) {
      haulEl.innerHTML = b && b.done ? haulEl.innerHTML : '<span class="empty-haul">' + (arcade.stake ? 'Tap a block to start digging (' + stakeLabel(STAKES.filter(function (s) { return s.id === arcade.stake; })[0]) + ')' : 'Pick what to pay first') + '</span>';
      for (var i = 0; i < 9; i++) {
        var c = document.createElement('button'); c.className = 'bblock' + (b && b.done ? (b.open.indexOf(i) >= 0 ? ' open' : ' dim') : '');
        c.style.backgroundImage = 'url(' + ICON.blockTop[TILE.STONE] + ')';
        if (b && b.done) { c.disabled = true; fillBlock(c, b.cells[i], b.open.indexOf(i) >= 0 && b.cells[i] === null); }
        else (function (idx) { c.addEventListener('click', function () { startBoomDig(idx); }); })(i);
        grid.appendChild(c);
      }
      take.disabled = true; take.textContent = b && b.done ? 'Play again' : 'Take it!';
      if (b && b.done) { take.disabled = false; take.onclick = function () { A.play('click'); arcade.boom = null; renderArcade(); }; }
      return;
    }
    var keys = Object.keys(b.haul);
    haulEl.innerHTML = keys.length ? '<span class="empty-haul">Bag:</span>' + prizeHTML(b.haul) : '<span class="empty-haul">Bag is empty — dig!</span>';
    for (var j = 0; j < 9; j++) {
      var cell = document.createElement('button'); cell.className = 'bblock';
      cell.style.backgroundImage = 'url(' + ICON.blockTop[TILE.STONE] + ')';
      if (b.open.indexOf(j) >= 0) { cell.classList.add('open'); cell.disabled = true; fillBlock(cell, b.cells[j], false); }
      else (function (idx) { cell.addEventListener('click', function () { digBoom(idx); }); })(j);
      grid.appendChild(cell);
    }
    take.disabled = !keys.length; take.textContent = 'Take it!';
    take.onclick = function () {
      if (!Object.keys(b.haul).length) return;
      award(b.haul); b.done = true; A.play('craft'); A.buzz(20);
      save.stats.arcadeWins = (save.stats.arcadeWins || 0) + 1;
      toast('Banked ' + Object.keys(b.haul).map(function (k) { return b.haul[k] + ' ' + k; }).join(', ') + '!');
      renderArcade();
    };
  }
  function fillBlock(el, content, exploded) {
    if (content === null) { el.innerHTML = img(ICON.tnt); if (exploded) el.classList.add('boom'); return; }
    var k = Object.keys(content)[0];
    el.innerHTML = img(ICON.ore[k]) + '<span class="cnt">×' + content[k] + '</span>';
  }
  function startBoomDig(idx) {
    if (!arcade.stake) { A.play('nope'); toast('Pick what to pay first!'); return; }
    var st = STAKES.filter(function (s) { return s.id === arcade.stake; })[0];
    if (!canPay(st.cost)) { A.play('nope'); toast('Not enough ' + Object.keys(st.cost)[0] + '!'); return; }
    pay(st.cost); newBoomRound(); renderChips();
    digBoom(idx);
  }
  function digBoom(idx) {
    var b = arcade.boom; if (!b || b.done || b.open.indexOf(idx) >= 0) return;
    b.open.push(idx); b.dug++;
    var content = b.cells[idx];
    if (content === null) {
      b.done = true; b.haul = {};
      A.play('boom'); A.buzz([60, 40, 80]);
      renderArcade();
      $('boom-haul').innerHTML = '<span class="empty-haul" style="color:#ff7a6a">BOOM! The bag blew up. Better luck next time!</span>';
      return;
    }
    mergePrize(b.haul, content);
    A.play('mined', { tile: TILE.STONE, drop: Object.keys(content)[0] }); A.buzz(15);
    if (b.dug === 9 - BOOM_BOMBS) { // cleared every safe block: auto-bank
      award(b.haul); b.done = true; A.play('unlock');
      toast('You found every ore! Banked it all.');
      renderArcade(); return;
    }
    renderBoom();
  }

  // ---- Ore Slots ----
  var SLOT_SYMBOLS = ['coal', 'iron', 'gold', 'diamond', 'ember', 'crystal'];
  function symImg(sym) { return sym === 'crystal' ? ICON.crystal : ICON.ore[sym]; }
  function renderSlots() {
    var st = arcade.stake ? STAKES.filter(function (s) { return s.id === arcade.stake; })[0] : null;
    $('slot-pull').disabled = !st || arcade.spinning;
    var reels = document.querySelectorAll('#reels .reel img');
    if (!arcade.spinning) reels.forEach(function (im, i) { if (!im.src) im.src = symImg(SLOT_SYMBOLS[(i * 2) % 6]); });
    var pt = $('paytable');
    if (!st) { pt.innerHTML = '<span>Pick what to pay to see the prizes.</span><span></span>'; $('slot-msg').textContent = 'Pick what to pay, then pull!'; return; }
    var k = st.id, n = st.cost[k];
    var big = SLOT_BIG[k], bigTxt = Object.keys(big).map(function (o) { return img(ICON.ore[o]) + '×' + big[o]; }).join(' + ');
    pt.innerHTML =
      '<span>' + img(symImg(k)) + img(symImg(k)) + ' any 2 match</span><b>' + img(ICON.ore[k]) + '×' + n + ' back</b>' +
      '<span>' + img(symImg(k)) + img(symImg(k)) + img(symImg(k)) + ' three ' + k + '</span><b>' + img(ICON.ore[k]) + '×' + (n * 3) + '</b>' +
      '<span>' + img(symImg(NEXT_ORE[k])) + img(symImg(NEXT_ORE[k])) + img(symImg(NEXT_ORE[k])) + ' three ' + NEXT_ORE[k] + '</span><b>' + bigTxt + '</b>' +
      '<span>' + img(ICON.crystal) + img(ICON.crystal) + img(ICON.crystal) + ' JACKPOT</span><b>' + img(ICON.ore[k]) + '×' + (n * 10) + '</b>';
    if (!arcade.spinning) $('slot-msg').textContent = 'Pull for ' + stakeLabel(st) + '!';
  }
  $('slot-pull').addEventListener('click', function () {
    if (arcade.spinning || !arcade.stake) return;
    var st = STAKES.filter(function (s) { return s.id === arcade.stake; })[0];
    if (!canPay(st.cost)) { A.play('nope'); toast('Not enough ' + Object.keys(st.cost)[0] + '!'); renderChips(); return; }
    pay(st.cost); arcade.spinning = true; renderChips(); $('slot-pull').disabled = true;
    var k = st.id, n = st.cost[k], outcome = pickWeighted(SLOT_ODDS), final;
    var others = SLOT_SYMBOLS.filter(function (x) { return x !== k && x !== 'crystal'; });
    function rnd(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    if (outcome === 'jackpot') final = ['crystal', 'crystal', 'crystal'];
    else if (outcome === 'big') { var nk = NEXT_ORE[k]; final = [nk, nk, nk]; }
    else if (outcome === 'triple') final = [k, k, k];
    else if (outcome === 'pair') { var a = rnd(SLOT_SYMBOLS.filter(function (x) { return x !== 'crystal'; })), o = rnd(SLOT_SYMBOLS.filter(function (x) { return x !== a; })); final = Wd.shuffle([a, a, o], Math.random); }
    else { // miss: three different, never three of a kind
      var pool = SLOT_SYMBOLS.slice(); Wd.shuffle(pool, Math.random); final = pool.slice(0, 3);
    }
    var reels = document.querySelectorAll('#reels .reel'), imgs = document.querySelectorAll('#reels .reel img');
    reels.forEach(function (r) { r.classList.add('spinning'); r.classList.remove('hit'); });
    $('slot-msg').textContent = 'Spinning…';
    var t0 = performance.now(), stops = [900, 1500, 2100], stopped = 0;
    A.play('tnt');
    var iv = setInterval(function () {
      var el = performance.now() - t0;
      imgs.forEach(function (im, i) {
        if (el < stops[i]) im.src = symImg(rnd(SLOT_SYMBOLS));
        else if (!reels[i].classList.contains('stopped')) { reels[i].classList.remove('spinning'); reels[i].classList.add('stopped'); im.src = symImg(final[i]); A.play('place'); stopped++; }
      });
      if (stopped === 3) {
        clearInterval(iv);
        reels.forEach(function (r) { r.classList.remove('stopped'); });
        arcade.spinning = false;
        var prize = null, msg = 'No match. Try again?';
        if (outcome === 'pair') { prize = {}; prize[k] = n; msg = 'A pair — you get your ' + k + ' back!'; }
        else if (outcome === 'triple') { prize = {}; prize[k] = n * 3; msg = 'THREE ' + k.toUpperCase() + '! ×3!'; }
        else if (outcome === 'big') { prize = SLOT_BIG[k]; msg = 'THREE ' + NEXT_ORE[k].toUpperCase() + '! Big win!'; }
        else if (outcome === 'jackpot') { prize = {}; prize[k] = n * 10; msg = 'JACKPOT!!! ×10!'; }
        if (prize) {
          award(prize); reels.forEach(function (r) { r.classList.add('hit'); });
          A.play(outcome === 'jackpot' ? 'clear' : (outcome === 'miss' ? 'nope' : 'unlock')); A.buzz(outcome === 'jackpot' ? [80, 50, 80, 50, 120] : 25);
          save.stats.arcadeWins = (save.stats.arcadeWins || 0) + 1;
        } else A.play('nope');
        renderArcade();
        $('slot-msg').innerHTML = msg + (prize ? ' ' + prizeHTML(prize) : '');
      }
    }, 70);
  });
  $('btn-arcade-continue').addEventListener('click', function () {
    if ((arcade.boom && !arcade.boom.done) || arcade.spinning) { A.play('nope'); toast('Finish this round first!'); return; }
    A.play('click'); var f = arcadeThen; arcadeThen = null; if (f) f();
  });

  // ================= hero =================
  var LOOKS = {
    shirt: ['#e0662f', '#3fa7e0', '#4fb84a', '#d8322b', '#8a5ad6', '#f2c230', '#f28bb8', '#3d3d48', '#ffffff'],
    pants: ['#3b5cc4', '#3d3d48', '#6b4f2c', '#2f8a5a', '#8a3b8a', '#c8c8d0'],
    hair: ['#5a3a22', '#2a1c14', '#d9a441', '#b5552a', '#e8e0d0', '#3a3a3a'],
    skin: ['#f1c49b', '#e0a877', '#c68a5c', '#9c6640', '#6e4428']
  };
  var HAT_COST = { knight: { iron: 6 }, crown: { gold: 6 }, diamond: { diamond: 5 }, ember: { ember: 3 } };
  var PETS = [
    { id: 'none', name: 'No pet' },
    { id: 'wolf', name: 'Wolf', cost: { gold: 5, iron: 3 }, desc: 'A blocky wolf that trots along behind you, and jumps in to nip bosses in the Boss Tower.' },
    { id: 'fox', name: 'Fox', lvl: 3 }, { id: 'cat', name: 'Cat', lvl: 5 }, { id: 'panda', name: 'Panda Pup', lvl: 7 }, { id: 'parrot', name: 'Parrot', lvl: 9 }, { id: 'ember', name: 'Ember Hound', lvl: 12 }, { id: 'crystal', name: 'Crystal Wolf', lvl: 18 }, { id: 'golden', name: 'Golden Pup', lvl: 25 }, { id: 'shadow', name: 'Shadow Wolf', lvl: 35 }
  ];
  var heroT = 0;
  function renderHero() {
    $('hero-name').value = save.name || '';
    var hb = $('sw-hat'); hb.innerHTML = '';
    PCTex.HATS.forEach(function (hat) {
      var b = document.createElement('button'); b.className = 'sw' + (save.look.hat === hat ? ' active' : '');
      var lk = Object.assign({}, save.look, { hat: hat, hatColor: save.look.shirt });
      b.style.backgroundImage = 'url(' + PCTex.dataURL(PCTex.hero(lk).down[0], 3) + ')';
      var owned = save.hats.indexOf(hat) >= 0;
      if (!owned && !HAT_COST[hat]) b.innerHTML = '<span class="lock">BOSS</span>';
      else if (!owned) {
        var c = HAT_COST[hat], k = Object.keys(c)[0];
        b.innerHTML = '<span class="lock">' + img(ICON.ore[k]) + c[k] + '</span>';
      }
      b.addEventListener('click', function () {
        if (!owned && !HAT_COST[hat]) { A.play('nope'); toast('Beat floor 10 of the Boss Tower to win the Boss Horns!', 2600); return; }
        if (!owned) {
          var c = HAT_COST[hat], k = Object.keys(c)[0];
          if (save.ores[k] >= c[k]) {
            modal('Unlock this hat?', 'Costs ' + c[k] + ' ' + k + '. You have ' + save.ores[k] + '.', [
              { label: 'Not now', cls: 'btn-sm' },
              { label: 'Unlock!', cls: 'btn-gold btn-sm', fn: function () { save.ores[k] -= c[k]; save.hats.push(hat); save.look.hat = hat; persist(true); A.play('unlock'); lookChanged(); renderHero(); } }]);
          } else { A.play('nope'); toast('Need ' + c[k] + ' ' + k + ' to unlock (you have ' + save.ores[k] + ').'); }
          return;
        }
        A.play('click'); save.look.hat = hat; lookChanged(); renderHero();
      });
      hb.appendChild(b);
    });
    var pb = $('sw-pet'); pb.innerHTML = '';
    PETS.forEach(function (pet) {
      var b = document.createElement('button'); b.className = 'sw' + ((save.look.pet || 'none') === pet.id ? ' active' : '');
      b.title = pet.name;
      if (pet.id === 'none') b.innerHTML = '<span style="font-size:11px;font-weight:900;line-height:48px">NONE</span>';
      else b.style.backgroundImage = 'url(' + PCTex.dataURL(PCTex.wolf(save.look.shirt, pet.id).right[1], 3) + ')';
      var owned = (save.pets || ['none']).indexOf(pet.id) >= 0;
      if (!owned && pet.lvl) {   // pets earned by levelling up
        if (PCQuest.level() >= pet.lvl) { save.pets.push(pet.id); owned = true; persist(); }
        else {
          b.innerHTML = '<span class="lock">LV ' + pet.lvl + '</span>';
          b.addEventListener('click', function () { A.play('nope'); toast('Reach Arcade Level ' + pet.lvl + ' to unlock the ' + pet.name + '!'); });
          pb.appendChild(b); return;
        }
      }
      if (!owned && pet.cost) {
        var keys = Object.keys(pet.cost);
        b.innerHTML = '<span class="lock">' + keys.map(function (k) { return img(ICON.ore[k]) + pet.cost[k]; }).join(' ') + '</span>';
      }
      b.addEventListener('click', function () {
        if (!owned && pet.cost) {
          var can = Object.keys(pet.cost).every(function (k) { return save.ores[k] >= pet.cost[k]; });
          var priceTxt = Object.keys(pet.cost).map(function (k) { return pet.cost[k] + ' ' + k; }).join(' + ');
          if (can) {
            modal('Adopt the wolf?', pet.desc + ' Costs ' + priceTxt + '.', [
              { label: 'Not now', cls: 'btn-sm' },
              { label: 'Adopt!', cls: 'btn-gold btn-sm', fn: function () {
                Object.keys(pet.cost).forEach(function (k) { save.ores[k] -= pet.cost[k]; });
                save.pets.push(pet.id); save.look.pet = pet.id; persist(true); A.play('unlock'); lookChanged(); renderHero();
              } }]);
          } else { A.play('nope'); toast('Need ' + priceTxt + ' to adopt the wolf.'); }
          return;
        }
        A.play('click'); save.look.pet = pet.id; lookChanged(); renderHero();
      });
      pb.appendChild(b);
    });
    ['shirt', 'pants', 'hair', 'skin'].forEach(function (part) {
      var box = $('sw-' + part); box.innerHTML = '';
      LOOKS[part].forEach(function (col) {
        var b = document.createElement('button'); b.className = 'sw' + (save.look[part] === col ? ' active' : '');
        b.style.background = col;
        b.addEventListener('click', function () { A.play('click'); save.look[part] = col; lookChanged(); renderHero(); });
        box.appendChild(b);
      });
    });
  }
  function lookChanged() { save.look.hatColor = save.look.shirt; renderer.setLook(save.look); persist(); }
  $('hero-name').addEventListener('input', function () { save.name = this.value.trim().slice(0, 12) || 'Max'; persist(); });
  function drawHeroPreview(dt) {
    heroT += dt;
    var c = $('hero-preview'); if (c.width !== 64) { c.width = 64; c.height = 64; }
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 64, 64);
    var set = PCTex.hero(save.look), views = ['down', 'right', 'up', 'left'], v = views[Math.floor(heroT / 1.5) % 4];
    var f = 1 + Math.floor(heroT * 5) % 2;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(32, 56, 16, 5, 0, 0, 7); g.fill();
    g.drawImage(set[v][f], 8, 6, 48, 48);
    if (save.look.pet && save.look.pet !== 'none') {
      var pw = PCTex.wolf(save.look.shirt, save.look.pet), pv = v === 'up' ? 'up' : (v === 'down' ? 'down' : v);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(v === 'left' ? 50 : 14, 57, 10, 3, 0, 0, 7); g.fill();
      g.drawImage(pw[pv][1 + Math.floor(heroT * 5) % 2], v === 'left' ? 36 : 0, 30, 28, 28);
    }
    var pk = tex.picks[save.up.pick];
    g.save(); g.translate(v === 'left' ? 14 : 50, 42); if (v === 'left') g.scale(-1, 1); g.rotate(-0.4); g.drawImage(pk, -4, -22, 26, 26); g.restore();
  }

  // ================= builder =================
  var builder = null, editIdx = null;
  function openBuilder(idx) {
    if (!builder) {
      builder = new PCBuilder.Builder($('bld-canvas'));
      builder.onChange = function () { updateBuilderMsg(); };
      var pal = $('bld-palette');
      PCBuilder.TOOLS.forEach(function (t) {
        var b = document.createElement('button'); b.className = 'pal';
        var src = t.id === 'erase' ? ICON.floor.meadow : t.id === 'crystal' ? ICON.crystal : t.id === 'start' ? PCTex.dataURL(PCTex.hero(save.look).down[0], 3) : ICON.cube[t.id];
        b.innerHTML = img(src) + '<span>' + t.name + '</span>';
        b.addEventListener('click', function () { A.play('click'); builder.tool = t.id; pal.querySelectorAll('.pal').forEach(function (x) { x.classList.toggle('active', x === b); }); });
        if (t.id === TILE.STONE) b.classList.add('active');
        pal.appendChild(b);
      });
      var bio = $('bld-biome');
      Wd.BIOMES.forEach(function (bm) {
        var b = document.createElement('button'); b.dataset.biome = bm.id; b.textContent = bm.short;
        b.addEventListener('click', function () { A.play('click'); builder.data.biome = bm.id; syncBiome(); builder.draw(); });
        bio.appendChild(b);
      });
    }
    editIdx = idx;
    var data = idx != null ? save.levels[idx] : { name: (save.name || 'Max') + "'s Level " + (save.levels.length + 1), biome: 'meadow', tiles: null, crystals: [], start: null };
    if (!data.tiles) {
      var seed = Math.floor(Math.random() * 1e9), t = Wd.generateLayout(seed);
      Wd.paintBlocks(t, Wd.biomeById('meadow'), seed, 1);
      data.tiles = Array.prototype.slice.call(t); data.crystals = [[1, 3], [W - 2, 3], [1, H - 4], [W - 2, H - 4]];
    }
    builder.look = save.look;
    builder.load(data);
    $('bld-name').value = builder.data.name;
    $('bld-mirror').classList.toggle('on', builder.mirror);
    syncBiome(); updateBuilderMsg();
    show('builder');
    requestAnimationFrame(layout);
  }
  function syncBiome() { $('bld-biome').querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b.dataset.biome === builder.data.biome); }); }
  function builderGemCount() { try { return Wd.countGems(Wd.makeCustomLevel(builder.data).gems); } catch (e) { return 0; } }
  function updateBuilderMsg() {
    var n = builderGemCount();
    $('bld-tunnel').classList.toggle('on', builder.tunnelOn());
    $('bld-msg').textContent = n < 10 ? 'Make more open paths — gems go on every path you can reach.' : n + ' gems · tap a block type, then draw! Tap a block again to erase it.';
  }
  function saveBuilder(quiet) {
    builder.data.name = ($('bld-name').value || '').trim() || 'My Level';
    var copy = JSON.parse(JSON.stringify(builder.data));
    if (editIdx != null && save.levels[editIdx]) save.levels[editIdx] = copy; else { save.levels.unshift(copy); editIdx = 0; }
    persist(true);
    if (!quiet) { A.play('craft'); toast('Saved "' + copy.name + '"!'); }
    return copy;
  }
  $('bld-mirror').addEventListener('click', function () { A.play('click'); builder.mirror = !builder.mirror; this.classList.toggle('on', builder.mirror); builder.draw(); });
  $('bld-tunnel').addEventListener('click', function () { A.play('click'); builder.setTunnel(!builder.tunnelOn()); });
  $('bld-random').addEventListener('click', function () { A.play('click'); builder.randomize(); });
  $('bld-clear').addEventListener('click', function () {
    modal('Clear the maze?', 'This removes every block so you can start fresh.', [{ label: 'Cancel', cls: 'btn-sm' }, { label: 'Clear', cls: 'btn-red btn-sm', fn: function () { builder.clearAll(); } }]);
  });
  $('bld-save').addEventListener('click', function () { saveBuilder(false); });
  $('bld-test').addEventListener('click', function () {
    if (builderGemCount() < 10) { A.play('nope'); toast('Needs more open paths first!'); return; }
    A.play('click');
    var copy = saveBuilder(true);
    startCustom(copy, 'builder');
  });
  $('bld-back').addEventListener('click', function () { A.play('click'); saveBuilder(true); show('play', true); document.querySelector('#play-tabs [data-tab="mine"]').click(); });

  // ================= stats for grown-ups (v5.24) =================
  // Play time is counted in 5-second ticks while a game screen is open and the app is visible;
  // every finished run is logged (newest first, last 80). Both started with v5.24, so older play isn't in them.
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function statTick() {
    if (document.hidden) return;
    var id = null;
    if (current === 'game' && session) id = 'paccraft';
    else if (current === 'cab' && PCCab.current()) { var cc = PCCab.current(); if (!cc.paused && !cc.over) id = cc.def.id; }
    if (!id) return;
    var s = save.stats; s.secs = s.secs || {}; s.days = s.days || {};
    s.secs[id] = (s.secs[id] || 0) + 5; var k = today(); s.days[k] = (s.days[k] || 0) + 5;
    var keys = Object.keys(s.days).sort(); while (keys.length > 60) delete s.days[keys.shift()];
  }
  setInterval(statTick, 5000);
  function logRun(id, score, win) {
    var s = save.stats; s.log = s.log || [];
    s.log.unshift([id, score || 0, win ? 1 : 0, Date.now()]); if (s.log.length > 80) s.log.length = 80;
    if (PCQuest.pushHist) PCQuest.pushHist(s, id, score || 0);   // v5.73 per-game score history for trends
  }
  function mins(secs) { secs = secs || 0; if (secs > 0 && secs < 60) return '<1m'; var h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60); return h ? h + 'h ' + m + 'm' : m + 'm'; }
  function mmss(secs) { return Math.floor(secs / 60) + ':' + ('0' + (secs % 60)).slice(-2); }
  function statsData() {
    var s = save.stats, P = save.prog || {}, med = P.medals || {}, M = PCQuest.MEDALS, names = {}, plays = Object.assign({}, s.plays || {});
    plays.paccraft = s.games || 0;
    var list = allGames().concat([{ id: 'bosstower', name: 'Boss Tower' }]);   // Boss Tower is a special cabinet, so allGames() leaves it out
    list.forEach(function (g) { names[g.id] = g.name; });
    var hi = Object.assign({}, save.hi); hi.paccraft = save.best || 0;
    var lastAt = {}; (s.log || []).forEach(function (r) { if (!lastAt[r[0]]) lastAt[r[0]] = r[3]; });
    var rows = list.map(function (g) { return { id: g.id, name: g.name, plays: plays[g.id] || 0, best: hi[g.id] || 0, tier: med[g.id] || 0, secs: (s.secs || {})[g.id] || 0, targets: M[g.id] || null, last: lastAt[g.id] || 0, twoP: g.twoP, maxLv: (s.maxLv || {})[g.id] || 0 }; });
    rows.sort(function (x, y) { return (y.plays - x.plays) || (y.secs - x.secs) || (x.name < y.name ? -1 : 1); });
    var tiers = [0, 0, 0, 0]; Object.keys(med).forEach(function (k) { tiers[med[k] || 0]++; });
    var tw = save.tower || {}, nb = window.PCBoss ? PCBoss.BOSSES.length : 10;
    var days = []; for (var i = 6; i >= 0; i--) { var d = new Date(); d.setDate(d.getDate() - i); var k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); days.push([k, (s.days || {})[k] || 0]); }
    var total = 0; Object.keys(s.secs || {}).forEach(function (k) { total += s.secs[k]; });
    var cp = save.chessPuz || { solved: 0, stars: {} }, pzTotal = window.PCChess && PCChess.puzzles ? PCChess.puzzles.length : 0, pzStars = 0;
    Object.keys(cp.stars || {}).forEach(function (k) { pzStars += cp.stars[k]; });
    var co = save.chessOpen || { stars: {} }, opTotal = window.PCOpenings ? PCOpenings.OPEN.length : 0, opLearned = Object.keys(co.stars || {}).length, opStars = 0;   // v5.31 Opening School
    Object.keys(co.stars || {}).forEach(function (k) { opStars += co.stars[k]; });
    var chessRuns = (s.log || []).filter(function (r) { return r[0] === 'chess'; }), cr = save.chessR || null, chess = { rating: cr ? cr.r : 0, ratedGames: cr ? cr.games : 0, bestRating: cr ? cr.best : 0, winsByLevel: cr ? cr.wins : [0, 0, 0, 0], games: (s.plays || {}).chess || 0, recent: chessRuns.length, wins: chessRuns.filter(function (r) { return r[2]; }).length, puzzles: cp.solved || 0, pzTotal: pzTotal, pzStars: pzStars, opTotal: opTotal, opLearned: opLearned, opStars: opStars, day: save.chessDay || { last: '', streak: 0, best: 0, solved: 0 }, rush: save.chessRush || { best: 0, runs: 0, total: 0 } };
    return { chess: chess, names: names, rows: rows, tiers: tiers, tw: tw, nb: nb, days: days, total: total, P: P, log: s.log || [], trophies: Object.keys(P.trophies || {}).length, trophyMax: PCQuest.TROPHIES ? PCQuest.TROPHIES.length : 0 };
  }
  var TIER_NAME = ['-', 'bronze', 'silver', 'gold'];
  function statsText() {
    var D = statsData(), L = [];
    L.push('BLOCKCADE STATS v' + VERSION + ' (' + today() + ')');
    L.push('Arcade level ' + (D.P.lvl || 1) + ', ' + (D.P.total || 0) + ' XP all-time, trophies ' + D.trophies + '/' + D.trophyMax + ', medals: ' + D.tiers[3] + ' gold, ' + D.tiers[2] + ' silver, ' + D.tiers[1] + ' bronze');
    L.push('Gold Grab Builder: ' + (save.ggStages || []).filter(function (r) { return r; }).length + ' stages saved');   // v5.48
    var bw = save.stats && save.stats.bowl; if (bw && bw.games) L.push('Block Bowling: best ' + bw.best + ', average ' + Math.round(bw.total / bw.games) + ' over ' + bw.games + ' games, longest strike run ' + bw.run);   // v5.77
    var gf = save.stats && save.stats.golf; if (gf && (gf.rounds || gf.holes.length)) L.push('Block Golf (course par ' + (window.PCGolf ? PCGolf.PAR : 27) + '): best round ' + (gf.best || 'none yet') + ', ' + gf.rounds + ' rounds, ' + gf.aces + ' holes in one, best per hole ' + gf.holes.map(function (x) { return x == null ? '-' : x; }).join(' '));   // v5.78
    var gb = save.stats && save.stats.golfB; if (gb && (gb.rounds || gb.holes.length)) L.push('Block Golf back nine (par ' + (window.PCGolf ? PCGolf.BACK_PAR : 26) + '): best round ' + (gb.best || 'none yet') + ', ' + gb.rounds + ' rounds, ' + gb.aces + ' holes in one, best per hole ' + gb.holes.map(function (x) { return x == null ? '-' : x; }).join(' '));   // v5.79
    var pb = save.stats && save.stats.pool; if (pb && pb.games) L.push('Block Pool vs Rumble: ' + pb.wins + ' wins in ' + pb.games + ' games, best win streak ' + pb.best + ', ' + pb.potted + ' balls potted' + (pb.hardWins ? ', ' + pb.hardWins + ' wins vs HARD Rumble' : ''));   // v5.81
    var pt = save.stats && save.stats.poolTricks; if (pt && pt.stars) { var ptk = Object.keys(pt.stars), pts = 0; ptk.forEach(function (k) { pts += pt.stars[k]; }); L.push('Block Pool trick shots: ' + ptk.length + ' of 8 done, ' + pts + ' of 24 stars'); }   // v5.84
    if (save.prog && save.prog.sportsWon) L.push('Sports Weeks won: ' + save.prog.sportsWon);   // v5.91
    var cwk = save.prog && save.prog.chessWeek; if (cwk || (save.prog && save.prog.chessWeeksWon)) L.push("Rumble's Chess Challenge: this week " + (cwk ? cwk.done.filter(Boolean).length + '/' + cwk.done.length : '0/5') + ' solved, weeks cleared ' + ((save.prog && save.prog.chessWeeksWon) || 0));   // v6.0
    var knS = save.stats && save.stats.knight; if (knS && window.PCKnight) { var knK = Object.keys(knS.stars || {}); if (knK.length) L.push("Knight's Tour: " + knK.length + '/' + PCKnight.LEVELS.length + ' boards done, stars ' + knK.reduce(function (t, k) { return t + knS.stars[k]; }, 0) + '/' + PCKnight.LEVELS.length * 3 + ', best times ' + (knK.filter(function (k) { return knS.best && knS.best[k]; }).map(function (k) { return (+k + 1) + ':' + knS.best[k] + 's'; }).join(' ') || '-')); }   // v5.97
    var dtS = save.stats && save.stats.darts; if (dtS && (dtS.games || dtS.bestTurn || dtS.atc)) L.push('Block Darts vs Rumble: ' + dtS.wins + ' wins in ' + dtS.games + ' games, ' + dtS.hardWins + ' wins vs HARD, best 3-dart turn ' + dtS.bestTurn + (dtS.fewest ? ', fewest darts to win 301: ' + dtS.fewest : '') + (dtS.atc ? ', around the clock best ' + dtS.atc + ' darts' : '') + (dtS.cricket && dtS.cricket.games ? ', cricket ' + dtS.cricket.wins + ' wins in ' + dtS.cricket.games + ' games (' + dtS.cricket.hardWins + ' vs HARD' + (dtS.cricket.fewest ? ', fewest darts to win ' + dtS.cricket.fewest : '') + ')' : ''));   // v5.93, cricket v6.4
    var hkS = save.stats && save.stats.hockey; if (hkS && (hkS.games || hkS.bestRunHard)) L.push('Air Hockey vs Rumble: ' + hkS.wins + ' wins in ' + hkS.games + ' games, ' + hkS.hardWins + ' wins vs HARD, best winning margin ' + hkS.bestMargin + ', most goals in a row vs HARD ' + (hkS.bestRunHard || 0));   // v5.87
    if (save.stats && save.stats.defBest && window.PCDefense) L.push('Creeper Defense best wave cleared: ' + PCDefense.MAPS.map(function (m, i) { return m.name.toLowerCase() + ' ' + (save.stats.defBest[i] || 0); }).join(', '));   // v5.75
    if (save.stats && save.stats.ggTop > 1) L.push('Gold Grab: furthest stage reached ' + save.stats.ggTop + ' of ' + (window.PCGoldGrab ? PCGoldGrab.levels : 16));   // v5.70
    var ktt = (save.stats && save.stats.kartTT) || {};   // v5.69 Cart Kart Time Trial
    if (Object.keys(ktt).length && window.PCCartKart) L.push('Cart Kart Time Trial records: ' + Object.keys(ktt).map(function (k) { return 'track ' + (+k + 1) + ' ' + PCCartKart.clock(ktt[k].total) + ' (best lap ' + PCCartKart.clock(ktt[k].lap) + ', ' + ktt[k].runs + ' runs)'; }).join(', '));
    var ce = save.chessEnd || { stars: {}, best: {} }, ceN = window.PCEndgame ? PCEndgame.DRILLS.length : 8;   // v5.66 Endgame School
    L.push('Endgame School: ' + Object.keys(ce.stars || {}).length + '/' + ceN + ' mates learned, stars ' + Object.keys(ce.stars || {}).reduce(function (t, k) { return t + ce.stars[k]; }, 0) + '/' + ceN * 3 + (Object.keys(ce.best || {}).length && window.PCEndgame ? ' (moves vs par: ' + Object.keys(ce.best).map(function (k) { return PCEndgame.DRILLS[k][0].toLowerCase() + ' ' + ce.best[k] + '/' + PCEndgame.DRILLS[k][2]; }).join(', ') + ')' : ''));
    L.push('Crate Push: ' + ((save.cratePush && save.cratePush.solved) || 0) + '/' + (window.PCCrate ? PCCrate.LEVELS.length : 18) + ' levels solved, stars ' + Object.keys((save.cratePush && save.cratePush.stars) || {}).reduce(function (t, k) { return t + save.cratePush.stars[k]; }, 0) + '/' + (window.PCCrate ? PCCrate.LEVELS.length * 3 : 54));   // v5.62
    L.push('Block Stack Sprint 40: ' + (save.stats.sprint40 ? 'best ' + PCStack.clockText(save.stats.sprint40) + ' in ' + (save.stats.sprintRuns || 0) + ' finished sprints' : 'not finished yet'));   // v5.58
    L.push('Arcade Marathon best ' + PCQuest.marBest() + '/500; Marathon Hard (8 games, 45 s, from level 8) ' + (PCQuest.marHard().open ? 'best ' + PCQuest.marHard().best + '/800 in ' + PCQuest.marHard().runs + ' runs' : 'locked'));   // v5.53
    L.push('Boss Tower: top floor ' + (D.tw.top || 0) + '/' + D.nb + ', Boss Rush best ' + (D.tw.rush ? mmss(D.tw.rush) : 'none') + ', rush wins ' + (D.tw.rushWins || 0) + ', furthest rush ' + (D.tw.rushFar || 0) + '; Nightmare Rush best ' + (D.tw.nm ? mmss(D.tw.nm) : 'none') + ', wins ' + (D.tw.nmWins || 0) + ', furthest ' + (D.tw.nmFar || 0) + (D.tw.endRuns || D.tw.endBest ? '; Endless best ' + (D.tw.endBest || 0) + ' bosses in ' + (D.tw.endRuns || 0) + ' runs' : ''));
    L.push('Chess rating: ' + (D.chess.ratedGames ? D.chess.rating + ' (best ' + D.chess.bestRating + ', ' + D.chess.ratedGames + ' rated games; wins by level easy/medium/hard/expert ' + D.chess.winsByLevel.join('/') + ')' : 'no rated games yet'));
    L.push('Chess: ' + D.chess.games + ' games vs Rumble or friends, ' + D.chess.wins + ' wins in the last ' + D.chess.recent + ' logged; Mate Puzzles solved ' + D.chess.puzzles + '/' + D.chess.pzTotal + ', stars ' + D.chess.pzStars + '/' + D.chess.pzTotal * 3 + '; Opening School learned ' + D.chess.opLearned + '/' + D.chess.opTotal + ', stars ' + D.chess.opStars + '/' + D.chess.opTotal * 3 + (save.chessOpen && save.chessOpen.quizRuns ? ', Opening Quiz best streak ' + (save.chessOpen.quizBest || 0) + ' (' + save.chessOpen.quizRuns + ' quizzes)' : '') + '; Daily Puzzle streak ' + (window.PCDaily && (D.chess.day.last === PCDaily.key() || D.chess.day.last === PCDaily.yesterday()) ? D.chess.day.streak : 0) + ' (best ' + D.chess.day.best + ', ' + D.chess.day.solved + ' solved, last ' + (D.chess.day.last || 'never') + '); Puzzle Rush best ' + D.chess.rush.best + ' in 3 min (' + D.chess.rush.runs + ' rushes, ' + D.chess.rush.total + ' puzzles in all)' + (D.chess.rush.survRuns ? ', Survival best ' + (D.chess.rush.survBest || 0) + ' (' + D.chess.rush.survRuns + ' runs)' : '') + (D.chess.opLearned ? ' (' + Object.keys((save.chessOpen || {}).stars || {}).map(function (k) { return PCOpenings.OPEN[k][0].toLowerCase() + ' ' + save.chessOpen.stars[k] + '*'; }).join(', ') + ')' : ''));
    L.push('Play time tracked since v5.24: ' + mins(D.total) + '. Last 7 days: ' + D.days.map(function (d) { return d[0].slice(5) + ' ' + mins(d[1]); }).join(', '));
    L.push('Games (plays / best / medal / time / bronze-silver-gold targets / top level reached):');
    D.rows.forEach(function (r) { if (!r.plays && !r.best) return; L.push(r.id + ': ' + r.plays + ' / ' + r.best + ' / ' + TIER_NAME[r.tier] + ' / ' + mins(r.secs) + (r.targets ? ' / ' + r.targets.join('-') : '') + (r.maxLv ? ' / top lv ' + r.maxLv : '')); });
    var never = D.rows.filter(function (r) { return !r.plays && !r.best; }).map(function (r) { return r.id; });
    if (never.length) L.push('Never played: ' + never.join(', '));
    var tr = trendRows(D, 10);   // v5.73
    if (tr.length) L.push('Score trends, last runs oldest to newest (trend = last 3 vs earlier): ' + tr.map(function (r) { return r.id + ' ' + r.hist.join(',') + ' (avg ' + r.t.avg + ', best ' + r.t.best + (r.t.dir ? ', ' + r.t.dir : '') + ')'; }).join('; '));
    if (D.log.length) L.push('Recent runs (newest first): ' + D.log.slice(0, 25).map(function (r) { return r[0] + ' ' + r[1] + (r[2] ? 'W' : ''); }).join(', '));
    return L.join('\n');
  }
  function trendRows(D, n) {   // v5.73: the most played games with 3+ runs in their score history
    if (save.stats && !save.stats.hist && (save.stats.log || []).length) save.stats.log.slice().reverse().forEach(function (r) { PCQuest.pushHist(save.stats, r[0], r[1]); });   // first time: seed from the run log
    var H = (save.stats && save.stats.hist) || {};
    return D.rows.filter(function (r) { return (H[r.id] || []).length >= 3; }).slice(0, n).map(function (r) { return { id: r.id, name: r.name, hist: H[r.id], t: PCQuest.trendOf(H[r.id]) }; });
  }
  function spark(a) {   // a tiny inline SVG line of the scores, highest at the top
    var w = 84, h = 22, mx = Math.max.apply(null, a), mn = Math.min.apply(null, a), rg = mx - mn || 1;
    var pts = a.map(function (v, i) { return (a.length === 1 ? w / 2 : i * (w - 4) / (a.length - 1) + 2).toFixed(1) + ',' + (h - 3 - (v - mn) / rg * (h - 6)).toFixed(1); }).join(' ');
    var lastPt = pts.split(' ').pop().split(',');
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '"><polyline points="' + pts + '" fill="none" stroke="#7ec8ff" stroke-width="2" stroke-linejoin="round"/><circle cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="2.5" fill="#ffe680"/></svg>';
  }
  function ago(t) { if (!t) return ''; var m = Math.round((Date.now() - t) / 60000); return m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; }
  function renderStats() {
    var D = statsData(), h = '', maxDay = 1; D.days.forEach(function (d) { maxDay = Math.max(maxDay, d[1]); });
    h += '<div class="panel"><h3>At a glance</h3><div class="stat-tiles">' +
      '<div><b>' + (D.P.lvl || 1) + '</b><small>Arcade level</small></div>' +
      '<div><b>' + mins(D.total) + '</b><small>Play time*</small></div>' +
      '<div><b>' + D.tiers[3] + '/' + D.tiers[2] + '/' + D.tiers[1] + '</b><small>Gold/Silver/Bronze</small></div>' +
      '<div><b>' + D.trophies + '/' + D.trophyMax + '</b><small>Trophies</small></div>' +
      '<div><b>' + (D.tw.top || 0) + '/' + D.nb + '</b><small>Boss Tower</small></div>' +
      '<div><b>' + ((save.cratePush && save.cratePush.solved) || 0) + '/' + (window.PCCrate ? PCCrate.LEVELS.length : 18) + '</b><small>Crate Push levels</small></div>' +
      '<div><b>' + (save.stats.sprint40 && window.PCStack ? PCStack.clockText(save.stats.sprint40) : '-') + '</b><small>Sprint 40 best</small></div>' +
      '<div><b>' + PCQuest.marBest() + '</b><small>Marathon best' + (PCQuest.marHard().runs ? ' - Hard ' + PCQuest.marHard().best : '') + '</small></div>' +
      '<div><b>' + (D.tw.rush ? mmss(D.tw.rush) : '-') + '</b><small>Boss Rush best' + (D.tw.nm ? ' - Nightmare ' + mmss(D.tw.nm) : D.tw.nmFar ? ' - Nightmare ' + D.tw.nmFar + '/10' : '') + (D.tw.endBest ? ' - Endless ' + D.tw.endBest : '') + '</small></div></div>' +
      '<div class="hint">*Play time and the run log started with v5.24; scores, plays and medals go back further.</div></div>';
    h += '<div class="panel"><h3>Chess</h3><div class="stat-tiles"><div><b>' + (D.chess.ratedGames ? D.chess.rating : '-') + '</b><small>Chess rating</small></div><div><b>' + D.chess.games + '</b><small>Chess games</small></div><div><b>' + D.chess.wins + '</b><small>Wins (logged)</small></div><div><b>' + D.chess.puzzles + '/' + D.chess.pzTotal + '</b><small>Puzzles solved</small></div><div><b>' + D.chess.opLearned + '/' + D.chess.opTotal + '</b><small>Openings learned' + (save.chessOpen && save.chessOpen.quizBest ? ' - quiz best ' + save.chessOpen.quizBest : '') + '</small></div><div><b>' + Object.keys((save.chessEnd && save.chessEnd.stars) || {}).length + '/' + (window.PCEndgame ? PCEndgame.DRILLS.length : 8) + '</b><small>Endgame mates</small></div><div><b>' + D.chess.day.best + '</b><small>Best daily streak' + (D.chess.day.solved ? ' - ' + D.chess.day.solved + ' solved' : '') + '</small></div><div><b>' + D.chess.rush.best + '</b><small>Best Puzzle Rush' + (D.chess.rush.runs ? ' - ' + D.chess.rush.runs + (D.chess.rush.runs === 1 ? ' rush' : ' rushes') : '') + (D.chess.rush.survRuns ? ' - Survival ' + (D.chess.rush.survBest || 0) : '') + '</small></div>' + (function () { var kn = save.stats.knight, kd = kn ? Object.keys(kn.stars || {}).length : 0, kt = window.PCKnight ? PCKnight.LEVELS.length : 10, ks = 0; if (kn) Object.keys(kn.stars).forEach(function (k) { ks += kn.stars[k]; }); return '<div><b>' + kd + '/' + kt + '</b><small>Knight tours' + (kd ? ' - stars ' + ks + '/' + kt * 3 : '') + '</small></div>'; })() + '</div></div>';   // v5.98 Knight's Tour tile
    // v5.85 the newest sport games: bowling, golf and pool at a glance
    var sb = save.stats.bowl, sg = save.stats.golf, sgb = save.stats.golfB, sp = save.stats.pool, spt = save.stats.poolTricks && save.stats.poolTricks.stars, gPar = window.PCGolf ? PCGolf.PAR : 27, gbPar = window.PCGolf ? PCGolf.BACK_PAR : 26;
    var shk = save.stats.hockey;   // v5.87
    var swon = (save.prog && save.prog.sportsWon) || 0;   // v5.91
    var sdt = save.stats.darts;   // v5.93
    if (sb || sg || sgb || sp || spt || shk || swon || sdt) {
      var tStars = 0, tDone = 0; if (spt) Object.keys(spt).forEach(function (k) { tStars += spt[k]; tDone++; });
      var nine = function (g, par) { if (!g || !g.best) return '-'; var d = g.best - par; return g.best + ' (' + (d === 0 ? 'even' : d > 0 ? '+' + d : d) + ')'; };
      h += '<div class="panel"><h3>Sports</h3><div class="stat-tiles">' +
        '<div><b>' + (sb && sb.games ? sb.best : '-') + '</b><small>Best bowling game' + (sb && sb.games ? ' - avg ' + Math.round(sb.total / sb.games) + ' in ' + sb.games : '') + '</small></div>' +
        '<div><b>' + (sb && sb.run ? sb.run : '-') + '</b><small>Longest strike run</small></div>' +
        '<div><b>' + nine(sg, gPar) + '</b><small>Golf front nine (par ' + gPar + ')' + (sg && sg.aces ? ' - ' + sg.aces + (sg.aces === 1 ? ' ace' : ' aces') : '') + '</small></div>' +
        '<div><b>' + nine(sgb, gbPar) + '</b><small>Golf back nine (par ' + gbPar + ')' + (sgb && sgb.aces ? ' - ' + sgb.aces + (sgb.aces === 1 ? ' ace' : ' aces') : '') + '</small></div>' +
        '<div><b>' + (sp && sp.games ? sp.wins + '/' + sp.games : '-') + '</b><small>Pool wins vs Rumble' + (sp && sp.hardWins ? ' - ' + sp.hardWins + ' on HARD' : '') + '</small></div>' +
        '<div><b>' + (sp && sp.best ? sp.best : '-') + '</b><small>Best pool win streak</small></div>' +
        '<div><b>' + (tDone ? tStars + '/24' : '-') + '</b><small>Trick shot stars' + (tDone ? ' - ' + tDone + ' of 8 done' : '') + '</small></div>' +
        '<div><b>' + (shk && shk.games ? shk.wins + '/' + shk.games : '-') + '</b><small>Air hockey wins vs Rumble' + (shk && shk.hardWins ? ' - ' + shk.hardWins + ' on HARD' : '') + '</small></div>' +
        '<div><b>' + (shk && shk.bestRunHard ? shk.bestRunHard : '-') + '</b><small>Most goals in a row vs HARD</small></div>' +
        '<div><b>' + (sdt && sdt.games ? sdt.wins + '/' + sdt.games : '-') + '</b><small>Darts wins vs Rumble' + (sdt && sdt.hardWins ? ' - ' + sdt.hardWins + ' on HARD' : '') + '</small></div>' +
        '<div><b>' + (sdt && sdt.bestTurn ? sdt.bestTurn : '-') + '</b><small>Best darts turn' + (sdt && sdt.fewest ? ' - 301 in ' + sdt.fewest + ' darts' : '') + '</small></div>' +
        '<div><b>' + (sdt && sdt.cricket && sdt.cricket.games ? sdt.cricket.wins + '/' + sdt.cricket.games : '-') + '</b><small>Cricket wins vs Rumble' + (sdt && sdt.cricket && sdt.cricket.hardWins ? ' - ' + sdt.cricket.hardWins + ' on HARD' : '') + '</small></div>' +   // v6.4
        '<div><b>' + swon + '</b><small>Sports Weeks won' + (swon < 3 ? ' - 3 for Sports Fan' : '') + '</small></div>' +
        '</div></div>';
    }
    h += '<div class="panel"><h3>Last 7 days</h3><div class="day-bars">';
    D.days.forEach(function (d) { var dt = new Date(d[0] + 'T12:00:00'); h += '<div><i style="height:' + Math.round(d[1] / maxDay * 100) + '%"></i><small>' + 'SMTWTFS'[dt.getDay()] + '</small><span>' + (d[1] ? mins(d[1]) : '') + '</span></div>'; });
    h += '</div></div>';
    var trs = trendRows(D, 8);   // v5.73 score trends
    if (trs.length) {
      h += '<div class="panel"><h3>Score trends <small>last runs of the most played games</small></h3><table class="stat-table trend-table"><tr><th>Game</th><th>Trend</th><th>Last</th><th>Avg</th><th></th></tr>';
      trs.forEach(function (r) { var d = r.t.dir; h += '<tr><td>' + r.name + '<small>' + r.t.n + ' runs - best ' + r.t.best + '</small></td><td>' + spark(r.hist) + '</td><td>' + r.t.last + '</td><td>' + r.t.avg + '</td><td class="tdir ' + d + '">' + (d === 'up' ? '▲' : d === 'down' ? '▼' : d === 'flat' ? '▶' : '') + '</td></tr>'; });
      h += '</table><div class="hint">▲ improving, ▼ dipping, ▶ steady - the last 3 runs against the ones before (up to 12 runs per game).</div></div>';
    }
    h += '<div class="panel"><h3>Every game <small>' + D.rows.filter(function (r) { return r.plays; }).length + ' / ' + D.rows.length + ' played</small></h3><table class="stat-table"><tr><th>Game</th><th>Plays</th><th>Best</th><th>Top lv</th><th>Medal</th><th>Time</th></tr>';
    D.rows.forEach(function (r) {
      var next = r.targets && r.tier < 3 ? 'next ' + r.targets[r.tier] : (r.targets ? 'all gold' : '');
      h += '<tr class="' + (r.plays ? '' : 'never') + '"><td>' + r.name + (r.twoP ? ' 👥' : '') + (r.last ? '<small>' + ago(r.last) + '</small>' : '') + '</td><td>' + r.plays + '</td><td>' + r.best + '</td><td>' + (r.maxLv || '') + '</td><td><span class="tier t' + r.tier + '">' + TIER_NAME[r.tier] + '</span>' + (next ? '<small>' + next + '</small>' : '') + '</td><td>' + (r.secs ? mins(r.secs) : '') + '</td></tr>';
    });
    h += '</table></div>';
    if (D.log.length) {
      h += '<div class="panel"><h3>Recent runs</h3><table class="stat-table"><tr><th>Game</th><th>Score</th><th></th><th>When</th></tr>';
      D.log.slice(0, 15).forEach(function (r) { h += '<tr><td>' + (D.names[r[0]] || r[0]) + '</td><td>' + r[1] + '</td><td>' + (r[2] ? 'WIN' : '') + '</td><td>' + ago(r[3]) + '</td></tr>'; });
      h += '</table></div>';
    }
    h += '<div class="panel"><button class="btn btn-gold" id="stats-copy">Copy stats for Claude</button><div class="hint">Copies a short text summary. Paste it into your chat with Claude to tune the games to how Max plays.</div><textarea class="code-box" id="stats-text" readonly hidden></textarea></div>';
    $('stats-body').innerHTML = h;
    $('stats-copy').addEventListener('click', function () {
      var txt = statsText(), box = $('stats-text'), done = function () { toast('Stats copied!'); };
      box.value = txt;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { box.hidden = false; box.select(); document.execCommand('copy'); done(); });
      else { box.hidden = false; box.select(); document.execCommand('copy'); done(); }
    });
  }
  window.PCStats = { text: function () { return statsText(); }, data: function () { return statsData(); } };

  // ================= settings =================
  var SETTINGS = [
    { k: 'sfx', t: 'Sound effects' }, { k: 'music', t: 'Music' }, { k: 'haptics', t: 'Vibration', d: 'Buzz on digging, hits, ores, levels and game over (Android)' },
    { k: 'dpad', t: 'Joystick', d: 'Off = swipe on the maze to move' }, { k: 'lefty', t: 'Left-handed', d: 'Swap joystick and buttons' },
    { k: 'bigBtns', t: 'Big buttons', d: 'Larger joystick and buttons for small hands' },
    { k: 'pushDig', t: 'Dig by pushing', d: 'Push into a wall to mine it' }
  ];
  function renderSettings() {
    var box = $('settings-list'); box.innerHTML = '';
    SETTINGS.forEach(function (s) {
      var row = document.createElement('div'); row.className = 'row';
      row.innerHTML = '<div><div class="t">' + s.t + '</div>' + (s.d ? '<div class="d">' + s.d + '</div>' : '') + '</div>';
      var sw = document.createElement('button'); sw.className = 'switch' + (save.settings[s.k] ? ' on' : ''); sw.setAttribute('aria-label', s.t);
      sw.addEventListener('click', function () { save.settings[s.k] = !save.settings[s.k]; applySettings(); persist(); A.play('click'); renderSettings(); });
      row.appendChild(sw); box.appendChild(row);
      // v5.13 volume slider under the sound and music switches
      if (s.k === 'sfx' || s.k === 'music') {
        var vk = s.k + 'Vol', vr = document.createElement('div'); vr.className = 'row vol-row' + (save.settings[s.k] ? '' : ' off');
        var val = save.settings[vk] == null ? 1 : save.settings[vk];
        vr.innerHTML = '<div class="d">' + (s.k === 'sfx' ? 'Effects volume' : 'Music volume') + '</div><input type="range" min="0" max="100" step="10" aria-label="' + (s.k === 'sfx' ? 'Effects volume' : 'Music volume') + '"><span class="vol-num"></span>';
        var rg = vr.querySelector('input'), num = vr.querySelector('.vol-num'); rg.value = Math.round(val * 100); num.textContent = rg.value + '%';
        rg.addEventListener('input', function () { save.settings[vk] = rg.value / 100; num.textContent = rg.value + '%'; applySettings(); });
        rg.addEventListener('change', function () { persist(); if (s.k === 'sfx') { A.unlock(); A.play('gem'); } });
        box.appendChild(vr);
      }
    });
    $('ver').textContent = VERSION;
  }
  $('btn-reset').addEventListener('click', function () {
    modal('Reset everything?', 'Ores, upgrades, hats, levels you built and high scores will all be erased.', [
      { label: 'Cancel', cls: 'btn-sm' },
      { label: 'Reset', cls: 'btn-red btn-sm', fn: function () { var keep = save.settings; adopt(defaults()); save.settings = keep; save.resetAt = Date.now(); persist(true, true); renderer.setLook(save.look); toast('Progress reset.'); show('title', true); } }]);
  });

  $('btn-stats').addEventListener('click', function () { A.play('click'); show('stats'); });
  $('btn-backup').addEventListener('click', function () {
    save.stats.lastBackup = today(); save.stats.backupSnooze = ''; persist(true);   // v5.57: the hub reminder waits another week
    var code = backupCode();
    modal('Backup code', 'Copy this code and keep it somewhere safe (a note or a text to yourself). Restore Code puts this progress back.', [
      { label: 'Copy', cls: 'btn-sm', fn: function () {
        var box = $('modal-code'), done = function () { toast('Backup code copied!'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, function () { box.select(); document.execCommand('copy'); done(); });
        else { box.hidden = false; box.select(); document.execCommand('copy'); done(); }
      } },
      { label: 'Close', cls: 'btn-sm' }]);
    var box = $('modal-code'); box.value = code; box.readOnly = true; box.hidden = false;
  });
  function restoreSave(s) {   // shared by Restore Code and Load Backup File
    var keep = save.settings; adopt(s); save.settings = keep; save.resetAt = Date.now(); persist(true, true); applySettings();
    toast('Progress restored! Level ' + ((save.prog && save.prog.lvl) || 1) + '.', 3500); show('hub', true);
  }
  // v6.1 backup files: download one, or pick one to load
  $('btn-backup-file').addEventListener('click', function () {
    A.play('click'); save.stats.lastBackup = today(); save.stats.backupSnooze = ''; persist(true);
    var text = backupFileText(backupCode(), save.prog && save.prog.lvl), name = backupFileName();
    try {
      var url = URL.createObjectURL(new Blob([text], { type: 'text/plain' })), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Saved ' + name + ' - keep it somewhere safe!', 3500);
    } catch (e) { toast('Could not save a file here - use Backup Code instead.', 3500); }
  });
  $('btn-restore-file').addEventListener('click', function () { A.play('click'); var f = $('restore-file'); f.value = ''; f.click(); });
  $('restore-file').addEventListener('change', function () {
    var file = this.files && this.files[0]; if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      var s = readBackup(String(rd.result || ''));
      if (!s) { A.play('nope'); toast('That file is not a Blockcade backup.', 3500); return; }
      modal('Load this backup?', 'This file has progress at level ' + ((s.prog && s.prog.lvl) || 1) + '. It replaces the progress on this device.', [
        { label: 'Cancel', cls: 'btn-sm' },
        { label: 'Load it', cls: 'btn-red btn-sm', fn: function () { restoreSave(s); } }]);
    };
    rd.onerror = function () { toast('Could not read that file.', 3000); };
    rd.readAsText(file);
  });
  $('btn-restore').addEventListener('click', function () {
    modal('Restore progress', 'Paste a backup code below. It replaces the progress on this device.', [
      { label: 'Cancel', cls: 'btn-sm' },
      { label: 'Restore', cls: 'btn-red btn-sm', fn: function () {
        var s = readBackup($('modal-code').value);
        if (!s) { A.play('nope'); toast('That code didn\'t work. Check it was copied in full.', 3500); return; }
        restoreSave(s);
      } }]);
    var box = $('modal-code'); box.value = ''; box.readOnly = false; box.hidden = false; box.placeholder = 'BLOCKCADE1:...';
  });
  if (restoredFromSafe) { persist(true, true); setTimeout(function () { toast('Your progress was rolled back — restored the newest save!', 4000); }, 900); }

  // ================= help =================
  function renderHelp() {
    var box = $('help-list'); if (box.children.length) return;
    function scene(fn) { var c = PCTex.mk(32, 32), g = c.getContext('2d'); g.imageSmoothingEnabled = false; fn(g); return c; }
    var gemScene = scene(function (g) { g.fillStyle = '#a3845a'; g.fillRect(0, 0, 32, 32); [6, 16, 26].forEach(function (x) { g.fillStyle = '#1d6b4a'; g.fillRect(x - 2, 15, 4, 3); g.fillStyle = '#5ef0a8'; g.fillRect(x - 1.5, 14, 3, 3); }); });
    var items = [
      [gemScene, 'Gobble the gems', 'Eat every green gem to clear the level.'],
      [scene(function (g) { g.drawImage(tex.mons.rumble[0], 0, 8, 16, 16); PCTex.drawEyes(g, 0, 8, 1, 3); g.drawImage(tex.mons.sly[0], 16, 8, 16, 16); PCTex.drawEyes(g, 16, 8, 1, 1); }), 'Watch out!', 'Rumble, Sly, Frost and Mudge chase you. Each one hunts in its own way.'],
      [scene(function (g) { g.drawImage(tex.crystal, 2, 4, 12, 14); g.drawImage(tex.mons.fright[0], 16, 12, 16, 16); PCTex.drawEyes(g, 16, 12, 1, 0, true); }), 'Power Crystals', 'Grab one and the monsters turn blue. Now YOU chase THEM for big points!'],
      [scene(function (g) { g.drawImage(tex.blocks[TILE.STONE].top, 16, 8); g.drawImage(tex.cracks[3], 16, 8); g.drawImage(tex.picks[0], 2, 8, 14, 14); }), 'Dig!', 'Push into a wall or tap DIG to mine it and make a shortcut. The gray edge (bedrock) can\'t be dug.'],
      [scene(function (g) { g.drawImage(tex.blocks[TILE.GOLD].top, 0, 8); g.drawImage(tex.ores.gold, 18, 10, 12, 12); }), 'Find ores', 'Coal, iron, gold and diamond blocks give points and crafting stuff.'],
      [scene(function (g) { g.drawImage(tex.blocks[TILE.EMBER].top, 0, 8); g.drawImage(tex.ores.ember, 18, 10, 12, 12); }), 'Ember Ore',
        'The rarest block of all, hiding deep in the Lava Caves. It\'s tough — bring a Diamond Pickaxe. Trade ember for the Emberite Pickaxe, Emberite Armor and a glowing helmet.'],
      [scene(function (g) { g.drawImage(PCTex.cubeIcon(tex.blocks[TILE.PLANKS], 32), 0, 0); }), 'Build a wall', 'Tap the block button to drop a block behind you. Monsters bump into it! Dig walls to collect more blocks.'],
      [scene(function (g) { g.drawImage(tex.tnt[0], 4, 4, 24, 24); }), 'TNT', 'Drop it and run! It blasts walls and bonks monsters — but never hurts you.'],
      [scene(function (g) { g.drawImage(tex.food.apple, 2, 6, 14, 14); g.drawImage(tex.heart[1], 18, 10); }), 'Snacks', 'Food pops up under the monster cage. Eat it for points and a heart.'],
      [scene(function (g) { var ic = new Image(); ic.src = ICON.craft; g.drawImage(PCTex.cubeIcon(tex.blocks[TILE.PLANKS], 32), 0, 0); }), 'Crafting Table', 'Spend your ores on better pickaxes, speedy boots, extra hearts, TNT and more.'],
      [scene(function (g) { g.drawImage(tex.blocks[TILE.STONE].top, 0, 0, 16, 16, 0, 8, 16, 16); g.drawImage(tex.tnt[0], 16, 6, 16, 16); }), 'Lucky Mine', 'Between levels, bet some ores on Boom Blocks or Ore Slots. You might strike it rich… or go BOOM. Feeling lucky?'],
      [scene(function (g) { g.drawImage(tex.blocks[TILE.GOLD].top, 0, 8); g.drawImage(PCTex.wolf('#d8322b', 'fox').right[1], 16, 8, 16, 16); }), 'Level up!', 'Every game in the arcade earns XP. Level up to open reward chests and unlock new pets, win medals on every cabinet, and check the Quest Book for 3 new quests every day.'],
      [scene(function (g) { g.drawImage(PCTex.cubeIcon(tex.blocks[TILE.GRASS], 32), 0, 0); }), 'Build your own', 'Make your own maze in Build mode, then play it and show your friends!']
    ];
    items.forEach(function (it) {
      var d = document.createElement('div'); d.className = 'h';
      d.appendChild(it[0]);
      var t = document.createElement('div'); t.innerHTML = '<b>' + it[1] + '</b><span>' + it[2] + '</span>';
      d.appendChild(t); box.appendChild(d);
    });
    var k = document.createElement('div'); k.className = 'hint'; k.style.textAlign = 'center';
    k.textContent = 'Keyboard: arrows/WASD move · Space dig · B block · T TNT · P pause';
    box.appendChild(k);
  }

  // ================= boot =================
  buildIcons();
  applySettings();
  drawLogo();
  // marathon-friendly = quick to get going: the action and skill cabinets plus the reflex classics
  var MAR_CLASSIC = { dash: 1, breaker: 1, invaders: 1, crossing: 1, snake: 1, caveworm: 1, skyguard: 1, meteor: 1, minecart: 1, bonk: 1, digger: 1, tower: 1 };
  function allGames() { return [{ id: 'paccraft', name: 'PacCraft' }].concat(PCCab.list().filter(function (d) { return !d.special; }).map(function (d) { return { id: d.id, name: d.name, twoP: !!d.twoP, mar: !d.twoP && (d.cat === 'action' || d.cat === 'skill' || !!MAR_CLASSIC[d.id]) }; })); }
  PCQuest.init({
    save: function () { return save; }, persist: persist, A: A, ICON: ICON, toast: toast, img: img, modal: modal,
    show: function (id) { show(id); }, games: allGames,
    startGame: function (id) { if (id === 'paccraft') show('title'); else PCCab.start(id); }
  });
  PCCab.setApi({
    quest: function (r) { var out = PCQuest.report(r); out.html = PCQuest.resultHTML(out); return out; },
    marathonFor: function (id) { return PCQuest.marathonFor(id); }, marathonNext: function () { return PCQuest.marathonNext(); },
    celebrate: function (out) { PCQuest.celebrate(out); },
    save: function () { return save; }, persist: persist, A: A, ICON: ICON, toast: toast, img: img, modal: modal,
    show: function (id) { show(id); }, back: function () { show('hub', true); },
    addOre: function (k, n) { save.ores[k] = (save.ores[k] || 0) + n; persist(); },
    isCab: function () { return current === 'cab'; },
    logRun: function (id, score, win) { logRun(id, score, win); }
  });
  PCCab.init();
  enterHub();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); });
  requestAnimationFrame(frame);
  // start title music on first touch (browsers need a gesture)
  document.addEventListener('pointerdown', function first() { A.unlock(); if (current === 'title' || current === 'hub') A.startMusic('title'); document.removeEventListener('pointerdown', first); });

  // ================= updates =================
  // A new version downloads quietly in the background. When it's ready we show a button;
  // tapping it saves progress, switches to the new version and reloads.
  var swReg = null, updateAsked = false, updateReady = false;
  function buildUpdateBar() {
    var bar = document.createElement('div');
    bar.id = 'update-bar'; bar.className = 'update-bar'; bar.hidden = true;
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<img alt="" src="' + ICON.crystal + '"><span><b>Update ready!</b><small>New stuff for Blockcade</small></span>' +
      '<button class="btn btn-sm btn-green" id="btn-update">Update</button><button class="upd-x" id="btn-update-later" aria-label="Later">✕</button>';
    $('app').appendChild(bar);
    $('btn-update').addEventListener('click', applyUpdate);
    $('btn-update-later').addEventListener('click', function () { A.play('click'); bar.hidden = true; updateReady = false; });
  }
  function showUpdateBar() {
    updateReady = true;
    var bar = $('update-bar'); if (!bar) return;
    bar.hidden = false; A.play('foodspawn');
  }
  function applyUpdate() {
    A.play('click');
    persist(true);
    $('btn-update').textContent = 'Updating…'; $('btn-update').disabled = true;
    updateAsked = true;
    if (swReg && swReg.waiting) swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
    setTimeout(function () { location.reload(); }, 4000); // safety net
  }
  if (!window.PACCRAFT_SINGLE_FILE && 'serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    buildUpdateBar();
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (updateAsked) location.reload(); });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        swReg = reg;
        var hadController = !!navigator.serviceWorker.controller;
        if (reg.waiting && hadController) showUpdateBar();
        reg.addEventListener('updatefound', function () {
          var w = reg.installing; if (!w) return;
          w.addEventListener('statechange', function () {
            if (w.state === 'installed' && navigator.serviceWorker.controller && reg.waiting) showUpdateBar();
          });
        });
        function check() { reg.update().catch(function () { }); }
        document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
        setInterval(check, 20 * 60 * 1000);
      }).catch(function () { });
    });
  }
  // v5.48 code boxes for cabinets (Gold Grab Builder share / paste)
  function shareCode(title, text, code) {
    modal(title, text, [
      { label: 'Copy', cls: 'btn-sm', fn: function () { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { toast('Code copied!'); }, function () { }); } },
      { label: 'Close', cls: 'btn-sm' }]);
    var bx = $('modal-code'); bx.value = code; bx.readOnly = true; bx.hidden = false;
  }
  function pasteCode(title, text, placeholder, onCode) {
    modal(title, text, [
      { label: 'Cancel', cls: 'btn-sm' },
      { label: 'Add', cls: 'btn-green btn-sm', fn: function () { if (!onCode($('modal-code').value)) { A.play('nope'); toast('That code did not work. Check it was copied in full.', 3500); } } }]);
    var bx = $('modal-code'); bx.value = ''; bx.readOnly = false; bx.hidden = false; bx.placeholder = placeholder;
  }
  window.PacCraft = { shareCode: shareCode, pasteCode: pasteCode, persist: function () { persist(true); }, quest: PCQuest, cab: PCCab, updateReady: function () { return updateReady; }, save: function () { return save; }, session: function () { return session; }, show: show, startAdventure: startAdventure, renderer: renderer, VERSION: VERSION };
})();
