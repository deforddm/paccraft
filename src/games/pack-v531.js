// v5.31 Opening School (Brain): learn real chess openings move by move. Max plays the moves, Rumble plays the
// other side's book replies. Stars like Mate Puzzles: a wrong move or a hint costs a star; a wrong move also costs a heart.
(function () {
  'use strict';
  // [name, side Max plays, moves in from-to form, tip]  (tips use only letters, digits, spaces and - . / : ! ?)
  var OPEN = [
    ['ITALIAN GAME', 'w', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4', 'AIM THE BISHOP AT F7 AND BUILD A BIG CENTRE'],
    ['SCOTCH GAME', 'w', 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4', 'OPEN THE CENTRE FAST WITH D4'],
    ['RUY LOPEZ', 'w', 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1', 'PRESS THE KNIGHT THAT GUARDS E5 - THEN CASTLE'],
    ['VIENNA GAME', 'w', 'e2e4 e7e5 b1c3 g8f6 f2f4', 'KNIGHT OUT FIRST - THEN ATTACK WITH F4'],
    ['LONDON SYSTEM', 'w', 'd2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3 c7c5 c2c3', 'ONE SOLID SETUP AGAINST ALMOST ANYTHING'],
    ['QUEENS GAMBIT', 'w', 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3', 'OFFER THE C PAWN TO WIN THE CENTRE'],
    ['SCANDINAVIAN', 'b', 'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6', 'HIT E4 AT ONCE AND TAKE BACK WITH THE QUEEN'],
    ['FRENCH DEFENCE', 'b', 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6', 'A SOLID PAWN CHAIN: E6 THEN D5'],
    ['CARO-KANN', 'b', 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5', 'C6 THEN D5 - AND THE BISHOP GETS OUT EARLY'],
    ['SICILIAN NAJDORF', 'b', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6', 'A6 KEEPS WHITE PIECES OFF B5'],
    ['KINGS INDIAN', 'b', 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8', 'LET WHITE TAKE THE CENTRE - CASTLE - THEN STRIKE'],
    // v6.7: six more, added at the end so saved stars keep their numbers
    ['ENGLISH OPENING', 'w', 'c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5 f1g2', 'START WITH C4 AND PUT A BISHOP ON G2'],
    ['KINGS GAMBIT', 'w', 'e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4', 'GIVE A PAWN TO RIP OPEN THE F FILE'],
    ['EVANS GAMBIT', 'w', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4', 'GIVE THE B PAWN TO GET A FAST BIG CENTRE'],
    ['SICILIAN DRAGON', 'b', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6', 'G6 AND A BISHOP ON G7 - THE DRAGON BREATHES'],
    ['SLAV DEFENCE', 'b', 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4', 'C6 GUARDS D5 - THEN GRAB THE C4 PAWN'],
    ['NIMZO-INDIAN', 'b', 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4', 'PIN THE C3 KNIGHT WITH YOUR BISHOP']
  ];
  function sq(t) { return (8 - +t[1]) * 8 + (t.charCodeAt(0) - 97); }
  function parse(u) { return { from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) }; }
  function lineMoves(o) { return o[2].split(' ').map(parse); }
  function mine(o) { return lineMoves(o).filter(function (_, i) { return (i % 2 === 0) === (o[1] === 'w'); }).length; }
  // plays a line through the engine; returns the final state, or null if any move is not legal
  function playLine(E, o) {
    var st = E.start(), ms = lineMoves(o);
    for (var i = 0; i < ms.length; i++) {
      var m = E.legal(st).filter(function (x) { return x.from === ms[i].from && x.to === ms[i].to; })[0];
      if (!m) return null; st = E.make(st, m);
    }
    return st;
  }
  // v6.8 Opening Quiz: which opening is this? seed -> { answer, choices } with 3 different wrong names, all shuffled.
  // `avoid` (optional) is an answer not to repeat straight away.
  function quizPick(seed, n, avoid) {
    var s = (seed >>> 0) || 1;
    function rnd() { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 8) / 16777216; }
    var answer = Math.floor(rnd() * n);
    if (answer === avoid && n > 1) answer = (answer + 1 + Math.floor(rnd() * (n - 1))) % n;
    var pool = []; for (var i = 0; i < n; i++) if (i !== answer) pool.push(i);
    for (var j = pool.length - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)), t = pool[j]; pool[j] = pool[k]; pool[k] = t; }
    var ch = [answer].concat(pool.slice(0, 3));
    for (j = ch.length - 1; j > 0; j--) { k = Math.floor(rnd() * (j + 1)); t = ch[j]; ch[j] = ch[k]; ch[k] = t; }
    return { answer: answer, choices: ch };
  }
  function quizPoints(streak) { return 25 * Math.min(streak, 10); }   // points for the streak-th right answer in a row
  function recordQuiz(prog, streak) { var nb = streak > (prog.quizBest || 0); if (nb) prog.quizBest = streak; prog.quizRuns = (prog.quizRuns || 0) + 1; return nb; }
  var api = { quizPick: quizPick, quizPoints: quizPoints, recordQuiz: recordQuiz, OPEN: OPEN, parse: parse, lineMoves: lineMoves, mine: mine, playLine: playLine };
  if (typeof window !== 'undefined') window.PCOpenings = api;
  if (typeof PCMini === 'undefined' || !PCMini.reg) return;

  var ROW = 20, LY = 48;   // v6.7: one line per opening so all 17 fit (v6.8: room above for QUIZ under the label bar)
  PCMini.reg({
    id: 'chessopen', name: 'Opening School', cat: 'brain', medals: [800, 3000, 6500], music: 'meadow', lives: 3, noLevel: true,
    w: 320, h: 420,
    blurb: 'Learn the chess openings the pros play! Pick one, then play its moves while Rumble answers from the book. A wrong move costs a heart and a star. Or tap QUIZ to name openings from their positions.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      var E = window.PCChess; if (!E || !E.sprite) return;
      g.imageSmoothingEnabled = false; g.drawImage(E.sprite('n'), 22, 4, 11, 11); g.drawImage(E.sprite('B'), 32, 24, 11, 11); g.drawImage(E.sprite('P'), 22, 24, 11, 11); g.drawImage(E.sprite('p'), 32, 14, 11, 11);
      PCTex.drawText(g, 'A', 52, 2, 2, '#7dff8a', '#000');
    },
    make: function (c) {
      var W = c.W, H = c.H, CS = 38, OX = 8, OY = 64, E = window.PCChess, sprite = E.sprite;
      var SV = window.PacCraft && window.PacCraft.save ? window.PacCraft.save() : {};
      var prog = SV.chessOpen = SV.chessOpen || { stars: {} };
      var quiz = null;   // v6.8 { q, st, streak, lives, chosen, t }
      var QB = { x: W - 112, y: 23, w: 102, h: 22 };   // the QUIZ button on the list screen
      function quizNext() { var prev = quiz.q ? quiz.q.answer : -1; quiz.q = quizPick((Math.random() * 4294967296) >>> 0, OPEN.length, prev); quiz.st = playLine(E, OPEN[quiz.q.answer]); quiz.chosen = -1; quiz.t = 0; }
      function quizStart() { picking = false; quiz = { q: null, streak: 0, lives: 3 }; quizNext(); c.say('OPENING QUIZ', 'WHICH OPENING IS THIS?', 1.3); }
      function quizBtn(i) { return { x: 8 + (i % 2) * 156, y: OY + 8 * CS + 6 + Math.floor(i / 2) * 25, w: 148, h: 22 }; }
      function quizTap(x, y) {
        if (quiz.chosen >= 0) return;
        for (var i = 0; i < 4; i++) {
          var b = quizBtn(i); if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
          quiz.chosen = quiz.q.choices[i];
          if (quiz.chosen === quiz.q.answer) { quiz.streak++; c.add(quizPoints(quiz.streak), b.x + b.w / 2, b.y, '#7dff8a'); c.fx('extralife'); quiz.t = 0.8; if (quiz.streak % 5 === 0) c.say('STREAK ' + quiz.streak + '!', 'KEEP GOING', 1); }
          else { quiz.lives--; flash = 0.5; c.fx('nope'); c.buzz([40, 30, 40]); quiz.t = 1.6; }
          return;
        }
      }
      function quizEnd() {
        var nb = recordQuiz(prog, quiz.streak); if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        if (quiz.streak >= 10) c.ore(c.pick(['gold', 'diamond']), W / 2, H / 2 - 40);
        c.end(quiz.streak > 0, nb ? 'NEW QUIZ RECORD - ' + quiz.streak + '!' : 'QUIZ OVER - ' + quiz.streak + ' RIGHT', [['Quiz streak', quiz.streak], ['Best quiz streak', prog.quizBest || 0]]);
        quiz.done = true;
      }
      var picking = true, idx = 0, line = [], ply = 0, me = 'w', st = null, moves = [], sel = -1, last = null, stars = 3, hintOn = false, wait = 0, flash = 0, learned = 0, replyDue = false;
      function flip() { return me === 'b'; }
      function vs(s) { return flip() ? 63 - s : s; }
      function load(i) {
        idx = i; line = lineMoves(OPEN[i]); me = OPEN[i][1]; st = E.start(); moves = E.legal(st); ply = 0; sel = -1; last = null; stars = 3; hintOn = false; picking = false; flash = 0;
        replyDue = me === 'b'; wait = replyDue ? 1.2 : 0;
        c.say(OPEN[i][0], 'YOU PLAY ' + (me === 'w' ? 'GOLD' : 'PURPLE'), 1.4);
      }
      function apply(want) {
        var m = moves.filter(function (x) { return x.from === want.from && x.to === want.to; })[0];
        st = E.make(st, m); last = m; moves = E.legal(st); sel = -1; ply++; hintOn = false;
        c.fx(m.castle ? 'place' : m.cap ? 'bonk' : 'click');
      }
      function finished() {
        var n = mine(OPEN[idx]), pts = 50 * n * stars;
        c.add(pts, W / 2, H / 2, '#ffe680'); c.fx('extralife'); c.buzz([30, 40, 30]);
        prog.stars[idx] = Math.max(prog.stars[idx] || 0, stars); learned++;
        if (stars === 3) c.ore(c.pick(['gold', 'iron', 'diamond']), W / 2, H / 2 - 40);
        if (window.PacCraft && PacCraft.persist) PacCraft.persist();
        c.say('LEARNED!', stars === 3 ? 'PERFECT - 3 STARS' : stars + (stars === 1 ? ' STAR' : ' STARS'), 1.6);
        wait = 1.9;
      }
      function tryMove(m) {
        var want = line[ply];
        if (m.from !== want.from || m.to !== want.to) {
          stars = Math.max(1, stars - 1); flash = 0.5; sel = -1; c.fx('nope');
          if (c.hit(OX + 4 * CS, OY + 4 * CS)) return;
          c.say('NOT THE BOOK MOVE', 'TRY AGAIN OR TAP HINT', 1.2); return;
        }
        apply(want);
        if (ply >= line.length) { finished(); return; }
        replyDue = true; wait = 0.6;
      }
      function total() { var t = 0; Object.keys(prog.stars).forEach(function (k) { t += prog.stars[k]; }); return t; }
      return {
        tap: function (x, y) {
          if (quiz) { if (!quiz.done) quizTap(x, y); return; }
          if (picking && x >= QB.x && x <= QB.x + QB.w && y >= QB.y && y <= QB.y + QB.h) { c.fx('click'); quizStart(); return; }
          if (picking) {
            var i = Math.floor((y - LY) / ROW);
            if (y >= LY && i >= 0 && i < OPEN.length && x > 10 && x < W - 10) { c.fx('click'); load(i); }
            return;
          }
          if (wait > 0 || replyDue || st.turn !== me) return;
          if (y > OY + 8 * CS + 4 && x > W - 96) { if (!hintOn) { hintOn = true; stars = Math.max(1, stars - 1); c.fx('click'); } return; }
          var cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); if (cx < 0 || cx > 7 || cy < 0 || cy > 7) { sel = -1; return; }
          var s = vs(cy * 8 + cx);
          if (sel >= 0) { var pick = moves.filter(function (m) { return m.from === sel && m.to === s; }); if (pick.length) { tryMove(pick[0]); return; } }
          if (moves.some(function (m) { return m.from === s; })) { sel = s; c.fx('click'); } else sel = -1;
        },
        lines: function () { return quiz ? [] : [['Openings learned', learned], ['Stars', total() + ' / ' + OPEN.length * 3]]; },
        label: function () { return quiz ? 'OPENING QUIZ' : picking ? 'PICK AN OPENING' : OPEN[idx][0]; },
        update: function (dt) {
          if (flash > 0) flash -= dt;
          if (quiz) { if (!quiz.done && quiz.chosen >= 0) { quiz.t -= dt; if (quiz.t <= 0) { if (quiz.lives <= 0) quizEnd(); else quizNext(); } } return; }
          if (wait > 0) {
            wait -= dt; if (wait > 0) return;
            if (replyDue) { replyDue = false; apply(line[ply]); if (ply >= line.length) finished(); return; }
            if (ply >= line.length) { picking = true; if (Object.keys(prog.stars).length >= OPEN.length && learned >= OPEN.length) c.end(true, 'ALL ' + OPEN.length + ' OPENINGS LEARNED!'); }
          }
        },
        draw: function (g) {
          g.fillStyle = flash > 0 ? '#3a1420' : '#1b1426'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
          if (quiz) {   // v6.8 the quiz screen: the position after a whole line, gold at the bottom, four names below
            for (var qq = 0; qq < 64; qq++) {
              var qx = OX + (qq & 7) * CS, qy = OY + (qq >> 3) * CS;
              g.fillStyle = ((qq & 7) + (qq >> 3)) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(qx, qy, CS, CS);
              if (quiz.st && quiz.st.b[qq]) g.drawImage(sprite(quiz.st.b[qq]), qx + 1, qy + 1, CS - 2, CS - 2);
            }
            g.strokeStyle = '#1a1420'; g.lineWidth = 3; g.strokeRect(OX - 1.5, OY - 1.5, CS * 8 + 3, CS * 8 + 3);
            c.text(g, 'STREAK ' + quiz.streak, 8, 30, 2, '#ffe680');
            for (var hk = 0; hk < 3; hk++) { g.fillStyle = hk < quiz.lives ? '#ff5a6a' : '#4a3d55'; var hx = W - 74 + hk * 22; g.fillRect(hx + 2, 30, 5, 5); g.fillRect(hx + 9, 30, 5, 5); g.fillRect(hx, 34, 16, 6); g.fillRect(hx + 3, 40, 10, 3); g.fillRect(hx + 6, 43, 4, 2); }
            c.text(g, 'BEST ' + (prog.quizBest || 0), 8, 50, 1, '#bbb');
            for (var bi = 0; bi < 4; bi++) {
              var bb = quizBtn(bi), id = quiz.q.choices[bi], col = '#3a2f48';
              if (quiz.chosen >= 0) { if (id === quiz.q.answer) col = '#2f8a3c'; else if (id === quiz.chosen) col = '#a12f3a'; }
              g.fillStyle = col; g.fillRect(bb.x, bb.y, bb.w, bb.h);
              g.fillStyle = OPEN[id][1] === 'w' ? '#f7c936' : '#9d7ad0'; g.fillRect(bb.x, bb.y, 4, bb.h);
              c.ctext(g, OPEN[id][0], bb.x + bb.w / 2 + 2, bb.y + 8, 1, '#fff');
            }
            return;
          }
          if (picking) {
            g.fillStyle = '#1a1420'; g.fillRect(QB.x, QB.y, QB.w, QB.h); g.fillStyle = '#5ec46a'; g.fillRect(QB.x + 2, QB.y + 2, QB.w - 4, QB.h - 4);
            c.ctext(g, 'QUIZ', QB.x + QB.w / 2, QB.y + 4, 2, '#1a1420');
            c.text(g, 'TAP ONE TO LEARN IT', 10, 25, 1, '#fff'); c.text(g, prog.quizBest ? 'QUIZ BEST ' + prog.quizBest : 'OR NAME THAT OPENING', 10, 36, 1, '#7dff8a');
            OPEN.forEach(function (o, i) {
              var y0 = LY + i * ROW, sn = prog.stars[i] || 0;
              g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(10, y0, W - 20, ROW - 3);
              g.fillStyle = o[1] === 'w' ? '#f7c936' : '#9d7ad0'; g.fillRect(10, y0, 6, ROW - 3);
              c.text(g, o[0], 22, y0 + 5, 1, sn ? '#7dff8a' : '#fff');
              c.text(g, mine(o) + ' MOVES', 176, y0 + 5, 1, '#bbb');
              for (var k = 0; k < 3; k++) { var sx = W - 62 + k * 16, sy = y0 + 3; g.fillStyle = k < sn ? '#ffe680' : '#4a3d55'; g.fillRect(sx + 4, sy, 3, 11); g.fillRect(sx, sy + 4, 11, 3); g.fillRect(sx + 2, sy + 2, 7, 7); }
            });
            c.ctext(g, 'STARS ' + total() + ' / ' + OPEN.length * 3, W / 2, LY + OPEN.length * ROW + 3, 1, '#999');
            c.ctext(g, 'GOLD BAR: YOU PLAY GOLD - PURPLE BAR: YOU PLAY PURPLE', W / 2, LY + OPEN.length * ROW + 15, 1, '#bbb');
            return;
          }
          var hint = hintOn && st.turn === me ? line[ply] : null;
          for (var q = 0; q < 64; q++) {
            var s = vs(q), x = OX + (q & 7) * CS, y = OY + (q >> 3) * CS;
            g.fillStyle = ((q & 7) + (q >> 3)) % 2 ? '#7a5232' : '#d9c39a'; g.fillRect(x, y, CS, CS);
            if (last && (s === last.from || s === last.to)) { g.fillStyle = 'rgba(255,230,128,0.35)'; g.fillRect(x, y, CS, CS); }
            if (hint && (s === hint.from || s === hint.to)) { g.fillStyle = 'rgba(90,180,255,' + (0.35 + Math.sin(c.time * 6) * 0.2) + ')'; g.fillRect(x, y, CS, CS); }
            if (s === sel) { g.strokeStyle = '#7dff8a'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, CS - 3, CS - 3); }
            if (st.b[s]) g.drawImage(sprite(st.b[s]), x + 1, y + 1, CS - 2, CS - 2);
          }
          if (sel >= 0) moves.forEach(function (m) { if (m.from !== sel) return; var v = vs(m.to), x2 = OX + (v & 7) * CS, y2 = OY + (v >> 3) * CS; g.fillStyle = m.cap ? 'rgba(255,90,60,0.6)' : 'rgba(125,255,138,0.6)'; g.fillRect(x2 + 14, y2 + 14, 10, 10); });
          g.strokeStyle = '#1a1420'; g.lineWidth = 3; g.strokeRect(OX - 1.5, OY - 1.5, CS * 8 + 3, CS * 8 + 3);
          var myDone = Math.floor((ply + (me === 'w' ? 1 : 0)) / 2), n = mine(OPEN[idx]);
          c.text(g, 'MOVE ' + Math.min(n, myDone + 1) + ' OF ' + n, 8, 30, 2, '#ffe680');
          for (var k = 0; k < 3; k++) { var sx = W - 74 + k * 22, sy = 28; g.fillStyle = k < stars ? '#ffe680' : '#4a3d55'; g.fillRect(sx + 6, sy, 4, 16); g.fillRect(sx, sy + 6, 16, 4); g.fillRect(sx + 3, sy + 3, 10, 10); }
          var by = OY + 8 * CS + 10;
          c.text(g, OPEN[idx][3], 8, by + 2, 1, '#bbb');
          c.text(g, st.turn === me && ply < line.length ? 'YOUR MOVE' : 'RUMBLE...', 8, by + 14, 1, st.turn === me ? '#7dff8a' : '#9d7ad0');
          if (!hintOn && st.turn === me && wait <= 0 && !replyDue && ply < line.length) { g.fillStyle = '#3a2f48'; g.fillRect(W - 96, by + 10, 88, 22); c.ctext(g, 'HINT', W - 52, by + 14, 2, '#9fd4ff'); }
        }
      };
    }
  });
})();
