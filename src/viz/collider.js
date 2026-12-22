/* Collider: ink on white paper. Particles curl through a magnet and leave their tracks; a tap smashes two beams together. */
var VIZ = {
  colors: ['#1B2BFF', '#FF2B4E', '#00A884', '#FF8A00', '#7A1FD6'],
  bg: '#F3F4F8',
  flat: true,
  glow: 0,

  // Psytrance, 145 beats a minute: a galloping bass and a lead that climbs with the hand.
  scale: [220, 233.1, 277.2, 293.7, 329.6, 349.2, 415.3, 440, 466.2, 554.4, 587.3, 659.3, 698.5, 830.6, 880],
  sound: {
    bpm: 145,
    drone: { notes: [55, 110, 116.5], cut: 130, open: 9, gain: 0.13, q: 6 },
    step: function (A, S, n, w) {
      var s = n % 4, bar = n >> 4, root = (bar % 8) === 7 ? 58.3 : 55;
      if (s === 0) A.kick(w, 1, 210); else A.tone(root, { type: 'sawtooth', cut: 900 + S.energy * 900, cutTo: 100, q: 3, attack: 0.002, decay: 0.085, gain: 0.46, wait: w, hall: 0 });
      if (s === 2) A.hat(w, 0.9, true); if (n % 8 === 4) A.clap(w, 0.6);
      var i = clamp(Math.round((1 - S.p.y / S.H) * 11) + [0, 3, 1, 4, 2, 0, 3, 1][(n + (bar % 3)) % 8], 0, 14);
      if ((n * 7 + bar) % 8 < 5) A.tone(VIZ.scale[i], { type: 'sawtooth', cut: 800 + S.p.x / S.W * 6500, cutTo: 500, q: 11, attack: 0.002, decay: 0.09, gain: 0.11, wait: w, pan: Math.sin(n * 0.8) * 0.7, pump: true, hall: 0.12, echo: 0.35 });
    },
    tap: function (A, S, pan) {
      for (var i = 0; i < 9; i++) A.tone(3200 * Math.pow(0.8, i), { to: 120, attack: 0.001, decay: 0.3 + i * 0.04, gain: 0.11, wait: i * 0.012, pan: (i % 2 ? -1 : 1) * i * 0.1, hall: 0.6, echo: 0.3 });
      A.tone(120, { to: 28, attack: 0.002, decay: 0.9, gain: 0.8, hall: 0.4 }); A.noise({ filter: 'highpass', cut: 5000, attack: 0.001, decay: 0.7, gain: 0.25, pan: pan, hall: 0.6 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.8, 1 + S.energy * 0.04); }
  },

  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.fly = []; S.hits = []; S.flash = []; S.dim = 0; S.film = document.createElement('canvas'); S.film.width = S.W * 1.5; S.film.height = S.H * 1.5; S.fx = S.film.getContext('2d'); S.fx.scale(1.5, 1.5); S.fx.lineCap = 'round'; S.bars = new Float32Array(96);
    for (var i = 0; i < 3; i++) VIZ.smash(S, S.W * rand(0.25, 0.75), S.H * rand(0.25, 0.7), 26); for (i = 0; i < 90; i++) VIZ.move(S, 0.016);
  },
  spray: function (S, x, y, a, v, tone) { S.fly.push({ x: x, y: y, a: a, v: v, q: (Math.random() < 0.5 ? -1 : 1) * rand(0.4, 1), loss: rand(0.35, 1.5), tone: tone, w: rand(1, 2.9), kind: Math.random() * 5 | 0, d: 0, gen: 0 }); },
  smash: function (S, x, y, n) {
    var jets = [rand(0, TAU), rand(0, TAU), rand(0, TAU)], i; for (i = 0; i < n; i++) { var j = i % 4; VIZ.spray(S, x, y, j < 3 ? jets[j] + rand(-0.24, 0.24) : rand(0, TAU), S.unit * rand(0.35, 1.5), (Math.random() * 5 | 0) / 4); }
    jets.forEach(function (a) { for (i = -5; i < 6; i++) S.bars[(Math.round(a / TAU * 96) + i + 96) % 96] += rand(0.2, 1) * (1 - Math.abs(i) / 6); }); S.flash.push({ x: x, y: y, age: 0 });
  },
  tap: function (S, x, y) { VIZ.smash(S, x, y, S.preview ? 44 : 90); if (S.fly.length > 260) S.fly.splice(0, S.fly.length - 260); },
  beat: function (S, n) { if (n % 4 === 0) for (var i = 0; i < 3; i++) VIZ.spray(S, S.p.x, S.p.y, rand(0, TAU), S.unit * rand(0.3, 0.9), (n / 4 % 5) / 4); },

  // A charged particle flies in a circle that tightens as it loses speed: that is the spiral.
  move: function (S, dt) {
    var x = S.fx, U = S.unit, born = []; S.fly = S.fly.filter(function (f) {
      var ox = f.x, oy = f.y, k = 3; x.strokeStyle = S.col(f.tone, 0.9); x.lineWidth = f.w; x.beginPath(); x.moveTo(ox, oy);
      while (k--) { var h = dt / 3; f.a += f.q * (1.1 * U / (f.v + U * 0.02)) * h * 2.4; f.v *= Math.exp(-f.loss * h); f.x += Math.cos(f.a) * f.v * h; f.y += Math.sin(f.a) * f.v * h; x.lineTo(f.x, f.y); }
      f.d += f.v * dt;
      if (f.kind === 1) { if ((f.d / 9 | 0) % 2) x.stroke(); }
      else if (f.kind === 2) { x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(f.x, f.y, f.w * 0.9, 0, TAU); if ((f.d / 5 | 0) !== f.dot) { f.dot = f.d / 5 | 0; x.fill(); } }
      else x.stroke();
      if (f.gen < 2 && Math.random() < dt * 0.35) { born.push([f.x, f.y, f.a + 0.35, f.v * 0.7, f.gen + 1], [f.x, f.y, f.a - 0.35, f.v * 0.7, f.gen + 1]); x.fillStyle = '#10121c'; x.beginPath(); x.arc(f.x, f.y, 3, 0, TAU); x.fill(); return false; }
      if (f.v < U * 0.03) { x.fillStyle = S.col(f.tone, 1); x.beginPath(); x.arc(f.x, f.y, f.w + 1, 0, TAU); x.fill(); return false; } return f.x > -99 && f.y > -99 && f.x < S.W + 99 && f.y < S.H + 99;
    });
    if (S.fly.length < 240) born.forEach(function (b) { VIZ.spray(S, b[0], b[1], b[2], b[3], (Math.random() * 5 | 0) / 4); S.fly[S.fly.length - 1].gen = b[4]; });
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, p = S.p, t = S.t, i, k, x = S.fx, calm = S.calm ? 0.4 : 1; g.clearRect(0, 0, W, H);
    S.dim += dt; if (S.dim > 0.09) { x.globalCompositeOperation = 'destination-out'; x.fillStyle = 'rgba(0,0,0,' + (S.dim * 0.55).toFixed(3) + ')'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; S.dim = 0; }
    var speed = Math.hypot(p.vx, p.vy); S.debt = Math.min(4, (S.debt || 0) + speed * dt / 26); while (S.debt > 1 && S.fly.length < 230) { S.debt--; VIZ.spray(S, p.x, p.y, Math.atan2(p.vy, p.vx) + rand(-0.9, 0.9), U * 0.2 + speed * rand(0.2, 0.7), (Math.random() * 5 | 0) / 4); }
    VIZ.move(S, dt * calm);

    // The detector: polygons inside polygons, turning against one another around the hand.
    var cx = W / 2 + (p.x - W / 2) * 0.12, cy = H * 0.48 + (p.y - H / 2) * 0.12; g.lineJoin = 'round';
    [0.13, 0.2, 0.34, 0.37, 0.52, 0.55, 0.74, 1].forEach(function (r, n) { var sides = [6, 8, 12, 12, 16, 16, 24, 32][n], a0 = t * 0.05 * (n % 2 ? 1 : -1) * calm + n, rr = r * U * 0.86; g.strokeStyle = 'rgba(16,18,40,' + (n % 3 ? 0.16 : 0.34) + ')'; g.lineWidth = n % 3 ? 1 : 1.6; g.beginPath(); for (i = 0; i <= sides; i++) g.lineTo(cx + Math.cos(a0 + i / sides * TAU) * rr, cy + Math.sin(a0 + i / sides * TAU) * rr); if (n % 2) for (i = 0; i < sides; i++) { var a = a0 + i / sides * TAU; g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); g.lineTo(cx + Math.cos(a) * rr * 0.94, cy + Math.sin(a) * rr * 0.94); } g.stroke(); });
    for (i = 0; i < 96; i++) { S.bars[i] *= Math.exp(-dt * 0.9); var h = Math.min(1.6, S.bars[i]) * U * 0.13 * (1 + S.pulse * 0.2) + 2, a1 = i / 96 * TAU, r0 = U * 0.475; g.fillStyle = S.col((i % 5) / 4, 0.92); g.save(); g.translate(cx, cy); g.rotate(a1); g.fillRect(r0, -U * 0.011, h, U * 0.022); g.restore(); }
    g.globalCompositeOperation = 'multiply'; g.drawImage(S.film, 0, 0, W, H); g.globalCompositeOperation = 'source-over';
    S.fly.forEach(function (f) { g.fillStyle = S.col(f.tone, 1); g.beginPath(); g.arc(f.x, f.y, f.w + 1.3, 0, TAU); g.fill(); });
    // Two beams racing at each other along the hand's height.
    g.strokeStyle = 'rgba(16,18,40,.5)'; g.lineWidth = 1; g.setLineDash([3, 7]); g.lineDashOffset = -t * 90; g.beginPath(); g.moveTo(0, p.y); g.lineTo(p.x, p.y); g.stroke(); g.lineDashOffset = -t * 90; g.beginPath(); g.moveTo(W, p.y); g.lineTo(p.x, p.y); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#10121c'; g.beginPath(); g.arc(p.x, p.y, 5 + S.pulse * 5, 0, TAU); g.fill();
    S.flash = S.flash.filter(function (f) { f.age += dt; var e = f.age / 0.7; if (e > 1) return false; for (k = 0; k < 3; k++) { g.strokeStyle = S.col(k / 2, 1 - e); g.lineWidth = 7 * (1 - e); g.beginPath(); g.arc(f.x, f.y, U * (0.05 + smooth(e) * (0.24 + k * 0.12)), 0, TAU); g.stroke(); } g.strokeStyle = 'rgba(16,18,28,' + (1 - e).toFixed(2) + ')'; g.lineWidth = 2; g.beginPath(); for (k = 0; k < 30; k++) { var a = k * 2.4, r = U * smooth(e) * (0.1 + 0.2 * (k % 4) / 3); g.moveTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r); g.lineTo(f.x + Math.cos(a) * (r + U * 0.05 * (1 - e)), f.y + Math.sin(a) * (r + U * 0.05 * (1 - e))); } g.stroke(); return true; });
  }
};
