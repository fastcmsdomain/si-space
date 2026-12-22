/* Plasma: living liquid drawn only as flowing contour lines. The pointer is one of the drops; a tap sends a shock through all of them. */
var VIZ = {
  colors: ['#00F0FF', '#4D6BFF', '#C23BFF', '#FF3DDC'],
  bg: '#070316',
  haze: 0.8,
  galaxy: function (S) { return [S.W * 0.82, S.H * 0.7, Math.max(S.W, S.H) * 0.46, 0.5]; },

  // A theremin: the hand sets the pitch by height and the brightness by speed. A tap is a laser falling through echoes.
  sound: {
    drone: { notes: [110, 164.8, 220.6], cut: 300, open: 9, gain: 0.24, q: 6 },
    tap: function (A, S, pan) {
      A.tone(2100, { to: 70, fm: 1.2, ratio: 0.5, attack: 0.002, decay: 0.7, glide: 0.8, gain: 0.26, pan: pan, hall: 0.6, echo: 0.65 });
      A.tone(3150, { to: 140, attack: 0.002, decay: 0.45, gain: 0.1, wait: 0.05, pan: -pan, hall: 0.8, echo: 0.5 });
      A.tone(90, { to: 34, decay: 1, gain: 0.65, hall: 0.3 });
    },
    live: function (A, S) {
      var up = S.p.auto ? 0 : 1 - S.p.y / S.H;
      A.shape(0.1 + S.energy * 0.75, Math.pow(2, up * 1.6) * (1 + 0.012 * S.energy * Math.sin(S.t * 34)));
      if (S.every(160)) A.tone(220 * Math.pow(2, up * 1.6) * 3, { to: 220 * Math.pow(2, up * 1.6), attack: 0.02, decay: 0.35, gain: 0.07, pan: S.pan(S.p.x), hall: 0.8, echo: 0.6 });
    }
  },

  init: function (S) {
    S.cell = S.preview ? 9 : clamp(Math.sqrt(S.W * S.H / 9000), 9, 15);
    S.nx = Math.ceil(S.W / S.cell) + 1; S.ny = Math.ceil(S.H / S.cell) + 1;
    S.f = new Float32Array(S.nx * S.ny);
    S.unit = Math.min(S.W, S.H);
    S.drops = []; S.waves = []; S.arcs = []; S.next = 0; S.lift = 0;
    for (var i = 0; i < 7; i++) S.drops.push({ x: rand(0, S.W), y: rand(0, S.H), vx: 0, vy: 0, r: rand(0.09, 0.19) * S.unit, seed: rand(0, 99) });
  },

  tap: function (S, x, y) {
    S.waves.push({ x: x, y: y, age: 0 });
    if (S.waves.length > 4) S.waves.shift();
    S.lift = 1;
    S.drops.forEach(function (d) { var dx = d.x - x, dy = d.y - y, l = Math.hypot(dx, dy) || 1, k = 300 * Math.exp(-l / (S.unit * 0.45)); d.vx += dx / l * k; d.vy += dy / l * k; });
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, i, j, k, n = S.nx, f = S.f, c = S.cell, t = S.t, calm = S.calm ? 0.4 : 1;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    S.lift *= Math.exp(-dt * 1.7);
    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 1.5; });
    S.drops.forEach(function (d) {
      var dx = p.x - d.x, dy = p.y - d.y, l = Math.hypot(dx, dy) || 1, pull = 60 * p.power * Math.exp(-l / S.unit);
      d.vx += (Math.sin(t * 0.37 + d.seed) * 40 + dx / l * pull + (S.W / 2 - d.x) * 0.06) * dt; d.vy += (Math.cos(t * 0.31 + d.seed * 2) * 40 + dy / l * pull + (S.H / 2 - d.y) * 0.06) * dt;
      d.vx *= Math.exp(-dt * 0.7); d.vy *= Math.exp(-dt * 0.7);
      d.x += d.vx * dt * calm; d.y += d.vy * dt * calm;
    });
    var all = S.drops.map(function (d) { return [d.x, d.y, d.r * d.r]; });
    var hand = S.unit * 0.17 * p.power; all.push([p.x, p.y, hand * hand]);

    for (j = 0; j < S.ny; j++) for (i = 0; i < n; i++) {
      var x = i * c, y = j * c, v = 0.09 * Math.sin(x * 0.009 + t * 0.6) * Math.cos(y * 0.011 - t * 0.5);
      for (k = 0; k < all.length; k++) { var a = x - all[k][0], b = y - all[k][1]; v += all[k][2] / (a * a + b * b + 900); }
      for (k = 0; k < S.waves.length; k++) {
        var w = S.waves[k], d = Math.hypot(x - w.x, y - w.y) - w.age * 640;
        if (d > -170 && d < 60) v += Math.sin(d * 0.055) * 0.42 * (1 - w.age / 1.5) * smooth(1 - Math.abs(d + 55) / 115);
      }
      // Logarithm: evenly spaced lines both far away and close to a drop.
      f[j * n + i] = Math.log(v < 0.04 ? 0.04 : v);
    }

    // Marching squares. The levels slide, so the lines keep streaming out of the drops.
    var levels = S.preview ? 11 : 16, low = -3, high = 1.7, slide = (t * 0.16 * calm) % 1;
    for (k = 0; k < levels; k++) {
      var u = (k + 1 - slide) / levels, iso = mix(low, high, u);
      g.beginPath();
      for (j = 0; j < S.ny - 1; j++) for (i = 0; i < n - 1; i++) {
        var q = j * n + i, A = f[q], B = f[q + 1], C = f[q + n + 1], D = f[q + n];
        var code = (A > iso ? 1 : 0) | (B > iso ? 2 : 0) | (C > iso ? 4 : 0) | (D > iso ? 8 : 0);
        if (code === 0 || code === 15) continue;
        var X = i * c, Y = j * c;
        var tx = X + (iso - A) / (B - A) * c, ry = Y + (iso - B) / (C - B) * c, bx = X + (iso - D) / (C - D) * c, ly = Y + (iso - A) / (D - A) * c;
        switch (code) {
          case 1: case 14: g.moveTo(X, ly); g.lineTo(tx, Y); break;
          case 2: case 13: g.moveTo(tx, Y); g.lineTo(X + c, ry); break;
          case 3: case 12: g.moveTo(X, ly); g.lineTo(X + c, ry); break;
          case 4: case 11: g.moveTo(X + c, ry); g.lineTo(bx, Y + c); break;
          case 6: case 9: g.moveTo(tx, Y); g.lineTo(bx, Y + c); break;
          case 7: case 8: g.moveTo(X, ly); g.lineTo(bx, Y + c); break;
          case 5: g.moveTo(X, ly); g.lineTo(bx, Y + c); g.moveTo(tx, Y); g.lineTo(X + c, ry); break;
          case 10: g.moveTo(X, ly); g.lineTo(tx, Y); g.moveTo(X + c, ry); g.lineTo(bx, Y + c); break;
        }
      }
      var edge = smooth(u * 5) * smooth((1 - u) * 6 + 0.2), pulse = 0.75 + 0.25 * Math.sin(t * 2 - k);
      var tone = clamp((u - 0.12) * 1.5, 0, 1);
      g.strokeStyle = S.col(tone, edge * (0.2 + u * 0.3) * pulse); g.lineWidth = 3 + u * 5 + S.lift * 3;
      if (u > 0.3) g.stroke();
      g.strokeStyle = S.col(tone, edge * (0.65 + u * 0.35), 0.1 + u * 0.3); g.lineWidth = 1 + u * 1.1; g.stroke();
    }

    S.next -= dt;
    if (S.next <= 0) {
      S.next = 0.075; S.arcs = [];
      S.drops.forEach(function (d) { var l = Math.hypot(d.x - p.x, d.y - p.y); if (l < S.unit * 0.62 && l > 50 && Math.random() < 0.45 + S.lift) S.arcs.push(boltPath(p.x, p.y, d.x, d.y, 0.16)); });
    }
    S.arcs.forEach(function (a) { S.bolt(a, 0.05, 0.85 * p.power, 1.3); });
    all.forEach(function (o, i) {
      var r = Math.sqrt(o[2]) * 0.55 + 1, s = g.createRadialGradient(o[0], o[1], 0, o[0], o[1], r);
      s.addColorStop(0, S.col(i === 7 ? 0 : 1, 0.95, 0.75)); s.addColorStop(0.3, S.col(i === 7 ? 0.1 : 0.9, 0.5)); s.addColorStop(1, S.col(0.8, 0));
      g.fillStyle = s; g.beginPath(); g.arc(o[0], o[1], r, 0, TAU); g.fill();
    });
  }
};
