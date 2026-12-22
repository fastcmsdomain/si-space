/* Glitch: a television test card that the hand tears to pieces. The picture keeps trying to heal; a tap crashes it. */
var VIZ = {
  colors: ['#FFFFFF', '#FFE800', '#00E5FF', '#00FF66', '#FF00C8', '#FF1F3D', '#1B2BFF'],
  bg: '#08080c',
  flat: true,
  glow: 0.22,

  // Broken electronica: stuttering drums that never play the same bar twice, and blips cut from a faulty chip.
  sound: {
    bpm: 140,
    drone: { notes: [61.7, 62.3, 123.5], type: 'square', cut: 120, open: 7, gain: 0.13, q: 4 },
    step: function (A, S, n, w) {
      var s = n % 16, i, six = 15 / 140, wild = 0.25 + S.energy * 0.6, hz = [246.9, 293.7, 370, 440, 493.9, 587.3, 740, 1480];
      if (s === 0 || s === 10 || (s === 7 && Math.random() < wild)) A.kick(w, 1, 200);
      if (s === 4 || s === 12) A.snare(w, 0.9, 260);
      if (Math.random() < wild * 0.55) { var cut = 2 + (Math.random() * 5 | 0), up = Math.random() < 0.5; for (i = 0; i < cut; i++) A.noise({ filter: 'bandpass', cut: 2500 + (up ? i : cut - i) * 1100, q: 3, attack: 0.001, decay: 0.018, gain: 0.35, wait: w + i * six / cut, pan: Math.sin(n + i), hall: 0.03 }); }
      else A.hat(w, 0.5);
      if (Math.random() < wild) A.tone(hz[Math.random() * 8 | 0], { type: 'square', to: Math.random() < 0.3 ? 60 : 0, attack: 0.001, decay: Math.random() < 0.8 ? 0.045 : 0.22, gain: 0.08, wait: w, pan: S.pan(S.p.x), hall: 0.15, echo: Math.random() < 0.2 ? 0.8 : 0 });
      if (s % 8 === 0) A.tone([61.7, 73.4, 55, 82.4][(n >> 4) % 4], { type: 'square', cut: 300, attack: 0.004, decay: 0.4, gain: 0.35, wait: w, pump: true, hall: 0.05 });
    },
    tap: function (A, S, pan) {
      for (var i = 0; i < 12; i++) A.tone(1480 / (1 + i * 0.35), { type: 'square', attack: 0.001, decay: 0.03, gain: 0.13, wait: i * i * 0.005, pan: i % 2 ? pan : -pan, hall: 0.1 });
      A.tone(700, { to: 30, type: 'sawtooth', cut: 5000, cutTo: 80, attack: 0.002, decay: 0.75, gain: 0.3, wait: 0.05, hall: 0.3 });
      A.noise({ filter: 'highpass', cut: 900, attack: 0.001, decay: 0.42, gain: 0.3, pan: pan, hall: 0.1 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.8, 1 + (Math.random() < S.energy * 0.12 ? 0.5 : 0)); }
  },

  // The card, and the same card split into its red, green and blue light.
  paint: function (S) {
    var W = S.W, H = S.H, c = document.createElement('canvas'), g = c.getContext('2d'), i, x, y; c.width = W; c.height = H;
    var hue = function (k) { return S.col(k / 6, 1); }, u = Math.max(26, Math.min(W, H) / 14);
    g.fillStyle = '#5b5b66'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.beginPath();
    for (x = W / 2 % u; x < W; x += u) { g.moveTo(x, 0); g.lineTo(x, H); } for (y = H / 2 % u; y < H; y += u) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
    for (i = 0; i < Math.ceil(W / u); i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(i * u, 0, u, u * 0.7); g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(i * u, H - u * 0.7, u, u * 0.7); }
    var R = Math.min(W * 0.47, H * 0.43), cx = W / 2, cy = H / 2;
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    for (i = 0; i < 7; i++) { g.fillStyle = hue(i); g.fillRect(cx - R + i * R * 2 / 7, cy - R, R * 2 / 7 + 1, R * 0.95); }
    for (i = 0; i < 12; i++) { g.fillStyle = 'hsl(0,0%,' + i * 9 + '%)'; g.fillRect(cx - R + i * R / 6, cy - R * 0.05, R / 6 + 1, R * 0.3); }
    g.fillStyle = '#000'; g.fillRect(cx - R, cy + R * 0.25, R * 2, R * 0.27); g.fillStyle = '#fff'; g.font = '700 ' + R * 0.2 + 'px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NO SIGNAL', cx, cy + R * 0.39);
    for (i = 0; i < 60; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(cx - R + R * 2 * (1 - Math.pow(1 - i / 60, 1.6)), cy + R * 0.52, R / 12, R * 0.24); }
    for (i = 0; i < 4; i++) { g.fillStyle = hue(6 - i); g.fillRect(cx - R + i * R / 2, cy + R * 0.76, R / 2 + 1, R * 0.3); }
    g.restore(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    S.card = c;
    S.rgb3 = ['#ff0000', '#00ff00', '#0000ff'].map(function (k) { var q = document.createElement('canvas'), z = q.getContext('2d'); q.width = W; q.height = H; z.drawImage(c, 0, 0); z.globalCompositeOperation = 'multiply'; z.fillStyle = k; z.fillRect(0, 0, W, H); return q; });
    S.fresh = true;
  },

  init: function (S) { S.crash = 0; S.roll = 0; S.tears = []; VIZ.paint(S); },
  tap: function (S, x, y) { S.crash = 1; S.cx = x; S.cy = y; },
  beat: function (S, n) {
    if (n % 4 && Math.random() > 0.35) return;
    for (var i = 0; i < 3; i++) S.tears.push({ y: rand(0, S.H), h: rand(4, S.H * 0.12), x: rand(-1, 1) * S.W * 0.16, s: rand(3, 26), life: rand(0.06, 0.3) });
  },
  // One strip of the card with its three colours pulled apart.
  split: function (S, x, y, w, h, dx, s) {
    var g = S.g; x = Math.max(0, x | 0); y = Math.max(0, y | 0); w = Math.min(S.W - x, w | 0); h = Math.min(S.H - y, h | 0); if (w < 1 || h < 1) return;
    g.save(); g.beginPath(); g.rect(x + (w < S.W ? dx : 0), y, w, h); g.clip(); g.fillStyle = '#000'; g.fillRect(0, y, S.W, h); g.globalCompositeOperation = 'lighter';
    for (var c = 0; c < 3; c++) { var o = dx + (c - 1) * s; g.drawImage(S.rgb3[c], 0, y, S.W, h, o, y, S.W, h); if (o > 0) g.drawImage(S.rgb3[c], 0, y, S.W, h, o - S.W, y, S.W, h); else if (o < 0) g.drawImage(S.rgb3[c], 0, y, S.W, h, o + S.W, y, S.W, h); }
    g.restore();
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, p = S.p, i, c = g.canvas, k = c.width / W, U = Math.min(W, H), calm = S.calm ? 0.3 : 1, speed = Math.hypot(p.vx, p.vy);
    if (S.fresh || S.wide !== c.width) { g.drawImage(S.card, 0, 0, W, H); S.fresh = false; S.wide = c.width; }
    S.crash *= Math.exp(-dt * 1.5);

    // Healing: clean blocks of the card return at random.
    var b = Math.round(U / 18), heal = Math.ceil(W * H / (b * b) * dt * (0.95 - S.crash * 0.8));
    for (i = 0; i < heal; i++) { var x = (rand(0, W) / b | 0) * b, y = (rand(0, H) / b | 0) * b, w = b * (1 + (Math.random() * 4 | 0)); g.drawImage(S.card, x, y, w, b, x, y, w, b); }

    // Datamosh: blocks under the hand are dragged along by its movement and smear over the picture.
    var pull = Math.min(110, 12 + speed * 0.05), a = Math.atan2(p.vy, p.vx), n = Math.min(46, 6 + speed * 0.045) * p.power;
    for (i = 0; i < n; i++) {
      var r = U * 0.26 * Math.sqrt(Math.random()), q = rand(0, TAU), bw = b * (1 + (Math.random() * 3 | 0)), sx = ((p.x + Math.cos(q) * r) / b | 0) * b, sy = ((p.y + Math.sin(q) * r) / b | 0) * b; if (sx < 0 || sy < 0 || sx + bw > W || sy + b > H) continue;
      g.drawImage(c, sx * k, sy * k, bw * k, b * k, sx + Math.cos(a) * pull * rand(0.3, 1), sy + Math.sin(a) * pull * rand(0.3, 1), bw, b);
    }
    // Stuck lines: one column of pixels stretched sideways.
    if (speed > 60 || Math.random() < 0.05) for (i = 0; i < 2; i++) { var hx = clamp(p.x + rand(-60, 60), 0, W - 2), hy = clamp(p.y + rand(-U * 0.2, U * 0.2), 0, H - 9), hh = rand(3, 26), len = rand(0.1, 0.6) * W; g.drawImage(c, hx * k, hy * k, 1, hh * k, p.vx < 0 ? hx - len : hx, hy, len, hh); }
    VIZ.split(S, p.x - U * 0.2, p.y - rand(10, U * 0.13), U * 0.4, rand(8, U * 0.1), rand(-1, 1) * (12 + speed * 0.03), 5 + speed * 0.012);

    S.tears = S.tears.filter(function (o) { o.life -= dt; VIZ.split(S, 0, o.y, W, o.h, o.x * calm, o.s); return o.life > 0; });
    if (S.crash > 0.06) {
      // The crash: whole bands slide, a rolling bar passes, blocks of raw data spill out of the tapped place.
      for (i = 0; i < 5; i++) { var ty = rand(0, H), th = rand(6, H * 0.16); VIZ.split(S, 0, ty, W, th, rand(-1, 1) * W * 0.4 * S.crash * calm, 40 * S.crash); }
      S.roll = (S.roll + dt * 1.7) % 1; g.drawImage(c, 0, 0, c.width, c.height * 0.9, 0, H * 0.03 * S.crash, W, H * 0.9);
      for (i = 0; i < 60 * S.crash; i++) { var d = U * 0.7 * Math.pow(Math.random(), 0.7) * (1.3 - S.crash), z = rand(0, TAU), m = b * (Math.random() < 0.3 ? 1 : 0.5); g.fillStyle = Math.random() < 0.3 ? '#000' : S.col((Math.random() * 7 | 0) / 6, 1); g.fillRect(((S.cx + Math.cos(z) * d * 1.5) / m | 0) * m, ((S.cy + Math.sin(z) * d) / m | 0) * m, m * (1 + (Math.random() * 4 | 0)), m * 0.5); }
    }
    // The pointer is a cross-hair of inverted colour.
    g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(p.x - 22, p.y - 2, 44, 4); g.fillRect(p.x - 2, p.y - 22, 4, 44); g.globalCompositeOperation = 'source-over';
  }
};
