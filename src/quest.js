/* Blockcade — "Level Up": the arcade-wide progress layer.
 * Every game pays XP into one Arcade Level. Levels open reward chests and unlock pets,
 * each cabinet has Bronze / Silver / Gold medals, and three fresh quests appear every day.
 * Games never talk to this file directly: the cabinet runtime and PacCraft call report()
 * when a run ends, and everything else (hub widget, Quest Book, level-up party) hangs off that. */
var PCQuest = (function () {
  'use strict';
  var api = null;          // filled by app.js: { save, persist, A, ICON, img, toast, modal, show, games, startGame }
  var bonus = null;        // game id that pays double XP on its next finished run (Mystery Box)
  var mar = null;          // Arcade Marathon in progress: { list: [{id, name}], i, pts: [], total }
  var MAR_N = 5, MAR_SECS = 60;
  // v5.53 Marathon Hard: 8 games, 45 seconds each, mini-games start at level 8; unlocked by a 400+ normal Marathon
  var MAR_HARD = { n: 8, secs: 45, lv: 8, unlock: 400 };
  function marCfg(hard) { return hard ? { n: MAR_HARD.n, secs: MAR_HARD.secs, lv: MAR_HARD.lv } : { n: MAR_N, secs: MAR_SECS, lv: 0 }; }
  function hardUnlocked(P) { return (P.marBest || 0) >= MAR_HARD.unlock || (P.marHardRuns || 0) > 0; }
  var ORES = ['coal', 'iron', 'gold', 'diamond', 'ember'];
  var MAX_LEVEL = 99;

  // score needed for Bronze / Silver / Gold in each cabinet
  var MEDALS = {
    paccraft: [1500, 5000, 12000], dash: [500, 1500, 4000], digger: [800, 3000, 8000], breaker: [500, 2000, 5000],
    invaders: [500, 2000, 5000], crossing: [300, 1500, 4000], snake: [150, 600, 1500], stack: [500, 2500, 8000],
    tntmaze: [500, 2500, 7000], cubehop: [800, 3000, 8000], tower: [500, 2000, 6000], caveworm: [500, 2500, 7000],
    skyguard: [500, 2500, 7000], meteor: [500, 2500, 7000], minecart: [500, 2000, 6000], bonk: [300, 700, 1200]
  };
  var TIER = ['', 'Bronze', 'Silver', 'Gold'], TIER_XP = [0, 30, 60, 120];
  // v5.6 trophies: one-time achievements, each paying XP once. test(s, P, x) → true when earned.
  function golds(P) { return Object.keys(MEDALS).filter(function (id) { return (P.medals[id] || 0) >= 3; }).length; }
  var TROPHIES = [
    { id: 'medal1', name: 'First Medal', desc: 'Win any medal', xp: 50, test: function (s, P) { return Object.keys(P.medals).some(function (k) { return P.medals[k] > 0; }); } },
    { id: 'gold1', name: 'Gold Rush', desc: 'Win a Gold medal', xp: 100, test: function (s, P) { return golds(P) >= 1; } },
    { id: 'gold10', name: 'Golden Ten', desc: 'Gold medals in 10 games', xp: 300, test: function (s, P) { return golds(P) >= 10; } },
    { id: 'goldall', name: 'All That Glitters', desc: 'Gold in EVERY game', xp: 1000, test: function (s, P) { return golds(P) >= Object.keys(MEDALS).length; } },
    { id: 'explorer', name: 'Explorer', desc: 'Play every game once', xp: 200, test: function (s, P) { var pl = allPlays(); return api.games().every(function (g) { return pl[g.id] > 0; }); } },
    { id: 'streak7', name: 'Every Day', desc: '7-day quest streak', xp: 200, test: function (s, P) { return (P.streak || 0) >= 7; } },
    { id: 'quests10', name: 'Quest Master', desc: 'Finish all 3 quests on 10 days', xp: 250, test: function (s, P) { return (P.allDays || 0) >= 10; } },
    { id: 'ores500', name: 'Ore Hoarder', desc: 'Find 500 ores in games', xp: 200, test: function (s, P) { return (P.oresAll || 0) >= 500; } },
    { id: 'lv10', name: 'Iron Miner', desc: 'Reach Arcade Level 10', xp: 100, test: function (s, P) { return P.lvl >= 10; } },
    { id: 'lv25', name: 'Big Leagues', desc: 'Reach Arcade Level 25', xp: 300, test: function (s, P) { return P.lvl >= 25; } },
    { id: 'pets5', name: 'Pet Pal', desc: 'Own 5 pets', xp: 150, test: function (s) { return (s.pets || []).filter(function (p) { return p !== 'none'; }).length >= 5; } },
    { id: 'marathon', name: 'Marathon Star', desc: 'Score 300 in an Arcade Marathon', xp: 200, test: function (s, P) { return (P.marBest || 0) >= 300; } },
    { id: 'tower', name: 'Tower Champion', desc: 'Beat all 10 Boss Tower floors', xp: 300, test: function (s) { return !!(s.tower && window.PCBoss && s.tower.top >= window.PCBoss.BOSSES.length); } },
    { id: 'weekly1', name: 'Weekly Winner', desc: 'Beat a Weekly Challenge', xp: 150, test: function (s, P) { return (P.weeksWon || 0) >= 1; } },
    { id: 'weekly4', name: 'Month of Glory', desc: 'Beat 4 Weekly Challenges', xp: 400, test: function (s, P) { return (P.weeksWon || 0) >= 4; } },
    { id: 'rush', name: 'Rush Winner', desc: 'Clear the Boss Rush', xp: 500, test: function (s) { return !!(s.tower && s.tower.rushWins > 0); } },
    // v5.43 expert tier for a strong player
    { id: 'nightmare', name: 'Nightmare Slayer', desc: 'Clear the Nightmare Rush', xp: 800, test: function (s) { return !!(s.tower && s.tower.nmWins > 0); } },
    { id: 'chess1200', name: 'Chess Knight', desc: 'Reach a chess rating of 1200', xp: 400, test: function (s) { return !!(s.chessR && Math.max(s.chessR.r || 0, s.chessR.best || 0) >= 1200); } },
    { id: 'puzzles', name: 'Mate Master', desc: 'Solve every Mate Puzzle', xp: 500, test: function (s) { var n = typeof window !== 'undefined' && window.PCChess && window.PCChess.puzzles ? window.PCChess.puzzles.length : 41; return !!(s.chessPuz && s.chessPuz.solved >= n); } },
    { id: 'daily10', name: 'Puzzle Habit', desc: '10-day Daily Puzzle streak', xp: 400, test: function (s) { return !!(s.chessDay && (s.chessDay.best || 0) >= 10); } },
    { id: 'rush10', name: 'Rush Hour', desc: '10 puzzles in one Puzzle Rush', xp: 400, test: function (s) { return !!(s.chessRush && (s.chessRush.best || 0) >= 10); } },
    { id: 'marhard500', name: 'Marathon Master', desc: 'Score 500 in Marathon Hard', xp: 500, test: function (s, P) { return ((P && P.marHardBest) || 0) >= 500; } },   // v5.55
    { id: 'nm180', name: 'Nightmare Sprinter', desc: 'Clear the Nightmare Rush in 3:00 or less', xp: 600, test: function (s) { var t = s.tower && s.tower.nm; return t > 0 && t <= 180; } },
    { id: 'surv25', name: 'Survivor', desc: '25 puzzles in one Puzzle Rush Survival', xp: 500, test: function (s) { return !!(s.chessRush && (s.chessRush.survBest || 0) >= 25); } },   // v5.68
    { id: 'rush20', name: 'Puzzle Machine', desc: '20 puzzles in one Puzzle Rush', xp: 500, test: function (s) { return !!(s.chessRush && (s.chessRush.best || 0) >= 20); } },
    { id: 'clockwin', name: 'Beat the Clock', desc: 'Win a timed chess game vs Hard or Expert', xp: 400, test: function (s) { return !!(s.chessR && (s.chessR.clockWins || 0) >= 1); } },
    { id: 'sprint120', name: 'Speed Stacker', desc: 'Finish Block Stack Sprint 40 in 2:00 or less', xp: 500, test: function (s) { var t = s.stats && s.stats.sprint40; return t > 0 && t <= 120; } },   // v5.60
    { id: 'endgame3', name: 'Endgame Expert', desc: 'Every Endgame School mate at 3 stars', xp: 500, test: function (s) { var n = typeof window !== 'undefined' && window.PCEndgame ? window.PCEndgame.DRILLS.length : 8, st = (s.chessEnd && s.chessEnd.stars) || {}, c = 0; for (var i = 0; i < n; i++) if (st[i] >= 3) c++; return c >= n; } },   // v5.66
    { id: 'turkey', name: 'Turkey!', desc: '3 strikes in a row in Block Bowling', xp: 400, test: function (s) { return !!(s.stats && s.stats.bowl && s.stats.bowl.run >= 3); } },   // v5.77
    { id: 'ace', name: 'Hole in One!', desc: 'Make a hole in one in Block Golf', xp: 300, test: function (s) { return !!(s.stats && ((s.stats.golf && s.stats.golf.aces >= 1) || (s.stats.golfB && s.stats.golfB.aces >= 1))); } },   // v5.78
    { id: 'poolshark', name: 'Pool Shark', desc: 'Win 3 Block Pool games in a row', xp: 400, test: function (s) { return !!(s.stats && s.stats.pool && s.stats.pool.best >= 3); } },   // v5.81
    { id: 'trickshot', name: 'Trick Shot Pro', desc: 'All 8 Block Pool trick shots at 3 stars', xp: 500, test: function (s) { var t = s.stats && s.stats.poolTricks && s.stats.poolTricks.stars, n = 0; if (!t) return false; for (var k in t) if (t[k] >= 3) n++; return n >= 8; } },   // v5.84
    { id: 'hattrick', name: 'Hat Trick', desc: '3 goals in a row against HARD Rumble in Air Hockey', xp: 500, test: function (s) { return !!(s.stats && s.stats.hockey && s.stats.hockey.bestRunHard >= 3); } },   // v5.87
    { id: 'ton', name: 'A Ton!', desc: 'Score 100 or more with 3 darts in Block Darts', xp: 400, test: function (s) { return !!(s.stats && s.stats.darts && s.stats.darts.bestTurn >= 100); } },   // v5.93
    { id: 'cricketchamp', name: 'Cricket Champ', desc: 'Beat HARD Rumble at Darts CRICKET', xp: 500, test: function (s) { var c = s.stats && s.stats.darts && s.stats.darts.cricket; return !!(c && c.hardWins >= 1); } },   // v6.5
    { id: 'sportsfan', name: 'Sports Fan', desc: 'Win 3 Sports Weeks', xp: 500, test: function (s, P) { return (P.sportsWon || 0) >= 3; } },   // v5.91
    { id: 'golfpro', name: 'Golf Pro', desc: 'Finish a Block Golf nine under par', xp: 500, test: function (s) { var g = s.stats && s.stats.golf, b = s.stats && s.stats.golfB, bp = typeof window !== 'undefined' && window.PCGolf ? window.PCGolf.BACK_PAR : 26; return !!((g && g.best > 0 && g.best < 27) || (b && b.best > 0 && b.best < bp)); } },   // v5.78
    { id: 'defender', name: 'Defender', desc: 'Reach wave 15 in Creeper Defense', xp: 500, test: function (s) { var b = (s.stats && s.stats.defBest) || {}; return Object.keys(b).some(function (k) { return b[k] >= 15; }); } },   // v5.75
    { id: 'endless15', name: 'Endless Hero', desc: 'Beat 15 bosses in one Boss Tower ENDLESS run', xp: 600, test: function (s) { return !!(s.tower && s.tower.endBest >= 15); } },   // v6.2
    { id: 'chesschamp', name: 'Chess Champ', desc: "Clear Rumble's Chess Challenge 4 weeks", xp: 500, test: function (s, P) { return (P.chessWeeksWon || 0) >= 4; } },   // v6.0
    { id: 'tourguide', name: 'Tour Guide', desc: "Finish the 8x8 FULL BOARD in Knight's Tour", xp: 400, test: function (s) { return !!(s.stats && s.stats.knight && s.stats.knight.stars && s.stats.knight.stars[8]); } },   // v5.98
    { id: 'tourmaster', name: 'Tour Master', desc: "Every Knight's Tour board at 3 stars", xp: 600, test: function (s) { var n = typeof window !== 'undefined' && window.PCKnight ? window.PCKnight.LEVELS.length : 10, st = (s.stats && s.stats.knight && s.stats.knight.stars) || {}, c = 0; for (var i = 0; i < n; i++) if (st[i] >= 3) c++; return c >= n; } },   // v5.98
    { id: 'crate3', name: 'Crate Master', desc: 'Every Crate Push level at 3 stars', xp: 600, test: function (s) { var n = typeof window !== 'undefined' && window.PCCrate ? window.PCCrate.LEVELS.length : 18, st = (s.cratePush && s.cratePush.stars) || {}, c = 0; for (var i = 0; i < n; i++) if (st[i] >= 3) c++; return c >= n; } },   // v5.62
    { id: 'openings', name: 'Opening Scholar', desc: 'Every opening at 3 stars', xp: 400, test: function (s) { var n = typeof window !== 'undefined' && window.PCOpenings ? window.PCOpenings.OPEN.length : 17, st = (s.chessOpen && s.chessOpen.stars) || {}, c = 0; for (var i = 0; i < n; i++) if (st[i] >= 3) c++; return c >= n; } },
    { id: 'lv15', name: 'Level Legend', desc: 'Reach level 15 in any game', xp: 300, test: function (s) { var m = (s.stats && s.stats.maxLv) || {}; return Object.keys(m).some(function (k) { return m[k] >= 15; }); } }
  ];
  // award any trophies newly earned; returns the list (callers add their XP)
  function checkTrophies() {
    var s = api.save(), P = prog(), got = [];
    P.trophies = P.trophies || {};
    TROPHIES.forEach(function (t) { if (P.trophies[t.id]) return; var ok = false; try { ok = t.test(s, P); } catch (e) { } if (ok) { P.trophies[t.id] = dayKey(new Date()); got.push(t); } });
    return got;
  }
  var RANKS = [[1, 'Dirt Digger'], [5, 'Stone Scout'], [10, 'Iron Miner'], [15, 'Gold Hunter'], [20, 'Diamond Ace'], [30, 'Emberite Legend']];
  var PET_NAMES = { wolf: 'Wolf', cat: 'Cat', parrot: 'Parrot', fox: 'Fox', panda: 'Panda Pup', ember: 'Ember Hound', crystal: 'Crystal Wolf', golden: 'Golden Pup', shadow: 'Shadow Wolf' };
  var UNLOCKS = [
    { lvl: 3, pet: 'fox', text: 'New pet: the Fox!' },
    { lvl: 5, pet: 'cat', text: 'New pet: the Cat!' },
    { lvl: 7, pet: 'panda', text: 'New pet: the Panda Pup!' },
    { lvl: 9, pet: 'parrot', text: 'New pet: the Parrot!' },
    { lvl: 10, sign: true, text: 'The BLOCKCADE sign turns to solid gold!' },
    { lvl: 12, pet: 'ember', text: 'New pet: the Ember Hound!' },
    { lvl: 18, pet: 'crystal', text: 'New pet: the Crystal Wolf!' },
    { lvl: 25, pet: 'golden', text: 'New pet: the Golden Pup!' },
    { lvl: 35, pet: 'shadow', text: 'New pet: the Shadow Wolf!' }
  ];

  // ---------- pure rules ----------
  function need(l) { return 80 + 30 * (l - 1); }                 // XP to go from level l to l + 1
  function rank(l) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (l >= x[0]) r = x[1]; }); return r; }
  function chest(l) {                                             // what the chest holds when you reach level l
    var c = { coal: 2, iron: 1 };
    if (l % 2 === 0) c.gold = 1;
    if (l % 5 === 0) c.diamond = 1;
    if (l % 10 === 0) c.ember = 1;
    return c;
  }
  function tierFor(game, score) { var m = MEDALS[game], t = 0; if (!m) return 0; for (var i = 0; i < 3; i++) if (score >= m[i]) t = i + 1; return t; }
  function dayKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function beatTarget(best) { var t = Math.round(best * 105) / 100, s = t >= 1000 ? 100 : 50; return Math.ceil(t / s) * s; }   // v5.42: a little over his best
  function nice(n) { return n >= 1000 ? Math.round(n / 100) * 100 : Math.round(n / 50) * 50; }

  /* Three quests for a day: try a game, hit a score in another, and one "any game" goal.
   * games: [{id, name}], plays: {id: count}, hi: {id: best}. Same key → same quests. */
  function roll(key, games, plays, hi) {
    var r = rng(hash('blockcade-' + key));
    games = games.filter(function (g) { return !g.twoP && g.id !== 'chessweek'; });   // v5.16: quests are for one player (v5.99: the weekly chess challenge can run out of prizes, so it is never a quest)
    var byPlays = games.slice().sort(function (a, b) { return ((plays[a.id] || 0) - (plays[b.id] || 0)) || (a.id < b.id ? -1 : 1); });
    var g1 = byPlays[Math.floor(r() * Math.min(5, byPlays.length))];
    var rest = games.filter(function (g) { return g.id !== g1.id; });
    var g2 = rest[Math.floor(r() * rest.length)] || g1;
    var m = MEDALS[g2.id] || [500, 2000, 5000], best = hi[g2.id] || 0;
    var target = best >= m[0] * 2 ? Math.min(m[2], Math.max(m[0], nice(best * 0.5))) : m[0];
    if (best >= m[2]) target = Math.max(m[2], nice(best * 0.85));   // v5.42: already Gold here - aim close to his own best
    var third = [
      { t: 'ores', n: 3 + Math.floor(r() * 4), text: 'Find {n} ores in any games' },
      { t: 'variety', n: 3, text: 'Play 3 different games' },
      { t: 'xp', n: 150, text: 'Earn 150 XP today' }
    ][Math.floor(r() * 3)];
    third.text = third.text.replace('{n}', third.n);
    // v5.42: once he has Gold somewhere, a third of days swap the third quest for "beat your best" on one of those games
    var golds = games.filter(function (g) { return g.id !== g2.id && MEDALS[g.id] && (hi[g.id] || 0) >= MEDALS[g.id][2]; });
    if (golds.length && r() < 0.34) {
      var g3 = golds[Math.floor(r() * golds.length)], bn = beatTarget(hi[g3.id]);
      return [
        { t: 'play', game: g1.id, n: 1, text: 'Play ' + g1.name, xp: 30, ore: { coal: 2 }, done: false },
        { t: 'score', game: g2.id, n: target, text: 'Score ' + target + ' in ' + g2.name, xp: 60, ore: { gold: 1 }, done: false },
        { t: 'score', game: g3.id, n: bn, beat: true, text: 'Beat your best: ' + bn + ' in ' + g3.name, xp: 90, ore: { diamond: 1 }, done: false }
      ];
    }
    return [
      { t: 'play', game: g1.id, n: 1, text: 'Play ' + g1.name, xp: 30, ore: { coal: 2 }, done: false },
      { t: 'score', game: g2.id, n: target, text: 'Score ' + target + ' in ' + g2.name, xp: 60, ore: { gold: 1 }, done: false },
      { t: third.t, n: third.n, text: third.text, xp: 40, ore: { iron: 2 }, done: false }
    ];
  }
  function questProgress(q, T) {
    if (q.done) return q.n;
    if (q.t === 'play') return Math.min(1, T.plays[q.game] || 0);
    if (q.t === 'score') return Math.min(q.n, T.best[q.game] || 0);
    if (q.t === 'ores') return Math.min(q.n, T.ores || 0);
    if (q.t === 'variety') return Math.min(q.n, Object.keys(T.plays).length);
    if (q.t === 'xp') return Math.min(q.n, T.xp || 0);
    return 0;
  }
  // add XP to a progress record; returns null or { from, to, ores, unlocks }
  function gain(P, xp) {
    if (P.lvl >= MAX_LEVEL) return null;
    P.xp += xp; P.total = (P.total || 0) + xp;
    var from = P.lvl, ores = {}, unlocks = [];
    while (P.lvl < MAX_LEVEL && P.xp >= need(P.lvl)) {
      P.xp -= need(P.lvl); P.lvl++;
      var c = chest(P.lvl); Object.keys(c).forEach(function (k) { ores[k] = (ores[k] || 0) + c[k]; });
      UNLOCKS.forEach(function (u) { if (u.lvl === P.lvl) unlocks.push(u); });
      if (rank(P.lvl) !== rank(P.lvl - 1)) unlocks.push({ lvl: P.lvl, rank: rank(P.lvl), text: 'New rank: ' + rank(P.lvl) + '!' });
    }
    if (P.lvl >= MAX_LEVEL) P.xp = 0;
    return P.lvl > from ? { from: from, to: P.lvl, ores: ores, unlocks: unlocks } : null;
  }
  function blank() { return { xp: 0, lvl: 1, total: 0, medals: {}, day: '', quests: [], today: { plays: {}, best: {}, ores: 0, xp: 0, all: false }, streak: 0, lastAll: '', intro: false }; }

  // ---------- state ----------
  function prog() {
    var s = api.save(), b = blank();
    if (!s.prog) s.prog = b;
    Object.keys(b).forEach(function (k) { if (s.prog[k] === undefined) s.prog[k] = b[k]; });
    var T = s.prog.today; ['plays', 'best'].forEach(function (k) { if (!T[k]) T[k] = {}; });
    return s.prog;
  }
  function allPlays() { var s = api.save(), p = Object.assign({}, (s.stats && s.stats.plays) || {}); p.paccraft = (s.stats && s.stats.games) || 0; return p; }
  function allBests() { var s = api.save(), h = Object.assign({}, s.hi || {}); h.paccraft = s.best || 0; return h; }
  function ensureDay(P) {
    var key = dayKey(new Date());
    if (P.day === key && P.quests && P.quests.length === 3) return;
    P.day = key; P.today = { plays: {}, best: {}, ores: 0, xp: 0, all: false };
    P.quests = roll(key, api.games(), allPlays(), allBests());
  }
  // v5.7 Weekly Challenge: one game a week (Monday to Sunday) with a big target and a big prize
  var WEEK_XP = 300, WEEK_ORE = { diamond: 2, ember: 1 };
  function weekKey(d) { var m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return dayKey(m); }
  function weekTarget(best) {        // best x 1.15, rounded up to a tidy number (nearest 10, 50 or 100 by size)
    var t = Math.round(best * 115) / 100, step = t >= 10000 ? 100 : t >= 1000 ? 50 : 10;
    return Math.ceil(t / step) * step;
  }
  function rollWeek(key, games, bests) {
    var pool = games.filter(function (g) { return MEDALS[g.id] && !g.twoP && g.id !== 'chessweek'; }); if (!pool.length) return null;
    var g = pool[hash('week' + key) % pool.length], m = MEDALS[g.id], best = bests[g.id] || 0;
    var n = best >= m[1] * 1.2 ? m[2] : m[1], pb = false;      // Silver, or Gold once he's already well past Silver
    if (best >= m[2]) { n = weekTarget(best); pb = true; }      // v5.41: already past Gold - beat your own best by 15%
    return { key: key, game: g.id, name: g.name, n: n, pb: pb, done: false };
  }
  function ensureWeek(P) {
    var key = weekKey(new Date());
    if (P.week && P.week.key === key) return P.week;
    P.week = rollWeek(key, api.games(), allBests()); return P.week;
  }
  // v5.90 Sports Week: one sports goal a week, checked against a counter in save.stats that only goes up.
  // The counter's value when the week starts is the baseline, so only what he does this week counts.
  var SPORTS_XP = 300, SPORTS_ORE = { diamond: 2 };
  function tricks3(s) { var t = (s.stats && s.stats.poolTricks && s.stats.poolTricks.stars) || {}, n = 0; for (var k in t) if (t[k] >= 3) n++; return n; }
  var SPORTS = [
    { id: 'bowl170', game: 'bowling', text: 'Bowl a 170+ game in Block Bowling', count: function (s) { return (s.stats && s.stats.bowl && s.stats.bowl.big) || 0; } },
    { id: 'golfF', game: 'golf', text: 'Finish the golf front nine at or under par', count: function (s) { return (s.stats && s.stats.golf && s.stats.golf.parRounds) || 0; } },
    { id: 'golfB', game: 'golf', text: 'Finish the golf back nine at or under par', count: function (s) { return (s.stats && s.stats.golfB && s.stats.golfB.parRounds) || 0; } },
    { id: 'poolHard', game: 'pool', text: 'Beat HARD Rumble at Block Pool', count: function (s) { return (s.stats && s.stats.pool && s.stats.pool.hardWins) || 0; } },
    { id: 'hockeyHard', game: 'hockey', text: 'Beat HARD Rumble at Air Hockey', count: function (s) { return (s.stats && s.stats.hockey && s.stats.hockey.hardWins) || 0; } },
    { id: 'dartsHard', game: 'darts', text: 'Beat HARD Rumble at Block Darts', count: function (s) { return (s.stats && s.stats.darts && s.stats.darts.hardWins) || 0; } },   // v5.94
    { id: 'cricketHard', game: 'darts', text: 'Beat HARD Rumble at Darts CRICKET', count: function (s) { var c = s.stats && s.stats.darts && s.stats.darts.cricket; return (c && c.hardWins) || 0; } },   // v6.5
    { id: 'trick3', game: 'pool', text: 'Get 3 stars on a new pool trick shot', count: tricks3, open: function (s) { return tricks3(s) < 8; } }
  ];
  function sportsRibbon(P, id) { var SP = ensureSports(P), d = SP && !SP.done && sportsDef(SP.id); return !!(d && d.game === id); }
  function sportsDef(id) { return SPORTS.filter(function (d) { return d.id === id; })[0]; }
  function rollSports(key, s) {
    var pool = SPORTS.filter(function (d) { return !d.open || d.open(s); }); if (!pool.length) return null;
    var d = pool[hash('sports' + key) % pool.length];
    return { key: key, id: d.id, base: d.count(s), done: false };
  }
  function sportsHit(SP, s) { var d = SP && sportsDef(SP.id); return !!(d && !SP.done && d.count(s) > SP.base); }
  function ensureSports(P) {
    var key = weekKey(new Date());
    if (P.sports && P.sports.key === key) return P.sports;
    P.sports = rollSports(key, api.save()); return P.sports;
  }
  // v5.99 Rumble's Chess Challenge: 5 mate puzzles a week, getting harder (mate in 1, 1, 2, 2, 3), picked from the week
  var CW_PATTERN = [1, 1, 2, 2, 3], CW_XP = 400, CW_ORE = { diamond: 2 };
  function chessWeekPick(key, puzzles) {
    var used = {}, list = [];
    CW_PATTERN.forEach(function (n, i) {
      var pool = []; (puzzles || []).forEach(function (p, j) { if (p[1] === n && !used[j]) pool.push(j); });
      if (!pool.length) return; var j = pool[hash('chessweek' + key + ':' + i) % pool.length]; used[j] = 1; list.push(j);
    });
    return list;
  }
  function newChessWeek(key, puzzles) { var list = chessWeekPick(key, puzzles); return { key: key, list: list, done: list.map(function () { return false; }), paid: false }; }
  function ensureChessWeek(P, puzzles) {
    var key = weekKey(new Date());
    if (P.chessWeek && P.chessWeek.key === key) return P.chessWeek;
    if (!puzzles || !puzzles.length) return null;
    P.chessWeek = newChessWeek(key, puzzles); return P.chessWeek;
  }
  function chessWeekNext(CW) { return CW ? CW.done.indexOf(false) : -1; }
  function chessWeekSolve(CW, i) { if (!CW || i < 0 || i >= CW.done.length || CW.done[i]) return false; CW.done[i] = true; return true; }
  function chessWeekPay(CW) { if (CW && !CW.paid && CW.done.length && CW.done.every(Boolean)) { CW.paid = true; return true; } return false; }
  function cwPuzzles() { return typeof window !== 'undefined' && window.PCChess ? window.PCChess.puzzles : null; }
  function streak(P) {             // a streak only counts if it was kept up yesterday or today
    var y = new Date(); y.setDate(y.getDate() - 1);
    return (P.lastAll === dayKey(new Date()) || P.lastAll === dayKey(y)) ? (P.streak || 0) : 0;
  }
  function grant(ores) { var s = api.save(); Object.keys(ores).forEach(function (k) { s.ores[k] = (s.ores[k] || 0) + ores[k]; }); }

  /* A run (or a PacCraft level) just ended.
   * r: { game, score, ores: {kind: n}, seconds, final, newBest } → what it earned. */
  function report(r) {
    var s = api.save(), P = prog(); ensureDay(P);
    var out = { parts: [], xp: 0, medals: [], quests: [], level: null, all: false, game: r.game };
    function add(label, n, cls) { if (n > 0) { out.parts.push([label, n, cls || '']); out.xp += n; } }
    var base = r.final ? ((r.seconds || 0) >= 15 ? 10 : 3) : 25, time = Math.min(60, Math.floor((r.seconds || 0) / 3));
    add(r.final ? 'Played a round' : 'Level clear', base);
    add('Play time', time);
    if (r.final && bonus && bonus === r.game) add('Mystery Box ×2', base + time, 'gold');
    if (r.final) bonus = null;
    if (r.newBest) add('New best score', 20);
    // Boss Tower (v5.0): a beaten boss is worth XP, a brand-new floor even more
    if (r.boss && r.boss.rush) { if (r.boss.win) add('BOSS RUSH CLEARED!', 400, 'gold'); if (r.boss.first) add('Ember Sword won!', 200, 'gold'); }   // v5.1
    else if (r.boss && r.boss.win) add('Beat the floor ' + r.boss.floor + ' boss', 20 + 5 * r.boss.floor, 'gold');
    if (r.boss && r.boss.first && !r.boss.rush) add(r.boss.champion ? 'TOWER CHAMPION!' : 'New tower floor', 40 + 10 * r.boss.floor + (r.boss.champion ? 200 : 0), 'gold');
    // Arcade Marathon: each game is worth up to 100 points (score measured against its Gold medal)
    if (mar && r.final && mar.list[mar.i] && mar.list[mar.i].id === r.game) {
      var gold = (MEDALS[r.game] || [0, 0, 1000])[2], mp = Math.min(100, Math.round((r.score || 0) / gold * 100));
      mar.pts.push(mp); mar.total += mp;
      out.mar = { hard: !!mar.hard, i: mar.i + 1, n: mar.list.length, pts: mp, total: mar.total, done: mar.i + 1 >= mar.list.length, next: mar.list[mar.i + 1] ? mar.list[mar.i + 1].name : null };
      if (out.mar.done) {
        add('Marathon finished', 40 + Math.round(mar.total / 4), 'gold');
        var prize = { coal: 1 + Math.floor(mar.total / 60) }; if (mar.total >= 120) prize.iron = 1; if (mar.total >= 200) prize.gold = 1; if (mar.total >= 320) prize.diamond = 1;
        if (mar.hard) { prize.diamond = (prize.diamond || 0) + (mar.total >= 500 ? 2 : 1); grant(prize); out.mar.prize = prize; out.mar.hard = true; out.mar.best = Math.max(P.marHardBest || 0, mar.total); out.mar.record = mar.total > (P.marHardBest || 0); P.marHardBest = out.mar.best; P.marHardRuns = (P.marHardRuns || 0) + 1; }
        else { grant(prize); out.mar.prize = prize; out.mar.best = Math.max(P.marBest || 0, mar.total); out.mar.record = mar.total > (P.marBest || 0); P.marBest = out.mar.best; P.marRuns = (P.marRuns || 0) + 1; }
      }
    }
    var T = P.today, found = 0;
    Object.keys(r.ores || {}).forEach(function (k) { found += r.ores[k] || 0; });
    T.plays[r.game] = (T.plays[r.game] || 0) + 1;
    T.best[r.game] = Math.max(T.best[r.game] || 0, r.score || 0);
    T.ores = (T.ores || 0) + found; P.oresAll = (P.oresAll || 0) + found;
    var tier = tierFor(r.game, r.score || 0), prev = P.medals[r.game] || 0;
    for (var t = prev + 1; t <= tier; t++) { add(TIER[t] + ' medal', TIER_XP[t], 'medal m' + t); out.medals.push(t); }
    if (tier > prev) P.medals[r.game] = tier;
    T.xp = (T.xp || 0) + out.xp;
    var W = ensureWeek(P);
    if (W && !W.done && r.game === W.game && (r.score || 0) >= W.n) {
      W.done = true; P.weeksWon = (P.weeksWon || 0) + 1; add('⭐ WEEKLY CHALLENGE!', WEEK_XP, 'gold'); grant(WEEK_ORE); out.week = W;
    }
    var SP = ensureSports(P);   // v5.90
    if (r.game === 'chessweek' && chessWeekPay(P.chessWeek)) { P.chessWeeksWon = (P.chessWeeksWon || 0) + 1; add("♟ RUMBLE'S CHESS CHALLENGE!", CW_XP, 'gold'); grant(CW_ORE); out.chessWeek = P.chessWeek; }   // v5.99
    if (sportsHit(SP, s)) { SP.done = true; P.sportsWon = (P.sportsWon || 0) + 1; add('🏅 SPORTS WEEK!', SPORTS_XP, 'gold'); grant(SPORTS_ORE); out.sports = SP; }
    P.quests.forEach(function (q) {
      if (q.done || questProgress(q, T) < q.n) return;
      q.done = true; add('Quest: ' + q.text, q.xp, 'quest'); grant(q.ore); out.quests.push(q);
    });
    if (!T.all && P.quests.every(function (q) { return q.done; })) {
      T.all = true; out.all = true;
      add('All 3 quests!', 100, 'quest'); grant({ diamond: 1 });
      var y = new Date(); y.setDate(y.getDate() - 1);
      P.streak = (P.lastAll === dayKey(y) ? (P.streak || 0) : 0) + 1; P.lastAll = P.day; P.allDays = (P.allDays || 0) + 1;
    }
    P.medals = P.medals || {};
    out.trophies = checkTrophies();
    out.trophies.forEach(function (t) { add('🏆 Trophy: ' + t.name, t.xp, 'gold'); });
    out.level = gain(P, out.xp);
    if (out.level) {
      grant(out.level.ores);
      out.level.unlocks.forEach(function (u) { if (u.pet && s.pets.indexOf(u.pet) < 0) s.pets.push(u.pet); });
    }
    out.lvl = P.lvl; out.cur = P.xp; out.need = need(P.lvl);
    api.persist(true);
    return out;
  }

  // ---------- drawing helpers ----------
  function oreRow(ores) { return ORES.filter(function (k) { return ores[k]; }).map(function (k) { return '<span>' + api.img(api.ICON.ore[k]) + '×' + ores[k] + '</span>'; }).join(''); }
  function pips(tier) { var h = '<span class="medals">'; for (var i = 1; i <= 3; i++) h += '<i class="pip' + (tier >= i ? ' m' + i : '') + '"></i>'; return h + '</span>'; }
  function bar(cur, max) { return '<div class="xpbar"><i style="width:' + Math.max(2, Math.min(100, Math.round(cur / max * 100))) + '%"></i></div>'; }
  function petImg(kind) { return api.img(PCTex.dataURL(PCTex.wolf(api.save().look.shirt, kind).right[1], 4), 'petpic'); }

  // the block appended to a game-over / level-clear card
  function resultHTML(out) {
    var h = '<div class="xpbox"><div class="xphead"><span class="lvbadge">LV ' + out.lvl + '</span><span class="xptot">+' + out.xp + ' XP</span></div>';
    h += bar(out.cur, out.need) + '<div class="xpnote">' + (out.lvl >= MAX_LEVEL ? 'Max level!' : out.cur + ' / ' + out.need + ' XP to Level ' + (out.lvl + 1)) + '</div>';
    out.parts.forEach(function (p) { h += '<div class="xpline ' + p[2] + '"><span>' + p[0] + '</span><span>+' + p[1] + '</span></div>'; });
    h += '</div>';
    if (out.mar) {
      var m = out.mar;
      h += '<div class="xpbox marbox"><div class="xphead"><span class="lvbadge">MARATHON ' + (m.hard ? 'HARD ' : '') + m.i + '/' + m.n + '</span><span class="xptot">' + m.pts + ' pts</span></div>' + bar(m.total, m.n * 100) +
        '<div class="xpnote">Total ' + m.total + ' / ' + m.n * 100 + '</div>' +
        (m.done ? '<div class="xpline gold"><span>' + (m.record ? '★ New ' + (m.hard ? 'Marathon Hard' : 'marathon') + ' record! ★' : (m.hard ? 'Marathon Hard' : 'Marathon') + ' complete! Best ' + m.best) + '</span></div><div class="ores">' + oreRow(m.prize) + '</div>'
          : '<div class="xpline"><span>Up next</span><span>' + m.next + '</span></div>') + '</div>';
    }
    return h;
  }

  // ---------- Arcade Marathon: five random quick games, 60 seconds each ----------
  function marathonStart(hard) {
    var cfg = marCfg(hard === true);
    if (hard === true && !hardUnlocked(prog())) { api.toast('Score ' + MAR_HARD.unlock + ' in an Arcade Marathon to unlock Marathon Hard!', 3000); return; }
    var pool = api.games().filter(function (g) { return g.mar && !g.twoP; }), list = [];
    while (list.length < cfg.n && pool.length) list.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    mar = { list: list, i: 0, pts: [], total: 0, hard: hard === true, secs: cfg.secs, lv: cfg.lv }; bonus = null;
    api.toast((hard === true ? 'Marathon HARD! ' : 'Marathon! ') + cfg.n + ' games, ' + cfg.secs + ' seconds each' + (cfg.lv ? ', starting at level ' + cfg.lv : ''), 2600);
    api.startGame(list[0].id);
  }
  // what the cabinet should do for this game: null (normal play) or { limit, label }
  function marathonFor(id) { return mar && mar.list[mar.i] && mar.list[mar.i].id === id ? { limit: mar.secs || MAR_SECS, label: (mar.hard ? 'H ' : '') + (mar.i + 1) + '/' + mar.list.length, lv: mar.lv || 0 } : null; }
  // after a marathon game's game-over card: id of the next game, or null when the marathon is finished
  function marathonNext() { if (!mar) return null; mar.i++; if (mar.i >= mar.list.length) { mar = null; return null; } return mar.list[mar.i].id; }

  // ---------- level-up party ----------
  function celebrate(out) {
    var L = out && out.level; if (!L) return;
    var el = document.getElementById('lvlup');
    var conf = '', cols = ['#f7c936', '#5ef0a8', '#7df9ff', '#ff6bd6', '#ff8a1f', '#ffffff'];
    for (var i = 0; i < 28; i++) conf += '<i style="left:' + (i * 3.6 + Math.random() * 3).toFixed(1) + '%;background:' + cols[i % cols.length] + ';animation-delay:' + (Math.random() * 0.9).toFixed(2) + 's;animation-duration:' + (1.8 + Math.random() * 1.6).toFixed(2) + 's"></i>';
    var h = '<div class="confetti">' + conf + '</div><div class="card lvcard"><div class="lvup-top">LEVEL UP!</div>';
    h += '<div class="lvup-num">' + L.to + '</div><div class="lvup-rank">' + rank(L.to) + '</div>';
    h += '<div class="lvup-chest"><div class="lvup-label">Reward chest</div><div class="ores">' + oreRow(L.ores) + '</div></div>';
    L.unlocks.forEach(function (u) { h += '<div class="lvup-unlock">' + (u.pet ? petImg(u.pet) : '') + '<span>' + u.text + (u.pet ? '<small>Pick it on the Hero screen.</small>' : '') + '</span></div>'; });
    h += '<button class="btn btn-gold btn-lg" id="lvlup-ok">Awesome!</button></div>';
    el.innerHTML = h; el.hidden = false;
    api.A.play('levelup'); api.A.buzz([30, 40, 30, 40, 80]);
    document.getElementById('lvlup-ok').addEventListener('click', function () { api.A.play('click'); el.hidden = true; el.innerHTML = ''; });
  }

  // ---------- hub ----------
  function hubHTML() {
    var P = prog(); ensureDay(P);
    var done = P.quests.filter(function (q) { return q.done; }).length, st = streak(P);
    return '<span class="lvbadge big">LV ' + P.lvl + '</span><span class="hl-mid"><b>' + rank(P.lvl) + '</b>' + bar(P.xp, need(P.lvl)) +
      '<small>' + (P.lvl >= MAX_LEVEL ? 'Max level!' : P.xp + ' / ' + need(P.lvl) + ' XP') + '</small></span>' +
      '<span class="hl-q' + (done === 3 ? ' all' : '') + '"><b>' + done + '/3</b><small>QUESTS</small>' + (st > 1 ? '<em>' + st + ' days!</em>' : '') + '</span>';
  }
  function decorate(card, id, isNew) {       // medals + QUEST / NEW ribbon on a hub cabinet card
    var P = prog(); ensureDay(P);
    if (MEDALS[id]) { var m = document.createElement('div'); m.className = 'cab-medals'; m.innerHTML = pips(P.medals[id] || 0); card.appendChild(m); }
    var W = ensureWeek(P);
    if (W && W.game === id && !W.done) { var w = document.createElement('div'); w.className = 'cab-ribbon weekly'; w.textContent = '⭐ WEEKLY'; card.appendChild(w); }
    else if (sportsRibbon(P, id)) { var sr = document.createElement('div'); sr.className = 'cab-ribbon weekly'; sr.textContent = '🏅 SPORTS'; card.appendChild(sr); }   // v5.92
    else if (id === 'chessweek' && (function () { var CW = ensureChessWeek(P, cwPuzzles()); return CW && chessWeekNext(CW) >= 0; })()) { var cw = document.createElement('div'); cw.className = 'cab-ribbon weekly'; cw.textContent = '♟ 5 A WEEK'; card.appendChild(cw); }   // v6.0
    else if (id === 'chessday' && window.PCDaily && !PCDaily.doneToday(api.save())) { var dd = document.createElement('div'); dd.className = 'cab-ribbon weekly'; dd.textContent = '♟ TODAY'; card.appendChild(dd); }   // v5.32
    else if (P.quests.some(function (q) { return q.game === id && !q.done; })) { var r = document.createElement('div'); r.className = 'cab-ribbon'; r.textContent = 'QUEST'; card.appendChild(r); }
    else if (isNew && !allPlays()[id]) { var n = document.createElement('div'); n.className = 'cab-ribbon new'; n.textContent = 'NEW'; card.appendChild(n); }
  }
  function mystery() {                // the Mystery Box card: a random cabinet at double XP
    var list = api.games().filter(function (g) { return g.id !== 'paccraft' && g.id !== 'chessweek' && !g.twoP; });
    var pick = list[Math.floor(Math.random() * list.length)];
    bonus = pick.id;
    api.toast('Mystery Box: ' + pick.name + ' — double XP!', 2600);
    api.startGame(pick.id);
  }
  // first visit after the update: hand out medals already earned, then say hello
  function welcome() {
    var P = prog();
    if (P.intro === 5) {   // v5.1: met the Boss Tower already, so tell them about the new weapons and the Boss Rush
      P.intro = 6; api.persist(true);
      var tw = api.save().tower || {}, top = tw.top || 0;
      api.modal('NEW WEAPONS!', 'The bosses in the Boss Tower now give out weapons! Beat floor 2 for a quick Sword, floor 4 for a Bow that shoots from far away, and floor 7 for a Hammer that smashes everything around you. Pick your weapon under the floor list.' +
        ' Beat floor 10 to open the Boss Rush: all ten bosses in a row, with an Ember Sword for the first hero who clears it.' +
        (top >= 2 ? ' You already beat floor ' + top + ', so ' + (top >= 7 ? 'three new weapons are' : top >= 4 ? 'two new weapons are' : 'a new weapon is') + ' waiting for you!' : ''),
        [{ label: 'Later', cls: 'btn-sm' }, { label: 'Fight!', cls: 'btn-gold btn-sm', fn: function () { if (window.PCBoss) window.PCBoss.open(); } }]);
      return;
    }
    if (P.intro && P.intro < 5) {   // already met Level Up: just announce what's new
      var had48 = P.intro === 4;
      P.intro = 6; api.persist(true);
      api.modal('BOSS TOWER!', 'New at the top of the arcade: the Boss Tower. Ten floors, ten bosses! Every boss shows its attack first (a red circle, a glowing stripe or an arrow), so move out of the way, then swing your pickaxe. Your Crafting Table gear makes you stronger, your pet jumps in to help, and every new floor opens a boss chest. Some bosses even hand out new weapons, and floor 10 wins the Boss Horns helmet!' +
        (had48 ? '' : ' Also new: 32 more arcade cabinets on the tabs, and the Arcade Marathon.'),
        [{ label: 'Later', cls: 'btn-sm' }, { label: 'Fight!', cls: 'btn-gold btn-sm', fn: function () { if (window.PCBoss) window.PCBoss.open(); } }]);
      return;
    }
    if (P.intro) return;
    var bests = allBests(), n = 0;
    Object.keys(MEDALS).forEach(function (id) { var t = tierFor(id, bests[id] || 0); if (t > (P.medals[id] || 0)) { n += t - (P.medals[id] || 0); P.medals[id] = t; } });
    P.intro = 6; api.persist(true);
    api.modal('LEVEL UP!', 'New in the arcade: every game now earns XP for your Arcade Level. Level up to open reward chests and unlock new pets, win Bronze, Silver and Gold medals on every cabinet, and finish 3 new quests every day.' +
      (n ? ' Your old high scores already earned you ' + n + ' medal' + (n === 1 ? '' : 's') + '!' : ''),
      [{ label: 'Show me!', cls: 'btn-gold btn-sm', fn: function () { api.show('quests'); } }, { label: 'Play', cls: 'btn-green btn-sm' }]);
    return n;
  }

  // ---------- Quest Book screen ----------
  function render() {
    var P = prog(); ensureDay(P);
    var T = P.today, st = streak(P), names = {}; api.games().forEach(function (g) { names[g.id] = g.name; });
    var h = '<div class="panel qb-level"><span class="lvbadge huge">' + P.lvl + '</span><div class="qb-lv-mid"><div class="qb-rank">' + rank(P.lvl) + '</div>' + bar(P.xp, need(P.lvl)) +
      '<div class="hint">' + (P.lvl >= MAX_LEVEL ? 'Max level!' : P.xp + ' / ' + need(P.lvl) + ' XP to Level ' + (P.lvl + 1)) + ' · ' + (P.total || 0) + ' XP all-time</div></div></div>';
    var W = ensureWeek(P);
    if (W) {
      var wb = allBests()[W.game] || 0, left = 7 - ((new Date().getDay() + 6) % 7);
      h += '<div class="panel weekly' + (W.done ? ' done' : '') + '"><h3>⭐ ' + (W.pb ? 'Personal Best Challenge' : 'Weekly Challenge') + ' <small>' + (W.done ? 'DONE!' : left + ' day' + (left === 1 ? '' : 's') + ' left') + '</small></h3>' +
        '<div class="quest' + (W.done ? ' done' : '') + '"><span class="q-check">' + (W.done ? '✔' : '⭐') + '</span><span class="q-mid"><b>Score ' + W.n + ' in ' + W.name + '</b>' +
        (W.done ? '' : bar(Math.min(wb, W.n), W.n) + '<small>Your best: ' + wb + '</small>') +
        '<small class="q-rew">+' + WEEK_XP + ' XP ' + oreRow(WEEK_ORE) + '</small></span>' +
        (!W.done ? '<button class="btn btn-sm btn-gold q-go" data-go="' + W.game + '">GO</button>' : '') + '</div>' +
        '<div class="hint">' + (W.done ? 'Champion of the week! A new challenge starts Monday.' : 'One big challenge a week. It changes every Monday.') + '</div></div>';
    }
    var SP = ensureSports(P);   // v5.90 Sports Week panel
    if (SP) {
      var sd = sportsDef(SP.id), sleft = 7 - ((new Date().getDay() + 6) % 7);
      h += '<div class="panel weekly sports' + (SP.done ? ' done' : '') + '"><h3>🏅 Sports Week <small>' + (SP.done ? 'DONE!' : sleft + ' day' + (sleft === 1 ? '' : 's') + ' left') + '</small></h3>' +
        '<div class="quest' + (SP.done ? ' done' : '') + '"><span class="q-check">' + (SP.done ? '✔' : '🏅') + '</span><span class="q-mid"><b>' + sd.text + '</b>' +
        '<small class="q-rew">+' + SPORTS_XP + ' XP ' + oreRow(SPORTS_ORE) + '</small></span>' +
        (!SP.done ? '<button class="btn btn-sm btn-gold q-go" data-go="' + sd.game + '">GO</button>' : '') + '</div>' +
        '<div class="hint">' + (SP.done ? 'Sports star of the week! A new one starts Monday.' : 'One sports goal a week - only this week\'s games count.') + ' Weeks won: ' + (P.sportsWon || 0) + ((P.sportsWon || 0) < 3 ? ' - win 3 for the Sports Fan trophy.' : '.') + '</div></div>';
    }
    var CW = ensureChessWeek(P, cwPuzzles());   // v5.99 Rumble's Chess Challenge panel
    if (CW && CW.list.length) {
      var cwN = CW.done.filter(Boolean).length, cwAll = cwN === CW.done.length, cwP = cwPuzzles();
      h += '<div class="panel weekly sports' + (cwAll ? ' done' : '') + '"><h3>♟ Rumble\'s Chess Challenge <small>' + (cwAll ? 'DONE!' : cwN + ' / ' + CW.done.length) + '</small></h3>' +
        '<div class="quest' + (cwAll ? ' done' : '') + '"><span class="q-check">' + (cwAll ? '✔' : '♟') + '</span><span class="q-mid"><b>' + 'Mate in ' + CW.list.map(function (j, i) { return CW.done[i] ? '✔' : cwP[j][1]; }).join(' · ') + '</b>' +
        '<small class="q-rew">+' + CW_XP + ' XP ' + oreRow(CW_ORE) + '</small></span>' +
        (!cwAll ? '<button class="btn btn-sm btn-gold q-go" data-go="chessweek">PLAY</button>' : '') + '</div>' +
        '<div class="hint">' + (cwAll ? 'You beat Rumble\'s challenge! New puzzles on Monday.' : 'Five mate puzzles - mate in 1, 1, 2, 2 and 3. Solve all five this week.') + '</div></div>';
    }
    h += '<div class="panel"><h3>Today\'s Quests</h3>';
    P.quests.forEach(function (q, i) {
      var p = questProgress(q, T);
      h += '<div class="quest' + (q.done ? ' done' : '') + '"><span class="q-check">' + (q.done ? '✔' : '') + '</span><span class="q-mid"><b>' + q.text + '</b>' +
        (q.n > 1 && !q.done ? bar(p, q.n) + '<small>' + p + ' / ' + q.n + '</small>' : '') +
        '<small class="q-rew">+' + q.xp + ' XP ' + oreRow(q.ore) + '</small></span>' +
        (!q.done && q.game ? '<button class="btn btn-sm btn-green q-go" data-go="' + q.game + '">GO</button>' : '') + '</div>';
    });
    h += '<div class="hint">' + (T.all ? 'All done! Come back tomorrow for 3 new quests.' : 'Finish all 3 for a bonus diamond and +100 XP.') +
      (st > 0 ? ' Quest streak: ' + st + ' day' + (st === 1 ? '' : 's') + '.' : '') + '</div></div>';
    var nextU = UNLOCKS.concat(RANKS.slice(1).map(function (r) { return { lvl: r[0], text: 'New rank: ' + r[1] }; })).filter(function (u) { return u.lvl > P.lvl; }).sort(function (a, b) { return a.lvl - b.lvl; }).slice(0, 4);
    if (nextU.length) {
      h += '<div class="panel"><h3>Coming Up</h3>';
      nextU.forEach(function (u) { h += '<div class="unlock-row"><span class="lvbadge">LV ' + u.lvl + '</span>' + (u.pet ? petImg(u.pet) : '') + '<span>' + u.text + '</span></div>'; });
      h += '<div class="hint">Every level also opens a chest of ores.</div></div>';
    }
    // v5.6 trophy shelf (earlier progress counts the first time it's looked at)
    var late = checkTrophies(); if (late.length) { var lx = 0; late.forEach(function (t) { lx += t.xp; }); var lv = gain(P, lx); if (lv) { grant(lv.ores); lv.unlocks.forEach(function (u) { var sv = api.save(); if (u.pet && sv.pets.indexOf(u.pet) < 0) sv.pets.push(u.pet); }); } api.persist(true); api.toast('🏆 ' + (late.length === 1 ? 'Trophy' : late.length + ' trophies') + ' unlocked! +' + lx + ' XP', 3200); }
    var tro = P.trophies || {}, tn = TROPHIES.filter(function (t) { return tro[t.id]; }).length;
    h += '<div class="panel"><h3>Trophies <small>' + tn + ' / ' + TROPHIES.length + '</small></h3><div class="trophy-wall">';
    TROPHIES.forEach(function (t) { var on = !!tro[t.id]; h += '<div class="trophy' + (on ? ' won' : '') + '"><span class="tro-cup">🏆</span><b>' + t.name + '</b><small>' + t.desc + (on ? '' : ' · +' + t.xp + ' XP') + '</small></div>'; });
    h += '</div></div>';
    // Boss Tower trophies (v5.0)
    var tw = api.save().tower, top = (tw && tw.top) || 0, nb = window.PCBoss ? window.PCBoss.BOSSES : [];
    if (nb.length) {
      h += '<div class="panel"><h3>Boss Tower <small>' + top + ' / ' + nb.length + '</small></h3><div class="boss-wall">';
      nb.forEach(function (b, i) { h += '<span class="boss-tro' + (i < top ? ' won' : '') + '" title="' + b.name + '">' + (i + 1) + '</span>'; });
      h += '</div><div class="hint">' + (top >= nb.length ? (tw.rushWins ? 'Tower Champion and Boss Rush winner (' + tw.rushWins + 'x)!' : 'Tower Champion! Next: the Boss Rush, all ten bosses in a row.') : 'Next up: floor ' + (top + 1) + ', ' + nb[top].name.toLowerCase().replace(/(^|\s)\S/g, function (m) { return m.toUpperCase(); }) + '.') +
        (window.PCBoss.WEAPONS ? ' Weapons won: ' + window.PCBoss.WEAPONS.filter(function (w) { return tw && window.PCBoss.hasWeapon(tw, w); }).length + ' / ' + window.PCBoss.WEAPONS.length + '.' : '') + '</div>' +
        '<button class="btn btn-sm btn-gold q-boss">Go to the Boss Tower</button></div>';
    }
    var got = 0; Object.keys(MEDALS).forEach(function (id) { got += P.medals[id] || 0; });
    h += '<div class="panel"><h3>Medals <small>' + got + ' / ' + Object.keys(MEDALS).length * 3 + '</small></h3><div class="medal-wall">';
    var bests = allBests();
    api.games().forEach(function (g) {
      var m = MEDALS[g.id]; if (!m) return;
      var t = P.medals[g.id] || 0;
      h += '<button class="medal-row" data-go="' + g.id + '"><span class="mr-name">' + g.name + '</span>' + pips(t) +
        '<span class="mr-next">' + (t >= 3 ? 'All gold!' : TIER[t + 1] + ' at ' + m[t]) + '</span><span class="mr-best">BEST ' + (bests[g.id] || 0) + '</span></button>';
    });
    h += '</div></div>';
    var box = document.getElementById('quest-body'); box.innerHTML = h;
    var qb = box.querySelector('.q-boss'); if (qb) qb.addEventListener('click', function () { api.A.unlock(); api.A.play('click'); window.PCBoss.open(); });
    box.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { api.A.unlock(); api.A.play('click'); api.startGame(b.getAttribute('data-go')); }); });
  }

  function init(a) { api = a; prog(); }
  // v5.40 highest level or wave reached per game (stats.maxLv); returns true when it is a new high
  // v5.73 score history per game (last 12 runs, oldest first) and a simple trend for the grown-ups' stats page
  function pushHist(stats, id, score) {
    if (!stats || !id || typeof score !== 'number' || !isFinite(score)) return;
    var h = stats.hist = stats.hist || {}, a = h[id] = h[id] || []; a.push(Math.round(score)); if (a.length > 12) a.splice(0, a.length - 12);
  }
  function trendOf(a) {   // { n, last, best, avg, dir: 'up' | 'down' | 'flat' | '' } - dir needs 5+ runs: last 3 vs the runs before
    a = a || []; if (!a.length) return { n: 0, last: 0, best: 0, avg: 0, dir: '' };
    var sum = 0, best = 0; a.forEach(function (x) { sum += x; best = Math.max(best, x); });
    var out = { n: a.length, last: a[a.length - 1], best: best, avg: Math.round(sum / a.length), dir: '' };
    if (a.length >= 5) {
      var recent = a.slice(-3), before = a.slice(0, -3), ra = recent.reduce(function (p, x) { return p + x; }, 0) / 3, ba = before.reduce(function (p, x) { return p + x; }, 0) / before.length;
      out.dir = ra > ba * 1.15 + 1 ? 'up' : ra < ba * 0.85 - 1 ? 'down' : 'flat';
    }
    return out;
  }
  function bumpMax(stats, id, lv) {
    lv = Math.floor(+lv || 0); if (!stats || !id || lv < 1 || lv > 999) return false;
    var m = stats.maxLv = stats.maxLv || {}; if (lv <= (m[id] || 0)) return false; m[id] = lv; return true;
  }
  // v5.44 "Up next": one suggestion for right now, from the save. games = [{ id, name }] (one-player games only).
  var TIER_WORD = ['', 'BRONZE', 'SILVER', 'GOLD'];
  // v5.57 backup reminder: due when there is real progress and the last backup copy is 7+ days old (or never), unless snoozed
  function dayNum(k) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null; }
  function addDays(k, n) { var d = dayNum(k); if (d == null) return k; var t = new Date((d + n) * 864e5); return t.getUTCFullYear() + '-' + ('0' + (t.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + t.getUTCDate()).slice(-2); }
  function realProgress(s, P) { s = s || {}; P = P || {}; return (P.lvl || 1) >= 3 || !!(s.chessR && s.chessR.games) || !!(s.chessPuz && s.chessPuz.solved) || !!(s.tower && s.tower.top > 0) || !!(s.chessDay && s.chessDay.solved); }
  function backupDue(st, today, progress) {
    st = st || {}; if (!progress) return false;
    if (st.backupSnooze && dayNum(today) < dayNum(st.backupSnooze)) return false;
    if (!st.lastBackup) return true;
    return dayNum(today) - dayNum(st.lastBackup) >= 7;
  }
  // v5.63 What's new: 'show' for a player with progress who hasn't seen this list, 'silent' for a fresh save (just mark it seen), null when seen
  function whatsNewDue(st, key, progress) { st = st || {}; if (st.seenVersion === key) return null; return progress ? 'show' : 'silent'; }
  function pickNext(s, P, today, games) {
    s = s || {}; P = P || {}; var med = P.medals || {}, hi = Object.assign({}, s.hi || {}), has = {};
    hi.paccraft = s.best || 0;
    games.forEach(function (g) { has[g.id] = g; });
    if (has.chessday && !(s.chessDay && s.chessDay.last === today)) {
      var st = s.chessDay && s.chessDay.streak ? s.chessDay.streak : 0;
      return { game: 'chessday', title: 'Daily Puzzle', sub: st ? 'Keep your ' + st + '-day streak going!' : 'A new chess puzzle is waiting' };
    }
    var CWn = P.chessWeek && P.chessWeek.key === weekKey(new Date(today + 'T12:00:00')) ? chessWeekNext(P.chessWeek) : -1;   // v6.0 this week's chess ladder
    if (CWn >= 0) return { game: 'chessweek', title: "Rumble's Chess Challenge", sub: 'Puzzle ' + (CWn + 1) + ' of ' + P.chessWeek.done.length + ' is waiting' };
    if (has.bosstower && s.tower && s.tower.rushWins > 0 && !s.tower.nmWins) return { game: 'bosstower', title: 'Nightmare Rush', sub: 'You beat the Boss Rush - try the NIGHTMARE!' };
    if (has.bosstower && s.tower && s.tower.nmWins > 0 && !((s.tower.endBest || 0) >= 15)) return { game: 'bosstower', title: 'Boss Tower ENDLESS', sub: 'Beat 15 bosses in a row' + (s.tower.endBest ? ' - your best is ' + s.tower.endBest : ' - tap ENDLESS on the Boss Rush row') };   // v6.3
    var SPd = P.sports && !P.sports.done && sportsDef(P.sports.id);   // v5.92 this week's sports goal (not checked against games: Air Hockey is 2P and filtered out)
    if (SPd) return { game: SPd.game, title: 'Sports Week', sub: SPd.text + ' - win 2 diamonds' };
    // v5.56: point him at the newer modes once
    if (hardUnlocked(P) && !(P.marHardRuns > 0)) return { game: 'marhard', title: 'Marathon Hard', sub: 'Unlocked! 8 games, 45 seconds each, from level 8' };
    var pl0 = (s.stats && s.stats.plays) || {}, rb = (s.chessRush && s.chessRush.best) || 0;
    if (has.chessrush && (!(pl0.chessrush > 0) || rb < 10)) return { game: 'chessrush', title: 'Puzzle Rush', sub: rb ? 'Your best is ' + rb + ' - can you solve 10 in 3 minutes?' : 'How many mates can you find in 3 minutes?' };
    if (has.stack && pl0.stack > 0 && !(s.stats && s.stats.sprint40)) return { game: 'stack', title: 'Sprint 40', sub: 'Clear 40 lines - beat the clock!' };   // v5.60
    var crN = typeof window !== 'undefined' && window.PCCrate ? window.PCCrate.LEVELS.length : 18, crS = (s.cratePush && s.cratePush.solved) || 0;
    if (has.crate && pl0.crate > 0 && crS < crN) return { game: 'crate', title: 'Crate Push', sub: 'Level ' + (crS + 1) + ' is waiting' };   // v5.62
    var knN = typeof window !== 'undefined' && window.PCKnight ? window.PCKnight.LEVELS.length : 10, knSt = (s.stats && s.stats.knight && s.stats.knight.stars) || {}, knNext = 0;   // v5.98 Knight's Tour: the next board
    while (knNext < knN && knSt[knNext]) knNext++;
    if (has.knight && pl0.knight > 0 && knNext < knN) return { game: 'knight', title: "Knight's Tour", sub: 'Board ' + (knNext + 1) + ' is waiting' + (knNext === 8 ? ' - the full 8x8!' : '') };
    var dB = (s.stats && s.stats.defBest) || {}, dTop = Math.max.apply(null, [0].concat(Object.keys(dB).map(function (k) { return dB[k] || 0; })));
    if (has.defense && pl0.defense > 0 && dTop < 15) return { game: 'defense', title: 'Creeper Defense', sub: 'Reach wave 15' + (dTop ? ' - your best is wave ' + dTop : '') };   // v5.75
    var bw = s.stats && s.stats.bowl;   // v5.80 Block Bowling: chase the Turkey (3 strikes in a row)
    if (has.bowling && pl0.bowling > 0 && bw && bw.games > 0 && !(bw.run >= 3)) return { game: 'bowling', title: 'Block Bowling', sub: 'Roll 3 strikes in a row for a Turkey! Best game ' + bw.best };
    var gF = s.stats && s.stats.golf, gB = s.stats && s.stats.golfB, bPar = typeof window !== 'undefined' && window.PCGolf ? window.PCGolf.BACK_PAR : 26;   // v5.80 Block Golf: beat par on a nine
    var gPro = (gF && gF.best > 0 && gF.best < 27) || (gB && gB.best > 0 && gB.best < bPar);
    var hk = s.stats && s.stats.hockey;   // v5.87 Air Hockey: until the first win against HARD Rumble
    if (pl0.hockey > 0 && hk && hk.games > 0 && !(hk.hardWins > 0)) return { game: 'hockey', title: 'Air Hockey', sub: 'Beat HARD Rumble - ' + (hk.wins ? 'you have ' + hk.wins + (hk.wins === 1 ? ' win' : ' wins') + ' on Easy' : 'first to 7 wins') };
    var dts = s.stats && s.stats.darts;   // v5.94 Block Darts (2P game, so not in the games list): until the first win against HARD Rumble
    if (dts && dts.games > 0 && !(dts.hardWins > 0)) return { game: 'darts', title: 'Block Darts', sub: 'Beat HARD Rumble - ' + (dts.wins ? 'you have ' + dts.wins + (dts.wins === 1 ? ' win' : ' wins') + ' on Easy' : 'hold to aim and flick to throw') };
    var dcr = dts && dts.cricket;   // v6.5 Darts CRICKET: until the first win against HARD Rumble
    if (dcr && dcr.games > 0 && !(dcr.hardWins > 0)) return { game: 'darts', title: 'Darts CRICKET', sub: 'Beat HARD Rumble at Cricket - ' + (dcr.wins ? 'you have ' + dcr.wins + (dcr.wins === 1 ? ' win' : ' wins') + ' on Easy' : 'close 15 to 20 and the bull first') };
    var pS = s.stats && s.stats.pool;   // v5.82 Block Pool: chase Pool Shark (3 wins in a row)
    if (has.pool && pl0.pool > 0 && pS && pS.games > 0 && !(pS.best >= 3)) return { game: 'pool', title: 'Block Pool', sub: 'Win 3 in a row for Pool Shark - ' + (pS.streak ? 'you have won ' + pS.streak + ' in a row!' : 'your best streak is ' + pS.best) };
    if (has.golf && pl0.golf > 0 && !gPro) return { game: 'golf', title: 'Block Golf', sub: gF && gF.best ? 'Beat par on a nine - your best front nine is ' + gF.best + ' (par 27)' : gB && gB.best ? 'Beat par on a nine - your best back nine is ' + gB.best + ' (par ' + bPar + ')' : 'Finish all nine holes - then try to beat par' };
    var best = null;
    games.forEach(function (g) {
      var m = MEDALS[g.id], b = hi[g.id] || 0, t = med[g.id] || 0;
      if (!m || !b || t >= 3) return;
      var need = m[t] - b; if (need <= 0) need = 1;
      var r = need / m[t];
      if (!best || r < best.r) best = { r: r, g: g, need: need, tier: t + 1 };
    });
    if (best && best.r <= 0.5) return { game: best.g.id, title: 'Go for ' + TIER_WORD[best.tier] + ' in ' + best.g.name, sub: 'Only ' + best.need + ' more points!' };
    if (has.chessopen) {
      var stars = (s.chessOpen && s.chessOpen.stars) || {}, n = typeof window !== 'undefined' && window.PCOpenings ? window.PCOpenings.OPEN.length : 17;
      for (var i = 0; i < n; i++) if ((stars[i] || 0) < 3) return { game: 'chessopen', title: 'Opening School', sub: (stars[i] ? 'Get 3 stars on ' : 'Learn ') + (typeof window !== 'undefined' && window.PCOpenings ? window.PCOpenings.OPEN[i][0] : 'the next opening') };
    }
    if (has.chessend) {   // v5.66 Endgame School, after the openings
      var es = (s.chessEnd && s.chessEnd.stars) || {}, ED = typeof window !== 'undefined' && window.PCEndgame ? window.PCEndgame.DRILLS : null, en = ED ? ED.length : 8;
      for (var j = 0; j < en; j++) if ((es[j] || 0) < 3) return { game: 'chessend', title: 'Endgame School', sub: (es[j] ? 'Get 3 stars on ' : 'Learn the ') + (ED ? ED[j][0] : 'next') + ' mate' };
    }
    if (best) return { game: best.g.id, title: 'Go for ' + TIER_WORD[best.tier] + ' in ' + best.g.name, sub: best.need + ' more points to go' };
    var pl = (s.stats && s.stats.plays) || {}, fresh = games.filter(function (g) { return !(pl[g.id] > 0) && ['paccraft', 'chessday', 'chessweek', 'bosstower', 'chessopen', 'chessrush', 'crate', 'chessend'].indexOf(g.id) < 0; });
    if (fresh.length) { var f = fresh[0]; return { game: f.id, title: 'Try ' + f.name, sub: 'You have not played this one yet' }; }
    return null;
  }
  function upNext() { return pickNext(api.save(), prog(), dayKey(new Date()), api.games().filter(function (g) { return !g.twoP; }).concat([{ id: 'bosstower', name: 'Boss Tower' }])); }
  return {
    upNext: upNext, whatsNewDue: function (key) { var s = api.save(); return whatsNewDue(s.stats, key, realProgress(s, prog()) || Object.keys((s.stats && s.stats.plays) || {}).length > 0); }, backupDue: function () { var s = api.save(); return backupDue(s.stats, dayKey(new Date()), realProgress(s, prog())); }, addDays: addDays,
    bumpMax: bumpMax, pushHist: pushHist, trendOf: trendOf,
    init: init, report: report, resultHTML: resultHTML, celebrate: celebrate, hubHTML: hubHTML, decorate: decorate, mystery: mystery, welcome: welcome, render: render,
    level: function () { return prog().lvl; }, clearBonus: function () { bonus = null; mar = null; }, bonus: function () { return bonus; },
    marathonStart: marathonStart, marathonFor: marathonFor, marathonNext: marathonNext, marathon: function () { return mar; }, marBest: function () { return prog().marBest || 0; }, marHard: function () { var P = prog(); return { best: P.marHardBest || 0, runs: P.marHardRuns || 0, open: hardUnlocked(P), need: MAR_HARD.unlock, max: MAR_HARD.n * 100 }; },
    MEDALS: MEDALS, PET_NAMES: PET_NAMES, UNLOCKS: UNLOCKS, TROPHIES: TROPHIES,
    chessWeek: function () { return ensureChessWeek(prog(), cwPuzzles()); }, chessWeekNext: chessWeekNext, chessWeekSolve: function (i) { var ok = chessWeekSolve(ensureChessWeek(prog(), cwPuzzles()), i); if (ok) api.persist(true); return ok; },   // v5.99
    _: { CW_PATTERN: CW_PATTERN, chessWeekPick: chessWeekPick, newChessWeek: newChessWeek, chessWeekNext: chessWeekNext, chessWeekSolve: chessWeekSolve, chessWeekPay: chessWeekPay, SPORTS: SPORTS, rollSports: rollSports, sportsHit: sportsHit, pushHist: pushHist, trendOf: trendOf, whatsNewDue: whatsNewDue, backupDue: backupDue, realProgress: realProgress, addDays: addDays, marCfg: marCfg, hardUnlocked: hardUnlocked, MAR_HARD: MAR_HARD, pickNext: pickNext, bumpMax: bumpMax, need: need, rank: rank, chest: chest, tierFor: tierFor, roll: roll, gain: gain, blank: blank, questProgress: questProgress, dayKey: dayKey, weekKey: weekKey, rollWeek: rollWeek, weekTarget: weekTarget, beatTarget: beatTarget }
  };
})();
if (typeof module !== 'undefined') module.exports = PCQuest;
