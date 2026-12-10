/* Blockcade v5.15 — Checkers Duel: pass-and-play checkers for two players on one phone (gold vs red). */
(function () {
  'use strict';
  var R = PCMini.reg, CK = window.PCCheckers;
  if (!CK) return;
  var moves = CK.moves, apply = CK.apply, side = CK.side, inB = CK.inB;
  R({
    id: 'checkers2', name: 'Checkers Duel', cat: 'brain', twoP: true, medals: [300, 700, 1200], music: 'meadow', lives: 0, noLevel: true,
    blurb: '2 PLAYERS on one phone! Gold and red take turns. Jumps are a must. Take every cube to win.',
    controls: { dpad: false, a: null, b: null },
    pet: [18, 418],
    thumb: function (g, w, h, tex, T) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) { g.fillStyle = (x + y) % 2 ? '#3b2a1d' : '#d9c39a'; g.fillRect(2 + x * 10, 4 + y * 10, 10, 10); }
      [[1, 0], [3, 0], [5, 0], [0, 3], [2, 3], [4, 3]].forEach(function (p, i) { g.drawImage(tex.blocks[i < 3 ? T.MAGMA : T.GOLD].top, 0, 0, 16, 16, 3 + p[0] * 10, 5 + p[1] * 10, 8, 8); });
      PCTex.drawText(g, '2P', 46, 2, 1, '#fff', '#000');
    },
    make: function (c) {
      var W = c.W, H = c.H, T = c.T, CS = 38, OX = 8, OY = 78, b, legal, sel = null, turn = 1, flash = null, lastMove = null;
      var capG = 0, capR = 0, done = false;
      var RED = T.MAGMA;
      b = []; for (var i = 0; i < 64; i++) { var x0 = i % 8, y0 = Math.floor(i / 8); b.push((x0 + y0) % 2 === 1 ? (y0 < 3 ? -1 : y0 > 4 ? 1 : 0) : 0); }
      legal = moves(b, 1);
      function name(s) { return s > 0 ? 'GOLD' : 'RED'; }
      function finish(m) {
        var who = turn, n = m.caps.length, z = m.path[m.path.length - 1];
        b = apply(b, m); lastMove = m; sel = null;
        m.caps.forEach(function (p) { c.K.burst(OX + p[0] * CS + 19, OY + p[1] * CS + 19, who > 0 ? '#ff7a3a' : '#ffe680', 10, 160); });
        if (n) { if (who > 0) capG += n; else capR += n; c.add(50 * n, OX + z[0] * CS + 19, OY + z[1] * CS, who > 0 ? '#ffe680' : '#ff8a7a'); c.fx('bonk'); c.buzz(n >= 2 ? [20, 30, 20] : 15); if (n >= 2) c.say('DOUBLE JUMP!', null, 0.9); }
        else c.fx('place');
        turn = -who; legal = moves(b, turn);
        if (!legal.length) {
          done = true; c.add(300, W / 2, H / 2, '#ffe680'); c.fx('extralife');
          c.end(true, name(who) + ' WINS!', null, { winner: who > 0 ? 0 : 1 });
        }
      }
      return {
        tap: function (px, py) {
          if (done) return;
          var x = Math.floor((px - OX) / CS), y = Math.floor((py - OY) / CS); if (!inB(x, y)) return;
          if (sel) {
            var m = legal.filter(function (mv) { var a = mv.path[0], z = mv.path[mv.path.length - 1]; return a[0] === sel[0] && a[1] === sel[1] && z[0] === x && z[1] === y; })[0];
            if (m) { finish(m); return; }
          }
          if (legal.some(function (mv) { return mv.path[0][0] === x && mv.path[0][1] === y; })) { sel = [x, y]; c.fx('click'); }
          else if (side(b[y * 8 + x]) === turn) { c.fx('nope'); flash = { t: 0.8 }; sel = null; }
          else sel = null;
        },
        lines: function () { return [['Gold jumped', capG], ['Red jumped', capR]]; },
        label: function () { return name(turn) + ' TURN'; },
        update: function (dt) { if (flash && (flash.t -= dt) <= 0) flash = null; },
        draw: function (g) {
          g.fillStyle = turn > 0 ? '#1d1a10' : '#24110f'; g.fillRect(0, 0, W, H);
          for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#3b2a1d' : '#d9c39a'; g.fillRect(OX + x * CS, OY + y * CS, CS, CS); }
          if (lastMove) lastMove.path.forEach(function (p) { g.fillStyle = 'rgba(255,230,128,0.18)'; g.fillRect(OX + p[0] * CS, OY + p[1] * CS, CS, CS); });
          var mustJump = legal.length && legal[0].caps.length;
          if (!done && (flash || mustJump)) legal.forEach(function (m) { var a = m.path[0]; g.strokeStyle = 'rgba(125,255,138,' + (0.5 + Math.sin(c.time * 8) * 0.3) + ')'; g.lineWidth = 2; g.strokeRect(OX + a[0] * CS + 2, OY + a[1] * CS + 2, CS - 4, CS - 4); });
          if (sel) {
            g.strokeStyle = '#ffe680'; g.lineWidth = 3; g.strokeRect(OX + sel[0] * CS + 1.5, OY + sel[1] * CS + 1.5, CS - 3, CS - 3);
            legal.forEach(function (m) { var a = m.path[0], z = m.path[m.path.length - 1]; if (a[0] === sel[0] && a[1] === sel[1]) { g.fillStyle = 'rgba(125,255,138,0.45)'; g.fillRect(OX + z[0] * CS + 12, OY + z[1] * CS + 12, CS - 24, CS - 24); } });
          }
          for (var i = 0; i < 64; i++) {
            var v = b[i]; if (!v) continue;
            var cx = OX + (i % 8) * CS, cy = OY + Math.floor(i / 8) * CS;
            g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(cx + 6, cy + 30, CS - 12, 4);
            if (v > 0) c.gold(g, cx + 5, cy + 4, CS - 10); else c.block(g, RED, cx + 5, cy + 4, CS - 10);
            if (Math.abs(v) === 2) { g.fillStyle = '#ffe680'; g.fillRect(cx + 10, cy + 1, 18, 4); g.fillRect(cx + 10, cy - 2, 4, 3); g.fillRect(cx + 17, cy - 2, 4, 3); g.fillRect(cx + 24, cy - 2, 4, 3); }
          }
          var col = turn > 0 ? '#ffe680' : '#ff8a7a';
          c.text(g, name(turn) + (mustJump ? ' MUST JUMP!' : ' - YOUR MOVE'), 8, 36, 2, col);
          c.text(g, 'RED STARTS AT THE TOP - GOLD AT THE BOTTOM', 8, H - 40, 1, '#bbb');
          c.text(g, 'TAP A CUBE THEN WHERE TO GO', 8, H - 28, 1, '#bbb');
        }
      };
    }
  });
})();
