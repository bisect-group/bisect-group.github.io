/*
 * BiSECt Lab dot field.
 *
 * One lattice of dots, several pictures. Each scene lights up part of the same
 * lattice to draw one scale the lab works at: a molecule, a reaction, a
 * network, a process and a population.
 *
 * Markup
 *   <canvas data-dotfield="hero"></canvas>      loops through every scene
 *   <canvas data-dotfield="glyph" data-scene="networks"></canvas>
 *                                               plays one scene once, then holds
 *   Buttons with data-dotfield-tab="<scene key>" inside the nearest
 *   [data-dotfield-root] jump to a scene; their data-caption text is copied
 *   into the element marked data-dotfield-caption.
 *   Elements marked data-dotfield-mask that sit on top of the hero canvas
 *   change the dots next to their letters (see data-behind below).
 *   data-dotfield-mask="soft" is for small text: dots always fade under it.
 *   data-dotfield-gain="2.5" makes thin lettering count as heavier.
 *
 * Design switches, read from attributes on <html>
 *   data-hero     side | band-center | band-left | band-below | band-inset | stage
 *   data-shape    lens | capsule | slab | dish        (lattice outline when not a band)
 *   data-behind   soft | tint | small | clear         (dots under text laid over the hero)
 *   data-strength light | medium | strong             (how far that treatment goes)
 *   data-gaps     open | filled                       (whether dots between spaced letters react too)
 *   data-crowd    band | block | lens                 (how much of a band the Populations scene uses)
 *   data-opening  none | name                         (lab name written in dots first)
 *   data-palette  coral | teal | saffron | mono | night
 * Call BLDotfield.refresh() after changing them.
 *
 * Debug: add ?df_scene=networks&df_t=3.5 to the URL to freeze the hero on one
 * frame. df_scene also accepts 0-4 for the five science scenes.
 * ?df_mask=1 draws the letter shapes the dots react to, to check they line up.
 */
