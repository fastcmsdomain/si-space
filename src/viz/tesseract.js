/* Tesseract: solids from the fourth dimension, turning through ours. The pointer turns them in 4D; a tap folds one into the next. */
var VIZ = {
  colors: ['#FF7A00', '#FFD500', '#F6FF5C', '#FFFFFF'],
  bg: '#0b0700',
  haze: 0.8,
  galaxy: function (S) { return [S.W * 0.5, S.H * 0.46, Math.max(S.W, S.H) * 0.72, 0.42]; },

  // Bells that could not be cast: their overtones do not line up. A tap is a gong played forwards and backwards at once.
  sound: {
    drone: { notes: [61.7, 92.5, 130.8, 185], type: 'sine', cut: 700, open: 6, gain: 0.34 },
    tap: function (A, S, pan) {
      [1, 1.47, 2.09, 2.56, 3.39].forEach(function (m, i) { A.tone(92.5 * m, { fm: 1.6, ratio: 1.4, attack: 0.004, decay: 3.4 - i * 0.45, gain: 0.24 / (1 + i * 0.6), pan: (i - 2) * 0.35, hall: 1 }); });
      [739, 1108.7, 1661.2].forEach(function (hz, i) { A.tone(hz, { fm: 0.8, ratio: 2.4, attack: 0.75, decay: 0.12, gain: 0.07, pan: pan * (i - 1), hall: 1, echo: 0.5 }); });
      A.tone(61.7, { to: 30.9, decay: 2, gain: 0.6, hall: 0.4 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.7);
      if (!S.every(105)) return;
      var hz = [370, 440, 554.4, 622.3, 740, 880, 1108.7, 1244.5][clamp(Math.round((1 - S.p.y / S.H) * 7 + rand(-0.7, 0.7)), 0, 7)];
      A.tone(hz, { fm: 2.4, ratio: 1.4, attack: 0.003, decay: rand(0.8, 1.7), gain: 0.1, pan: S.pan(S.p.x), hall: 1, echo: 0.3 });
    }
  },

  /* Three solids: the tesseract, the 24-cell, and a ring of rings that only closes in four dimensions. */
  build: function () {
    var solids = [], v, i, j, k, l;
    v = []; for (i = 0; i < 16; i++) v.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1].map(function (q) { return q * 0.62; }));
    solids.push(VIZ.link(v, 1.24));
    v = []; for (i = 0; i < 4; i++) for (j = i + 1; j < 4; j++) for (k = -1; k < 2; k += 2) for (l = -1; l < 2; l += 2) { var q = [0, 0, 0, 0]; q[i] = k * 0.86; q[j] = l * 0.86; v.push(q); }
    solids.push(VIZ.link(v, 0.86 * Math.SQRT2));
    v = []; for (i = 0; i < 12; i++) for (j = 0; j < 8; j++) v.push([Math.cos(i / 12 * TAU) * 0.86, Math.sin(i / 12 * TAU) * 0.86, Math.cos(j / 8 * TAU) * 0.86, Math.sin(j / 8 * TAU) * 0.86]);
    var e = []; for (i = 0; i < 12; i++) for (j = 0; j < 8; j++) { e.push([i * 8 + j, i * 8 + (j + 1) % 8]); e.push([i * 8 + j, (i + 1) % 12 * 8 + j]); }
    solids.push({ v: v, e: e });
    return solids;
  },
  link: function (v, length) {
    var e = [];
    v.forEach(function (a, i) { for (var j = i + 1; j < v.length; j++) if (Math.abs(Math.hypot(a[0] - v[j][0], a[1] - v[j][1], a[2] - v[j][2], a[3] - v[j][3]) - length) < 0.01) e.push([i, j]); });
    return { v: v, e: e };
  },

  init: function (S) {
    S.solids = VIZ.build(); S.kind = 0; S.old = -1; S.morph = 1; S.unit = Math.min(S.W, S.H) * 0.27; S.kick = 0; S.sparks = []; S.arcs = []; S.next = 0;
    // Angles in the planes xy, xz, yz, xw, yw, zw. The last three are the ones we have no words for.
    S.ang = [0.3, 0.5, 0.2, 0.4, 0.1, 0.6]; S.vel = [0, 0, 0, 0, 0, 0]; S.trail = [];
  },

  tap: function (S, x, y) {
    if (S.morph < 0.5) return;
    S.old = S.kind; S.kind = (S.kind + 1) % 3; S.morph = 0; S.kick = 1;
    for (var i = 0; i < (S.preview ? 24 : 54); i++) { var a = rand(0, TAU), v = rand(90, 620); S.sparks.push({ x: S.W / 2, y: S.H * 0.46, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: rand(0.5, 1.4) }); }
  },

  spin: function (S, q) {
    var o = q.slice(), planes = [[0, 1], [0, 2], [1, 2], [0, 3], [1, 3], [2, 3]];
    for (var i = 0; i < 6; i++) { var a = planes[i][0], b = planes[i][1], c = S.cs[i], s = S.sn[i], x = o[a], y = o[b]; o[a] = x * c - y * s; o[b] = x * s + y * c; }
    return o;
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, i, calm = S.calm ? 0.35 : 1, cx = S.W / 2, cy = S.H * 0.46;
    // Not wiped but dimmed: every edge drags a sheet of light behind it.
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,' + (1 - Math.exp(-dt * 19)).toFixed(3) + ')'; g.fillRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';

    S.kick *= Math.exp(-dt * 1.5);
    S.morph = Math.min(1, S.morph + dt * 1.25);
    var drive = [0.1, 0.16, 0.07, 0.33, 0.21, 0.27], hx = p.auto ? 0 : p.vx * 0.0021, hy = p.auto ? 0 : p.vy * 0.0021, push = [0, hx * 0.5, hy * 0.5, hx, hy, 0];
    S.cs = []; S.sn = [];
    for (i = 0; i < 6; i++) {
      S.vel[i] += (drive[i] * calm * (1 + S.kick * 7) + push[i] - S.vel[i]) * (1 - Math.exp(-dt * 3.2));
      S.ang[i] += S.vel[i] * dt; S.cs.push(Math.cos(S.ang[i])); S.sn.push(Math.sin(S.ang[i]));
    }

    var draw = function (solid, size, alpha, deep) {
      var thin = Math.pow(32 / solid.e.length, 0.45);
      var pts = solid.v.map(function (q) {
        var o = VIZ.spin(S, q), w = 2.3 / (2.3 - o[3] * deep), z = o[2] * w, k = 3.4 / (3.4 - z);
        return [cx + o[0] * w * k * size, cy + o[1] * w * k * size, o[3], k * w];
      });
      solid.e.forEach(function (e) {
        var a = pts[e[0]], b = pts[e[1]], w = (a[2] + b[2]) / 2, near = clamp(0.5 + w * 0.5, 0, 1);
        var hot = smooth(1 - Math.hypot((a[0] + b[0]) / 2 - p.x, (a[1] + b[1]) / 2 - p.y) / (S.unit * 0.7)) * p.power;
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
        g.strokeStyle = S.col(near * 0.6 + hot * 0.4, alpha * thin * (0.08 + near * 0.2 + hot * 0.3)); g.lineWidth = (1.6 + near * 3) * Math.min(1.5, size / S.unit); g.stroke();
        g.strokeStyle = S.col(near * 0.7, alpha * thin * (0.25 + near * 0.6), hot * 0.5); g.lineWidth = 0.7 + near * 0.9; g.stroke();
      });
      pts.forEach(function (q) {
        var near = clamp(0.5 + q[2] * 0.5, 0, 1);
        g.fillStyle = S.col(0.6 + near * 0.4, alpha * (0.4 + near * 0.6)); g.beginPath(); g.arc(q[0], q[1], (1.2 + near * 2.8) * Math.min(1.6, q[3]), 0, TAU); g.fill();
      });
      return pts;
    };
    var m = smooth(S.morph), breathe = 1 + 0.03 * Math.sin(S.t * 0.9), now = S.solids[S.kind];
    // The old solid turns inside out and leaves; the new one arrives from a point.
    if (S.morph < 1 && S.old >= 0) draw(S.solids[S.old], S.unit * (1 + m * 2.4), 1 - m, 1 + m * 0.6);
    var pts = draw(now, S.unit * m * breathe, m, 1);
    if (S.morph > 0.6) draw(now, S.unit * 0.34 * breathe, 0.5 * smooth((S.morph - 0.6) * 2.5), 1);

    S.next -= dt;
    if (S.next <= 0) {
      S.next = 0.08; S.arcs = [];
      var n = 2 + S.kick * 8, best = pts.slice().sort(function (a, b) { return Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y); });
      for (i = 0; i < n; i++) { var e = now.e[Math.random() * now.e.length | 0]; S.arcs.push([boltPath(pts[e[0]][0], pts[e[0]][1], pts[e[1]][0], pts[e[1]][1], 0.12), 1]); }
      if (!p.auto) for (i = 0; i < 3; i++) S.arcs.push([boltPath(p.x, p.y, best[i][0], best[i][1], 0.2), 0.55]);
    }
    S.arcs.forEach(function (a) { S.bolt(a[0], a[1], 0.6 * m, 1.1); });

    S.sparks = S.sparks.filter(function (s) {
      s.age += dt; if (s.age > s.life) return false;
      s.vx *= Math.exp(-dt * 1.6); s.vy *= Math.exp(-dt * 1.6); s.x += s.vx * dt; s.y += s.vy * dt;
      g.strokeStyle = S.col(0.7, 1 - s.age / s.life); g.lineWidth = 1.5; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); g.stroke();
      return true;
    });
  }
};
