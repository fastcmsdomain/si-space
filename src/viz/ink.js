/* Ink: fluorescent dye in dark water, a real fluid simulation. The pointer stirs it; a tap drops a bomb of colour. */
var VIZ = {
  colors: ['#00FFD1', '#1F6BFF', '#C02BFF', '#FF2B8A', '#FF9A3D', '#00FFD1'],
  bg: '#04040f',
  haze: 0.35,
  glow: 0.45,
  galaxy: function (S) { return [S.W * 0.76, S.H * 0.28, Math.max(S.W, S.H) * 0.36, 0.35]; },

  // Air over the rim of a glass: noise squeezed until it sings. A tap is a gulp of deep water and a cloud of breath.
  sound: {
    drone: { notes: [58.3, 87.3, 116.5, 146.8], type: 'sine', cut: 600, open: 4, gain: 0.34, wind: 0.05 },
    tap: function (A, S, pan) {
      A.tone(52, { to: 170, attack: 0.02, decay: 0.32, gain: 0.7, pan: pan * 0.4, hall: 0.5 });
      A.tone(180, { to: 44, attack: 0.02, decay: 1.1, gain: 0.5, wait: 0.26, hall: 0.5 });
      [349.2, 466.2, 587.3, 698.5, 880].forEach(function (hz, i) { A.noise({ filter: 'bandpass', cut: hz, q: 55, attack: 0.3 + i * 0.08, decay: 2.4, gain: 1.5, wait: 0.1, pan: (i - 2) * 0.4, hall: 1, echo: 0.2 }); });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.7, 1 + S.energy * 0.03);
      if (!S.every(88)) return;
      var hz = [349.2, 392, 466.2, 523.3, 587.3, 698.5, 784, 932.3][clamp(Math.round((1 - S.p.y / S.H) * 7 + rand(-0.6, 0.6)), 0, 7)];
      A.noise({ filter: 'bandpass', cut: hz, q: 60, attack: 0.12, decay: 0.9, gain: 1.7, pan: S.pan(S.p.x), hall: 1, echo: 0.25 });
      A.tone(hz, { attack: 0.1, decay: 0.6, gain: 0.04, pan: S.pan(S.p.x), hall: 1 });
    }
  },

  init: function (S) {
    // Motion lives on a coarse grid, colour on one twice as fine.
    var cells = S.preview ? 2600 : 6200, h = Math.sqrt(S.W * S.H / cells);
    S.nx = Math.max(16, Math.round(S.W / h)); S.ny = Math.max(16, Math.round(S.H / h)); S.h = S.W / S.nx; S.vh = S.H / S.ny;
    S.mx = S.nx * 2; S.my = S.ny * 2;
    var n = S.nx * S.ny, m = S.mx * S.my, F = function (k) { return new Float32Array(k); };
    S.u = F(n); S.v = F(n); S.u2 = F(n); S.v2 = F(n); S.pr = F(n); S.dv = F(n); S.dye = [F(m), F(m), F(m)]; S.dye2 = [F(m), F(m), F(m)];
    S.img = document.createElement('canvas'); S.img.width = S.mx; S.img.height = S.my; S.ix = S.img.getContext('2d'); S.px = S.ix.createImageData(S.mx, S.my);
    S.dust = []; S.rings = []; S.hue = Math.random();
    // Start with colour already in the water.
    for (var k = 0; k < 9; k++) { var a = rand(0, TAU); VIZ.splat(S, S.W * rand(0.08, 0.92), S.H * rand(0.08, 0.92), Math.cos(a) * 420, Math.sin(a) * 420, k / 9, rand(0.7, 1.3), Math.min(S.W, S.H) * rand(0.07, 0.13), 0); }
    for (var i = 0; i < (S.preview ? 60 : 190); i++) S.dust.push({ x: rand(0, S.W), y: rand(0, S.H), s: rand(0.6, 1.7), t: Math.random() });
  },

  splat: function (S, x, y, vx, vy, tone, amount, radius, burst) {
    var i, j, k, r2 = radius * radius, c = S.rgb(tone), gx = x / S.h, gy = y / S.vh, rx = Math.ceil(radius * 2.4 / S.h);
    for (j = Math.max(1, gy - rx | 0); j < Math.min(S.ny - 1, gy + rx); j++) for (i = Math.max(1, gx - rx | 0); i < Math.min(S.nx - 1, gx + rx); i++) {
      var dx = (i + 0.5) * S.h - x, dy = (j + 0.5) * S.vh - y, d = dx * dx + dy * dy, f = Math.exp(-d / r2), l = Math.sqrt(d) || 1;
      k = j * S.nx + i; S.u[k] += f * (vx + dx / l * burst); S.v[k] += f * (vy + dy / l * burst);
    }
    gx *= 2; gy *= 2; rx *= 2;
    for (j = Math.max(1, gy - rx | 0); j < Math.min(S.my - 1, gy + rx); j++) for (i = Math.max(1, gx - rx | 0); i < Math.min(S.mx - 1, gx + rx); i++) {
      var ex = (i + 0.5) * S.h / 2 - x, ey = (j + 0.5) * S.vh / 2 - y, q = Math.exp(-(ex * ex + ey * ey) / r2) * amount / 255;
      k = j * S.mx + i; S.dye[0][k] += c[0] * q; S.dye[1][k] += c[1] * q; S.dye[2][k] += c[2] * q;
    }
  },

  tap: function (S, x, y) {
    var R = Math.min(S.W, S.H);
    S.hue = (S.hue + 0.23) % 1;
    VIZ.splat(S, x, y, 0, 0, S.hue, 1.5, R * 0.085, 1500);
    for (var i = 0; i < 6; i++) { var a = i / 6 * TAU + S.t, d = R * 0.09; VIZ.splat(S, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(a + 0.9) * 900, Math.sin(a + 0.9) * 900, (S.hue + 0.12 + i * 0.07) % 1, 0.9, R * 0.04, 0); }
    S.rings.push({ x: x, y: y, age: 0 });
  },

  carry: function (S, out, src, w, h, dt, keep) {
    // Follow the flow backwards and pick up what was there.
    var nx = S.nx, ny = S.ny, U = S.u, V = S.v, k = w / nx, sx = dt / (S.h / k), sy = dt / (S.vh / k), i, j, c;
    for (j = 1; j < h - 1; j++) for (i = 1; i < w - 1; i++) {
      var o = j * w + i, a = (i / k | 0) + (j / k | 0) * nx, x = i - U[a] * sx, y = j - V[a] * sy;
      if (k > 1) {
        // Smooth the coarse velocity, or its cells would show in the dye.
        var fx = (i + 0.5) / k - 0.5, fy = (j + 0.5) / k - 0.5, x0 = fx < 0 ? 0 : fx > nx - 2 ? nx - 2 : fx | 0, y0 = fy < 0 ? 0 : fy > ny - 2 ? ny - 2 : fy | 0, p = fx - x0, q = fy - y0, b = y0 * nx + x0;
        x = i - ((U[b] * (1 - p) + U[b + 1] * p) * (1 - q) + (U[b + nx] * (1 - p) + U[b + nx + 1] * p) * q) * sx; y = j - ((V[b] * (1 - p) + V[b + 1] * p) * (1 - q) + (V[b + nx] * (1 - p) + V[b + nx + 1] * p) * q) * sy;
      }
      x = x < 0.5 ? 0.5 : x > w - 1.5 ? w - 1.5 : x; y = y < 0.5 ? 0.5 : y > h - 1.5 ? h - 1.5 : y;
      var X = x | 0, Y = y | 0, s = x - X, t = y - Y, z = Y * w + X, A = (1 - s) * (1 - t), B = s * (1 - t), C = (1 - s) * t, D = s * t;
      for (c = 0; c < src.length; c++) { var f = src[c]; out[c][o] = (f[z] * A + f[z + 1] * B + f[z + w] * C + f[z + w + 1] * D) * keep; }
    }
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, nx = S.nx, ny = S.ny, i, j, k, n, R = Math.min(S.W, S.H), t = S.t, u = S.u, v = S.v, calm = S.calm ? 0.4 : 1;
    // Five slow springs feed the water so it never runs clear.
    for (i = 0; i < 5; i++) {
      var a = t * (0.21 + i * 0.07) * calm + i * 1.9, x = S.W * (0.5 + 0.42 * Math.sin(a)), y = S.H * (0.46 + 0.34 * Math.cos(a * 1.31 + i));
      VIZ.splat(S, x, y, Math.cos(a) * 1900 * dt, -Math.sin(a * 1.31 + i) * 1900 * dt, (t * 0.03 + i / 5) % 1, 2.1 * dt, R * 0.06, 0);
    }
    var speed = Math.hypot(p.vx, p.vy);
    if (speed > 12) VIZ.splat(S, p.x, p.y, p.vx * 13 * dt, p.vy * 13 * dt, (S.hue + t * 0.05) % 1, clamp(speed / 900, 0.12, 1.1) * 5.5 * dt * p.power, R * 0.042, 0);

    // Swirl: puts back the small whirls that a coarse grid smears out.
    var curl = S.dv;
    for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) { k = j * nx + i; curl[k] = v[k + 1] - v[k - 1] - u[k + nx] + u[k - nx]; }
    for (j = 2; j < ny - 2; j++) for (i = 2; i < nx - 2; i++) {
      k = j * nx + i; var gx = Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]), gy = Math.abs(curl[k + nx]) - Math.abs(curl[k - nx]), l = Math.sqrt(gx * gx + gy * gy) + 1e-3, w = curl[k] * dt * 5.5;
      u[k] += gy / l * w; v[k] -= gx / l * w;
    }
    // Pressure: makes the flow go round things instead of piling up.
    var P = S.pr, D = S.dv; 
    for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) { k = j * nx + i; D[k] = (u[k + 1] - u[k - 1] + v[k + nx] - v[k - nx]) * 0.5; P[k] *= 0.8; }
    for (n = 0; n < 14; n++) for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) { k = j * nx + i; P[k] += ((P[k - 1] + P[k + 1] + P[k - nx] + P[k + nx] - D[k]) * 0.25 - P[k]) * 1.5; }
    for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) { k = j * nx + i; u[k] -= (P[k + 1] - P[k - 1]) * 0.5; v[k] -= (P[k + nx] - P[k - nx]) * 0.5; }
    VIZ.carry(S, [S.u2, S.v2], [u, v], nx, ny, dt, Math.exp(-dt * 0.35));
    var swap = S.u; S.u = S.u2; S.u2 = swap; swap = S.v; S.v = S.v2; S.v2 = swap;
    VIZ.carry(S, S.dye2, S.dye, S.mx, S.my, dt, Math.exp(-dt * 0.17));
    swap = S.dye; S.dye = S.dye2; S.dye2 = swap;

    // Shade the dye like a thick glossy liquid: its thickness is a surface, lit from the upper left.
    var q = S.px.data, r = S.dye[0], e = S.dye[1], b = S.dye[2], m = S.mx, last = S.my - 1;
    for (j = 1; j < last; j++) for (i = 1; i < m - 1; i++) {
      k = j * m + i; var sum = r[k] + e[k] + b[k], grey = Math.min(r[k], e[k], b[k]) * 0.72; n = k * 4;
      if (sum < 0.015) { q[n + 3] = 0; continue; }
      var sx = r[k + 1] + e[k + 1] + b[k + 1] - r[k - 1] - e[k - 1] - b[k - 1], sy = r[k + m] + e[k + m] + b[k + m] - r[k - m] - e[k - m] - b[k - m];
      var lit = 1 / Math.sqrt(1 + (sx * sx + sy * sy) * 7), shine = (-(sx + sy) * 1.55 + 0.75) * lit; shine = shine > 0 ? shine * shine * shine * shine : 0; if (shine > 1.4) shine = 1.4;
      var body = 0.62 + 0.38 * lit, gloss = shine * 0.3 * (sum < 0.8 ? sum / 0.8 : 1), R1 = (1 - Math.exp((grey - r[k]) * 1.7)) * body + gloss, G1 = (1 - Math.exp((grey - e[k]) * 1.7)) * body + gloss, B1 = (1 - Math.exp((grey - b[k]) * 1.7)) * body + gloss, top = Math.max(R1, G1, B1, 0.001), al = top > 1 ? 1 : top;
      q[n] = R1 / top * 255; q[n + 1] = G1 / top * 255; q[n + 2] = B1 / top * 255; q[n + 3] = al * 255;
    }
    S.ix.putImageData(S.px, 0, 0);
    g.clearRect(0, 0, S.W, S.H);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(S.img, 0, 0, S.W, S.H);

    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    S.dust.forEach(function (o) {
      k = clamp(o.y / S.vh | 0, 0, ny - 1) * nx + clamp(o.x / S.h | 0, 0, nx - 1);
      var U = S.u[k], V = S.v[k], f = Math.min(1, Math.hypot(U, V) / 160);
      o.x += U * dt; o.y += V * dt; o.t -= dt * 0.12;
      if (o.t < 0 || o.x < 0 || o.y < 0 || o.x > S.W || o.y > S.H) { o.x = rand(0, S.W); o.y = rand(0, S.H); o.t = 1; }
      g.strokeStyle = 'rgba(255,255,255,' + (Math.sin(o.t * Math.PI) * (0.12 + f * 0.8)).toFixed(3) + ')'; g.lineWidth = o.s; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x - U * 0.03 - 0.1, o.y - V * 0.03); g.stroke();
    });
    S.rings = S.rings.filter(function (o) { o.age += dt; var f = 1 - o.age / 0.6; if (f <= 0) return false; g.strokeStyle = 'rgba(255,255,255,' + (f * 0.7).toFixed(3) + ')'; g.lineWidth = 2.4 * f; g.beginPath(); g.arc(o.x, o.y, (1 - f * f) * R * 0.34, 0, TAU); g.stroke(); return true; });
  }
};
