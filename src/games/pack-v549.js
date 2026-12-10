// v5.49 Puzzle Rush (Brain): 3 minutes of mate puzzles, mate in 1 first, then 2, then 3. Three wrong moves end the run.
(function () {
  'use strict';
  var TIME = 180, PTS = [0, 100, 250, 450];
  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // the run order: every mate in 1 (shuffled), then every mate in 2, then every mate in 3; then it starts over
  function order(puzzles, rnd) {
    rnd = rnd || Math.random; var out = [];
    [1, 2, 3].forEach(function (n) { var g = []; puzzles.forEach(function (p, i) { if (p[1] === n) g.push(i); }); out = out.concat(shuffle(g, rnd)); });
    return out;
  }
  function rec(save) { return save.chessRush = save.chessRush || { best: 0, runs: 0, total: 0 }; }
  // record a finished run; returns true for a new best
  function finish(save, solved) {
    var r = rec(save), nb = solved > r.best; r.runs++; r.total += solved; if (nb) r.best = solved; return nb;
  }
  // v5.68 Survival: no clock, 3 lives. 8 mate-in-1s, then 12 mate-in-2s, then every mate-in-3, then mate in 2 and 3 mixed forever
  function survOrder(puzzles, rnd) {
    rnd = rnd || Math.random; var g = { 1: [], 2: [], 3: [] };
    puzzles.forEach(function (p, i) { g[p[1]].push(i); });
    var m2 = shuffle(g[2].slice(), rnd);
    return shuffle(g[1].slice(), rnd).slice(0, 8).concat(m2.slice(0, 12), shuffle(g[3].slice(), rnd), shuffle(m2.slice(12).concat(g[3]), rnd));
  }
  function more(puzzles, rnd) { var x = []; puzzles.forEach(function (p, i) { if (p[1] >= 2) x.push(i); }); return shuffle(x, rnd || Math.random); }
  // record a finished survival run (kept inside chessRush, so no new save key); returns true for a new best
  function finishSurv(save, solved) {
    var r = rec(save), nb = solved > (r.survBest || 0); r.survRuns = (r.survRuns || 0) + 1; r.total += solved; if (nb) r.survBest = solved; return nb;
  }
  function clock(t) { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  var api = { TIME: TIME, PTS: PTS, order: order, survOrder: survOrder, more: more, rec: rec, finish: finish, finishSurv: finishSurv, clock: clock };
  if (typeof window !== 'undefined') window.PCRush = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  PCMini.reg({
    id: 'chessrush', name: 'Puzzle Rush', cat: 'brain', medals: [1000, 2500, 4500], music: 'meadow', lives: 3, noLevel: true,
    w: 320, h: 420,
    blurb: 'Solve as many checkmate puzzles as you can! RUSH gives you 3 minutes. SURVIVAL has no clock - the puzzles just get harder. Three wrong moves and it is over. A HINT halves the points.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      var E = window.PCChess; if (E && E.sprite) { g.imageSmoothingEnabled = false; g.drawImage(E.sprite('k'), 12, 4, 11, 11); g.drawImage(E.sprite('Q'), 32, 24, 11, 11); }
      g.fillStyle = '#e8463a'; g.fillRect(42, 2, 20, 14); PCTex.drawText(g, '3:00', 43, 5, 1, '#fff');
    },
    make: function (c) {
      var W = c.W, H = c.H, CS = 38, OX = 8, OY = 64, E = window.PCChess, P = E.puzzles;
      var SV = window.PacCraft && window.PacCraft.save ? window.PacCraft.save() : {};
      var R = rec(SV), list = order(P), pos = 0, solvedN = 0, time = TIME, over = false;
      var DM = window.PCDuelMode || { last: {} }, inMar = !!(window.PCQuest && PCQuest.marathonFor && PCQuest.marathonFor('chessrush'));
      var mode = inMar ? 'rush' : DM.last && DM.last.chessrush, picking = !mode;   // v5.68 mode card: RUSH or SURVIVAL (Play Again keeps it)
      var idx, N, st, moves, sel, last, made, wait, flash, goodCache, replyDue, hintOn;
      function load() {
        if (mode === 'surv') { if (pos >= list.length) list = list.concat(more(P)); idx = list[pos]; }
        else { idx = list[pos % list.length]; if (pos && pos % list.length === 0) list = order(P); }
        N = P[idx][1]; st = E.fromFen(P[idx][0]); moves = E.legal(st); sel = -1; last = null; made = 0; wait = 0; goodCache = null; replyDue = false; hintOn = false;
      }
      function begin(m) {
        mode = m; picking = false; if (DM.last && !inMar) DM.last.chessrush = m;
        if (m === 'surv') { list = survOrder(P); pos = 0; }
        load(); c.say(m === 'surv' ? 'SURVIVAL' : 'PUZZLE RUSH', m === 'surv' ? 'NO CLOCK - 3 LIVES' : '3 MINUTES - GO!', 1.4);
      }
      if (mode) begin(mode); else load();
      function endSurv() {
        if (over) return; over = true;
        var nb = finishSurv(SV, solvedN); if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        if (solvedN >= 20) c.ore('diamond', W / 2, H / 2 - 40); else if (solvedN >= 10) c.ore('gold', W / 2, H / 2 - 40);
        c.end(solvedN > 0, nb ? 'NEW SURVIVAL RECORD!' : 'SURVIVAL OVER!', [['Survival runs', String(R.survRuns || 0)]]);
      }
      function left() { return N - made; }
      function good() { if (!goodCache) goodCache = E.mateNMoves(st, left()); return goodCache; }
      function endRun(why) {
        if (over) return; over = true;
        var nb = finish(SV, solvedN); if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        if (solvedN >= 10) c.ore('diamond', W / 2, H / 2 - 40); else if (solvedN >= 5) c.ore('gold', W / 2, H / 2 - 40);
        c.say(why, solvedN + ' SOLVED', 1.4);
        setTimeout(function () { if (!c.done) c.end(solvedN > 0, nb ? 'NEW RUSH RECORD!' : 'RUSH OVER!', [['Rushes played', String(R.runs)]]); }, 1500);
      }
      function solved() {
        solvedN++; c.add(PTS[N] * (hintOn ? 0.5 : 1), W / 2, H / 2, '#ffe680'); c.fx('extralife'); c.buzz(25);
        pos++; wait = 0.5; replyDue = false; flash = -0.4;
        setTimeout(function () { if (!over) { load(); c.say('PUZZLE ' + (solvedN + 1), 'MATE IN ' + N, 0.8); } }, 450);
      }
      function tryMove(m) {
        var ok = good().some(function (g) { return g.from === m.from && g.to === m.to && (g.promo || '') === (m.promo || ''); });
        if (!ok) {
          flash = 0.5; sel = -1; c.fx('nope');
          if (mode === 'surv' && c.lives <= 1) { c.lives = 0; c.fx('shieldhit'); endSurv(); return; }
          if (c.hit(OX + 4 * CS, OY + 4 * CS)) { over = true; finish(SV, solvedN); if (window.PacCraft && PacCraft.persist) PacCraft.persist(); return; }
          pos++; c.say('MISS!', 'NEXT PUZZLE', 0.8); wait = 0.5; setTimeout(function () { if (!over) load(); }, 450); return;
        }
        st = E.make(st, m); last = m; sel = -1; moves = E.legal(st); goodCache = null; c.fx(m.cap ? 'bonk' : 'click');
        if (!moves.length && E.inCheck(st)) { solved(); return; }
        made++; replyDue = true; wait = 0.4;
      }
      function rumbleReply() {
        var reps = E.legal(st), best = null, bv = 1e9;
        reps.forEach(function (r) { var n = E.mateNMoves(E.make(st, r), left()).length; if (n < bv) { bv = n; best = r; } });
        st = E.make(st, best); last = best; moves = E.legal(st); goodCache = null; replyDue = false; c.fx(best.cap ? 'shieldhit' : 'click');
      }
      return {
        tap: function (x, y) {
          if (picking) {
            if (x > 30 && x < W - 30 && y > 150 && y < 200) { c.fx('click'); begin('rush'); }
            else if (x > 30 && x < W - 30 && y > 214 && y < 264) { c.fx('click'); begin('surv'); }
            return;
          }
          if (wait > 0 || over || replyDue) return;
          if (y > OY + 8 * CS + 4 && x > W - 96) { if (!hintOn) { hintOn = true; c.fx('click'); } return; }
          var cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); if (cx < 0 || cx > 7 || cy < 0 || cy > 7) { sel = -1; return; }
          var s = cy * 8 + cx;
          if (sel >= 0) { var p = moves.filter(function (m) { return m.from === sel && m.to === s; }); if (p.length) { tryMove(p.filter(function (m) { return !m.promo || m.promo === 'Q'; })[0] || p[0]); return; } }
          if (moves.some(function (m) { return m.from === s; })) { sel = s; c.fx('click'); } else sel = -1;
        },
        lines: function () { return mode === 'surv' ? [['Puzzles solved', String(solvedN)], ['Best survival', Math.max(R.survBest || 0, solvedN) + ' puzzles']] : [['Puzzles solved', String(solvedN)], ['Best rush', Math.max(R.best, solvedN) + ' puzzles']]; },
        label: function () { return picking ? 'PICK A MODE' : (mode === 'surv' ? 'SURVIVAL ' : 'SOLVED ') + solvedN; },
        a: function () { if (picking) begin('rush'); },
        b: function () { if (picking) begin('surv'); },
        update: function (dt) {
          if (flash > 0) flash -= dt; else if (flash < 0) flash = Math.min(0, flash + dt);
          if (over || picking) return;
          if (wait > 0) { wait -= dt; if (wait <= 0 && replyDue && moves.length && st.turn === 'b') rumbleReply(); return; }
          if (mode !== 'surv') { time -= dt; if (time <= 0) { time = 0; endRun('TIME UP'); } }
        },
        draw: function (g) {
          g.fillStyle = flash > 0 ? '#3a1420' : flash < 0 ? '#14321c' : '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          if (picking) {
            c.ctext(g, 'PICK A MODE', W / 2, 100, 3, '#fff');
            [['RUSH', '3 MINUTES - BEST ' + R.best, '#e8463a', 150], ['SURVIVAL', 'NO CLOCK - BEST ' + (R.survBest || 0), '#3a8a4a', 214]].forEach(function (b) {
              g.fillStyle = b[2]; g.fillRect(30, b[3], W - 60, 50); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(30, b[3] + 46, W - 60, 4);
              c.ctext(g, b[0], W / 2, b[3] + 8, 3, '#fff'); c.ctext(g, b[1], W / 2, b[3] + 34, 1, '#fff');
            });
            c.ctext(g, 'SURVIVAL GETS HARDER AS YOU GO', W / 2, 284, 1, '#bbb');
            c.ctext(g, 'MATE IN 1 - THEN 2 - THEN 3', W / 2, 296, 1, '#bbb');
            return;
          }
          var hint = hintOn && st.turn === 'w' && !over ? good()[0] : null;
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
          c.text(g, made && left() === 1 ? 'NOW MATE!' : 'MATE IN ' + left(), 8, 30, 2, ['', '#7dff8a', '#9fd4ff', '#ff8a8a'][N]);
          var tc = time < 30 ? (Math.floor(c.time * 4) % 2 ? '#ff5a5a' : '#ffe680') : '#ffe680', ts = clock(time);
          if (mode === 'surv') { ts = 'PUZZLE ' + (solvedN + 1); c.text(g, ts, W - 8 - PCTex.textWidth(ts, 2), 30, 2, '#ffe680'); }
          else c.text(g, ts, W - 8 - PCTex.textWidth(ts, 3), 26, 3, tc);
          var by = OY + 8 * CS + 10;
          c.text(g, 'BEST ' + (mode === 'surv' ? R.survBest || 0 : R.best) + ' - GOLD TO MOVE', 8, by + 2, 1, '#bbb');
          if (!hintOn && st.turn === 'w' && wait <= 0 && !over) { g.fillStyle = '#3a2f48'; g.fillRect(W - 96, by + 10, 88, 22); c.ctext(g, 'HINT', W - 52, by + 14, 2, '#9fd4ff'); }
        }
      };
    }
  });
})();