(function () {
  'use strict';

  var RY = Math.sqrt(3) / 2;   // row spacing, in units of the dot pitch
  var LIT_R = 0.285;           // radius of a lit dot, in units of the dot pitch
  var TAU = 6.2832;

  // ------------------------------------------------------------------ helpers

  function hex(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function mixc(a, b, k) {
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  function css(c, a) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ss(x) { x = clamp(x); return x * x * (3 - 2 * x); }
  // 0 before t0, 1 after t0 + d, smooth in between.
  function ramp(t, t0, d) { return ss((t - t0) / d); }
  // A short bump that starts at t0, used to make a dot "pop" as it appears.
  function pop(t, t0) {
    var x = (t - t0) / 0.42;
    return x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI);
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------------ colours

  // base: resting dot.  glow: resting dot under the lab name, in the 'tint' treatment.
  var PALETTES = {
    coral:   { base: '#e6eef5', glow: '#f9d3d9', ink: '#17457a', blue: '#3f8fe0', teal: '#18a79b', coral: '#ef5b6c', amber: '#f2ab3a', violet: '#8b72d8', mist: '#8fa9c9', line: '#a9bdd2', rec: '#f6b7bf' },
    teal:    { base: '#e2edf1', glow: '#c4e9e3', ink: '#12365f', blue: '#3b82d6', teal: '#0f9d8f', coral: '#f0695c', amber: '#f0a630', violet: '#7c6bd6', mist: '#8aa6bf', line: '#a6bccc', rec: '#f7beb6' },
    saffron: { base: '#eae8f4', glow: '#fbd9b8', ink: '#2d2a72', blue: '#4f7fe0', teal: '#16a394', coral: '#e8554e', amber: '#f08a1c', violet: '#8e5fd0', mist: '#9a97c4', line: '#b4b1d6', rec: '#f5b8b3' },
    mono:    { base: '#e7eaee', glow: '#cddcfb', ink: '#111827', blue: '#2563eb', teal: '#0d9488', coral: '#e5484d', amber: '#d99a1c', violet: '#7c3aed', mist: '#8a94a3', line: '#a9b1bd', rec: '#f3b6b8' },
    night:   { base: '#1a3050', glow: '#1d5560', ink: '#dbe7f6', blue: '#6fb1ff', teal: '#3fd0c1', coral: '#ff7d8c', amber: '#ffc55c', violet: '#b39cff', mist: '#7f9cc0', line: '#56729a', rec: '#8a4857' }
  };
  Object.keys(PALETTES).forEach(function (k) {
    Object.keys(PALETTES[k]).forEach(function (c) { PALETTES[k][c] = hex(PALETTES[k][c]); });
  });

  function readDesign() {
    var d = document.documentElement.dataset;
    return {
      hero: d.hero || 'side',
      shape: d.shape || 'lens',
      behind: d.behind || 'soft',
      strength: d.strength || 'medium',
      gaps: d.gaps || 'open',
      crowd: d.crowd || 'band',
      opening: d.opening || 'none',
      palette: PALETTES[d.palette] ? d.palette : 'coral'
    };
  }

  // ------------------------------------------------------------------ lattice

  // The scenes are drawn for a 26 x 11 area. Bigger lattices place that area
  // at column offset `oc` and row offset `or` (always even, so the hex rows
  // keep their stagger).
  // The lens outline of the original hero, row by row: first and last column.
  var LENS = [[8, 18], [5, 21], [3, 23], [2, 24], [1, 25], [0, 25], [0, 24], [1, 24], [3, 22], [5, 20], [8, 17]];

  function Lattice(kind, opt) {
    opt = opt || {};
    var cols, rows, oc = 0, or = 0, padX = 0.8, padY = 0.8, span = [], r, c, a, b;
    function full() { for (r = 0; r < rows; r++) span.push([0, cols - 1]); }

    if (kind === 'band') {
      // A short band (phones) keeps its two spare rows at the bottom, where the lab name sits.
      cols = opt.cols; rows = opt.rows || 15; or = rows >= 15 ? 2 : 0; padX = 0.45; padY = 0.7;
      oc = opt.align === 'right' ? cols - 27 : Math.floor((cols - 26) / 2);
      full();
    } else if (kind === 'slab') {
      cols = 28; rows = 11; oc = 1;
      full();
    } else if (kind === 'capsule') {
      cols = 30; rows = 11; oc = 2;
      var rho = 5 * RY;
      for (r = 0; r < rows; r++) {
        var dy = (r - 5) * RY, ind = rho - Math.sqrt(Math.max(0, rho * rho - dy * dy)), off = 0.5 * (r & 1);
        a = 0; b = cols - 1;
        while (a + off < ind - 0.2) a++;
        while (b + off > cols - 0.5 - ind + 0.2) b--;
        span.push([a, b]);
      }
    } else if (kind === 'dish') {
      cols = 27; rows = 31; or = 10;
      var R = 13.15, cx = 13, cy = 15 * RY;
      for (r = 0; r < rows; r++) {
        a = -1; b = -2;
        for (c = 0; c < cols; c++) {
          var ddx = c + 0.5 * (r & 1) - cx, ddy = r * RY - cy;
          if (ddx * ddx + ddy * ddy <= R * R) { if (a < 0) a = c; b = c; }
        }
        span.push([a < 0 ? 1 : a, b]);
      }
    } else {
      kind = 'lens';
      cols = 26; rows = 11;
      span = LENS.slice();
    }

    var dots = [], lookup = {}, minX = 1e9, maxX = -1e9;
    for (r = 0; r < rows; r++) {
      for (c = span[r][0]; c <= span[r][1]; c++) {
        var x = c + 0.5 * (r & 1);
        lookup[r * 1000 + c] = dots.length;
        dots.push({ c: c, r: r, x: x, y: r * RY });
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    if (kind === 'band') { minX = 0; maxX = cols - 0.5; }

    var L = {
      kind: kind, align: opt.align || 'center', cols: cols, rows: rows, oc: oc, or: or, dots: dots, n: dots.length,
      minX: minX, maxX: maxX, padX: padX, padY: padY,
      wUnits: maxX - minX + 2 * padX,
      hUnits: (rows - 1) * RY + 2 * padY
    };
    // Dot index from lattice column and row, or -1 when there is no dot there.
    L.D = function (col, row) {
      if (row < 0 || row >= rows) return -1;
      var i = lookup[row * 1000 + col];
      return i === undefined ? -1 : i;
    };
    // The same, from scene column and row.
    L.S = function (col, row) { return L.D(col + oc, row + or); };
    // The same, from scene axial hex coordinates (q, r). Neighbours differ by
    // (1,0) (1,-1) (0,-1) (-1,0) (-1,1) (0,1).
    L.A = function (q, row) { return L.D(q + (row - (row & 1)) / 2 + oc, row + or); };
    L.ax = function (q, row) { return q + row / 2 + oc; };
    L.ay = function (row) { return (row + or) * RY; };

    // near[i]: the six touching neighbours of dot i.
    var near = [], i, j;
    for (i = 0; i < L.n; i++) near.push([]);
    for (i = 0; i < L.n; i++) {
      for (j = i + 1; j < L.n; j++) {
        var ex = dots[i].x - dots[j].x, ey = dots[i].y - dots[j].y;
        if (ex * ex + ey * ey < 1.1) { near[i].push(j); near[j].push(i); }
      }
    }
    L.near = near;
    return L;
  }

  // ------------------------------------------------------------------ frame

  // A frame collects what a scene wants drawn at one instant.
  function Frame(n) {
    this.n = n;
    this.amt = new Float32Array(n);
    this.scl = new Float32Array(n);
    this.col = new Array(n);
    this.lines = [];
    this.paths = [];
    this.marks = [];
  }
  Frame.prototype.reset = function () {
    for (var i = 0; i < this.n; i++) { this.amt[i] = 0; this.scl[i] = 1; }
    this.lines.length = 0;
    this.paths.length = 0;
    this.marks.length = 0;
  };
  // Colour dot i. k in 0..1 is how far it has moved from grey to the colour.
  Frame.prototype.dot = function (i, col, k, scale) {
    if (i < 0 || k <= 0) return;
    if (k >= this.amt[i]) { this.amt[i] = k > 1 ? 1 : k; this.col[i] = col; }
    if (scale && scale > this.scl[i]) this.scl[i] = scale;
  };
  // A straight line, drawn from its start up to `prog` of its length.
  Frame.prototype.line = function (x1, y1, x2, y2, col, a, w, prog, dash) {
    if (a <= 0) return;
    if (prog === undefined) prog = 1;
    if (prog <= 0) return;
    this.lines.push([x1, y1, x1 + (x2 - x1) * prog, y1 + (y2 - y1) * prog, col, a, w, dash || null]);
  };
  Frame.prototype.path = function (pts, col, a, w, dash) {
    if (a <= 0 || pts.length < 2) return;
    this.paths.push([pts, col, a, w, dash || null]);
  };
  // kind: 'disc' (filled), 'ring' (outline) or 'head' (arrow head, r = size, extra = angle)
  Frame.prototype.mark = function (kind, x, y, r, col, a, extra) {
    if (a <= 0) return;
    this.marks.push([kind, x, y, r, col, a, extra || 0]);
  };

  // ------------------------------------------------------------------ molecules

  var HEXD = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  var EL = { C: 'ink', N: 'blue', O: 'coral', F: 'amber' };

  function Mol(L) {
    this.L = L;
    this.atoms = [];
    this.bonds = [];
    this._a = {};
    this._b = {};
  }
  Mol.prototype.atom = function (q, r, el) {
    var k = q + ',' + r;
    if (this._a[k] === undefined) {
      this._a[k] = this.atoms.length;
      this.atoms.push({ x: this.L.ax(q, r), y: this.L.ay(r), el: el || 'C', dot: this.L.A(q, r) });
    } else if (el) {
      this.atoms[this._a[k]].el = el;
    }
    return this._a[k];
  };
  Mol.prototype.bond = function (a, b, order, cx, cy) {
    var k = a < b ? a + '-' + b : b + '-' + a;
    if (this._b[k] !== undefined) return this._b[k];
    this._b[k] = this.bonds.length;
    this.bonds.push({ a: a, b: b, order: order || 1, cx: cx, cy: cy });
    return this._b[k];
  };
  // A six-membered ring around (q, r). phase 1 or 2 picks which bonds are double.
  Mol.prototype.ring = function (q, r, phase) {
    var ids = [], i;
    for (i = 0; i < 6; i++) ids.push(this.atom(q + HEXD[i][0], r + HEXD[i][1]));
    for (i = 0; i < 6; i++) {
      var dbl = phase && (i % 2 === phase - 1);
      this.bond(ids[i], ids[(i + 1) % 6], dbl ? 2 : 1, this.L.ax(q, r), this.L.ay(r));
    }
    return ids;
  };
  // Order the atoms outward from `start`, the way a model writes a molecule one atom at a time.
  Mol.prototype.grow = function (start) {
    var n = this.atoms.length, adj = [], i;
    for (i = 0; i < n; i++) adj.push([]);
    this.bonds.forEach(function (b) { adj[b.a].push(b.b); adj[b.b].push(b.a); });
    var order = new Array(n), seen = new Array(n), queue = [start], k = 0, atoms = this.atoms;
    for (i = 0; i < n; i++) { order[i] = -1; seen[i] = false; }
    seen[start] = true;
    // Breadth first, so each ring closes before the molecule grows past it.
    while (queue.length) {
      var a = queue.shift();
      order[a] = k++;
      adj[a].sort(function (u, v) { return atoms[u].x - atoms[v].x || atoms[u].y - atoms[v].y; });
      adj[a].forEach(function (b) { if (!seen[b]) { seen[b] = true; queue.push(b); } });
    }
    this.order = order;
    return order;
  };

  // Draw one bond between atoms pa and pb. `prog` grows the bond from pa to pb.
  function drawBond(f, pa, pb, bond, col, a, prog, dash) {
    var w = 0.085;
    if (bond.order !== 2) { f.line(pa.x, pa.y, pb.x, pb.y, col, a, w, prog, dash); return; }
    var dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.sqrt(dx * dx + dy * dy);
    var nx = -dy / len, ny = dx / len;
    if (bond.cx !== undefined) {
      // Ring bond: second stroke sits just inside the ring, a little shorter.
      var mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      var s = (bond.cx - mx) * nx + (bond.cy - my) * ny > 0 ? 1 : -1;
      var off = 0.17 * s, cut = 0.2;
      f.line(pa.x, pa.y, pb.x, pb.y, col, a, w, prog, dash);
      f.line(pa.x + dx * cut + nx * off, pa.y + dy * cut + ny * off,
             pb.x - dx * cut + nx * off, pb.y - dy * cut + ny * off, col, a * 0.9, w * 0.8, prog, dash);
    } else {
      var o = 0.075;
      f.line(pa.x + nx * o, pa.y + ny * o, pb.x + nx * o, pb.y + ny * o, col, a, w * 0.9, prog, dash);
      f.line(pa.x - nx * o, pa.y - ny * o, pb.x - nx * o, pb.y - ny * o, col, a, w * 0.9, prog, dash);
    }
  }

  // ------------------------------------------------------------------ opening: the lab name, written in dots

  var GLYPHS = {
    B: ['1110', '1001', '1001', '1110', '1001', '1001', '1110'],
    i: ['1', '0', '1', '1', '1', '1', '1'],
    S: ['0111', '1000', '1000', '0110', '0001', '0001', '1110'],
    E: ['1111', '1000', '1000', '1110', '1000', '1000', '1111'],
    C: ['0111', '1000', '1000', '1000', '1000', '1000', '0111'],
    t: ['010', '010', '111', '010', '010', '010', '011']
  };

  function sceneTitle(L) {
    var word = 'BiSECt', cells = [], col = 0, k, j, r, ok = true;
    for (k = 0; k < word.length; k++) {
      var g = GLYPHS[word[k]];
      for (r = 0; r < 7; r++) {
        for (j = 0; j < g[r].length; j++) {
          if (g[r][j] !== '1') continue;
          cells.push({ c: col + j, r: r, letter: k });
        }
      }
      col += g[0].length + 1;
    }
    // Each row down steps half a pitch to the left, which follows the lattice
    // exactly and gives the letters a forward slant.
    var width = col - 1, x0 = Math.round((25.5 - (width - 1) - 3) / 2) + 3;
    cells.forEach(function (cell) {
      cell.dot = L.A(x0 + cell.c - cell.r - 1, 2 + cell.r);
      if (cell.dot < 0) ok = false;
    });
    if (!ok) return null;   // the outline is too small to hold the name
    // Join the dots of each letter with strokes, the way bonds join atoms.
    var at = {}, strokes = [];
    cells.forEach(function (cell, i) { at[cell.c + ',' + cell.r] = i; });
    cells.forEach(function (cell, i) {
      [[1, 0], [0, 1], [1, 1], [-1, 1]].forEach(function (d) {
        var o = at[(cell.c + d[0]) + ',' + (cell.r + d[1])];
        if (o === undefined || cells[o].letter !== cell.letter) return;
        // Skip a diagonal when the corner it cuts is already filled in.
        if (d[0] && d[1] && (at[(cell.c + d[0]) + ',' + cell.r] !== undefined || at[cell.c + ',' + (cell.r + d[1])] !== undefined)) return;
        strokes.push([i, o]);
      });
    });
    function born(cell) { return 0.3 + 0.055 * cell.c + 0.02 * cell.r; }
    return {
      key: 'title',
      dur: 4.8,
      hold: 3.0,
      draw: function (f, t, P) {
        var i;
        for (i = 0; i < strokes.length; i++) {
          var a = cells[strokes[i][0]], b = cells[strokes[i][1]];
          var da = L.dots[a.dot], db = L.dots[b.dot];
          f.line(da.x, da.y, db.x, db.y, P.ink, 0.85, 0.085, ramp(t, Math.max(born(a), born(b)) - 0.05, 0.2));
        }
        for (i = 0; i < cells.length; i++) {
          var cell = cells[i], tb = born(cell);
          var colr = cell.letter === 1 && cell.r === 0 ? P.coral : P.ink;
          f.dot(cell.dot, colr, ramp(t, tb, 0.25), 1 + 0.3 * pop(t, tb));
        }
      }
    };
  }

  // ------------------------------------------------------------------ scene 1: a molecule, written atom by atom

  function sceneMolecules(L) {
    var m = new Mol(L);
    m.ring(5, 5, 1);
    m.ring(7, 4, 2);
    var c1 = m.atom(9, 4), n1 = m.atom(9, 5, 'N'), c2 = m.atom(10, 5), c3 = m.atom(11, 4);
    var o1 = m.atom(11, 3, 'O'), n2 = m.atom(12, 4, 'N'), c4 = m.atom(12, 5);
    m.bond(m.atom(8, 4), c1); m.bond(c1, n1); m.bond(n1, c2); m.bond(c2, c3);
    m.bond(c3, o1, 2); m.bond(c3, n2); m.bond(n2, c4);
    m.ring(14, 5, 1);
    m.bond(c4, m.atom(13, 5));
    m.bond(m.atom(15, 4), m.atom(16, 3, 'F'));
    var o2 = m.atom(16, 5, 'O'), c5 = m.atom(16, 6);
    m.bond(m.atom(15, 5), o2); m.bond(o2, c5);
    m.ring(18, 6, 1);
    m.atom(18, 7, 'N');
    m.bond(c5, m.atom(17, 6));
    m.bond(m.atom(19, 5), m.atom(20, 4));
    var oh = m.atom(3, 5, 'O');
    m.bond(m.atom(4, 5), oh);
    m.bond(m.atom(4, 6), m.atom(3, 7));
    m.grow(oh);

    var T0 = 0.35, STEP = 0.078;
    function born(i) { return T0 + m.order[i] * STEP; }

    return {
      key: 'molecules',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t, P) {
        var i;
        for (i = 0; i < m.bonds.length; i++) {
          var b = m.bonds[i];
          var first = m.order[b.a] <= m.order[b.b] ? b.a : b.b;
          var second = first === b.a ? b.b : b.a;
          drawBond(f, m.atoms[first], m.atoms[second], b, P.ink, 0.85, ramp(t, born(second) - 0.06, 0.2));
        }
        for (i = 0; i < m.atoms.length; i++) {
          var a = m.atoms[i], tb = born(i), colr = P[EL[a.el]];
          f.dot(a.dot, colr, ramp(t, tb, 0.22), 1 + 0.32 * pop(t, tb));
          // Cursor ring on the atom being written.
          var age = t - tb;
          if (age > 0 && age < 0.5) {
            f.mark('ring', a.x, a.y, LIT_R + 0.08 + 0.26 * (age / 0.5), colr, 0.45 * (1 - age / 0.5));
          }
        }
      }
    };
  }

  // ------------------------------------------------------------------ scene 2: a reaction, read backwards

  function sceneReactions(L) {
    // Target: ring A - C(=O) - N - ring B - X. It is cut at the C-N bond.
    var tg = new Mol(L);
    tg.ring(5, 5, 1);
    var cC = tg.atom(7, 5), cO = tg.atom(7, 6, 'O'), cN = tg.atom(8, 4, 'N');
    tg.bond(tg.atom(6, 5), cC); tg.bond(cC, cO, 2);
    var cut = tg.bond(cC, cN);
    tg.ring(10, 4, 2);
    tg.bond(cN, tg.atom(9, 4));
    tg.bond(tg.atom(11, 3), tg.atom(12, 2, 'F'));
    // Which side of the cut each atom is on: 0 = acid part, 1 = amine part.
    // Walk outward from the nitrogen without crossing the cut bond.
    var side = tg.atoms.map(function () { return 0; });
    (function () {
      var todo = [cN];
      side[cN] = 1;
      while (todo.length) {
        var a = todo.pop();
        tg.bonds.forEach(function (b, bi) {
          if (bi === cut) return;
          var other = b.a === a ? b.b : b.b === a ? b.a : -1;
          if (other >= 0 && !side[other]) { side[other] = 1; todo.push(other); }
        });
      }
    })();

    // Precursor 1: ring A - C(=O) - OH
    var p1 = new Mol(L);
    p1.ring(17, 2, 1);
    var pC = p1.atom(19, 2), pO = p1.atom(19, 3, 'O'), pOH = p1.atom(20, 1, 'O');
    p1.bond(p1.atom(18, 2), pC); p1.bond(pC, pO, 2); p1.bond(pC, pOH);
    // Precursor 2: H2N - ring B - X
    var p2 = new Mol(L);
    p2.ring(15, 8, 2);
    var qN = p2.atom(13, 8, 'N');
    p2.bond(qN, p2.atom(14, 8));
    p2.bond(p2.atom(16, 7), p2.atom(17, 6, 'F'));

    var oc = L.oc, midY = L.ay(4.55);
    var ends = [[16.25 + oc, L.ay(2.55)], [16.25 + oc, L.ay(7.55)]];

    function drawMol(f, mol, col, a, t, t0) {
      var i;
      for (i = 0; i < mol.bonds.length; i++) {
        var b = mol.bonds[i];
        drawBond(f, mol.atoms[b.a], mol.atoms[b.b], b, col, 0.85 * a, 1);
      }
      for (i = 0; i < mol.atoms.length; i++) {
        f.dot(mol.atoms[i].dot, col, a, 1 + 0.22 * pop(t, t0 + 0.02 * i));
      }
    }

    return {
      key: 'reactions',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t, P) {
        var i, b, COLA = P.teal, COLB = P.violet;
        var split = ramp(t, 1.7, 0.7);         // target recolours into its two parts
        var flash = pop(t, 1.35) + pop(t, 1.75);
        for (i = 0; i < tg.bonds.length; i++) {
          b = tg.bonds[i];
          var pa = tg.atoms[b.a], pb = tg.atoms[b.b];
          var shown = ramp(t, 0.3 + 0.045 * (Math.min(pa.x, pb.x) - oc) - 0.25, 0.3);
          if (i === cut) {
            var cc = mixc(P.ink, P.coral, ramp(t, 1.25, 0.3));
            f.line(pa.x, pa.y, pb.x, pb.y, cc, 0.95 * shown, 0.085 + 0.07 * flash, 1, split > 0.6 ? [0.11, 0.11] : null);
          } else {
            drawBond(f, pa, pb, b, mixc(P.ink, side[b.a] ? COLB : COLA, split), 0.85 * shown, 1);
          }
        }
        for (i = 0; i < tg.atoms.length; i++) {
          var a = tg.atoms[i], tb = 0.3 + 0.045 * (a.x - oc) - 0.2;
          f.dot(a.dot, mixc(P.ink, side[i] ? COLB : COLA, split), ramp(t, tb, 0.3), 1 + 0.25 * pop(t, tb));
        }
        // The fork: one target, two simpler molecules.
        var stem = ramp(t, 2.35, 0.3), arm = ramp(t, 2.6, 0.4), head = ramp(t, 2.9, 0.2);
        f.line(13.75 + oc, midY, 14.85 + oc, midY, P.mist, 0.9, 0.075, stem);
        for (i = 0; i < 2; i++) {
          f.line(14.85 + oc, midY, ends[i][0], ends[i][1], P.mist, 0.9, 0.075, arm);
          f.mark('head', ends[i][0], ends[i][1], 0.2, P.mist, 0.95 * head,
                 Math.atan2(ends[i][1] - midY, ends[i][0] - 14.85 - oc));
        }
        drawMol(f, p1, COLA, ramp(t, 3.0, 0.45), t, 3.0);
        drawMol(f, p2, COLB, ramp(t, 3.25, 0.45), t, 3.25);
      }
    };
  }

  // ------------------------------------------------------------------ scene 3: a network, and the part of it that is active

  function sceneNetworks(L) {
    var PTS = [
      [2, 5], [5, 3], [5, 7], [8, 2], [8, 5], [9, 8], [12, 3], [12, 6], [13, 9],
      [15, 1], [16, 4], [16, 7], [19, 2], [20, 5], [19, 8], [23, 4], [23, 6]
    ];
    var nodes = PTS.map(function (p) { var i = L.S(p[0], p[1]); return { dot: i, x: L.dots[i].x, y: L.dots[i].y }; });
    var E = [
      [0, 1, 1], [0, 2, 1], [1, 3, 0], [1, 4, 1], [2, 4, 0], [2, 5, 1], [3, 6, 0], [4, 6, 0], [4, 7, 1],
      [5, 7, 1], [5, 8, 0], [6, 9, 0], [6, 10, 0], [7, 10, 1], [7, 11, 0], [8, 11, 0], [9, 12, 0],
      [10, 12, 1], [10, 13, 1], [11, 13, 0], [11, 14, 0], [12, 15, 1], [13, 15, 1], [13, 16, 1], [14, 16, 0]
    ];
    var active = nodes.map(function () { return false; });
    E.forEach(function (e) { if (e[2]) { active[e[0]] = true; active[e[1]] = true; } });
    var GAP = LIT_R + 0.12, oc = L.oc;

    return {
      key: 'networks',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t, P) {
        var prune = ramp(t, 1.9, 0.9);      // inactive reactions fade, active ones stay
        var i;
        for (i = 0; i < E.length; i++) {
          var a = nodes[E[i][0]], b = nodes[E[i][1]], on = E[i][2];
          var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
          var ux = dx / len, uy = dy / len, ax = a.x - oc;
          var x1 = a.x + ux * GAP, y1 = a.y + uy * GAP, x2 = b.x - ux * GAP, y2 = b.y - uy * GAP;
          var prog = ramp(t, 0.35 + 0.045 * ax, 0.45);
          if (on) {
            var ec = mixc(P.line, P.teal, prune);
            f.line(x1, y1, x2, y2, ec, 0.9, 0.07 + 0.035 * prune, prog);
            f.mark('head', x2, y2, 0.17, ec, 0.95 * ramp(t, 0.75 + 0.045 * ax, 0.2), Math.atan2(dy, dx));
            // Flux: small beads that travel along the active reactions.
            if (t > 2.6) {
              var seg = len - 2 * GAP, speed = 2.3;
              for (var k = 0; k < 2; k++) {
                var s = ((t - 2.6) * speed - ax * 0.9 + k * (seg + 1.6) / 2) % (seg + 1.6);
                if (s < 0) s += seg + 1.6;
                if (s <= seg) {
                  var edge = Math.min(s, seg - s);
                  f.mark('disc', x1 + ux * s, y1 + uy * s, 0.11, P.coral, ramp(t, 2.6, 0.5) * clamp(edge / 0.25));
                }
              }
            }
          } else {
            f.line(x1, y1, x2, y2, P.line, 0.9 * (1 - 0.72 * prune), 0.07, prog, prune > 0.5 ? [0.09, 0.14] : null);
          }
        }
        for (i = 0; i < nodes.length; i++) {
          var n = nodes[i], tb = 0.25 + 0.045 * (n.x - oc);
          var kk = ramp(t, tb, 0.3);
          if (active[i]) {
            f.dot(n.dot, mixc(P.mist, P.teal, prune), kk, 1 + 0.25 * pop(t, tb) + 0.12 * prune);
          } else {
            f.dot(n.dot, P.mist, kk * (1 - 0.6 * prune), 1 + 0.25 * pop(t, tb));
          }
        }
      }
    };
  }

  // ------------------------------------------------------------------ scene 4: a process, measured and brought to its setpoint

  function sceneProcesses(L) {
    // On a band the chart runs the full width. When the scenes sit to the right
    // of the lab name, and on every other outline, it keeps to the scene area.
    var wide = L.kind === 'band' && L.align !== 'right';
    var X0 = wide ? 1.0 : L.oc + 1.0;
    var X1 = wide ? L.maxX - 0.9 : L.oc + 24.6;
    var K = (X1 - X0) / 23.6;
    var S1 = X0 + 4.6 * K, S2 = X0 + 14.6 * K;
    var Y0 = 7 + L.or, Y1 = 3 + L.or, Y2 = 5.4 + L.or;
    var ZETA = 0.4, OM = 1.25 / K, OMD = OM * Math.sqrt(1 - ZETA * ZETA);
    function step(tau) {
      if (tau <= 0) return 0;
      return 1 - Math.exp(-ZETA * OM * tau) * (Math.cos(OMD * tau) + ZETA / Math.sqrt(1 - ZETA * ZETA) * Math.sin(OMD * tau));
    }
    function resp(x) { return Y0 + (Y1 - Y0) * step(x - S1) + (Y2 - Y1) * step(x - S2); }
    var rnd = rng(11);
    // Noisy samples of the response. Every half pitch along the time axis, the
    // measurement lands on the nearest dot of the row parity that exists there.
    var samples = [];
    for (var xs = X0; xs <= X1 + 1e-6; xs += 0.5) {
      var odd = Math.abs(xs - Math.round(xs)) > 0.25 ? 1 : 0;
      var m = resp(xs) + (rnd() - 0.5) * 0.9;
      var row = Math.round((m - odd) / 2) * 2 + odd;
      var keep = rnd() < 0.8;
      var di = L.D(Math.round(xs - 0.5 * odd), row);
      if (keep && di >= 0 && Math.abs(row - resp(xs)) <= 1.2) samples.push(di);
    }
    var curve = [];
    for (var x = X0; x <= X1 + 1e-6; x += 0.1) curve.push([x, resp(x) * RY]);
    var setpoint = [[X0, Y0 * RY], [S1, Y0 * RY], [S1, Y1 * RY], [S2, Y1 * RY], [S2, Y2 * RY], [X1, Y2 * RY]];
    var top = L.ay(0.2), bottom = L.ay(9.8);

    return {
      key: 'processes',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t, P) {
        var cur = X0 + (X1 - X0) * clamp((t - 0.7) / 3.5);
        f.path(setpoint, P.amber, 0.95 * ramp(t, 0.25, 0.5), 0.07, [0.2, 0.16]);
        for (var i = 0; i < samples.length; i++) {
          var d = L.dots[samples[i]];
          var tb = 0.7 + 3.5 * (d.x - X0) / (X1 - X0);
          f.dot(samples[i], P.blue, 0.8 * ramp(t, tb, 0.2), 1 + 0.3 * pop(t, tb));
        }
        var pts = [];
        for (var k = 0; k < curve.length && curve[k][0] <= cur; k++) pts.push(curve[k]);
        f.path(pts, P.teal, t > 0.7 ? 1 : 0, 0.1);
        if (cur > X0 && cur < X1) {
          f.line(cur, top, cur, bottom, P.mist, 0.5, 0.035);
          f.mark('disc', cur, resp(cur) * RY, 0.17, P.teal, 1);
        } else if (cur >= X1) {
          f.mark('disc', X1, resp(X1) * RY, 0.17, P.teal, 1);
        }
      }
    };
  }

  // ------------------------------------------------------------------ scene 5: a population, and an outbreak that vaccination stops

  // crowd: on a band, 'band' uses every dot, 'block' only the scene area the
  // other scenes use, 'lens' that area cut to the lens outline. Other outlines
  // always use every dot.
  function scenePopulations(L, crowd) {
    var N = L.n, dots = L.dots, rnd = rng(23), i, j;
    var inside = new Array(N), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (i = 0; i < N; i++) {
      var sc = dots[i].c - L.oc, sr = dots[i].r - L.or, ok = true;
      if (L.kind === 'band' && crowd !== 'band') {
        ok = sr >= 0 && sr <= 10 && sc >= 0 && sc <= 25;
        if (ok && crowd === 'lens') ok = sc >= LENS[sr][0] && sc <= LENS[sr][1];
      }
      inside[i] = ok;
      if (!ok) continue;
      if (dots[i].x < x0) x0 = dots[i].x;
      if (dots[i].x > x1) x1 = dots[i].x;
      if (dots[i].y < y0) y0 = dots[i].y;
      if (dots[i].y > y1) y1 = dots[i].y;
    }
    var W = x1 - x0, midY = (y0 + y1) / 2;
    var vacc = new Array(N), tv = new Array(N), tinf = new Array(N);
    for (i = 0; i < N; i++) {
      var u = (dots[i].x - x0) / W;
      // Drawn for every dot, so the pattern is the same whichever area is used.
      vacc[i] = rnd() < 0.1 + 0.6 * ss((u - 0.33) / 0.31);   // coverage rises from left to right
      tv[i] = 0.3 + 0.7 * rnd();
      tinf[i] = Infinity;
    }
    // Two first cases near the left edge.
    function nearest(x, y) {
      var best = 0, bd = 1e9;
      for (var k = 0; k < N; k++) {
        if (!inside[k]) continue;
        var ex = dots[k].x - x, ey = dots[k].y - y, d = ex * ex + ey * ey;
        if (d < bd) { bd = d; best = k; }
      }
      return best;
    }
    var seeds = [nearest(x0 + 0.09 * W, midY - 1.2 * RY), nearest(x0 + 0.13 * W, midY + 2 * RY)];
    seeds.forEach(function (s) { vacc[s] = false; tinf[s] = 1.25; });
    // The infection passes from each dot to the dots it touches, after a short delay.
    var delay = [];
    for (i = 0; i < N; i++) delay.push(0.1 + 0.09 * rnd());
    var changed = true, guard = 0;
    while (changed && guard++ < 400) {
      changed = false;
      for (i = 0; i < N; i++) {
        if (vacc[i] || !inside[i]) continue;
        for (j = 0; j < L.near[i].length; j++) {
          var nb = L.near[i][j];
          if (vacc[nb] || !inside[nb] || tinf[nb] === Infinity) continue;
          var cand = tinf[nb] + delay[i];
          if (cand < tinf[i] - 1e-9) { tinf[i] = cand; changed = true; }
        }
      }
    }

    return {
      key: 'populations',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t, P) {
        for (var i = 0; i < N; i++) {
          if (!inside[i]) continue;
          if (vacc[i]) {
            f.dot(i, P.teal, ramp(t, tv[i], 0.3), 1 + 0.2 * pop(t, tv[i]));
          } else if (tinf[i] < Infinity) {
            f.dot(i, mixc(P.coral, P.rec, ramp(t, tinf[i] + 0.9, 0.8)), ramp(t, tinf[i], 0.18), 1 + 0.3 * pop(t, tinf[i]));
          }
        }
      }
    };
  }

  var SCIENCE = ['molecules', 'reactions', 'networks', 'processes', 'populations'];

  function buildScenes(L, design, withOpening) {
    var list = [];
    if (withOpening && design.opening === 'name') {
      var title = sceneTitle(L);
      if (title) list.push(title);
    }
    list.push(sceneMolecules(L), sceneReactions(L), sceneNetworks(L), sceneProcesses(L), scenePopulations(L, design.crowd));
    return list;
  }

  // ------------------------------------------------------------------ renderer

  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var qs = new URLSearchParams(window.location.search);
  var REACH = 1.15;    // pitches: how near a letter a dot must be to react to it
  var MASK_Q = 14;     // resolution of the letter mask, in pixels per pitch

  function Field(canvas, hero) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hero = hero;
    this.root = canvas.closest('[data-dotfield-root]');
    this.L = null;
    this.sig = '';
    this.w = 0;
    this.h = 0;
    this.cover = null;
  }

  // Work out which lattice this canvas needs, rebuild it if that changed, and
  // size the canvas. Returns false while the canvas has no width.
  Field.prototype.layout = function (design) {
    var canvas = this.canvas, w = canvas.clientWidth;
    if (!w) return false;
    var kind = 'lens', opt = {};
    if (this.hero) {
      if (design.hero.indexOf('band') === 0) {
        kind = 'band';
        var target = w >= 1100 ? 30 : w >= 700 ? 26 : 0;
        opt.cols = Math.max(27, Math.min(84, target ? Math.round(w / target) : 27));
        opt.rows = w >= 700 ? 15 : 13;
        // Same width as the container query in site.css that moves the name out of the band.
        opt.align = design.hero === 'band-inset' && w >= 1100 ? 'right' : 'center';
      } else {
        kind = design.shape;
      }
    }
    var sig = [kind, opt.cols, opt.rows, opt.align, design.opening, design.crowd].join('|');
    if (sig !== this.sig) {
      this.sig = sig;
      this.L = Lattice(kind, opt);
      this.frame = new Frame(this.L.n);
      this.scenes = buildScenes(this.L, design, this.hero);
      this.cover = null;
    }
    var L = this.L;
    if (kind === 'band') {
      var hpx = Math.round(L.hUnits * w / L.wUnits) + 'px';
      if (canvas.style.height !== hpx) canvas.style.height = hpx;
      canvas.style.aspectRatio = '';
    } else {
      var ar = L.wUnits.toFixed(3) + ' / ' + L.hUnits.toFixed(3);
      if (canvas.style.aspectRatio !== ar) canvas.style.aspectRatio = ar;
      canvas.style.height = '';
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5), h = canvas.clientHeight;
    if (!h) return false;
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      this.cover = null;
    }
    this.p = Math.min(w / L.wUnits, h / L.hUnits);
    this.ox = (w - L.wUnits * this.p) / 2 + (L.padX - L.minX) * this.p;
    this.oy = (h - L.hUnits * this.p) / 2 + L.padY * this.p;
    if (!this.cover) this.mask(design);
    return true;
  };

  // Text laid over the canvas (elements marked data-dotfield-mask) changes the
  // dots near its letters. The letters are drawn into a small off-screen canvas
  // exactly where the page shows them. For each dot, cover[i] is how much of
  // the area within REACH of it is taken up by letters: 0 with no letter near,
  // 1 where the dot sits among heavy strokes. So the effect follows the letter
  // shapes and stops just outside them.
  // Small text is marked data-dotfield-mask="soft" and gives veil[i] instead:
  // dots always fade under it, whatever treatment the lab name has.
  // hard[i] marks the dots inside the text's box, for the 'clear' treatment.
  Field.prototype.mask = function (design) {
    var L = this.L, n = L.n, i, e;
    var cover = new Float32Array(n), veil = new Float32Array(n), hard = new Uint8Array(n), list = [];
    this.cover = cover;
    this.veil = veil;
    this.hard = hard;
    this.covered = list;
    this.ink = null;
    if (!this.hero || !this.root) return;
    var box = this.canvas.getBoundingClientRect(), p = this.p, ox = this.ox, oy = this.oy;
    var els = this.root.querySelectorAll('[data-dotfield-mask]'), nearby = [];
    for (e = 0; e < els.length; e++) {
      var r = els[e].getBoundingClientRect(), reach = (REACH + 0.5) * p;
      if (!r.width || r.right < box.left - reach || r.left > box.right + reach || r.bottom < box.top - reach || r.top > box.bottom + reach) continue;
      nearby.push({
        el: els[e], soft: els[e].getAttribute('data-dotfield-mask') === 'soft',
        gain: parseFloat(els[e].getAttribute('data-dotfield-gain')) || 1,
        x0: (r.left - box.left - ox) / p, x1: (r.right - box.left - ox) / p,
        y0: (r.top - box.top - oy) / p, y1: (r.bottom - box.top - oy) / p
      });
    }
    if (!nearby.length) return;

    // Draw each letter where the browser put it: red for the lab name, green for small text.
    var k = MASK_Q / p, W = Math.max(1, Math.ceil(this.w * k)), H = Math.max(1, Math.ceil(this.h * k));
    var ink = document.createElement('canvas');
    ink.width = W; ink.height = H;
    var g = ink.getContext('2d', { willReadFrequently: true });
    g.globalCompositeOperation = 'lighter';
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    var range = document.createRange();
    nearby.forEach(function (item) {
      var st = window.getComputedStyle(item.el);
      g.font = st.fontStyle + ' ' + st.fontWeight + ' ' + (parseFloat(st.fontSize) * k) + 'px ' + st.fontFamily;
      g.fillStyle = g.strokeStyle = item.soft ? '#00ff00' : '#ff0000';
      g.lineWidth = (item.gain - 1) * 0.04 * parseFloat(st.fontSize) * k;
      var upper = st.textTransform === 'uppercase';
      var m = g.measureText('Hg'), up = m.fontBoundingBoxAscent || parseFloat(st.fontSize) * k * 0.8, down = m.fontBoundingBoxDescent || parseFloat(st.fontSize) * k * 0.2;
      var fill = design && design.gaps === 'filled' && !item.soft, lines = {};
      var cap = g.measureText('H').actualBoundingBoxAscent || up * 0.75;
      var walker = document.createTreeWalker(item.el, NodeFilter.SHOW_TEXT), node;
      while ((node = walker.nextNode())) {
        var text = node.nodeValue;
        for (var c = 0; c < text.length; c++) {
          if (/\s/.test(text[c])) continue;
          range.setStart(node, c);
          range.setEnd(node, c + 1);
          var rc = range.getBoundingClientRect();
          if (!rc.width) continue;
          var baseline = rc.top + rc.height * up / (up + down), ch = upper ? text[c].toUpperCase() : text[c];
          g.fillText(ch, (rc.left - box.left) * k, (baseline - box.top) * k);
          // Thin lettering is drawn heavier here, so the dots give it as much room as bold lettering.
          if (item.gain > 1) g.strokeText(ch, (rc.left - box.left) * k, (baseline - box.top) * k);
          if (fill) {
            var key = Math.round(baseline), ln = lines[key] || (lines[key] = { y: baseline, l: rc.left, r: rc.right });
            if (rc.left < ln.l) ln.l = rc.left;
            if (rc.right > ln.r) ln.r = rc.right;
          }
        }
      }
      // 'filled': a light wash from the first letter of each line to the last,
      // as tall as a capital, so dots in the gaps between letters react as well.
      if (fill) {
        g.fillStyle = 'rgba(255,0,0,0.45)';
        Object.keys(lines).forEach(function (key) {
          var ln = lines[key];
          g.fillRect((ln.l - box.left) * k, (ln.y - box.top) * k - cap, (ln.r - ln.l) * k, cap);
        });
      }
    });
    this.ink = ink;

    // For each dot near the text, measure the share of letters within REACH.
    var data = g.getImageData(0, 0, W, H).data, rr = REACH * MASK_Q, rr2 = rr * rr, span = Math.ceil(rr);
    for (i = 0; i < n; i++) {
      var d = L.dots[i], close = false;
      for (e = 0; e < nearby.length; e++) {
        var it = nearby[e];
        var dx = Math.max(it.x0 - d.x, 0, d.x - it.x1), dy = Math.max(it.y0 - d.y, 0, d.y - it.y1);
        if (dx < REACH + 0.1 && dy < REACH + 0.1) close = true;
        if (dx < 0.62 && dy < 0.3) hard[i] = 1;
      }
      if (!close) continue;
      var cx = Math.round((ox + d.x * p) * k), cy = Math.round((oy + d.y * p) * k);
      // Letters right at the dot count fully, letters at the edge of its reach
      // hardly at all. That is what makes the effect a gradient.
      var red = 0, green = 0, count = 0;
      for (var yy = -span; yy <= span; yy++) {
        var py = cy + yy;
        for (var xx = -span; xx <= span; xx++) {
          var wgt = 1 - (xx * xx + yy * yy) / rr2;
          if (wgt <= 0) continue;
          count += wgt;
          var px = cx + xx;
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          var at = (py * W + px) * 4;
          red += wgt * data[at];
          green += wgt * data[at + 1];
        }
      }
      // Heavy lettering fills about a third of the area around a dot; small text far less.
      cover[i] = clamp(red / (255 * count) / 0.3);
      veil[i] = clamp(green / (255 * count) / 0.04);
      if (cover[i] > 0.002 || veil[i] > 0.002 || hard[i]) list.push(i);
    }
  };

  // Draw scene `si` at local time t. `env` (0..1) fades the whole scene in and out.
  Field.prototype.render = function (design, si, t, env) {
    if (!this.layout(design)) return;
    var ctx = this.ctx, L = this.L, f = this.frame, dots = L.dots, n = L.n, i;
    var cover = this.cover, veil = this.veil, hard = this.hard, covered = this.covered, behind = design.behind;
    var strength = design.strength === 'light' ? 0.5 : design.strength === 'strong' ? 1 : 0.75;
    var P = PALETTES[design.palette];
    var scene = this.scenes[Math.min(si, this.scenes.length - 1)];
    var s = this.p * this.dpr;

    f.reset();
    scene.draw(f, t, P);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(s, 0, 0, s, this.ox * this.dpr, this.oy * this.dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Resting dots: everything clear of the text in one go.
    ctx.fillStyle = css(P.base, 1);
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      if (cover[i] > 0.002 || veil[i] > 0.002 || hard[i]) continue;
      ctx.moveTo(dots[i].x + LIT_R, dots[i].y);
      ctx.arc(dots[i].x, dots[i].y, LIT_R, 0, TAU);
    }
    ctx.fill();
    // Resting dots near the letters, one at a time. The closer and heavier the
    // letters, the further the treatment goes.
    //   soft   fade            tint   change colour
    //   small  shrink          clear  leave an empty box
    for (var q = 0; q < covered.length; q++) {
      i = covered[q];
      var c = cover[i] * strength, alpha = 1, rad = LIT_R, colr = P.base;
      if (behind === 'clear') { if (hard[i]) continue; }
      else {
        if (behind === 'tint') colr = mixc(P.base, P.glow, c);
        else if (behind === 'small') rad = LIT_R * (1 - 0.65 * c);
        else alpha = 1 - 0.95 * c;
        alpha *= 1 - 0.9 * veil[i];
      }
      ctx.fillStyle = css(colr, alpha);
      ctx.beginPath();
      ctx.arc(dots[i].x, dots[i].y, rad, 0, TAU);
      ctx.fill();
    }

    for (i = 0; i < f.paths.length; i++) {
      var pth = f.paths[i];
      ctx.strokeStyle = css(pth[1], pth[2] * env);
      ctx.lineWidth = pth[3];
      ctx.setLineDash(pth[4] || []);
      ctx.beginPath();
      ctx.moveTo(pth[0][0][0], pth[0][0][1]);
      for (var k = 1; k < pth[0].length; k++) ctx.lineTo(pth[0][k][0], pth[0][k][1]);
      ctx.stroke();
    }
    for (i = 0; i < f.lines.length; i++) {
      var l = f.lines[i];
      ctx.strokeStyle = css(l[4], l[5] * env);
      ctx.lineWidth = l[6];
      ctx.setLineDash(l[7] || []);
      ctx.beginPath();
      ctx.moveTo(l[0], l[1]);
      ctx.lineTo(l[2], l[3]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Lit dots. Under the text a scene's colour gives way to the resting dot.
    for (i = 0; i < n; i++) {
      var a = f.amt[i] * env, r = LIT_R;
      if (a < 0.004) continue;
      var cv = cover[i] * strength, vv = veil[i];
      if (cv > 0.002 || vv > 0.002 || hard[i]) {
        if (behind === 'clear') { if (hard[i]) continue; }
        else {
          a *= (1 - 0.95 * cv) * (1 - 0.9 * vv);
          if (behind === 'small') r = LIT_R * (1 - 0.65 * cv);
        }
        if (a < 0.004) continue;
      }
      ctx.fillStyle = css(f.col[i], a);
      ctx.beginPath();
      ctx.arc(dots[i].x, dots[i].y, r * (1 + (f.scl[i] - 1) * Math.min(1, a * 1.5)), 0, TAU);
      ctx.fill();
    }

    for (i = 0; i < f.marks.length; i++) {
      var m = f.marks[i];
      if (m[0] === 'ring') {
        ctx.strokeStyle = css(m[4], m[5] * env);
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        ctx.arc(m[1], m[2], m[3], 0, TAU);
        ctx.stroke();
      } else if (m[0] === 'disc') {
        ctx.fillStyle = css(m[4], m[5] * env);
        ctx.beginPath();
        ctx.arc(m[1], m[2], m[3], 0, TAU);
        ctx.fill();
      } else {
        var ang = m[6], hs = m[3];
        ctx.fillStyle = css(m[4], m[5] * env);
        ctx.beginPath();
        ctx.moveTo(m[1] + Math.cos(ang) * hs * 0.55, m[2] + Math.sin(ang) * hs * 0.55);
        ctx.lineTo(m[1] + Math.cos(ang + 2.5) * hs, m[2] + Math.sin(ang + 2.5) * hs);
        ctx.lineTo(m[1] + Math.cos(ang - 2.5) * hs, m[2] + Math.sin(ang - 2.5) * hs);
        ctx.closePath();
        ctx.fill();
      }
    }

    if (this.ink && qs.has('df_mask')) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.globalAlpha = 0.45;
      ctx.drawImage(this.ink, 0, 0, this.ink.width * this.p / MASK_Q, this.ink.height * this.p / MASK_Q);
      ctx.globalAlpha = 1;
    }
  };

  // ------------------------------------------------------------------ players

  var players = [];

  function envelope(scene, t) {
    return ramp(t, 0, 0.5) * (1 - ramp(t, scene.dur - 0.9, 0.75));
  }
  function watch(canvas, fn) {
    if ('ResizeObserver' in window) new ResizeObserver(fn).observe(canvas);
    else window.addEventListener('resize', fn);
  }

  // The hero: loops through every scene and keeps the tabs in step.
  function Hero(canvas) {
    var field = new Field(canvas, true);
    var root = field.root || document;
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-dotfield-tab]'));
    var caption = root.querySelector('[data-dotfield-caption]');
    var design = readDesign();
    var si = 0, t = 0, last = 0, raf = 0, visible = true, shown = null, frozen = false;

    function scenes() { return field.scenes || []; }
    function find(key) {
      var list = scenes();
      for (var i = 0; i < list.length; i++) if (list[i].key === key) return i;
      return -1;
    }
    function mark() {
      var list = scenes();
      if (!list.length) return;
      var key = list[Math.min(si, list.length - 1)].key;
      if (shown === key) return;
      shown = key;
      var hit = false;
      tabs.forEach(function (b) {
        var on = b.getAttribute('data-dotfield-tab') === key;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on) { hit = true; if (caption) caption.textContent = b.getAttribute('data-caption') || ''; }
      });
      if (!hit && caption) caption.textContent = caption.getAttribute('data-opening') || '';
    }
    function paint() {
      if (!field.layout(design)) return;
      var list = scenes();
      if (si >= list.length) { si = 0; t = 0; }
      if (frozen) pin();
      var sc = list[si];
      if (frozen) field.render(design, si, t, qs.has('df_env') ? envelope(sc, t) : 1);
      else field.render(design, si, still ? sc.hold : t, still ? 1 : envelope(sc, t));
      mark();
    }
    function tick(now) {
      raf = 0;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      var list = scenes();
      if (list.length && t >= list[Math.min(si, list.length - 1)].dur) { t = 0; si = (si + 1) % list.length; }
      paint();
      if (visible && !document.hidden) raf = requestAnimationFrame(tick);
    }
    function start() {
      if (still || frozen || raf) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    }
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        field.layout(design);
        var k = find(b.getAttribute('data-dotfield-tab'));
        if (k < 0) return;
        si = k; t = frozen || still ? scenes()[k].hold : 0;
        if (frozen) pinned = b.getAttribute('data-dotfield-tab');
        shown = null;
        paint();
        start();
      });
    });

    // ?df_scene pins the hero to one frame. Worked out at paint time, because
    // the scenes do not exist until the canvas has a size.
    var pinned = null;
    function pin() {
      var want = pinned;
      if (/^\d+$/.test(want)) want = SCIENCE[Math.min(SCIENCE.length - 1, parseInt(want, 10))];
      var k = find(want);
      si = k < 0 ? 0 : k;
      t = qs.has('df_t') ? parseFloat(qs.get('df_t')) : scenes()[si].hold;
    }
    function applyFreeze() {
      if (!qs.has('df_scene')) return;
      frozen = true;
      if (pinned === null) pinned = qs.get('df_scene');
    }

    this.refresh = function () {
      var keep = scenes()[si] ? scenes()[si].key : null;
      design = readDesign();
      field.cover = null;
      if (!field.layout(design)) return;
      var k = keep ? find(keep) : -1;
      if (k < 0) { si = 0; t = 0; } else si = k;
      applyFreeze();
      shown = null;
      paint();
      start();
    };

    applyFreeze();
    if (!frozen && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start();
      }).observe(canvas);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) start(); });
    watch(canvas, function () { field.cover = null; paint(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { field.cover = null; paint(); });
    paint();
    start();
  }

  // A glyph: one scene, played once when it scrolls into view, then held.
  function Glyph(canvas) {
    var field = new Field(canvas, false);
    var key = canvas.getAttribute('data-scene');
    var design = readDesign();
    var t = 0, last = 0, raf = 0, played = false;

    function index() {
      var list = field.scenes || [];
      for (var i = 0; i < list.length; i++) if (list[i].key === key) return i;
      return 0;
    }
    function paint() {
      if (!field.layout(design)) return;
      field.render(design, index(), t, ramp(t, 0, 0.4));
    }
    function hold() { field.layout(design); return field.scenes ? field.scenes[index()].hold : 5.4; }
    function tick(now) {
      raf = 0;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      if (t >= hold()) { t = hold(); paint(); return; }
      paint();
      raf = requestAnimationFrame(tick);
    }
    function play() {
      if (still) { t = hold(); paint(); return; }
      t = 0; last = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    }
    this.refresh = function () {
      design = readDesign();
      if (!raf) { t = hold(); paint(); }
    };
    if (still || qs.has('df_scene') || !('IntersectionObserver' in window)) {
      t = hold();
      paint();
    } else {
      paint();
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !played) { played = true; play(); }
      }, { threshold: 0.45 }).observe(canvas);
      var host = canvas.closest('[data-dotfield-replay]') || canvas;
      host.addEventListener('mouseenter', function () { if (!raf && t >= hold()) play(); });
    }
    watch(canvas, paint);
  }

  function init() {
    var list = document.querySelectorAll('canvas[data-dotfield]');
    for (var i = 0; i < list.length; i++) {
      players.push(list[i].getAttribute('data-dotfield') === 'hero' ? new Hero(list[i]) : new Glyph(list[i]));
    }
  }
  window.BLDotfield = {
    refresh: function () { players.forEach(function (p) { p.refresh(); }); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
