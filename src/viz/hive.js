/* Hive: hexagonal columns that rise under the pointer, with current running along the edges of the comb. */
var VIZ = {
  colors: ['#00B86B', '#5CFF3B', '#E9FF3D'],
  bg: '#02120c',
  haze: 0.7,
  galaxy: function (S) { return [S.W * 0.24, S.H * 0.3, Math.max(S.W, S.H) * 0.56, 0.6]; },

  // A machine thinking: glassy notes on a pentatonic scale, one for each cell you cross, and a rising run when a wave is sent.
  scale: [220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5],
  sound: {
    drone: { notes: [55, 82.4, 110, 164.8], type: 'square', cut: 110, open: 7, gain: 0.17, q: 5 },
    tap: function (A, S, pan) {
      A.tone(70, { to: 38, decay: 0.9, gain: 0.6, hall: 0.4 });
      for (var i = 0; i < 8; i++) A.tone(VIZ.scale[i + 3], { fm: 1.4, ratio: 2, decay: 0.5 + i * 0.06, gain: 0.13, wait: i * 0.062, pan: pan + (i % 2 ? 0.1 : -0.1) * i, hall: 0.7, echo: 0.45 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.75);
      // Every new cell under the pointer plays its own note: up is higher, left and right move it in space.
      if (S.every(S.R * 1.5)) {
        var n = clamp(Math.round((1 - S.p.y / S.H) * 11), 0, 11);
        A.tone(VIZ.scale[n] * (Math.random() < 0.2 ? 2 : 1), { fm: 2.2, ratio: 1.41, decay: rand(0.12, 0.3), gain: 0.1 + S.energy * 0.09, pan: S.pan(S.p.x), hall: 0.5, echo: 0.35 });
      }
    }
  },

  init: function (S) {
    var R = S.preview ? 25 : clamp(S.W / 30, 27, 44);
    var w = R * Math.sqrt(3);
    S.R = R; S.cells = []; S.runners = []; S.waves = [];
    for (var r = -1; r * R * 1.5 < S.H + R * 3; r++) for (var c = -1; c * w < S.W + w; c++) {
      S.cells.push({ x: c * w + (r & 1 ? w / 2 : 0), y: r * R * 1.5, h: 0, seed: Math.random() * TAU });
    }
    S.corner = [];
    for (var i = 0; i < 6; i++) S.corner.push([Math.cos(-Math.PI / 2 + i * Math.PI / 3), Math.sin(-Math.PI / 2 + i * Math.PI / 3)]);
    S.reach = clamp(Math.min(S.W, S.H) * 0.36, 95, 250);
    S.spawn = 0;
  },

  run: function (S, x, y, n) {
    var best = S.cells[0], bd = 1e9;
    S.cells.forEach(function (c) { var d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } });
    for (var i = 0; i < n; i++) {
      // Three edges leave the top corner of a cell; from then on each turn is 60 degrees left or right.
      S.runners.push({ x: best.x, y: best.y - S.R, a: -Math.PI / 2 + (i % 3) * TAU / 3, k: 0, trail: [best.x, best.y - S.R], life: rand(0.7, 1.7), age: 0, tone: rand(0.4, 1) });
    }
  },

  tap: function (S, x, y) {
    S.waves.push({ x: x, y: y, age: 0 });
    VIZ.run(S, x, y, S.preview ? 9 : 18);
  },

  hex: function (S, x, y, r) {
    var g = S.g;
    g.beginPath();
    for (var i = 0; i < 6; i++) g.lineTo(x + S.corner[i][0] * r, y + S.corner[i][1] * r);
    g.closePath();
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, R = S.R, ease = 1 - Math.exp(-dt * 9);
    g.clearRect(0, 0, S.W, S.H);
    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 1.5; });

    S.cells.forEach(function (c) {
      var goal = smooth(1 - Math.hypot(c.x - p.x, c.y - p.y) / S.reach) * p.power;
      S.waves.forEach(function (w) {
        goal = Math.max(goal, smooth(1 - Math.abs(Math.hypot(c.x - w.x, c.y - w.y) - w.age * 620) / 80) * (1 - w.age / 1.5));
      });
      c.h += (goal - c.h) * (goal > c.h ? ease * 1.4 : ease * 0.4);
      var idle = 0.5 + 0.5 * Math.sin(S.t * 0.9 + c.seed + c.x * 0.006), h = c.h, r = R - 3;

      if (h < 0.03) {
        VIZ.hex(S, c.x, c.y, r);
        g.strokeStyle = S.col(0.05, 0.16 + idle * 0.2); g.lineWidth = 1; g.stroke();
        return;
      }
      // Rows are drawn back to front and each body is opaque, so near columns cover the ones behind.
      var lift = h * R * 1.7, y = c.y - lift, i;
      g.beginPath();
      [4, 5, 0, 1, 2].forEach(function (k) { g.lineTo(c.x + S.corner[k][0] * r, y + S.corner[k][1] * r); });
      [2, 3, 4].forEach(function (k) { g.lineTo(c.x + S.corner[k][0] * r, c.y + S.corner[k][1] * r); });
      g.closePath();
      var body = g.createLinearGradient(0, y, 0, c.y + r);
      body.addColorStop(0, S.col(h, 0.55 * h)); body.addColorStop(1, S.col(0, 0.05));
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill();
      g.globalCompositeOperation = 'source-over'; g.fillStyle = body; g.fill();
      g.strokeStyle = S.col(h * 0.6, 0.25 + h * 0.55); g.lineWidth = 1.2;
      g.beginPath();
      for (i = 2; i < 5; i++) { g.moveTo(c.x + S.corner[i][0] * r, y + S.corner[i][1] * r); g.lineTo(c.x + S.corner[i][0] * r, c.y + S.corner[i][1] * r); }
      g.stroke();
      VIZ.hex(S, c.x, y, r);
      g.fillStyle = S.col(h, 0.1 + h * h * 0.38); g.fill();
      g.strokeStyle = S.col(0.2 + h * 0.8, 0.4 + h * 0.6, h * h * 0.4); g.lineWidth = 1.2 + h * 1.6; g.stroke();
    });

    S.spawn -= dt;
    if (S.spawn <= 0) { S.spawn = p.auto ? 0.5 : 0.16; VIZ.run(S, p.x, p.y, 1 + (Math.random() * 2 | 0)); }

    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'round'; g.lineCap = 'round';
    S.runners = S.runners.filter(function (u) {
      u.age += dt;
      u.k += dt * 16;
      while (u.k >= 1) {
        u.k--;
        u.x += Math.cos(u.a) * R; u.y += Math.sin(u.a) * R;
        u.trail.push(u.x, u.y);
        if (u.trail.length > 16) u.trail.splice(0, 2);
        u.a += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 3;
      }
      if (u.age > u.life) return false;
      var pts = u.trail.concat(u.x + Math.cos(u.a) * R * u.k, u.y + Math.sin(u.a) * R * u.k);
      S.bolt(pts, u.tone, 0.95 * (1 - u.age / u.life), 1.7);
      return true;
    });
    if (S.runners.length > 90) S.runners.splice(0, S.runners.length - 90);
  }
};
