/* Cipher: a lock built by someone else, its rings floating at different depths. Turn them by hand; a tap solves it and opens the gate. */
var VIZ = {
  colors: ['#1E5BFF', '#7CC4FF', '#FFCF5C', '#FFF4D0'],
  bg: '#030716',
  haze: 0.6,
  glow: 0.5,
  galaxy: function (S) { return [S.W / 2, S.H * 0.46, Math.min(S.W, S.H) * (0.4 + S.gate * 1.5), 0.25 + S.gate * 0.75]; },

  // Clockwork the size of a planet: a tick per notch. A tap locks ring after ring, then the gate sings.
  sound: {
    drone: { notes: [49, 73.4, 98, 110], type: 'square', cut: 120, open: 5, gain: 0.2, q: 2 },
    tap: function (A, S, pan) {
      for (var i = 0; i < 6; i++) {
        A.noise({ filter: 'bandpass', cut: 900 - i * 90, q: 2, attack: 0.001, decay: 0.09, gain: 0.6, wait: i * 0.12, pan: (i % 2 ? 0.5 : -0.5), hall: 0.6 });
        A.tone(110 - i * 9, { to: 50, attack: 0.001, decay: 0.2, gain: 0.6, wait: i * 0.12, hall: 0.4 });
      }
      [98, 196, 293.7, 440, 587.3, 740].forEach(function (hz, i) { A.tone(hz, { fm: 0.35, ratio: 1, type: 'triangle', attack: 0.25, decay: 3, gain: 0.12, wait: 0.78, pan: (i - 2.5) * 0.3, hall: 1, echo: 0.2 }); });
      A.noise({ filter: 'bandpass', cut: 300, cutTo: 4200, q: 1, attack: 0.5, decay: 1.6, gain: 0.3, wait: 0.7, pan: -pan, hall: 1 });
    },
    live: function (A, S) {
      A.shape(0.12 + S.energy * 0.7);
      if (!S.every(46)) return;
      var ring = S.held < 0 ? 5 : S.held;
      A.noise({ filter: 'bandpass', cut: 1400 + ring * 750, q: 6, attack: 0.001, decay: 0.03, gain: 0.5, pan: S.pan(S.p.x), hall: 0.4 });
      A.tone([1174.7, 987.8, 880, 740, 587.3, 440][ring], { type: 'square', cut: 2600, attack: 0.001, decay: 0.07, gain: 0.045, pan: S.pan(S.p.x), hall: 0.8, echo: 0.35 });
    }
  },

  // Letters from no alphabet: a spine, a few limbs, sometimes a moon or a dot.
  glyph: function () {
    var lines = [], dots = [], x = [-0.36, 0, 0.36], y = [-0.5, -0.17, 0.17, 0.5], pick = function (a) { return a[Math.random() * a.length | 0]; }, s = pick(x), i;
    lines.push([s, -0.5, s, Math.random() < 0.6 ? 0.5 : 0.17]);
    for (i = 0; i < 2 + (Math.random() * 2 | 0); i++) { var h = pick(y), o = pick(x); lines.push(Math.random() < 0.5 ? [s, h, o === s ? -s || 0.36 : o, h] : [s, h, o === s ? -s || 0.36 : o, pick(y)]); }
    if (Math.random() < 0.45) { var cx = pick(x), cy = pick(y), a = pick([0, 1, 2, 3]) * Math.PI / 2; for (i = 0; i < 6; i++) lines.push([cx + Math.cos(a + i * 0.5) * 0.2, cy + Math.sin(a + i * 0.5) * 0.2, cx + Math.cos(a + i * 0.5 + 0.5) * 0.2, cy + Math.sin(a + i * 0.5 + 0.5) * 0.2]); }
    if (Math.random() < 0.5) dots.push([pick(x), pick(y)]);
    return { lines: lines, dots: dots };
  },
  write: function (S) {
    S.rings.forEach(function (r) { r.text = []; for (var i = 0; i < r.n; i++) r.text.push(VIZ.glyph()); });
  },

  init: function (S) {
    S.R = Math.min(S.W * 0.62, S.H * 0.56); S.gate = 0; S.solve = -1; S.fly = []; S.held = -1; S.ox = S.oy = 0;
    S.rings = [0.3, 0.45, 0.61, 0.78, 0.97, 1.2].map(function (k, i) {
      return { k: k, n: [9, 14, 18, 24, 30, 36][i], z: 0.55 - i * 0.2, a: rand(0, TAU), v: 0, size: S.R * [0.085, 0.085, 0.078, 0.078, 0.076, 0.08][i], lit: 0, step: rand(1, 4), text: [] };
    });
    VIZ.write(S);
  },

  tap: function (S) { if (S.solve < 0) S.solve = 0; },

  frame: function (S, dt) {
    var g = S.g, p = S.p, cx = S.W / 2, cy = S.H * 0.46, R = S.R, t = S.t, i, q, calm = S.calm ? 0.3 : 1, e = 1 - Math.exp(-dt * 4);
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    S.ox += ((p.x - cx) / R * 0.16 - S.ox) * e; S.oy += ((p.y - cy) / R * 0.16 - S.oy) * e;

    var px = p.x - cx, py = p.y - cy, pr = Math.hypot(px, py) / R, turn = (px * p.vy - py * p.vx) / Math.max(px * px + py * py, 900);
    S.held = -1;
    if (!p.auto) S.rings.forEach(function (r, i) { if (Math.abs(pr - r.k) < 0.085) S.held = i; });

    var opening = false;
    if (S.solve >= 0) {
      var was = S.solve; S.solve += dt;
      if (was < 0.78 && S.solve >= 0.78) for (i = 0; i < (S.preview ? 26 : 60); i++) S.fly.push({ a: rand(0, TAU), r: rand(0.05, 0.4), z: 1, v: rand(0.45, 1.1), g: VIZ.glyph(), spin: rand(-1, 1) });
      opening = S.solve > 0.78 && S.solve < 3;
      if (S.solve > 4) { S.solve = -1; VIZ.write(S); }
    }
    S.gate += ((opening ? 1 : 0) - S.gate) * (1 - Math.exp(-dt * (opening ? 5 : 2.2)));

    // Light pours through the gate.
    var glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * (0.5 + S.gate * 1.1));
    glow.addColorStop(0, S.col(0.7, 0.16 + S.gate * 0.5)); glow.addColorStop(0.3, S.col(0.67, 0.05 + S.gate * 0.2)); glow.addColorStop(1, S.col(0, 0));
    g.fillStyle = glow; g.fillRect(0, 0, S.W, S.H);
    if (S.gate > 0.03) for (i = 0; i < 40; i++) {
      var ra = i / 40 * TAU + Math.sin(i * 7) * 0.2 + t * 0.12, rl = R * (0.5 + 1.6 * Math.pow(0.5 + 0.5 * Math.sin(i * 3.7 + t * 1.7), 2)) * S.gate;
      g.fillStyle = S.col(0.66, 0.05 * S.gate); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ra - 0.035) * rl, cy + Math.sin(ra - 0.035) * rl); g.lineTo(cx + Math.cos(ra + 0.035) * rl, cy + Math.sin(ra + 0.035) * rl); g.fill();
    }

    S.rings.forEach(function (r, n) {
      var notch = TAU / r.n, locked = S.solve >= n * 0.12 && S.solve < 3.2;
      if (locked) {
        // Snap to the nearest notch: every ring lines up at twelve o'clock.
        var to = Math.round(r.a / notch) * notch; r.a += (to - r.a) * (1 - Math.exp(-dt * 22)); r.v = 0; r.lit += (1 - r.lit) * (1 - Math.exp(-dt * 16));
      } else {
        r.lit *= Math.exp(-dt * 2);
        if (n === S.held) r.v += (clamp(turn, -6, 6) - r.v) * (1 - Math.exp(-dt * 14));
        else {
          r.v *= Math.exp(-dt * 2.4); r.step -= dt * calm;
          if (r.step <= 0) { r.step = rand(0.8, 3.4); r.v += (n % 2 ? 1 : -1) * notch * rand(1, 3) * 2.4; }
        }
        r.a += (r.v + (n % 2 ? 0.03 : -0.03) * calm) * dt;
      }
      var depth = 1 + r.z * 0.2 + S.gate * (0.2 + n * 0.16), rr = R * r.k * depth, x = cx + S.ox * R * r.z * 1.6, y = cy + S.oy * R * r.z * 1.6, hot = Math.max(r.lit, n === S.held ? 0.75 : 0), tone = hot > 0.4 ? 0.67 : 0.12 + (n % 2) * 0.16;
      var band = r.size * 0.86, fade = 1 - S.gate * 0.35;
      // A dark sheet of glass under each ring keeps its letters readable against the light.
      g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(3,8,28,' + (0.62 * fade).toFixed(2) + ')'; g.lineWidth = band * 2; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.stroke();
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = S.col(tone, 0.07 * fade + hot * 0.09); g.stroke();
      g.strokeStyle = S.col(tone, (0.55 + hot * 0.45) * fade); g.lineWidth = 1.2 + hot; g.beginPath(); g.arc(x, y, rr - band, 0, TAU); g.stroke(); g.beginPath(); g.arc(x, y, rr + band, r.a, r.a + TAU * 0.86); g.stroke();
      g.lineWidth = 1; g.beginPath();
      for (i = 0; i < r.n * 4; i++) { var ta = r.a + i / (r.n * 4) * TAU, tl = i % 4 ? 3 : 8; g.moveTo(x + Math.cos(ta) * (rr + band), y + Math.sin(ta) * (rr + band)); g.lineTo(x + Math.cos(ta) * (rr + band + tl), y + Math.sin(ta) * (rr + band + tl)); }
      g.stroke();
      // Glyphs in two batches: resting, and lit by the hand or by the lock.
      for (var pass = 0; pass < 2; pass++) {
        g.beginPath();
        var some = false;
        for (i = 0; i < r.n; i++) {
          var a = r.a + i * notch - Math.PI / 2, gx = x + Math.cos(a) * rr, gy = y + Math.sin(a) * rr, top = Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < notch * 0.5;
          var on = (r.lit > 0.4 && (top || S.gate > 0.3)) || Math.hypot(gx - p.x, gy - p.y) < R * 0.17 * p.power || flicker(i * 3 + n * 11, t) > 0.985;
          if (on !== !!pass) continue;
          some = true;
          var co = -Math.sin(a) * r.size, si = Math.cos(a) * r.size, G = r.text[i];
          for (q = 0; q < G.lines.length; q++) { var L = G.lines[q]; g.moveTo(gx + L[0] * co - L[1] * si, gy + L[0] * si + L[1] * co); g.lineTo(gx + L[2] * co - L[3] * si, gy + L[2] * si + L[3] * co); }
          for (q = 0; q < G.dots.length; q++) { var D = G.dots[q], dx = gx + D[0] * co - D[1] * si, dy = gy + D[0] * si + D[1] * co; g.moveTo(dx + 1.4, dy); g.arc(dx, dy, 1.4, 0, TAU); }
        }
        if (!some) continue;
        g.strokeStyle = pass ? S.col(0.72, 1, 0.2) : S.col(tone + 0.1, 0.75 * fade); g.lineWidth = pass ? 2.3 : 1.5; g.stroke();
        if (pass) { g.strokeStyle = S.col(0.66, 0.4); g.lineWidth = 6; g.stroke(); }
      }
    });

    // The iris: twelve blades, and an eye that watches the pointer.
    var iris = R * 0.2, hole = iris * (0.42 + S.gate * 0.9), ix = cx + S.ox * R * 1.1, iy = cy + S.oy * R * 1.1;
    for (i = 0; i < 12; i++) {
      var ia = i / 12 * TAU + t * 0.1 + S.gate * 1.4;
      g.strokeStyle = S.col(0.3, 0.75 * (1 - S.gate * 0.6)); g.lineWidth = 1.3; g.beginPath(); g.moveTo(ix + Math.cos(ia) * iris, iy + Math.sin(ia) * iris); g.lineTo(ix + Math.cos(ia + 1.15) * hole, iy + Math.sin(ia + 1.15) * hole); g.stroke();
    }
    g.lineWidth = 2; g.strokeStyle = S.col(0.6, 0.9); g.beginPath(); g.arc(ix, iy, iris, 0, TAU); g.stroke();
    var ex = ix + S.ox * R * 0.45, ey = iy + S.oy * R * 0.45, er = iris * (0.2 + S.gate * 0.3 + Math.sin(t * 2) * 0.015);
    g.fillStyle = S.col(0.85, 0.95, 0.2); g.beginPath(); g.arc(ex, ey, er, 0, TAU); g.fill();

    // Letters torn loose fly past the viewer.
    S.fly = S.fly.filter(function (f) {
      f.z -= dt * f.v; if (f.z < 0.04) return false;
      var k = 0.42 / f.z, fx = cx + Math.cos(f.a) * f.r * R * k * 1.6, fy = cy + Math.sin(f.a) * f.r * R * k * 1.6, s = R * 0.05 * k, c = Math.cos(f.spin * t) * s, w = Math.sin(f.spin * t) * s;
      g.beginPath(); f.g.lines.forEach(function (L) { g.moveTo(fx + L[0] * c - L[1] * w, fy + L[0] * w + L[1] * c); g.lineTo(fx + L[2] * c - L[3] * w, fy + L[2] * w + L[3] * c); });
      g.strokeStyle = S.col(0.7, smooth((1 - f.z) * 5) * smooth(f.z * 7), 0.2); g.lineWidth = clamp(k * 1.1, 1, 5); g.stroke();
      return true;
    });
  }
};
function flicker(n, t) { return 0.5 + 0.5 * Math.sin(n * 12.9898 + Math.floor(t * 3 + n) * 78.233); }
