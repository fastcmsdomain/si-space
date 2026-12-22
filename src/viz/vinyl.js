/* Vinyl: one enormous record to scratch by hand, and a shop's worth of others flying past. A tap throws more of them. */
var VIZ = {
  colors: ['#FF5A1F', '#FFC52E', '#14C8B4', '#F6E7CB', '#E2246B'],
  bg: '#2b0d3a',
  flat: true,
  glow: 0.18,

  // Breakbeat, 104 beats a minute, and real scratching: the faster the hand turns the record, the higher it squeals.
  sound: {
    bpm: 104,
    drone: { notes: [49, 98, 146.8], type: 'triangle', cut: 200, open: 4, gain: 0.16, wind: 0.03 },
    step: function (A, S, n, w) {
      var s = n % 16, bar = (n >> 4) % 4;
      if (s === 0 || s === 2 || s === 10 || (s === 7 && bar % 2)) A.kick(w, 0.95, 140);
      if (s === 4 || s === 12) A.snare(w, 1, 190); if (s === 9 || s === 15) A.snare(w, 0.25, 190);
      if (s % 2 === 0) A.hat(w, 0.8, s === 14); else A.hat(w + 0.02, 0.35);
      var bass = { 0: 49, 3: 49, 6: 58.3, 10: 73.4, 11: 65.4, 14: 43.7 }[s]; if (bass) A.tone(bass * (bar === 3 ? 1.189 : 1), { type: 'triangle', cut: 500, attack: 0.005, decay: 0.24, gain: 0.55, wait: w, hall: 0 });
      if (s === 6 || (s === 13 && bar === 1)) A.chord([293.7, 349.2, 440, 523.3], { type: 'triangle', cut: 2200, cutTo: 500, attack: 0.005, decay: 0.3, gain: 0.1, wait: w, pump: true, hall: 0.35, echo: 0.25 });
    },
    tap: function (A, S, pan) {
      A.tone(190, { to: 1500, type: 'sawtooth', cut: 1800, q: 3, attack: 0.01, decay: 0.11, gain: 0.25, pan: pan, hall: 0.1 });
      A.tone(1500, { to: 160, type: 'sawtooth', cut: 2200, q: 3, attack: 0.01, decay: 0.14, gain: 0.25, wait: 0.13, pan: pan, hall: 0.1 });
      A.tone(300, { to: 1900, type: 'sawtooth', cut: 2600, q: 3, attack: 0.01, decay: 0.09, gain: 0.25, wait: 0.3, pan: pan, hall: 0.1 });
      A.chord([196, 233.1, 293.7, 392], { cut: 5000, cutTo: 700, attack: 0.004, decay: 0.5, gain: 0.1, wait: 0.42, hall: 0.6, echo: 0.4 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.6, clamp(1 + S.spin * 0.02, 0.6, 1.6));
      if (!S.every(26)) return;
      var v = clamp(Math.abs(S.spin) / 11, 0.05, 1), back = S.spin < 0, lo = 170 + v * 260, hi = 420 + v * 1700;
      A.tone(back ? hi : lo, { to: back ? lo : hi, type: 'sawtooth', cut: 900 + v * 2600, q: 4, attack: 0.008, decay: 0.07 + 0.05 * (1 - v), gain: 0.13 + v * 0.12, pan: S.pan(S.p.x) * 0.5, hall: 0.05 });
      A.noise({ filter: 'bandpass', cut: back ? hi * 2 : lo * 3, cutTo: back ? lo * 3 : hi * 2, q: 2, attack: 0.006, decay: 0.07, gain: 0.14, hall: 0.05 });
    }
  },

  // Labels and grooves, drawn flat once; the 3D tilt is only a squeeze.
  paint: function (S) {
    S.discs = [];
    for (var n = 0; n < 6; n++) {
      var c = document.createElement('canvas'), x = c.getContext('2d'), Z = n ? 360 : 1100, R = Z / 2 - 2, i, a; c.width = c.height = Z; x.translate(Z / 2, Z / 2);
      var body = n === 0 ? '#0d0a12' : n === 1 ? '#0d0a12' : S.col((n - 2) / 3.2, 1); x.fillStyle = body; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
      if (n > 3) for (i = 0; i < 9; i++) { x.fillStyle = S.col(((n + i) % 5) / 4, 0.75); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, i / 9 * TAU, (i + 0.5) / 9 * TAU); x.fill(); }
      // Grooves: a wobbling line is louder music, a bare gap is a new track.
      for (i = R * 0.4; i < R * 0.97; i += n ? 4 : 3.4) {
        var track = Math.sin(i / R * 34) > 0.93, loud = 0.3 + 0.7 * Math.abs(Math.sin(i * 0.21) * Math.sin(i * 0.047)); if (track) continue; x.strokeStyle = n > 1 ? 'rgba(0,0,0,' + (0.18 + loud * 0.2) + ')' : 'rgba(255,255,255,' + (0.05 + loud * 0.13) + ')'; x.lineWidth = 1; x.beginPath();
        for (a = 0; a <= 180; a++) { var q = i + Math.sin(a * 3.1 + i) * Math.sin(a * 0.21 + i * 0.3) * loud * 1.3, b = a / 180 * TAU; x.lineTo(Math.cos(b) * q, Math.sin(b) * q); } x.stroke();
      }
      x.fillStyle = S.col((n * 0.31 + 0.25) % 1, 1); x.beginPath(); x.arc(0, 0, R * 0.35, 0, TAU); x.fill();
      for (i = 0; i < 16; i++) { x.fillStyle = S.col(i % 2 ? 0.75 : (n * 0.31) % 1, 1); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R * 0.33, i / 16 * TAU, (i + 0.55 + 0.3 * Math.sin(i)) / 16 * TAU); x.fill(); }
      x.fillStyle = S.col(0.75, 1); x.beginPath(); x.arc(0, 0, R * 0.13, 0, TAU); x.fill(); x.fillStyle = S.col(1, 1); x.beginPath(); x.arc(R * 0.2, 0, R * 0.055, 0, TAU); x.fill(); x.fillStyle = '#0d0a12'; x.beginPath(); x.arc(0, 0, R * 0.022, 0, TAU); x.fill();
      S.discs.push(c);
    }
  },

  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.spin = 3; S.turn = 0; S.fly = []; S.rings = []; S.wave = new Float32Array(180); VIZ.paint(S);
    for (var i = 0; i < (S.preview ? 6 : 11); i++) VIZ.launch(S, rand(0, S.W), rand(0, S.H), rand(0, TAU), rand(40, 150), rand(0.05, 0.14));
  },
  launch: function (S, x, y, a, v, k) { S.fly.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: S.unit * k, z: rand(-1, 1), tilt: rand(0, TAU), tw: rand(-1.6, 1.6), lean: rand(0, TAU), lw: rand(-0.5, 0.5), a: 0, n: 1 + (Math.random() * 5 | 0) }); },
  tap: function (S, x, y) {
    for (var i = 0; i < 7; i++) VIZ.launch(S, x, y, i / 7 * TAU + rand(-0.3, 0.3), rand(420, 900), rand(0.05, 0.13)); var max = S.preview ? 14 : 30; if (S.fly.length > max) S.fly.splice(0, S.fly.length - max);
    S.rings.push({ x: x, y: y, age: 0 }); S.spin = -S.spin * 1.5 - 9;
  },
  disc: function (S, n, x, y, r, tilt, lean, a) {
    var g = S.g, sq = Math.cos(tilt), edge = Math.sin(tilt) * r * 0.035; g.save(); g.translate(x, y); g.rotate(lean); if (Math.abs(sq) < 0.02) sq = 0.02;
    g.fillStyle = '#07050a'; g.beginPath(); g.ellipse(0, edge, r, r * Math.abs(sq), 0, 0, TAU); g.fill(); g.save(); g.scale(1, sq); g.rotate(a); g.drawImage(S.discs[n], -r, -r, r * 2, r * 2); g.restore();
    // Two bow-tie reflections stay with the lamp while the record turns.
    g.scale(1, sq); g.globalCompositeOperation = 'lighter'; for (var k = 0; k < 4; k++) { var b = -0.7 + k * Math.PI / 2 + tilt * 0.4, w = k % 2 ? 0.1 : 0.22, f = g.createRadialGradient(0, 0, r * 0.36, 0, 0, r); f.addColorStop(0, 'rgba(255,240,220,.03)'); f.addColorStop(0.6, 'rgba(255,240,220,.2)'); f.addColorStop(1, 'rgba(255,240,220,.06)'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, b - w, b + w); g.arc(0, 0, r * 0.36, b + w, b - w, true); g.fill(); }
    g.restore();
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, p = S.p, t = S.t, i, k, calm = S.calm ? 0.4 : 1; g.clearRect(0, 0, W, H);
    // Sun rays in two flat colours turn slowly the other way.
    var cx = W * 0.56 + (p.x / W - 0.5) * U * 0.06, cy = H * 0.47 + (p.y / H - 0.5) * U * 0.05, far = Math.hypot(W, H);
    for (i = 0; i < 24; i++) { g.fillStyle = S.col(i % 2 ? 0 : (i % 4 ? 0.12 : 0.05), i % 2 ? 0.95 : 0.72); g.beginPath(); g.moveTo(cx, cy); var a0 = i / 24 * TAU - S.turn * 0.05; g.lineTo(cx + Math.cos(a0) * far, cy + Math.sin(a0) * far); g.lineTo(cx + Math.cos(a0 + TAU / 24 + 0.004) * far, cy + Math.sin(a0 + TAU / 24 + 0.004) * far); g.fill(); }

    var tilt = 0.62 + (p.y / H - 0.5) * 0.5, lean = -0.16 + (p.x / W - 0.5) * 0.3, R = U * 0.44, px = p.x - cx, py = (p.y - cy) / Math.cos(tilt), on = Math.hypot(px, py) < R * 1.12 && !p.auto;
    var hand = (px * p.vy / Math.cos(tilt) - py * p.vx) / Math.max(px * px + py * py, U * U * 0.012);
    S.spin += ((on ? clamp(hand, -26, 26) : 3.5) - S.spin) * (1 - Math.exp(-dt * (on ? 16 : 2.2))); S.turn += S.spin * dt * calm;

    S.fly.forEach(function (f) {
      f.x += f.vx * dt * calm; f.y += f.vy * dt * calm; f.vx *= Math.exp(-dt * 0.5); f.vy *= Math.exp(-dt * 0.5); var v = Math.hypot(f.vx, f.vy); if (v < 70) { f.vx *= 1 + dt; f.vy *= 1 + dt; }
      f.vx += -S.spin * (f.y - cy) / U * 5 * dt; f.vy += S.spin * (f.x - cx) / U * 5 * dt; f.tilt += f.tw * dt * calm; f.lean += f.lw * dt; f.a += (4 + v * 0.01) * dt; var m = f.r * 1.1; if (f.x < -m) f.x = W + m; if (f.x > W + m) f.x = -m; if (f.y < -m) f.y = H + m; if (f.y > H + m) f.y = -m;
    });
    S.fly.forEach(function (f) { if (f.z < 0) VIZ.disc(S, f.n, f.x, f.y, f.r, f.tilt, f.lean, f.a); });

    g.fillStyle = 'rgba(30,4,40,.45)'; g.beginPath(); g.ellipse(cx + U * 0.03, cy + U * 0.08, R * 1.02, R * Math.cos(tilt), lean, 0, TAU); g.fill();
    VIZ.disc(S, 0, cx, cy, R * (1 + S.pulse * 0.018), tilt, lean, S.turn);
    // The sound stands up out of the grooves: rings of bars whose height is the strength of the scratch.
    g.save(); g.translate(cx, cy); g.rotate(lean); g.lineCap = 'round'; var wild = clamp(Math.abs(S.spin) / 14, 0.12, 1.3), n = S.preview ? 60 : 120;
    for (k = 0; k < 3; k++) { var rr = R * (0.5 + k * 0.2); for (i = 0; i < n; i++) { var a = i / n * TAU + S.turn, x = Math.cos(a) * rr, y = Math.sin(a) * rr * Math.cos(tilt), h = Math.pow(Math.abs(Math.sin(i * 0.7 + k * 2) * Math.sin(i * 0.23 + t * 2 + k)), 1.6) * U * 0.13 * wild * (0.6 + S.pulse * 0.6); if (h < 2) continue; g.strokeStyle = S.col(((k * 0.4 + i / n) % 1), 0.95); g.lineWidth = U * 0.0042 + 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke(); } }
    g.restore();
    // The arm.
    var bx = cx + R * 1.12, by = cy - R * 0.72, na = 2.55 + Math.sin(S.turn * 0.4) * 0.03 + S.pulse * 0.02, ex = bx + Math.cos(na) * R * 0.92, ey = by + Math.sin(na) * R * 0.92 * 0.86; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,0,30,.35)'; g.lineWidth = U * 0.02; g.beginPath(); g.moveTo(bx + 9, by + 16); g.lineTo(ex + 9, ey + 16); g.stroke();
    g.strokeStyle = S.col(0.75, 1); g.lineWidth = U * 0.015; g.beginPath(); g.moveTo(bx, by); g.lineTo(ex + (bx - ex) * 0.2, ey + (by - ey) * 0.12); g.lineTo(ex, ey); g.stroke(); g.fillStyle = S.col(1, 1); g.save(); g.translate(ex, ey); g.rotate(na - 0.25); g.fillRect(-U * 0.012, -U * 0.02, U * 0.065, U * 0.04); g.restore(); g.fillStyle = '#0d0a12'; g.beginPath(); g.arc(bx, by, U * 0.045, 0, TAU); g.fill(); g.fillStyle = S.col(0.5, 1); g.beginPath(); g.arc(bx, by, U * 0.024, 0, TAU); g.fill();

    S.fly.forEach(function (f) { if (f.z >= 0) VIZ.disc(S, f.n, f.x, f.y, f.r * 1.25, f.tilt, f.lean, f.a); });
    S.rings = S.rings.filter(function (r) { r.age += dt; var f = 1 - r.age / 0.6; if (f < 0) return false; for (k = 0; k < 3; k++) { g.strokeStyle = S.col(0.25 + k * 0.25, 1); g.lineWidth = U * 0.02 * f; g.beginPath(); g.arc(r.x, r.y, U * (0.05 + (1 - f * f) * (0.3 + k * 0.1)), 0, TAU); g.stroke(); } return true; });
  }
};
