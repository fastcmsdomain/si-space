/* Eyes: a wall of them, and every one is looking at you. They blink on the beat; a tap frightens the lot. */
var VIZ = {
  colors: ['#FF5C39', '#FFC145', '#1FD1A5', '#3A86FF', '#B14CFF', '#FF4F9A'],
  bg: '#3b0f4f',
  flat: true,
  glow: 0.1,

  // Dubstep, 140 beats a minute in half time. The wobble follows the hand: further right is faster.
  sound: {
    bpm: 140,
    drone: { notes: [41.2, 61.7], type: 'triangle', cut: 160, open: 4, gain: 0.18 },
    step: function (A, S, n, w) {
      var s = n % 16, bar = (n >> 4) % 4, root = [41.2, 41.2, 49, 36.7][bar], x = S.p.x / S.W, wob = [2.33, 4.67, 7, 9.33, 14][clamp(x * 5 | 0, 0, 4)];
      if (s === 0 || (s === 6 && bar % 2) || s === 11) A.kick(w, 1, 150); if (s === 8) { A.snare(w, 1.3, 200); A.clap(w, 0.7); } if (s % 2 === 0) A.hat(w, 0.6); if (s === 14) { A.hat(w, 0.5); A.hat(w + 0.035, 0.5); A.hat(w + 0.07, 0.5); }
      if (s === 0 || s === 6 || s === 10) { var len = s === 0 ? 0.6 : s === 6 ? 0.36 : 0.55; [-12, 12].forEach(function (d) { A.tone(root * (s === 10 ? 2 : 1), { type: 'sawtooth', detune: d, cut: 420 + (1 - S.p.y / S.H) * 1700, q: 7, wob: wob, attack: 0.012, decay: len, gain: 0.3, wait: w, pump: true, hall: 0.04 }); }); A.tone(root, { attack: 0.01, decay: len, gain: 0.5, wait: w, pump: true, hall: 0 }); }
      if (bar === 3 && s === 12) A.tone(1200, { to: 300, type: 'square', fm: 2, ratio: 1.5, cut: 5000, q: 6, wob: 18, attack: 0.004, decay: 0.3, gain: 0.12, wait: w, hall: 0.3, echo: 0.3 });
    },
    tap: function (A, S, pan) {
      A.tone(880, { to: 1500, attack: 0.02, decay: 0.16, gain: 0.25, pan: pan, hall: 0.4 }); A.tone(55, { type: 'sawtooth', fm: 3, ratio: 2.01, cut: 1800, cutTo: 200, q: 8, wob: 11, attack: 0.01, decay: 1, gain: 0.35, wait: 0.12, hall: 0.2 }); A.kick(0.12, 1.1, 220);
      for (var i = 0; i < 7; i++) A.tone(rand(500, 1500), { to: rand(180, 400), attack: 0.002, decay: 0.05, gain: 0.16, wait: 0.05 + i * 0.05, pan: rand(-0.9, 0.9), hall: 0.2 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.7); }
  },

  // Irises, painted once: threads of colour round a dark well.
  paint: function (S) {
    S.iris = []; for (var n = 0; n < 6; n++) { var c = document.createElement('canvas'), x = c.getContext('2d'), i; c.width = c.height = 160; x.translate(80, 80); x.fillStyle = S.col(n / 5, 1); x.beginPath(); x.arc(0, 0, 78, 0, TAU); x.fill(); for (i = 0; i < 150; i++) { var a = rand(0, TAU), r = rand(24, 50); x.strokeStyle = i % 3 ? S.col(((n + 1) % 6) / 5, rand(0.3, 0.8), rand(0, 0.5)) : 'rgba(30,0,40,.35)'; x.lineWidth = rand(1, 3.4); x.beginPath(); x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a + 0.06) * rand(56, 76), Math.sin(a + 0.06) * rand(56, 76)); x.stroke(); } x.strokeStyle = 'rgba(25,0,35,.85)'; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, 75, 0, TAU); x.stroke(); S.iris.push(c); }
  },
  init: function (S) {
    var U = S.unit = Math.min(S.W, S.H), i, j, tries = S.preview ? 900 : 2600; S.eyes = []; S.waves = []; VIZ.paint(S);
    // Big ones first, then ever smaller ones squeezed into the gaps.
    for (i = 0; i < tries; i++) { var x = rand(-20, S.W + 20), y = rand(-20, S.H + 20), want = U * mix(0.15, 0.022, Math.pow(i / tries, 0.45)), room = want; for (j = 0; j < S.eyes.length; j++) { room = Math.min(room, Math.hypot(S.eyes[j].x - x, S.eyes[j].y - y) - S.eyes[j].r); if (room < U * 0.02) break; } if (room < U * 0.02 || room < want * 0.55) continue; S.eyes.push({ x: x, y: y, hx: x, hy: y, vx: 0, vy: 0, r: room * 0.97, tone: Math.random() * 6 | 0, skin: Math.random() * 6 | 0, slit: Math.random() < 0.22, lid: 0, shut: 0, tilt: rand(-0.5, 0.5), px: 0, py: 0, wide: 0, d: rand(0, 1), lash: Math.random() < 0.4, twin: Math.random() < 0.07 }); }
  },
  beat: function (S, n) { if (n % 4) return; S.eyes.forEach(function (e) { if (Math.random() < (n % 16 === 8 ? 0.34 : 0.09)) e.shut = 0.15; }); },
  tap: function (S, x, y) { S.waves.push({ x: x, y: y, age: 0 }); if (S.waves.length > 3) S.waves.shift(); },

  frame: function (S, dt) {
    var g = S.g, U = S.unit, p = S.p, t = S.t, calm = S.calm ? 0.4 : 1, i, W = S.W, H = S.H; g.clearRect(0, 0, W, H); g.lineCap = 'round'; S.waves.forEach(function (w) { w.age += dt; }); S.waves = S.waves.filter(function (w) { return w.age < 2.2; });
    // Flesh between them: soft stripes that breathe.
    for (i = 0; i < 18; i++) { g.strokeStyle = S.col((i % 6) / 5, 0.2); g.lineWidth = U * 0.05; g.beginPath(); for (var x = -20; x < W + 40; x += 40) g.lineTo(x, H * i / 17 + Math.sin(x * 0.008 + i + t * 0.7) * U * 0.05 * (1 + S.pulse * 0.4)); g.stroke(); }
    S.eyes.forEach(function (e, n) {
      var dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, near = Math.exp(-d * d / (U * U * 0.05)) * p.power, fear = 0; S.waves.forEach(function (w) { var q = w.age - Math.hypot(e.hx - w.x, e.hy - w.y) / (U * 1.6); if (q > 0 && q < 0.1) { e.shut = 0.12; var a = Math.atan2(e.hy - w.y, e.hx - w.x); e.vx += Math.cos(a) * 1500 * dt; e.vy += Math.sin(a) * 1500 * dt; } if (q > 0.1) fear = Math.max(fear, 1 - (q - 0.1) / 1.4); });
      // Held in place by springs, pushed about by the hand and by fright.
      var push = Math.max(0, 1 - d / (U * 0.2)) * 900 * p.power; e.vx += ((e.hx - e.x) * 60 - dx / d * push) * dt; e.vy += ((e.hy - e.y) * 60 - dy / d * push) * dt; e.vx *= Math.exp(-dt * 5); e.vy *= Math.exp(-dt * 5); e.x += e.vx * dt * calm; e.y += e.vy * dt * calm; e.wide += (Math.max(near * 0.9, fear) - e.wide) * (1 - Math.exp(-dt * 12)); e.shut -= dt; var goal = e.shut > 0 ? 1 : 0.3 - e.wide * 0.34 + 0.08 * Math.sin(t * 0.8 + n); e.lid += (goal - e.lid) * (1 - Math.exp(-dt * 26));
      var look = Math.min(1, d / (U * 0.25)), k = 1 - Math.exp(-dt * (6 + e.d * 12)), jx = fear > 0.2 ? rand(-0.5, 0.5) * fear : 0, jy = fear > 0.2 ? rand(-0.5, 0.5) * fear : 0; e.px += (dx / d * look * 0.4 + jx - e.px) * k; e.py += (dy / d * look * 0.4 + jy - e.py) * k;
      var r = e.r * (1 + e.wide * 0.1 + S.pulse * 0.025), lid = clamp(e.lid, 0, 1); if (e.y < -r || e.y > H + r || e.x < -r || e.x > W + r) return; g.save(); g.translate(e.x, e.y); g.rotate(e.tilt * (1 - e.wide * 0.5));
      if (e.lash && r > U * 0.035) { g.strokeStyle = '#1b0326'; g.lineWidth = r * 0.07; g.beginPath(); for (i = 0; i < 7; i++) { var a = -Math.PI * (0.16 + i * 0.113), z = 1.02 + 0.2 * (1 - lid); g.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); g.lineTo(Math.cos(a) * r * (z + 0.05) + Math.cos(a) * r * 0.08, Math.sin(a) * r * z); } g.stroke(); }
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = '#1b0326'; g.fill(); g.beginPath(); g.arc(0, 0, r * 0.94, 0, TAU); g.save(); g.clip(); var f = g.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r); f.addColorStop(0, '#ffffff'); f.addColorStop(0.62, '#fdf1ee'); f.addColorStop(1, '#d99bbd'); g.fillStyle = f; g.fillRect(-r, -r, r * 2, r * 2);
      if (e.wide > 0.12 && r > U * 0.04) { g.strokeStyle = 'rgba(230,30,60,' + (e.wide * 0.65).toFixed(2) + ')'; g.lineWidth = Math.max(1, r * 0.025); g.beginPath(); for (i = 0; i < 9; i++) { var b = i * 0.7 + e.d * 6; g.moveTo(Math.cos(b) * r, Math.sin(b) * r); g.quadraticCurveTo(Math.cos(b + 0.16) * r * 0.8, Math.sin(b + 0.16) * r * 0.8, Math.cos(b - 0.05) * r * 0.62, Math.sin(b - 0.05) * r * 0.62); } g.stroke(); }
      for (var m = e.twin ? -1 : 0; m < (e.twin ? 2 : 1); m += 2) { var ir = r * (e.twin ? 0.36 : 0.55), X = e.px * r + m * r * 0.36, Y = e.py * r, sq = 1 - 0.22 * (e.px * e.px + e.py * e.py); g.save(); g.translate(X, Y); g.rotate(Math.atan2(e.py, e.px)); g.scale(sq, 1); g.rotate(-Math.atan2(e.py, e.px) - e.tilt); g.drawImage(S.iris[e.tone], -ir, -ir, ir * 2, ir * 2); g.fillStyle = '#12021a'; g.beginPath(); var pr = ir * clamp(0.42 + S.pulse * 0.2 - e.wide * 0.22 + fear * 0.05, 0.12, 0.8); if (e.slit) g.ellipse(0, 0, pr * 0.42, ir * 0.82, 0, 0, TAU); else g.arc(0, 0, pr, 0, TAU); g.fill(); g.restore(); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(X - ir * 0.32, Y - ir * 0.38, ir * 0.2, 0, TAU); g.arc(X + ir * 0.3, Y + ir * 0.34, ir * 0.09, 0, TAU); g.fill(); }
      // Lids come down like coloured blinds.
      var top = -r + r * 2 * lid * 0.62, low = r - r * 2 * lid * 0.4; g.lineWidth = Math.max(1.5, r * 0.07); g.strokeStyle = '#1b0326'; g.fillStyle = S.col(e.skin / 5, 1); g.beginPath(); g.moveTo(-r * 1.1, -r * 1.1); g.lineTo(r * 1.1, -r * 1.1); g.lineTo(r * 1.1, top - r * 0.1); g.quadraticCurveTo(0, top + r * 0.42 * lid + r * 0.12, -r * 1.1, top - r * 0.1); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-r * 1.1, r * 1.1); g.lineTo(r * 1.1, r * 1.1); g.lineTo(r * 1.1, low); g.quadraticCurveTo(0, low - r * 0.05, -r * 1.1, low); g.closePath(); g.fill(); g.stroke(); g.restore(); g.restore();
    });
    S.waves.forEach(function (w) { var f = 1 - w.age / 1; if (f <= 0) return; g.strokeStyle = 'rgba(255,255,255,' + (f * 0.8).toFixed(2) + ')'; g.lineWidth = U * 0.014 * f; g.beginPath(); g.arc(w.x, w.y, w.age * U * 1.6, 0, TAU); g.stroke(); });
  }
};
