/* Butterfly: the butterfly effect, drawn by a strange attractor. Two mirrored wings of dust, tens of thousands of points a frame.
   Four numbers decide the whole shape, and the fingers hold those numbers: the smallest move grows a different creature. */
var VIZ = {
  multi: true,
  colors: ['#2433FF', '#00C8D7', '#FFB454', '#FF4F9A', '#FFF1DC'],
  bg: '#05061A',
  flat: true,
  glow: 0.4,

  // Drifting ambient, 66 beats a minute: slow lydian chords. Each finger wakes a layer: bass, glass bells, an arpeggio, a heartbeat.
  chords: [[146.8, 220, 277.2, 329.6], [123.5, 185, 246.9, 329.6], [98, 196, 246.9, 370], [110, 164.8, 220, 277.2]],
  sound: {
    bpm: 66,
    drone: { notes: [73.4, 110, 146.8], cut: 240, open: 6, gain: 0.2, wind: 0.02 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 5) % 4], s = n % 32, L = S.level, high = 1 - S.cy / S.H;
      if (s === 0) A.chord(c, { cut: 420 + high * 1400, cutTo: 300, attack: 2.2, decay: 6.5, gain: 0.05, wait: w, hall: 1, dry: 0.5, fat: 8 });
      if (L > 1.6 && (s === 0 || s === 20)) A.tone(c[0] / 2, { attack: 0.08, decay: 3.2, gain: 0.34, wait: w, hall: 0.3 });
      if (L > 2.4 && [3, 9, 14, 21, 27].indexOf(s) >= 0) A.tone(c[(n * 5) % 4] * 4, { fm: 1.4, ratio: 3.01, attack: 0.004, decay: 2.6, gain: 0.07, wait: w, pan: Math.sin(n) * 0.8, hall: 1, echo: 0.6 });
      if (L > 3.3 && s % 2 === 0) A.tone(c[(s / 2) % 4] * (s % 8 ? 2 : 4), { type: 'triangle', cut: 900 + high * 3000, attack: 0.01, decay: 0.32, gain: 0.07, wait: w, pan: Math.cos(n * 0.7) * 0.6, hall: 0.5, echo: 0.5 });
      if (L > 4.2 && (s % 16 === 0 || s % 16 === 3)) A.kick(w, s % 16 ? 0.28 : 0.42, 95);
    },
    tap: function (A, S, pan) {
      // Wings: a few quick soft beats of air, then one bell whose note belongs to the finger.
      for (var i = 0; i < 6; i++) A.noise({ filter: 'bandpass', cut: 500 + i * 160, q: 1.2, attack: 0.02, decay: 0.07, gain: 0.3 - i * 0.035, wait: i * 0.075, pan: pan, hall: 0.4 });
      A.tone([587.3, 740, 880, 1108.7, 1318.5][S.slot], { fm: 0.9, ratio: 2.76, attack: 0.004, decay: 3, gain: 0.13, pan: pan, hall: 1, echo: 0.6 });
    },
    burst: function (A, S, k) {
      for (var i = 0; i < 14; i++) A.tone(VIZ.chords[0][i % 4] * (1 << (i / 4 | 0)), { fm: 0.8, ratio: 3.5, attack: 0.005, decay: 2.4, gain: 0.06 * k, wait: i * 0.045, pan: rand(-0.9, 0.9), hall: 1, echo: 0.5 });
      A.noise({ cut: 6000, cutTo: 200, attack: 0.02, decay: 2.2, gain: 0.35 * k, hall: 1 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.5 + S.grip * 0.5, 1 + S.grip * 0.12);
      if (S.every(130)) A.tone(1174.7 * [1, 1.122, 1.26, 1.5, 1.682][(S.path2 = (S.path2 || 0) + 1) * 3 % 5], { attack: 0.003, decay: 0.7, gain: 0.03, pan: S.pan(S.p.x), hall: 1, echo: 0.4 });
    }
  },

  // Starting points picked so that nothing within a hand's reach of them collapses into a thin loop.
  kinds: [[-1.77, -1.9, -1.37, 1.26], [1.62, -2.01, 1.6, -1.54], [2.02, -2.12, -1.48, 1.26], [1.83, 1.85, 1.47, 1.46], [-1.97, -1.79, -0.96, 1.59], [-2.11, 1.89, 1.43, -1.28], [2.19, 2.03, -1.21, -1.54], [-1.7, 2.03, 1.39, 1.48]],
  paint: function (S) { S.dye = new Float32Array(64 * 3); for (var i = 0; i < 64; i++) { var c = S.rgb(i / 63); for (var k = 0; k < 3; k++) S.dye[i * 3 + k] = c[k] / 255; } },
  init: function (S) {
    VIZ.paint(S);
    var k = Math.min(1, Math.sqrt((S.preview ? 52e3 : 250e3) / (S.W * S.H)));
    S.bw = Math.max(8, S.W * k | 0); S.bh = Math.max(8, S.H * k | 0); S.k = k;
    S.sum = new Float32Array(S.bw * S.bh * 3); S.film = document.createElement('canvas'); S.film.width = S.bw; S.film.height = S.bh; S.fx = S.film.getContext('2d'); S.img = S.fx.createImageData(S.bw, S.bh);
    S.kind = VIZ.kinds[Math.random() * 8 | 0]; S.lean = [0, 0, 0, 0]; S.now = []; S.u = 0.1; S.v = 0.1; S.beatUp = 0; S.dust = 0; S.mx = S.W / 2; S.my = S.H / 2; S.rings = [];
  },
  tap: function (S, x, y) {
    S.kind = VIZ.kinds[Math.random() * 8 | 0]; S.beatUp = 1; S.dust = Math.max(S.dust, 0.22);
    S.rings.push({ x: x, y: y, age: 0 }); if (S.rings.length > 6) S.rings.shift();
  },
  burst: function (S, x, y, k) { S.kind = VIZ.kinds[Math.random() * 8 | 0]; S.dust = 1.1 * k; S.beatUp = 1.4; },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, w = S.bw, h = S.bh, sum = S.sum, t = S.t, calm = S.calm ? 0.3 : 1, i, j, f, goal = [0, 0, 0, 0];
    // Every finger leans on two of the four numbers.
    S.f.forEach(function (f) { goal[f.slot % 4] += (f.x / W - 0.5) * 1.1 * f.on; goal[(f.slot + 1) % 4] += (f.y / H - 0.5) * 1.1 * f.on; });
    for (i = 0; i < 4; i++) { S.lean[i] += (clamp(goal[i], -0.45, 0.45) - S.lean[i]) * (1 - Math.exp(-dt * 2.2)); S.now[i] = S.kind[i] + S.lean[i] + Math.sin(t * (0.23 + i * 0.07) + i) * 0.09; }
    // A slow device gets fewer points, exposed for longer.
    S.thin = clamp((S.thin || 1) + (dt > 0.021 ? -dt * 0.25 : dt * 0.04), 0.35, 1);
    S.dust *= Math.exp(-dt * 2.4); S.beatUp *= Math.exp(-dt * 1.7);
    var q = 1 - Math.exp(-dt * 1.6); S.mx += (mix(W / 2, S.cx, 0.45) - S.mx) * q; S.my += (mix(H * 0.5, S.cy, 0.35) - S.my) * q;

    var fade = Math.pow(0.02, dt * 1.25); for (i = 0; i < sum.length; i++) sum[i] *= fade;
    var a = S.now[0], b = S.now[1], c = S.now[2], d = S.now[3], R = 1 + Math.abs(c), D = 1 + Math.abs(d), x = S.u, y = S.v, n = (S.preview ? 7000 : 42000) * S.thin * clamp(dt * 60, 0.5, 1.6) | 0;
    var flap = 0.72 + 0.28 * Math.cos(t * 1.7 * calm) - 0.5 * S.beatUp * Math.abs(Math.sin(t * 13 * calm)), size = Math.min(w * 0.47, h * 0.62) * (1 - S.grip * 0.6), sx = size / R * flap, sy = Math.min(h * 0.33, size) / D * (1 - S.grip * 0.3), mx = S.mx * S.k, my = S.my * S.k, dust = S.dust * size * 0.5;
    var list = S.f.map(function (f) { return [f.x * S.k, f.y * S.k, f.on * 0.85, f.slot % 2 ? 1 : -1]; }), r2 = Math.pow(Math.min(w, h) * 0.16, 2), dye = S.dye;
    for (i = 0; i < n; i++) {
      var nx = Math.sin(a * y) + c * Math.cos(a * x), ny = Math.sin(b * x) + d * Math.cos(b * y), tone = Math.min(63, (Math.abs(nx - x) + Math.abs(ny - y)) * 13 | 0) * 3;
      x = nx; y = ny;
      var side = i & 1 ? 1 : -1, wing = (x + R) * 0.5 * sx, px = mx + side * (wing + 1.5), py = my + y * sy + size * 0.13 - wing * 0.34 + S.grip * wing * 0.3;
      if (dust > 0.5) { px += (Math.random() + Math.random() - 1) * dust * 2; py += (Math.random() + Math.random() - 1) * dust * 2; }
      // Near a finger the dust is drawn in and wound around it.
      for (j = 0; j < list.length; j++) { f = list[j]; var ex = f[0] - px, ey = f[1] - py, m = f[2] * r2 / (r2 + ex * ex + ey * ey); m *= m; px += (ex * 0.7 - ey * f[3]) * m; py += (ey * 0.7 + ex * f[3]) * m; }
      px |= 0; py |= 0;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      var o = (py * w + px) * 3; sum[o] += dye[tone]; sum[o + 1] += dye[tone + 1]; sum[o + 2] += dye[tone + 2];
    }
    S.u = x; S.v = y; if (!(Math.abs(x) < 9)) { S.u = S.v = 0.1; }
    var out = S.img.data, half = (S.preview ? 2.6 : 4.2) * S.thin * (1 + S.grip * 2.5 + Math.min(1, S.dust) * 3);
    for (i = 0, j = 0; j < out.length; i += 3, j += 4) {
      var cr = sum[i], cg = sum[i + 1], cb = sum[i + 2], top = cr > cg ? cr : cg; if (cb > top) top = cb;
      if (top < 0.02) { out[j + 3] = 0; continue; }
      var e = top / (top + half), white = e * e * e * 0.55, z = 255 * (1 - white) / top; out[j] = cr * z + 255 * white; out[j + 1] = cg * z + 255 * white; out[j + 2] = cb * z + 255 * white; out[j + 3] = e * 330;
    }
    S.fx.putImageData(S.img, 0, 0);
    g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(S.film, 0, 0, W, H);

    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    // Feelers, and a thread of light from the body to each finger.
    var body = Math.min(W, H) * 0.16 * (1 - S.grip * 0.6);
    for (i = -1; i < 2; i += 2) { g.strokeStyle = S.col(1, 0.6); g.lineWidth = 1.5; g.beginPath(); g.moveTo(S.mx, S.my - body * 0.5); g.bezierCurveTo(S.mx + i * body * 0.1, S.my - body * 1.3, S.mx + i * body * 0.5, S.my - body * 1.5, S.mx + i * body * (0.75 + 0.08 * Math.sin(t * 3 + i)), S.my - body * 1.75); g.stroke(); }
    S.f.forEach(function (f) {
      var bend = Math.sin(t * 2 + f.slot * 2) * 40;
      g.strokeStyle = S.col(f.tone, 0.3 * f.on); g.lineWidth = 1.2; g.beginPath(); g.moveTo(S.mx, S.my); g.quadraticCurveTo((S.mx + f.x) / 2 + bend, (S.my + f.y) / 2 - bend, f.x, f.y); g.stroke();
      g.fillStyle = S.col(f.tone, f.on, 0.5); g.beginPath(); g.arc(f.x, f.y, 3 + 2 * S.pulse, 0, TAU); g.fill();
    });
    S.rings = S.rings.filter(function (r) { r.age += dt; if (r.age > 1.4) return false; g.strokeStyle = S.col(0.6, 0.6 * (1 - r.age / 1.4)); g.lineWidth = 1.5; g.beginPath(); g.arc(r.x, r.y, smooth(r.age / 1.4) * Math.min(W, H) * 0.35, 0, TAU); g.stroke(); return true; });
  }
};
