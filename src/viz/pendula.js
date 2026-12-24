/* Pendula: double pendulums, the simplest machine nobody can predict. Five of them hang from five fingers and paint on paper. */
var VIZ = {
  multi: true,
  colors: ['#E5362B', '#1746C7', '#F5B700', '#0E8A6A', '#F27BA5'],
  bg: '#F4EDDD',
  flat: true,
  glow: 0,

  // Wooden ambient, 84 beats a minute: warm pads, and a kalimba struck by the pendulums themselves, never twice in the same order.
  scale: [174.6, 196, 220, 261.6, 293.7, 349.2, 392, 440, 523.3, 587.3, 698.5, 784],
  chords: [[87.3, 174.6, 220, 261.6], [73.4, 146.8, 220, 261.6], [116.5, 174.6, 233.1, 293.7], [98, 146.8, 196, 293.7]],
  sound: {
    bpm: 84,
    drone: { notes: [87.3, 130.8], cut: 200, open: 5, gain: 0.12, type: 'triangle' },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 5) % 4], s = n % 16, L = S.level;
      if (n % 32 === 0) A.chord(c, { type: 'triangle', cut: 900, cutTo: 400, attack: 1.4, decay: 5.5, gain: 0.075, wait: w, hall: 0.9, dry: 0.6, fat: 6 });
      if (L > 1.8 && (s === 0 || s === 7 || s === 10)) A.tone(c[0], { attack: 0.01, decay: 0.7, gain: 0.32, wait: w, hall: 0.15 });
      if (L > 2.6 && s % 4 === 2) A.noise({ filter: 'bandpass', cut: 3400, q: 3, attack: 0.012, decay: 0.05, gain: 0.12, wait: w, pan: s % 8 ? 0.4 : -0.4, hall: 0.2 });
      if (L > 3.5 && [0, 3, 6, 8, 11, 14].indexOf(s) >= 0) A.tone(s % 8 ? 330 : 247, { to: 190, attack: 0.001, decay: 0.07, gain: 0.2, wait: w, pan: Math.sin(n) * 0.5, hall: 0.3 });
      if (L > 4.4 && s % 8 === 0) A.kick(w, 0.5, 110);
    },
    tap: function (A, S, pan) {
      A.noise({ cut: 1400, cutTo: 300, attack: 0.002, decay: 0.16, gain: 0.6, pan: pan, hall: 0.2 });          // wet paint
      A.tone(150, { to: 60, attack: 0.002, decay: 0.2, gain: 0.5, pan: pan, hall: 0.1 });
      A.tone(VIZ.scale[S.slot * 2 + 1], { type: 'triangle', fm: 0.5, ratio: 5.4, attack: 0.002, decay: 1.1, gain: 0.22, pan: pan, hall: 0.6, echo: 0.4 });
    },
    burst: function (A, S, k) {
      for (var i = 0; i < 12; i++) A.tone(VIZ.scale[11 - i], { type: 'triangle', fm: 0.5, ratio: 5.4, attack: 0.002, decay: 0.9, gain: 0.15 * k, wait: i * 0.05 + rand(0, 0.03), pan: rand(-0.8, 0.8), hall: 0.6, echo: 0.4 });
      A.noise({ cut: 2600, cutTo: 200, attack: 0.004, decay: 0.5, gain: 0.7 * k, hall: 0.5 });
    },
    live: function (A, S) { A.shape(0.15 + S.energy * 0.5, 1 + S.grip * 0.25); }
  },
  strike: function (S, o, speed) {
    if (!S.snd || S.p.auto || S.t - o.rang < 0.14) return;
    o.rang = S.t;
    S.snd.tone(VIZ.scale[(o.i * 2 + (speed * 4 | 0)) % 12], { type: 'triangle', fm: 0.4, ratio: 5.4, attack: 0.002, decay: 0.8, gain: 0.07 + 0.1 * Math.min(1, speed), pan: S.pan(o.x2), hall: 0.55, echo: 0.3 });
  },

  init: function (S) {
    var U = S.unit = Math.min(S.W, S.H), k = S.fk = S.preview ? 1 : 1.5;
    S.film = document.createElement('canvas'); S.film.width = S.W * k; S.film.height = S.H * k; S.fx = S.film.getContext('2d'); S.fx.scale(k, k); S.fx.lineCap = S.fx.lineJoin = 'round'; S.dry = 0;
    S.pens = [0, 1, 2, 3, 4].map(function (i) {
      var x = S.W * (i + 0.5) / 5, y = S.H * (0.3 + 0.08 * (i % 2)), a = U * (0.17 + 0.03 * (i % 3)), b = U * (0.13 + 0.035 * ((i * 2) % 3)), q = rand(0, TAU), r = rand(0, TAU);
      return { i: i, px: x, py: y, hx: x, hy: y, a: a, b: b, x1: x + Math.cos(q) * a, y1: y + Math.sin(q) * a, x2: x + Math.cos(q) * a + Math.cos(r) * b, y2: y + Math.sin(q) * a + Math.sin(r) * b, vx1: 0, vy1: 0, vx2: rand(-900, 900), vy2: 0, wide: 5, rang: 0, tone: i / 4, was: 0 };
    });
  },
  /* A splash of paint: one uneven blot, thrown drops and runs. */
  splat: function (S, x, y, tone, size, dirX, dirY) {
    var f = S.fx, n = 9 + (Math.random() * 6 | 0), i, a, r; f.fillStyle = S.col(tone, 1); f.beginPath();
    for (i = 0; i <= n; i++) { a = i / n * TAU; r = size * (i % n ? rand(0.6, 1.15) : 0.9); var b = a - Math.PI / n, q = r * 1.3; if (i) f.quadraticCurveTo(x + Math.cos(b) * q, y + Math.sin(b) * q, x + Math.cos(a) * r, y + Math.sin(a) * r); else f.moveTo(x + r, y); }
    f.fill();
    for (i = 0; i < 16; i++) { a = rand(0, TAU); r = size * rand(1.2, 3.6); var s = size * rand(0.04, 0.2), ex = x + Math.cos(a) * r + (dirX || 0) * r, ey = y + Math.sin(a) * r + (dirY || 0) * r; f.beginPath(); f.ellipse(ex, ey, s * rand(1, 2.4), s, Math.atan2(ey - y, ex - x), 0, TAU); f.fill(); }
  },
  kick: function (S, x, y, power) {
    S.pens.forEach(function (o) { var dx = o.x2 - x, dy = o.y2 - y, d = Math.hypot(dx, dy) + 30, k = power * S.unit * S.unit / (d + S.unit * 0.3) / d; o.vx2 += dx * k; o.vy2 += dy * k; o.vx1 -= dy * k * 0.5; o.vy1 += dx * k * 0.5; });
  },
  tap: function (S, x, y) { VIZ.splat(S, x, y, S.slot / 4, S.unit * rand(0.025, 0.05)); VIZ.kick(S, x, y, 2.4); },
  burst: function (S, x, y, k) { VIZ.kick(S, x, y, 5 * k); S.pens.forEach(function (o) { var d = Math.hypot(o.x2 - x, o.y2 - y) || 1; VIZ.splat(S, o.x2, o.y2, o.tone, S.unit * 0.05 * k, (o.x2 - x) / d, (o.y2 - y) / d); }); },

  swing: function (S, o, h, tx, ty, short) {
    var q = 1 - Math.exp(-h * 14), G = S.unit * 3.4 * (S.calm ? 0.4 : 1), a = o.a * short, b = o.b * short;
    o.px += (tx - o.px) * q; o.py += (ty - o.py) * q;
    var x1 = o.x1, y1 = o.y1, x2 = o.x2, y2 = o.y2;
    o.vy1 += G * h; o.vy2 += G * h;
    o.x1 += o.vx1 * h; o.y1 += o.vy1 * h; o.x2 += o.vx2 * h; o.y2 += o.vy2 * h;
    for (var i = 0; i < 5; i++) {
      var dx = o.x1 - o.px, dy = o.y1 - o.py, d = Math.hypot(dx, dy) || 1; o.x1 = o.px + dx / d * a; o.y1 = o.py + dy / d * a;
      dx = o.x2 - o.x1; dy = o.y2 - o.y1; d = Math.hypot(dx, dy) || 1; var e = (d - b) / d; o.x1 += dx * e * 0.42; o.y1 += dy * e * 0.42; o.x2 -= dx * e * 0.58; o.y2 -= dy * e * 0.58;
    }
    o.vx1 = (o.x1 - x1) / h; o.vy1 = (o.y1 - y1) / h; o.vx2 = (o.x2 - x2) / h; o.vy2 = (o.y2 - y2) / h;
    var v = Math.hypot(o.vx2, o.vy2), most = S.unit * 7; if (v > most) { o.vx2 *= most / v; o.vy2 *= most / v; }
    // The machine must never come to rest: a tired pendulum gets a push the way it is already going.
    if (v < S.unit * 1.5) { var k = 1 + h * 1.4; o.vx2 = o.vx2 * k + (o.i % 2 ? 1 : -1) * S.unit * 0.5 * h; o.vy2 *= k; }
  },

  frame: function (S, dt) {
    var g = S.g, f = S.fx, W = S.W, H = S.H, U = S.unit, t = S.t, i;
    // Old paint sinks slowly into the paper.
    S.dry += dt; if (S.dry > 0.2) { S.dry = 0; f.globalCompositeOperation = 'destination-out'; f.fillStyle = 'rgba(0,0,0,.035)'; f.fillRect(0, 0, W, H); f.globalCompositeOperation = 'source-over'; }
    S.pens.forEach(function (o) {
      var hand = S.f.filter(function (q) { return q.slot === o.i && !q.gone; })[0], tx = hand ? hand.x : o.hx + Math.sin(t * 0.5 + o.i * 1.3) * W * 0.05, ty = hand ? hand.y : o.hy + Math.sin(t * 0.37 + o.i) * H * 0.05, x = o.x2, y = o.y2, x1 = o.x1, y1 = o.y1, mx = o.mx === undefined ? x : o.mx, my = o.my === undefined ? y : o.my;
      if (S.grip > 0.05) { tx = mix(tx, S.cx, S.grip * 0.7); ty = mix(ty, S.cy, S.grip * 0.7); }
      for (i = 0; i < 4; i++) VIZ.swing(S, o, dt / 4, tx, ty, 1 - S.grip * 0.62);
      var v = Math.hypot(o.vx2, o.vy2) / U, want = clamp(U * 0.05 / (0.7 + v), 1.5, U * 0.05); o.wide += (want - o.wide) * 0.25;
      var nx = (x + o.x2) / 2, ny = (y + o.y2) / 2;
      f.strokeStyle = S.col(o.tone, 1); f.lineWidth = o.wide; f.beginPath(); f.moveTo(mx, my); f.quadraticCurveTo(x, y, nx, ny); f.stroke(); o.mx = nx; o.my = ny;
      f.strokeStyle = 'rgba(20,18,24,.5)'; f.lineWidth = 1; f.beginPath(); f.moveTo(x1, y1); f.lineTo(o.x1, o.y1); f.stroke();
      if (v > 4.5 && Math.random() < dt * 14) { f.fillStyle = S.col(o.tone, 1); f.beginPath(); f.arc(o.x2 + o.vx2 * rand(0.01, 0.05), o.y2 + o.vy2 * rand(0.01, 0.05), rand(1, U * 0.009), 0, TAU); f.fill(); }
      var side = o.x2 > o.x1 ? 1 : -1; if (side !== o.was && o.y2 > o.y1) VIZ.strike(S, o, v / 5); o.was = side;
    });

    g.clearRect(0, 0, W, H); g.drawImage(S.film, 0, 0, W, H); g.lineCap = 'round';
    // The machines stand above the paper, so they throw a shadow on it.
    [1, 0].forEach(function (shade) {
      g.save(); if (shade) g.translate(U * 0.016, U * 0.024);
      S.pens.forEach(function (o) {
        var ink = shade ? 'rgba(60,40,20,.16)' : '#17151c', r = U * 0.032;
        g.strokeStyle = ink; g.lineWidth = Math.max(3, U * 0.011); g.beginPath(); g.moveTo(o.px, o.py); g.lineTo(o.x1, o.y1); g.lineTo(o.x2, o.y2); g.stroke();
        g.fillStyle = ink; g.beginPath(); g.arc(o.x1, o.y1, r * 0.62, 0, TAU); g.fill();
        g.beginPath(); g.arc(o.px, o.py, r * 0.8, 0, TAU); g.fill();
        g.fillStyle = shade ? ink : S.col(o.tone, 1); g.beginPath(); g.arc(o.x2, o.y2, r, 0, TAU); g.fill();
        if (shade) return;
        g.fillStyle = '#F4EDDD'; g.beginPath(); g.arc(o.px, o.py, r * 0.4, 0, TAU); g.fill();
        g.fillStyle = '#17151c'; g.beginPath(); g.arc(o.x2, o.y2, r, Math.atan2(o.y2 - o.y1, o.x2 - o.x1), Math.atan2(o.y2 - o.y1, o.x2 - o.x1) + Math.PI); g.fill();
      });
      g.restore();
    });
  }
};
