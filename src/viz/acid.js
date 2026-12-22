/* Acid: a chequered floor that will not lie flat, and too many smiling faces. A tap melts the floor and multiplies them. */
var VIZ = {
  colors: ['#FFE600', '#FF4FC3', '#19F5A0', '#4B5BFF'],
  bg: '#0a0a0a',
  flat: true,
  glow: 0.14,

  // Acid house, 124 beats a minute. The hand holds the two knobs of the silver box: height is cutoff, side is resonance.
  line: [55, 55, 110, 0, 65.4, 55, 0, 130.8, 55, 82.4, 0, 110, 98, 55, 164.8, 0],
  sound: {
    bpm: 124,
    drone: { notes: [55, 82.4], type: 'triangle', cut: 140, open: 4, gain: 0.14 },
    step: function (A, S, n, w) {
      var s = n % 16, hz = VIZ.line[(s + (n >> 5) * 3) % 16], open = 1 - S.p.y / S.H, last = S.was || 55;
      if (s % 4 === 0) A.kick(w, 0.95, 160);
      if (s % 4 === 2) A.hat(w, 0.9, true); if (s % 2) A.hat(w, 0.35);
      if (s === 4 || s === 12) A.clap(w, 0.75);
      if (n % 32 > 27) A.tone(300 + (n % 4) * 60, { to: 140, attack: 0.001, decay: 0.1, gain: 0.3, wait: w, hall: 0.1 });
      if (!hz) return;
      var loud = s % 3 === 0 ? 1.5 : 1;
      A.tone(s % 5 === 2 ? last : hz, { to: hz, glide: 0.3, type: (n >> 6) % 2 ? 'square' : 'sawtooth', cut: (260 + open * open * 5200) * loud, cutTo: 130 + open * 300, q: 9 + S.p.x / S.W * 15, attack: 0.002, decay: s % 5 === 1 ? 0.26 : 0.15, gain: 0.2 * loud, wait: w, hall: 0.06, echo: 0.22 });
      S.was = hz;
    },
    tap: function (A, S, pan) {
      A.tone(110, { to: 1760, type: 'sawtooth', cut: 300, cutTo: 9000, q: 20, attack: 0.03, decay: 0.5, gain: 0.16, pan: pan, hall: 0.3, echo: 0.5 });
      A.tone(880, { to: 110, type: 'square', cut: 7000, cutTo: 150, q: 18, attack: 0.01, decay: 0.8, gain: 0.14, wait: 0.42, pan: -pan, hall: 0.4, echo: 0.5 });
      for (var i = 0; i < 5; i++) A.tone(420 + i * 140, { to: 900 + i * 160, attack: 0.002, decay: 0.07, gain: 0.2, wait: i * 0.07, pan: rand(-0.7, 0.7), hall: 0.3 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.6); }
  },

  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.waves = []; S.faces = []; S.shift = 0;
    for (var i = 0; i < (S.preview ? 6 : 9); i++) VIZ.face(S, rand(0, S.W), rand(0, S.H * 0.7), rand(0.045, 0.12));
  },
  face: function (S, x, y, k) { S.faces.push({ x: x, y: y, vx: rand(-200, 200), vy: rand(-200, 100), r: S.unit * k, a: rand(-0.6, 0.6), w: rand(-2, 2), kind: Math.random() * 5 | 0, tone: Math.random() < 0.72 ? 0 : rand(0, 1), squash: 0, age: 0 }); },
  tap: function (S, x, y) {
    S.waves.push({ x: x, y: y, age: 0 }); if (S.waves.length > 4) S.waves.shift();
    for (var i = 0; i < 6; i++) { VIZ.face(S, x, y, rand(0.02, 0.075)); var f = S.faces[S.faces.length - 1], a = rand(0, TAU); f.vx = Math.cos(a) * 520; f.vy = Math.sin(a) * 420 - 280; }
    var max = S.preview ? 14 : 34; if (S.faces.length > max) S.faces.splice(0, S.faces.length - max);
  },
  bend: function (S, x, y, out) {
    var t = S.t * (S.calm ? 0.3 : 1), U = S.unit, p = S.p, dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1, f = Math.exp(-d * d / (U * U * 0.075)) * p.power * (1.1 + S.pulse * 0.35), X = x, Y = y;
    X += dx * f * 0.95; Y += dy * f * 0.95;
    X += Math.sin(y / U * 5.2 + t * 1.1) * U * 0.045 + Math.sin(y / U * 11 - t * 1.9) * U * 0.012; Y += Math.cos(x / U * 4.6 - t * 0.9) * U * 0.05;
    for (var i = 0; i < S.waves.length; i++) { var w = S.waves[i], ex = x - w.x, ey = y - w.y, e = Math.hypot(ex, ey) || 1, q = (e - w.age * U * 0.85) / (U * 0.12), k = Math.sin(q * 3) * Math.exp(-q * q) * U * 0.11 * Math.exp(-w.age * 1.1); X += ex / e * k; Y += ey / e * k; }
    out[0] = X; out[1] = Y;
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, p = S.p, t = S.t, i, j, o = [0, 0], calm = S.calm ? 0.4 : 1;
    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 3; });
    S.shift += dt * 0.35 * calm;
    var c = U / (S.preview ? 9 : 13), pad = 4, nx = Math.ceil(W / c) + pad * 2, ny = Math.ceil(H / c) + pad * 2, sx = S.shift % 2 * c, pts = new Float32Array((nx + 1) * (ny + 1) * 2);
    for (j = 0; j <= ny; j++) for (i = 0; i <= nx; i++) { VIZ.bend(S, (i - pad) * c + sx, (j - pad) * c, o); var k = (j * (nx + 1) + i) * 2; pts[k] = o[0]; pts[k + 1] = o[1]; }
    g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, W, H);
    // White squares first; a wandering stain of colour turns some of them acid.
    var tones = [[], [], [], [], []];
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { if ((i + j) & 1) continue; var s = Math.sin(i * 0.33 + t * 0.6) + Math.sin(j * 0.41 - t * 0.5) + Math.sin((i + j) * 0.21 + t * 0.35); tones[s > 1.5 ? 1 : s > 0.95 ? 2 : s < -1.5 ? 3 : s < -0.95 ? 4 : 0].push(j * (nx + 1) + i); }
    tones.forEach(function (list, n) {
      g.fillStyle = n ? S.col((n - 1) / 3, 1) : '#f6f3ea'; g.beginPath();
      list.forEach(function (q) { var a = q * 2, b = a + 2, d = (q + nx + 1) * 2, e = d + 2; g.moveTo(pts[a], pts[a + 1]); g.lineTo(pts[b], pts[b + 1]); g.lineTo(pts[e], pts[e + 1]); g.lineTo(pts[d], pts[d + 1]); g.closePath(); });
      g.fill();
    });

    S.faces.forEach(function (f, n) {
      f.age += dt; f.vy += 520 * dt * calm; f.a += f.w * dt * calm; if (f.kind === 3) f.a *= Math.exp(-dt * 5); f.squash *= Math.exp(-dt * 7);
      var dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy) || 1, near = U * 0.2 + f.r; if (d < near) { f.vx += dx / d * (near - d) * 26 * dt; f.vy += dy / d * (near - d) * 34 * dt; }
      f.x += f.vx * dt * calm; f.y += f.vy * dt * calm;
      if (f.x < f.r) { f.x = f.r; f.vx = Math.abs(f.vx); f.w = -f.w; } if (f.x > W - f.r) { f.x = W - f.r; f.vx = -Math.abs(f.vx); f.w = -f.w; } if (f.y < f.r) { f.y = f.r; f.vy = Math.abs(f.vy) * 0.6; }
      var floor = H * 0.86 - f.r + (n % 3) * U * 0.05; if (f.y > floor) { f.y = floor; f.vy = -rand(480, 860) * Math.sqrt(U / 700); f.squash = 1; f.w = rand(-3, 3); if (Math.abs(f.vx) < 60) f.vx = rand(-220, 220); }
      var r = f.r * smooth(f.age * 5 + 0.2), sq = 1 - f.squash * 0.35 + S.pulse * 0.07; g.save(); g.translate(f.x, f.y);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(r * 0.16, r * 0.2, r / sq, r * sq, 0, 0, TAU); g.fill();
      g.scale(1 / sq, sq); g.rotate(f.a); g.lineWidth = Math.max(2, r * 0.085); g.strokeStyle = '#0a0a0a'; g.lineCap = g.lineJoin = 'round'; g.fillStyle = S.col(f.tone, 1);
      g.beginPath(); g.arc(0, 0, r, 0, TAU);
      if (f.kind === 3) { // melting
        g.fill(); g.stroke(); g.beginPath(); g.moveTo(-r * 0.93, r * 0.35); for (i = 0; i < 4; i++) { var x0 = r * (-0.93 + i * 0.465), l = r * (0.75 + 0.55 * Math.abs(Math.sin(t * 1.3 + i * 2 + n))); g.bezierCurveTo(x0, r * 0.5 + l, x0 + r * 0.33, r * 0.5 + l, x0 + r * 0.36, r * 0.93 - Math.abs(i - 1.5) * r * 0.2); g.lineTo(x0 + r * 0.465, r * 0.92 - Math.abs(i - 1) * r * 0.2); } g.lineTo(r * 0.93, r * 0.35); g.fill();
      } else { g.fill(); g.stroke(); }
      g.fillStyle = '#0a0a0a'; var look = Math.atan2(p.y - f.y, p.x - f.x) - f.a, ex = Math.cos(look) * r * 0.06, ey = Math.sin(look) * r * 0.06;
      if (f.kind === 1) { g.beginPath(); for (i = -1; i < 2; i += 2) { g.moveTo(i * r * 0.32 - r * 0.13, -r * 0.43); g.lineTo(i * r * 0.32 + r * 0.13, -r * 0.13); g.moveTo(i * r * 0.32 + r * 0.13, -r * 0.43); g.lineTo(i * r * 0.32 - r * 0.13, -r * 0.13); } g.stroke(); }
      else if (f.kind === 2) { for (i = -1; i < 2; i += 2) { g.beginPath(); for (j = 0; j < 22; j++) { var q = j * 0.62 + t * 5 * i, v = r * 0.012 * j; g.lineTo(i * r * 0.33 + Math.cos(q) * v, -r * 0.28 + Math.sin(q) * v); } g.stroke(); } }
      else for (i = -1; i < 2; i += 2) { g.beginPath(); g.ellipse(i * r * 0.3 + ex, -r * 0.28 + ey, r * 0.11, r * 0.22 * (Math.sin(t * 0.9 + n * 3) > 0.985 ? 0.1 : 1), 0, 0, TAU); g.fill(); }
      if (f.kind === 4) { g.beginPath(); g.ellipse(0, r * 0.32, r * 0.42, r * (0.2 + S.pulse * 0.22), 0, 0, TAU); g.fill(); g.fillStyle = S.col(0.34, 1); g.beginPath(); g.ellipse(0, r * 0.55, r * 0.22, r * 0.26, 0, 0, TAU); g.fill(); g.stroke(); }
      else { g.beginPath(); g.arc(0, -r * 0.02, r * 0.62, 0.22, Math.PI - 0.22); g.stroke(); g.beginPath(); g.moveTo(-r * 0.7, r * 0.06); g.lineTo(-r * 0.52, r * 0.18); g.moveTo(r * 0.7, r * 0.06); g.lineTo(r * 0.52, r * 0.18); g.stroke(); }
      g.restore();
    });
  }
};
