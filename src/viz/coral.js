/* Coral: a chemical that grows. Two substances eat each other and draw living labyrinths; the hand feeds them, a tap burns a hole that grows back. */
var VIZ = {
  colors: ['#1B0438', '#C2185B', '#FF6A3D', '#FFD36B', '#3DF5D0'],
  bg: '#12022a',
  flat: true,
  glow: 0.25,

  // Dub techno, 118 beats a minute: one deep chord thrown into an endless echo. The hand opens it.
  sound: {
    bpm: 118,
    drone: { notes: [55, 82.4, 110], cut: 110, open: 7, gain: 0.22, q: 2, wind: 0.07 },
    step: function (A, S, n, w) {
      var s = n % 16, bar = (n >> 4) % 4, open = 1 - S.p.y / S.H, root = [220, 220, 196, 174.6][bar];
      if (s % 4 === 0) A.kick(w, 0.85, 120); if (s % 4 === 2) A.hat(w, 0.55, true); if (s % 4 === 3) A.noise({ filter: 'bandpass', cut: 4200, q: 3, attack: 0.001, decay: 0.03, gain: 0.16, wait: w, pan: -0.4, hall: 0.2 });
      if (s === 3 || s === 9 || (s === 14 && bar === 2)) A.chord([root, root * 1.189, root * 1.498, root * 1.782], { cut: 420 + open * 2600, cutTo: 260, q: 3, attack: 0.005, decay: 0.26, gain: 0.075, wait: w, pump: true, hall: 0.6, echo: 0.85, fat: 8 });
      if (s === 0 || s === 6 || s === 11) A.tone(root / 4, { attack: 0.01, decay: 0.32, gain: 0.55, wait: w, pump: true, hall: 0 });
    },
    tap: function (A, S, pan) {
      A.noise({ filter: 'bandpass', cut: 6000, cutTo: 300, q: 2, attack: 0.004, decay: 0.9, gain: 0.4, pan: pan, hall: 0.8, echo: 0.6 });
      A.tone(660, { to: 55, attack: 0.004, decay: 0.7, gain: 0.35, pan: pan, hall: 0.5, echo: 0.8 }); A.tone(48, { attack: 0.01, decay: 1.4, gain: 0.7, hall: 0.3 });
    },
    live: function (A, S) {
      A.shape(0.1 + S.energy * 0.8); if (!S.every(120)) return;
      A.tone([880, 1046.5, 1318.5, 1568][Math.random() * 4 | 0], { to: 700, attack: 0.003, decay: 0.12, gain: 0.07, pan: S.pan(S.p.x), hall: 0.8, echo: 0.8 });
    }
  },

  init: function (S) {
    var cells = S.preview ? 14000 : 50000, h = Math.sqrt(S.W * S.H / cells); S.nx = Math.max(40, Math.round(S.W / h)); S.ny = Math.max(40, Math.round(S.H / h)); S.h = S.W / S.nx; var n = S.nx * S.ny;
    S.a = new Float32Array(n).fill(1); S.b = new Float32Array(n); S.a2 = new Float32Array(n).fill(1); S.b2 = new Float32Array(n); S.img = document.createElement('canvas'); S.img.width = S.nx; S.img.height = S.ny; S.ix = S.img.getContext('2d'); S.px = S.ix.createImageData(S.nx, S.ny); S.rings = []; S.burn = []; S.sh = 0;
    // Different places live by different rules: dots here, mazes there, and restless waves in between.
    S.f = new Float32Array(n); S.k = new Float32Array(n); var o = rand(0, 9); for (var j = 0; j < S.ny; j++) for (var i = 0; i < S.nx; i++) { var u = i / S.nx * 5, v = j / S.nx * 5, m = smooth(0.5 + 0.38 * (Math.sin(u + o) + Math.sin(v * 1.4 - o) * Math.cos(u * 0.7))); S.f[j * S.nx + i] = mix(0.030, 0.050, m); S.k[j * S.nx + i] = mix(0.0575, 0.0625, m); }
    for (i = 0; i < 60; i++) VIZ.dab(S, rand(0, S.nx), rand(0, S.ny), rand(2, 6), 0.9); for (i = 0; i < 900; i++) VIZ.react(S);
  },
  dab: function (S, x, y, r, v) { for (var j = Math.max(1, y - r | 0); j < Math.min(S.ny - 1, y + r); j++) for (var i = Math.max(1, x - r | 0); i < Math.min(S.nx - 1, x + r); i++) if (Math.hypot(i - x, j - y) < r) { var q = j * S.nx + i; S.b[q] = v; S.a[q] = v ? 0.4 : 1; } },
  tap: function (S, x, y) { S.burn.push({ x: x, y: y, age: 0 }); if (S.burn.length > 3) S.burn.shift(); },
  react: function (S) {
    var a = S.a, b = S.b, c = S.a2, d = S.b2, w = S.nx, n = w * S.ny, F = S.f, K = S.k, i, j, q; for (j = 1; j < S.ny - 1; j++) for (q = j * w + 1, i = 1; i < w - 1; i++, q++) {
      var A = a[q], B = b[q], r = A * B * B; c[q] = A + ((a[q - 1] + a[q + 1] + a[q - w] + a[q + w]) * 0.2 + (a[q - w - 1] + a[q - w + 1] + a[q + w - 1] + a[q + w + 1]) * 0.05 - A) - r + F[q] * (1 - A); d[q] = B + ((b[q - 1] + b[q + 1] + b[q - w] + b[q + w]) * 0.2 + (b[q - w - 1] + b[q - w + 1] + b[q + w - 1] + b[q + w + 1]) * 0.05 - B) * 0.5 + r - (K[q] + F[q]) * B;
    }
    for (i = 0; i < w; i++) { c[i] = c[i + w]; d[i] = d[i + w]; c[n - w + i] = c[n - 2 * w + i]; d[n - w + i] = d[n - 2 * w + i]; } for (j = 0; j < S.ny; j++) { q = j * w; c[q] = c[q + 1]; d[q] = d[q + 1]; c[q + w - 1] = c[q + w - 2]; d[q + w - 1] = d[q + w - 2]; } S.a = c; S.a2 = a; S.b = d; S.b2 = b;
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, p = S.p, U = Math.min(W, H), i, j, q, w = S.nx, t = S.t, vh = H / S.ny, speed = Math.hypot(p.vx, p.vy);
    // The hand plants new growth along its path and stirs what is already there.
    if (speed > 25) for (i = 0; i < 3; i++) VIZ.dab(S, (p.x + rand(-1, 1) * U * 0.05) / S.h, (p.y + rand(-1, 1) * U * 0.05) / vh, rand(1.5, 3.5), 0.8); else if (Math.random() < 0.1) VIZ.dab(S, p.x / S.h, p.y / vh, 3, 0.8);
    S.burn = S.burn.filter(function (o) { o.age += dt; if (o.age < 0.4) VIZ.dab(S, o.x / S.h, o.y / vh, U * 0.26 * smooth(o.age / 0.4) / S.h, 0); else if (!o.done) { o.done = true; for (i = 0; i < 26; i++) { var a = i / 26 * TAU; VIZ.dab(S, (o.x + Math.cos(a) * U * 0.12) / S.h, (o.y + Math.sin(a) * U * 0.12) / vh, 2.4, 0.9); } VIZ.dab(S, o.x / S.h, o.y / vh, 4, 0.9); } return o.age < 1.6; });
    for (i = 0; i < (S.calm ? 4 : 8); i++) VIZ.react(S);

    // Light it as a relief from the hand's side, and colour it by height and by slow drifting bands.
    var d = S.px.data, b = S.b, pal = S.pal, m; if (!pal || S.pk !== S.rgb(0.5).join()) { S.pk = S.rgb(0.5).join(); pal = S.pal = []; for (i = 0; i < 256; i++) pal.push(S.rgb(i / 255)); }
    var hx = p.x / S.h, hy = p.y / vh, reach = U * 0.42 / S.h; for (j = 1; j < S.ny - 1; j++) for (i = 1; i < w - 1; i++) {
      q = j * w + i; var v = b[q], sx = b[q + 1] - b[q - 1], sy = b[q + w] - b[q - w], dx = i - hx, dy = j - hy, D = Math.sqrt(dx * dx + dy * dy) + 1, L = (sx * dx + sy * dy) / D, near = 1 - D / reach; near = near > 0 ? near * near : 0;
      m = v * 2.1 + Math.sin(i * 0.035 + t * 0.5) * Math.sin(j * 0.04 - t * 0.4) * 0.22 * (v * 3); m = m < 0 ? 0 : m > 0.999 ? 0.999 : m; var c = pal[m * 256 | 0], k = 0.75 + near * (0.75 + S.pulse * 0.5) + L * -3.2, s = L < -0.05 ? (-L - 0.05) * 700 * (0.35 + near) : 0; if (k < 0.12) k = 0.12; q *= 4; d[q] = c[0] * k + s; d[q + 1] = c[1] * k + s; d[q + 2] = c[2] * k + s; d[q + 3] = 255;
    }
    S.ix.putImageData(S.px, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(S.img, 1, 1, w - 2, S.ny - 2, 0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; S.burn.forEach(function (o) { var f = clamp(1 - o.age / 0.8, 0, 1), r = U * 0.27 * smooth(o.age / 0.4); g.strokeStyle = S.col(0.75, f, 0.4); g.lineWidth = 9 * f + 0.5; g.beginPath(); g.arc(o.x, o.y, r, 0, TAU); g.stroke(); });
  }
};
