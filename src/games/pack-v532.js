// v5.32 Daily Puzzle (Brain): one chess mate puzzle a day, the same for the whole day, with a streak and an ore prize.
(function () {
  'use strict';
  function key(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function yesterday(d) { d = new Date((d || new Date()).getTime()); d.setDate(d.getDate() - 1); return key(d); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  // today's puzzle: a mate in 2 or 3 from the Mate Puzzles set, picked by the date so it stays the same all day
  function pick(E, k) {
    var pool = []; E.puzzles.forEach(function (p, i) { if (p[1] >= 2) pool.push(i); });
    return pool[hash('daily:' + k) % pool.length];
  }
  function rec(save) { return save.chessDay = save.chessDay || { last: '', streak: 0, best: 0, solved: 0 }; }
  function doneToday(save, k) { return rec(save).last === (k || key()); }
  // record a solve; returns the streak now
  function solve(save, k, d) {
    var r = rec(save); k = k || key(d);
    if (r.last === k) return r.streak;
    r.streak = r.last === yesterday(d || new Date(k + 'T12:00:00')) ? r.streak + 1 : 1;
    r.last = k; r.solved++; r.best = Math.max(r.best, r.streak);
    return r.streak;
  }
  var api = { key: key, yesterday: yesterday, pick: pick, rec: rec, doneToday: doneToday, solve: solve };
  if (typeof window !== 'undefined') window.PCDaily = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  PCMini.reg({
    id: 'chessday', name: 'Daily Puzzle', cat: 'brain', medals: [600, 1200, 1800], music: 'meadow', lives: 3, noLevel: true,
    w: 320, h: 420,
    blurb: 'A new chess puzzle every day! Find the checkmate to keep your streak going and win ore. Come back tomorrow for the next one.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      var E = window.PCChess; if (E && E.sprite) { g.imageSmoothingEnabled = false; g.drawImage(E.sprite('k'), 12, 4, 11, 11); g.drawImage(E.sprite('R'), 32, 24, 11, 11); }
      g.fillStyle = '#ffb02a'; g.fillRect(44, 2, 18, 14); PCTex.drawText(g, String(new Date().getDate()), 46, 5, 1, '#3a2a04');
    },
    make: function (c) {
      var W = c.W, H = c.H, CS = 38, OX = 8, OY = 64, E = window.PCChess, P = E.puzzles;
      var SV = window.PacCraft && window.PacCraft.save ? window.PacCraft.save() : {};
      var k = key(), R = rec(SV), practice = R.last === k, idx = pick(E, k), N = P[idx][1];
      var st = E.fromFen(P[idx][0]), moves = E.legal(st), sel = -1, last = null, made = 0, stars = 3, hintOn = false, wait = 0, flash = 0, goodCache = null, replyDue = false, done = false;
      c.say(practice ? 'PRACTICE' : 'DAILY PUZZLE', 'MATE IN ' + N, 1.6);
      function left() { return N - made; }
      function good() { if (!goodCache) goodCache = E.mateNMoves(st, left()); return goodCache; }
      function solved() {
        done = true; c.fx('extralife'); c.buzz([30, 40, 30]);
        var lines = [['Stars', stars + ' / 3']];
        if (practice) { c.add(50 * stars, W / 2, H / 2); lines.push(['Practice', 'prize already won today']); }
        else {
          var s = solve(SV, k), ore = s >= 7 ? 'diamond' : s >= 3 ? 'gold' : 'iron', n = stars === 3 ? 2 : 1;
          c.add(200 * N * stars + 100 * Math.min(s, 10), W / 2, H / 2, '#ffe680');
          for (var i = 0; i < n; i++) c.ore(ore, W / 2 + i * 20, H / 2 - 40);
          lines.push(['Streak', s + (s === 1 ? ' day' : ' days') + (s >= R.best && s > 1 ? ' (best!)' : '')], ['Prize', n + ' ' + ore]);
          if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        }
        c.say('CHECKMATE!', null, 1.4);
        setTimeout(function () { if (!c.done) c.end(true, practice ? 'SOLVED AGAIN!' : 'DAILY PUZZLE SOLVED!', lines); }, 1500);
      }
      function tryMove(m) {
        var ok = good().some(function (g) { return g.from === m.from && g.to === m.to && (g.promo || '') === (m.promo || ''); });
        if (!ok) {
          stars = Math.max(1, stars - 1); flash = 0.5; sel = -1; c.fx('nope');
          if (c.hit(OX + 4 * CS, OY + 4 * CS)) return;
          c.say('NOT THAT ONE', 'TRY AGAIN', 1); return;
        }
        st = E.make(st, m); last = m; sel = -1; moves = E.legal(st); goodCache = null; c.fx(m.cap ? 'bonk' : 'click');
        if (!moves.length && E.inCheck(st)) { solved(); return; }
        made++; replyDue = true; wait = 0.7;
      }
      function rumbleReply() {
        var reps = E.legal(st), best = null, bv = 1e9;
        reps.forEach(function (r) { var n = E.mateNMoves(E.make(st, r), left()).length; if (n < bv) { bv = n; best = r; } });
        st = E.make(st, best); last = best; moves = E.legal(st); goodCache = null; replyDue = false; c.fx(best.cap ? 'shieldhit' : 'click');
        c.say(left() === 1 ? 'NOW MATE HIM!' : 'MATE IN ' + left() + ' NOW', null, 1);
      }
      return {
        tap: function (x, y) {
          if (wait > 0 || done || replyDue) return;
          if (y > OY + 8 * CS + 4 && x > W - 96) { if (!hintOn) { hintOn = true; stars = Math.max(1, stars - 1); c.fx('click'); } return; }
          var cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); if (cx < 0 || cx > 7 || cy < 0 || cy > 7) { sel = -1; return; }
          var s = cy * 8 + cx;
          if (sel >= 0) { var p = moves.filter(function (m) { return m.from === sel && m.to === s; }); if (p.length) { tryMove(p.filter(function (m) { return !m.promo || m.promo === 'Q'; })[0] || p[0]); return; } }
          if (moves.some(function (m) { return m.from === s; })) { sel = s; c.fx('click'); } else sel = -1;
        },
        lines: function () { return [['Streak', R.streak + (R.streak === 1 ? ' day' : ' days')], ['Best streak', R.best + ' days']]; },
        label: function () { return practice ? 'PRACTICE' : 'STREAK ' + (R.last === yesterday() || R.last === k ? R.streak : 0); },
        update: function (dt) {
          if (flash > 0) flash -= dt;
          if (wait > 0) { wait -= dt; if (wait <= 0 && replyDue && moves.length && st.turn === 'b') rumbleReply(); }
        },
        draw: function (g) {
          g.fillStyle = flash > 0 ? '#3a1420' : '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          var hint = hintOn && st.turn === 'w' && !done ? good()[0] : null;
          for (var s = 0; s < 64; s++) {
            var x = OX + (s & 7) * CS, y = OY + (s >> 3) * CS;
            g.fillStyle = ((s & 7) + (s >> 3)) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(x, y, CS, CS);
            if (last && (s === last.from || s === last.to)) { g.fillStyle = 'rgba(255,230,128,0.35)'; g.fillRect(x, y, CS, CS); }
            if (hint && s === hint.from) { g.fillStyle = 'rgba(90,180,255,' + (0.35 + Math.sin(c.time * 6) * 0.2) + ')'; g.fillRect(x, y, CS, CS); }
            if (s === sel) { g.strokeStyle = '#7dff8a'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, CS - 3, CS - 3); }
            if (st.b[s]) g.drawImage(E.sprite(st.b[s]), x + 1, y + 1, CS - 2, CS - 2);
          }
          if (sel >= 0) moves.forEach(function (m) { if (m.from !== sel) return; var x2 = OX + (m.to & 7) * CS, y2 = OY + (m.to >> 3) * CS; g.fillStyle = m.cap ? 'rgba(255,90,60,0.6)' : 'rgba(125,255,138,0.6)'; g.fillRect(x2 + 14, y2 + 14, 10, 10); });
          g.strokeStyle = '#1a1420'; g.lineWidth = 3; g.strokeRect(OX - 1.5, OY - 1.5, CS * 8 + 3, CS * 8 + 3);
          c.text(g, made && left() === 1 ? 'NOW MATE!' : 'MATE IN ' + left(), 8, 30, 2, '#ffe680');
          for (var q = 0; q < 3; q++) { var sx = W - 74 + q * 22, sy = 28; g.fillStyle = q < stars ? '#ffe680' : '#4a3d55'; g.fillRect(sx + 6, sy, 4, 16); g.fillRect(sx, sy + 6, 16, 4); g.fillRect(sx + 3, sy + 3, 10, 10); }
          var by = OY + 8 * CS + 10;
          c.text(g, practice ? 'PRACTICE - NEW PUZZLE TOMORROW' : 'TODAY ' + k + ' - GOLD TO MOVE', 8, by + 2, 1, '#bbb');
          if (!hintOn && st.turn === 'w' && wait <= 0 && !done) { g.fillStyle = '#3a2f48'; g.fillRect(W - 96, by + 10, 88, 22); c.ctext(g, 'HINT', W - 52, by + 14, 2, '#9fd4ff'); }
        }
      };
    }
  });
})();
