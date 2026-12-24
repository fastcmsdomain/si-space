/* Fireworks: midnight over a lake. Fingers trail sparks, taps send up shells, and a closed hand gathers all the fire before letting it go. */
var VIZ = {
  multi: true,
  colors: ['#FFC861', '#FF4668', '#5CE1FF', '#B07CFF', '#76FFB0'],
  bg: '#050818',
  flat: true,
  glow: 0.42,

  // Cinematic ambient, 76 beats a minute: open chords, a music box over the water, and every shell with its whistle, boom and crackle.
  chords: [[130.8, 196, 293.7, 329.6], [110, 220, 261.6, 329.6], [87.3, 174.6, 261.6, 392], [98, 196, 246.9, 293.7]],
  sound: {
    bpm: 76,
    drone: { notes: [65.4, 98, 130.8], cut: 230, open: 6, gain: 0.17, wind: 0.03 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 4) % 4], s = n % 16, L = S.level;
      if (s === 0) A.chord(c, { cut: 700 + S.energy * 1800, cutTo: 420, attack: 1, decay: 3.4, gain: 0.05, wait: w, hall: 1, dry: 0.5, fat: 9 });
      if (L > 1.7 && (s === 0 || s === 10)) A.tone(c[0] / 2, { type: 'triangle', attack: 0.02, decay: 1.5, gain: 0.42, wait: w, hall: 0.2 });
      if (L > 2.3 && [0, 3, 6, 10, 12].indexOf(s) >= 0) A.tone(c[(s + (n >> 4)) % 4] * 4, { type: 'triangle', fm: 0.3, ratio: 4, attack: 0.002, decay: 1.3, gain: 0.08, wait: w, pan: Math.sin(n) * 0.7, hall: 0.9, echo: 0.55 });
      if (L > 3.4 && s % 2 === 1) A.tone(c[(n >> 1) % 4] * 2, { type: 'sawtooth', cut: 900 + S.energy * 2500, q: 4, attack: 0.004, decay: 0.14, gain: 0.05, wait: w, pan: Math.cos(n) * 0.6, hall: 0.4, echo: 0.5 });
      if (L > 4.2) { if (s === 0 || s === 8) A.kick(w, 0.6, 110); if (s === 12) A.clap(w, 0.22); }
    },
    tap: function (A, S, pan) {
      var up = 1500 + S.slot * 260; A.tone(up * 0.45, { to: up, attack: 0.04, decay: 0.44, gain: 0.07, pan: pan, hall: 0.5 }); A.noise({ filter: 'bandpass', cut: 900, cutTo: 3200, q: 3, attack: 0.1, decay: 0.36, gain: 0.2, pan: pan, hall: 0.3 });
      VIZ.boom(A, 0.5, pan, 1);
      for (var i = 0; i < 7; i++) A.noise({ filter: 'highpass', cut: 4200, attack: 0.001, decay: 0.025, gain: 0.32, wait: 0.75 + rand(0, 0.8), pan: clamp(pan + rand(-0.4, 0.4), -1, 1), hall: 0.35 });
    },
    burst: function (A, S, k) {
      for (var i = 0; i < 7; i++) VIZ.boom(A, i * 0.13, rand(-0.8, 0.8), 0.55 * k);
      A.chord([261.6, 392, 523.3, 659.3], { cut: 6000, cutTo: 500, attack: 0.01, decay: 3.2, gain: 0.05 * k, hall: 1, echo: 0.3 });
      for (i = 0; i < 12; i++) A.noise({ filter: 'highpass', cut: 5000, attack: 0.001, decay: 0.03, gain: 0.3, wait: 0.6 + rand(0, 1.6), pan: rand(-1, 1), hall: 0.4 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.4 + S.grip * 0.55, 1 + S.grip * 0.5);
      if (S.every(60)) A.noise({ filter: 'highpass', cut: 6000, attack: 0.001, decay: 0.03, gain: 0.1, pan: S.pan(S.p.x), hall: 0.3 });
    }
  },
  boom: function (A, wait, pan, k) { A.tone(105, { to: 32, attack: 0.002, decay: 0.75, gain: 0.8 * k, wait: wait, pan: pan * 0.5, hall: 0.5 }); A.noise({ cut: 1500, cutTo: 120, attack: 0.002, decay: 1.1, gain: 0.6 * k, wait: wait, pan: pan, hall: 1 }); },

  init: function (S) {
    var W = S.W, H = S.H, k = S.preview ? 1 : 1.4, i, x, g; S.unit = Math.min(W, H); S.shore = Math.round(H * 0.77); S.sparks = []; S.rockets = []; S.later = []; S.most = S.preview ? 700 : 2600; S.sky = 0; S.skyTone = 0;
    S.film = document.createElement('canvas'); S.film.width = W * k; S.film.height = H * k; S.fx = S.film.getContext('2d'); S.fx.scale(k, k); S.fx.lineCap = 'round'; S.kf = k;
    // Stars, hills and a small town with its lights on.
    var c = S.town = document.createElement('canvas'); c.width = W * k; c.height = H * k; g = c.getContext('2d'); g.scale(k, k);
    for (i = 0; i < 130; i++) { g.fillStyle = 'rgba(210,220,255,' + rand(0.15, 0.7).toFixed(2) + ')'; g.fillRect(rand(0, W), Math.pow(Math.random(), 1.4) * S.shore, rand(0.7, 1.8), rand(0.7, 1.8)); }
    ['#0a0f26', '#05091a'].forEach(function (tone, j) { g.fillStyle = tone; g.beginPath(); g.moveTo(0, S.shore); for (x = 0; x <= W + 8; x += 8) g.lineTo(x, S.shore - H * (0.1 - j * 0.05) * (0.75 + 0.5 * Math.sin(x / W * 7 + j * 2.4) * Math.sin(x / W * 3 + 1) + 0.12 * Math.sin(x / W * 31))); g.lineTo(W, S.shore); g.fill(); });
    for (x = 0; x < W;) { var w = S.unit * rand(0.018, 0.045), h = S.unit * rand(0.015, 0.06); g.fillStyle = '#04071a'; g.fillRect(x, S.shore - h, w, h); if (Math.random() < 0.3) { g.beginPath(); g.moveTo(x - 1, S.shore - h); g.lineTo(x + w / 2, S.shore - h * 1.6); g.lineTo(x + w + 1, S.shore - h); g.fill(); } for (i = 0; i < 3; i++) if (Math.random() < 0.5) { g.fillStyle = 'rgba(255,205,120,.85)'; g.fillRect(x + w * rand(0.15, 0.75), S.shore - h * rand(0.2, 0.9), 1.8, 2.2); } x += w * rand(1, 1.7); }
    S.lit = document.createElement('canvas'); S.lit.width = S.lit.height = 64; S.wash = S.lit.getContext('2d');
  },
  spark: function (S, x, y, vx, vy, tone, life, o) { if (S.sparks.length > S.most) S.sparks.splice(0, 40); o = o || {}; S.sparks.push({ x: x, y: y, vx: vx, vy: vy, tone: tone, life: life, full: life, drag: o.drag || 1.3, g: o.g === undefined ? 0.16 : o.g, wide: o.wide || 1.6, white: o.white || 0, wink: o.wink, to: o.to }); },
  /* Nine kinds of shell. */
  shell: function (S, x, y, kind, size) {
    var U = S.unit * (size || 1), n = S.preview ? 46 : 120, i, a, v, tone = Math.random() * 5 / 4 % 1, tone2 = (tone + rand(0.25, 0.6)) % 1, tilt = rand(0, TAU), s = VIZ.spark;
    S.sky = Math.min(1, S.sky + 0.5 * (size || 1)); S.skyTone = tone; S.skyX = x; S.skyY = y;
    if (kind === 0) for (i = 0; i < n; i++) { a = rand(0, TAU); v = Math.sqrt(Math.random()) * U * 1.1; s(S, x, y, Math.cos(a) * v, Math.sin(a) * v, i % 4 ? tone : tone2, rand(1, 1.9), { drag: 2 }); }
    else if (kind === 1) for (i = 0; i < n; i++) { a = i / n * TAU; v = U * 0.95; var c = Math.cos(a) * v, d = Math.sin(a) * v * 0.32; s(S, x, y, c * Math.cos(tilt) - d * Math.sin(tilt), c * Math.sin(tilt) + d * Math.cos(tilt), i % 2 ? tone : tone2, 1.5, { drag: 1.9, wide: 2.2 }); if (i % 3 === 0) { a = rand(0, TAU); v = rand(0, U * 0.35); s(S, x, y, Math.cos(a) * v, Math.sin(a) * v, tone2, 1.2, { white: 0.6 }); } }
    else if (kind === 2) for (i = 0; i < n; i++) { a = rand(0, TAU); v = rand(0.35, 0.95) * U; s(S, x, y, Math.cos(a) * v, Math.sin(a) * v - U * 0.15, 0, rand(2.2, 3.6), { drag: 2.4, g: 0.3, wide: 1.4, white: 0.25 }); }
    else if (kind === 3) for (i = 0; i < 9; i++) for (var j = 0; j < n / 9; j++) { a = i / 9 * TAU + tilt; v = U * (0.35 + j / n * 9 * 0.9); s(S, x, y, Math.cos(a) * v, Math.sin(a) * v, j / n * 9, 1.8, { drag: 1.7, g: 0.24, wide: 3 - j / n * 14 }); }
    else if (kind === 4) for (i = 0; i < n; i++) { a = i / n * TAU * 5; v = U * i / n * 1.25; s(S, x, y, Math.cos(a + tilt) * v, Math.sin(a + tilt) * v, i / n, 1.7, { drag: 1.8, wide: 2 }); }
    else if (kind === 5) for (i = 0; i < n * 0.9; i++) { a = rand(0, TAU); v = Math.sqrt(Math.random()) * U * 0.85; s(S, x, y, Math.cos(a) * v, Math.sin(a) * v, tone, rand(1.8, 3), { drag: 2.6, g: 0.1, wink: rand(9, 24), white: 0.7, wide: 2.2 }); }
    else if (kind === 6) for (i = 0; i < n; i++) { a = i / n * TAU; var hx = 16 * Math.pow(Math.sin(a), 3), hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)); s(S, x, y, hx * U * 0.055, hy * U * 0.055, 0.25, 1.9, { drag: 1.9, g: 0.08, wide: 2.4 }); }
    else if (kind === 7) for (i = 0; i < 9; i++) { a = i / 9 * TAU + tilt; S.later.push({ at: S.t + 0.42 + i * 0.05, x: x + Math.cos(a) * U * 0.3, y: y + Math.sin(a) * U * 0.3, kind: 0, size: 0.33 }); s(S, x, y, Math.cos(a) * U * 0.85, Math.sin(a) * U * 0.85, tone, 0.5, { wide: 3 }); }
    else for (i = 0; i < n; i++) { a = rand(0, TAU); v = U * (i % 2 ? 0.95 : 0.5) * rand(0.94, 1.04); s(S, x, y, Math.cos(a) * v, Math.sin(a) * v, i % 2 ? tone : tone2, 1.8, { drag: 2, to: tone2, wide: 2.2 }); }
  },
  tap: function (S, x, y) { y = Math.min(y, S.shore - S.unit * 0.1); S.rockets.push({ x0: x + rand(-0.12, 0.12) * S.W, x: x, y: y, age: 0, tone: S.slot / 4, kind: (S.slot * 2 + (Math.random() * 3 | 0)) % 9 }); if (S.rockets.length > 14) S.rockets.shift(); },
  burst: function (S, x, y, k) {
    S.sparks.forEach(function (s) { var dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) + 1, v = S.unit * rand(0.6, 2.2) * k; s.vx = dx / d * v; s.vy = dy / d * v; s.life = Math.max(s.life, rand(0.6, 1.6)); });
    VIZ.shell(S, x, y, 8, 1.35 * k); for (var i = 0; i < 6; i++) S.later.push({ at: S.t + 0.13 * i + 0.1, x: clamp(x + rand(-0.35, 0.35) * S.W, 0, S.W), y: clamp(y + rand(-0.25, 0.2) * S.H, S.H * 0.08, S.shore * 0.85), kind: i + 1, size: 0.7 });
  },

  frame: function (S, dt) {
    var g = S.g, f = S.fx, W = S.W, H = S.H, U = S.unit, t = S.t, i, grip = S.grip, calm = S.calm ? 0.4 : 1;
    // In larger, rarer steps: many tiny ones would never quite reach black.
    S.dim = (S.dim || 0) + dt; if (S.dim > 0.045) { f.globalCompositeOperation = 'destination-out'; f.fillStyle = 'rgba(0,0,0,' + (1 - Math.pow(0.0025, S.dim)).toFixed(3) + ')'; f.fillRect(0, 0, W, H); S.dim = 0; } f.globalCompositeOperation = 'lighter';
    if (S.p.auto && Math.random() < dt * 0.9 * calm) VIZ.tap(S, rand(0.12, 0.88) * W, rand(0.12, 0.5) * H);
    S.later = S.later.filter(function (l) { if (t < l.at) return true; VIZ.shell(S, l.x, l.y, l.kind, l.size); return false; });
    S.rockets = S.rockets.filter(function (r) {
      var a = smooth(Math.min(1, r.age / 0.5) * 0.5) * 2, x = mix(r.x0, r.x, a), y = mix(S.shore, r.y, a); r.age += dt; var b = smooth(Math.min(1, r.age / 0.5) * 0.5) * 2, nx = mix(r.x0, r.x, b), ny = mix(S.shore, r.y, b);
      f.strokeStyle = S.col(0, 1, 0.5); f.lineWidth = 2.6; f.beginPath(); f.moveTo(x, y); f.lineTo(nx, ny); f.stroke(); for (i = 0; i < 2; i++) VIZ.spark(S, nx, ny, rand(-40, 40), rand(20, 120), 0, rand(0.2, 0.5));
      if (r.age < 0.5) return true; VIZ.shell(S, r.x, r.y, r.kind); return false;
    });
    // Each finger is a sparkler in its own colour.
    S.f.forEach(function (o) {
      if (o.gone) return; var speed = Math.hypot(o.vx, o.vy), n = Math.min(9, (1.2 + speed / 260) * dt * 60 * o.on * calm) * (S.preview ? 0.5 : 1); n = (n | 0) + (Math.random() < n % 1 ? 1 : 0);
      while (n--) { var a = rand(0, TAU), v = U * rand(0.04, 0.42), q = Math.random(); VIZ.spark(S, o.x - o.vx * dt * q, o.y - o.vy * dt * q, Math.cos(a) * v + o.vx * 0.16, Math.sin(a) * v + o.vy * 0.16, o.tone, rand(0.3, 1), { g: 0.4, white: Math.random() * 0.6, wide: 1.5 }); }
      f.fillStyle = S.col(o.tone, 0.8 * o.on, 0.7); f.beginPath(); f.arc(o.x, o.y, U * 0.008, 0, TAU); f.fill();
    });
    S.sparks = S.sparks.filter(function (s) {
      s.life -= dt * (1 - grip * 0.85); if (s.life < 0 || s.y > S.shore) return false; var x = s.x, y = s.y, d = Math.exp(-dt * s.drag);
      if (grip > 0.03) { var dx = S.cx - x, dy = S.cy - y, r = Math.hypot(dx, dy) + 1, pull = grip * U * 9 * Math.min(1, r / (U * 0.12)); s.vx += (dx / r * pull - dy / r * pull * 0.75) * dt; s.vy += (dy / r * pull + dx / r * pull * 0.75) * dt; }
      s.vx *= d; s.vy = s.vy * d + s.g * U * dt * (1 - grip); s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.wink && Math.sin(t * s.wink + s.x) < 0.2) return true;
      var k = s.life / s.full; f.globalCompositeOperation = 'source-over'; f.strokeStyle = S.col(s.to !== undefined && k < 0.5 ? s.to : s.tone, Math.min(1, k * 1.8), Math.max(s.white, k > 0.92 ? 0.4 : 0)); f.lineWidth = Math.max(0.5, s.wide * (0.4 + k * 0.6)); f.beginPath(); f.moveTo(x, y); f.lineTo(s.x + 0.1, s.y); f.stroke(); return true;
    });
    f.globalCompositeOperation = 'lighter';
    if (grip > 0.05) { var ball = f.createRadialGradient(S.cx, S.cy, 0, S.cx, S.cy, U * 0.13 * grip); ball.addColorStop(0, S.col(0, 0.2 * grip, 0.6)); ball.addColorStop(0.3, S.col(0.2, 0.16 * grip)); ball.addColorStop(1, S.col(0.4, 0)); f.fillStyle = ball; f.fillRect(S.cx - U * 0.2, S.cy - U * 0.2, U * 0.4, U * 0.4); }

    g.clearRect(0, 0, W, H);
    S.sky *= Math.exp(-dt * 2.6); if (S.sky > 0.01) { var w = S.wash, r = w.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, S.col(S.skyTone, 0.17 * S.sky * calm)); r.addColorStop(1, S.col(S.skyTone, 0)); w.clearRect(0, 0, 64, 64); w.fillStyle = r; w.fillRect(0, 0, 64, 64); g.drawImage(S.lit, S.skyX - U, S.skyY - U, U * 2, U * 2); }
    g.save(); g.beginPath(); g.rect(0, 0, W, S.shore); g.clip(); g.drawImage(S.town, 0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.drawImage(S.film, 0, 0, W, H); g.restore();
    // The lake: the same picture upside down, in strips that slide sideways with the waves.
    var deep = H - S.shore, strip = S.preview ? 5 : 3, k = S.kf; g.globalCompositeOperation = 'lighter';
    for (i = 0; i < deep; i += strip) {
      var q = i / deep, from = S.shore - (i + strip) * (S.shore / deep) * 0.8, sway = (Math.sin(i * 0.32 - t * 2.6 * calm) + 0.6 * Math.sin(i * 0.11 + t * 1.7 * calm)) * (1 + q * 11), sh = strip * (S.shore / deep) * 0.8; if (from < 0) break;
      g.globalAlpha = 0.62 - q * 0.38; g.drawImage(S.film, 0, from * k, W * k, sh * k, sway, S.shore + i, W, strip + 0.5); g.globalAlpha *= 0.5; g.drawImage(S.town, 0, from * k, W * k, sh * k, sway, S.shore + i, W, strip + 0.5);
    }
    g.globalAlpha = 1; g.fillStyle = 'rgba(140,170,255,.09)'; for (i = 0; i < 26; i++) { var yy = S.shore + Math.pow(i / 26, 1.5) * deep, ww = U * 0.05 * (1 + i * 0.16); g.fillRect((i * 0.618 * W + Math.sin(t * 0.5 + i) * 26) % W, yy, ww, 1.2); }
  }
};
