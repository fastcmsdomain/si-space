/* Cranes: a paper world in layers. Folded birds follow the hand between the mountains; a tap throws a handful of paper that folds itself into more. */
var VIZ = {
  colors: ['#2A1A78', '#A32C8F', '#FF5F6D', '#FFB65C', '#FFF1C9'],
  bg: '#160b3d',
  flat: true,
  glow: 0.12,

  // The one gentle world: plucked strings in a Japanese scale and paper wings. A tap is a rustle and a flute.
  scale: [220, 233.1, 293.7, 329.6, 392, 440, 466.2, 587.3, 659.3, 784, 880],
  sound: {
    drone: { notes: [73.4, 110, 146.8, 220], type: 'sine', cut: 900, open: 3, gain: 0.26, wind: 0.09 },
    tap: function (A, S, pan) {
      for (var i = 0; i < 11; i++) A.noise({ filter: 'bandpass', cut: rand(1800, 6000), q: 1.4, attack: 0.004, decay: rand(0.03, 0.09), gain: 0.34, wait: i * 0.045 + rand(0, 0.03), pan: pan + rand(-0.4, 0.4), hall: 0.35 });
      [587.3, 659.3, 880, 784].forEach(function (hz, i) { A.tone(hz, { attack: 0.09, decay: 0.75, gain: 0.13, wait: 0.35 + i * 0.2, pan: pan * 0.5, hall: 1, echo: 0.3 }); A.noise({ filter: 'bandpass', cut: hz * 2, q: 12, attack: 0.08, decay: 0.3, gain: 0.25, wait: 0.35 + i * 0.2, pan: pan * 0.5, hall: 0.8 }); });
      A.tone(146.8, { type: 'triangle', attack: 0.004, decay: 2.2, gain: 0.3, wait: 0.3, hall: 0.7 });
    },
    live: function (A, S) {
      A.shape(0.12 + S.energy * 0.6);
      if (!S.every(98)) return;
      var hz = VIZ.scale[clamp(Math.round((1 - S.p.y / S.H) * 10 + rand(-0.7, 0.7)), 0, 10)], pan = S.pan(S.p.x);
      A.tone(hz, { type: 'triangle', cut: hz * 9, cutTo: hz * 1.2, attack: 0.002, decay: 1.3, gain: 0.22, pan: pan, hall: 0.7, echo: 0.2 });
      A.tone(hz * 2.01, { attack: 0.002, decay: 0.35, gain: 0.06, pan: pan, hall: 0.5 });
      for (var i = 0; i < 3; i++) A.noise({ cut: 1400, attack: 0.02, decay: 0.06, gain: 0.09, wait: i * 0.09, pan: pan, hall: 0.3 });
    }
  },

  solid: function (S, tone, k, white) { var c = S.rgb(tone), w = white || 0; return 'rgb(' + (mix(c[0] * k, 255, w) | 0) + ',' + (mix(c[1] * k, 255, w) | 0) + ',' + (mix(c[2] * k, 255, w) | 0) + ')'; },

  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.birds = []; S.paper = []; S.gust = 0; S.lx = 0; S.ly = 0;
    var i, n = S.preview ? 12 : 22;
    for (i = 0; i < n; i++) S.birds.push(VIZ.bird(S, rand(0, S.W), rand(0.1, 0.6) * S.H, i / n, 1));
    // Ridges: each one a torn sheet, rougher and darker the nearer it stands.
    S.ridges = [0, 1, 2, 3, 4].map(function (k) {
      var pts = [], seed = rand(0, 99), step = 14 + k * 3;
      for (var x = -80; x <= S.W + 80 + step; x += step) {
        var u = x / S.unit, y = Math.abs(Math.sin(u * (1.7 + k * 0.5) + seed)) * 0.13 + Math.abs(Math.sin(u * (4.1 + k) + seed * 2)) * 0.06 + Math.sin(u * 13 + seed) * 0.012 + rand(-0.006, 0.006);
        pts.push([x, S.H * (0.6 + k * 0.095) - y * S.unit * (1.15 - k * 0.12)]);
      }
      return pts;
    });
  },
  bird: function (S, x, y, z, fold) { return { x: x, y: y, z: z, vx: rand(40, 120) * (Math.random() < 0.5 ? -1 : 1), vy: rand(-20, 20), beat: rand(0, 1), fold: fold, face: 1, tone: Math.random(), seed: rand(0, 99) }; },

  tap: function (S, x, y) {
    S.gust = 1;
    S.birds.forEach(function (b) { var dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, k = 560 * Math.exp(-d / (S.unit * 0.5)); b.vx += dx / d * k; b.vy += dy / d * k; });
    for (var i = 0; i < 6; i++) { var b = VIZ.bird(S, x + rand(-20, 20), y + rand(-20, 20), rand(0.45, 1), 0), a = rand(0, TAU); b.vx = Math.cos(a) * 260; b.vy = Math.sin(a) * 200 - 80; S.birds.push(b); }
    var max = S.preview ? 24 : 46; if (S.birds.length > max) S.birds.splice(0, S.birds.length - max);
    S.birds.sort(function (a, b) { return a.z - b.z; });
    for (i = 0; i < 26; i++) { var c = rand(0, TAU), v = rand(60, 420); S.paper.push({ x: x, y: y, vx: Math.cos(c) * v, vy: Math.sin(c) * v - 120, a: rand(0, TAU), w: rand(-7, 7), s: rand(4, 11), age: 0, life: rand(1.4, 3), tone: rand(0.3, 1) }); }
  },

  // Eleven paper facets. A bird is a real 3D model, folded flat at fold 0, so light changes on it as it turns.
  drawBird: function (S, b, size) {
    var g = S.g, f = smooth(b.fold), up = Math.sin(b.beat * TAU) * 0.75 + 0.22, tip = Math.sin(b.beat * TAU - 0.9) * 0.95 + 0.25, pitch = clamp(Math.atan2(b.vy, Math.abs(b.vx) + 60), -0.7, 0.7) * f + (1 - f) * b.seed * 3, cp = Math.cos(pitch), sp = Math.sin(pitch), view = 0.5, cv = Math.cos(view), sv = Math.sin(view), yaw = 0.42, cy = Math.cos(yaw), sy = Math.sin(yaw);
    var wing = function (s) { var ix = Math.cos(up) * 0.8, iy = Math.sin(up) * 0.8; return { mid: [0.24, iy * f, s * ix], end: [-0.3, (iy + Math.sin(tip) * 0.85) * f, s * (ix + Math.cos(tip) * 0.85)], back: [-0.42, iy * 0.8 * f, s * ix * 0.85] }; };
    var A = [0.4, 0.02, 0], B = [-0.42, 0.02, 0], K = [0, -0.3 * f, 0], N = [mix(0.8, 1.02, f), 0.74 * f, 0], H = [mix(0.8, 1.42, f), 0.56 * f, 0], T = [mix(-0.8, -1.3, f), 0.72 * f, 0], l = wing(-1), r = wing(1);
    var faces = [[A, l.mid, B], [l.mid, l.back, B], [l.mid, l.end, l.back], [[-0.12, 0.03, 0], T, K], [[0.12, 0.03, 0], N, K], [A, B, K], [N, H, [N[0] - 0.06, N[1] - 0.2, 0]], [A, r.mid, B], [r.mid, r.back, B], [r.mid, r.end, r.back]];
    faces.forEach(function (F, n) {
      var q = F.map(function (v) { var x = v[0] * cp + v[1] * sp, y = -v[0] * sp + v[1] * cp, z = v[2], x2 = x * cy - z * sy, z2 = x * sy + z * cy; return [x2 * b.face, y * cv - z2 * sv, y * sv + z2 * cv]; });
      var ax = q[1][0] - q[0][0], ay = q[1][1] - q[0][1], az = q[1][2] - q[0][2], bx = q[2][0] - q[0][0], by = q[2][1] - q[0][1], bz = q[2][2] - q[0][2], mx = ay * bz - az * by, my = az * bx - ax * bz, mz = ax * by - ay * bx, m = Math.hypot(mx, my, mz) || 1, light = Math.abs(mx * 0.3 * b.face + my * 0.78 + mz * 0.55) / m;
      g.fillStyle = VIZ.solid(S, clamp(0.3 + b.tone * 0.35 + light * 0.45, 0, 1), 0.55 + light * 0.45, smooth(light) * 0.35 * b.z);
      g.beginPath(); q.forEach(function (v) { g.lineTo(b.x + v[0] * size, b.y - v[1] * size); }); g.closePath(); g.fill();
      if (size > 13) { g.strokeStyle = 'rgba(255,255,255,' + (0.18 + light * 0.4).toFixed(2) + ')'; g.lineWidth = 0.7; g.stroke(); }
    });
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, W = S.W, H = S.H, t = S.t, i, calm = S.calm ? 0.4 : 1, e = 1 - Math.exp(-dt * 3);
    g.globalCompositeOperation = 'source-over';
    S.lx += ((p.x / W - 0.5) - S.lx) * e; S.ly += ((p.y / H - 0.5) - S.ly) * e; S.gust *= Math.exp(-dt * 1.4);
    var sky = g.createLinearGradient(0, 0, 0, H * 0.82);
    [[0, 0, 0.55], [0.32, 0.12, 0.75], [0.6, 0.38, 0.85], [0.84, 0.58, 0.95], [1, 0.75, 1]].forEach(function (s) { sky.addColorStop(s[0], VIZ.solid(S, s[1], s[2])); });
    g.fillStyle = sky; g.fillRect(0, 0, W, H);

    // The sun is stacked paper too: five discs, each a shade lighter.
    var sx = W * 0.64 - S.lx * 26, sy = H * 0.4 - S.ly * 18, sr = S.unit * 0.17;
    for (i = 5; i >= 0; i--) { g.globalAlpha = i ? 0.16 : 1; g.fillStyle = VIZ.solid(S, 0.95 - i * 0.05, 1); g.beginPath(); g.arc(sx, sy, sr * (1 + i * 0.3 + Math.sin(t * 0.7 + i) * 0.03 + S.gust * i * 0.08), 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    // Torn clouds drifting at two depths.
    for (i = 0; i < 7; i++) {
      var far = 0.35 + (i % 3) * 0.3, cw = S.unit * (0.2 + (i % 4) * 0.07), x = ((i * 0.37 * W + t * 9 * far * calm) % (W + cw * 2.4)) - cw * 1.2 - S.lx * 60 * far, y = H * (0.12 + (i * 0.29 % 0.42)) - S.ly * 30 * far;
      for (var s = 0; s < 2; s++) { g.fillStyle = s ? VIZ.solid(S, 0.42 + far * 0.12, 1, 0.1) : 'rgba(30,8,60,.22)'; g.globalAlpha = s ? 0.55 : 1; g.beginPath(); var o = s ? 0 : 5; g.moveTo(x - cw, y + o); g.arc(x - cw * 0.4, y + o, cw * 0.24, Math.PI, 0); g.arc(x + cw * 0.12, y + o, cw * 0.32, Math.PI, 0); g.arc(x + cw * 0.6, y + o, cw * 0.18, Math.PI, 0); g.lineTo(x + cw, y + o); g.closePath(); g.fill(); }
      g.globalAlpha = 1;
    }

    var cx = 0, cy = 0; S.birds.forEach(function (b) { cx += b.x / S.birds.length; cy += b.y / S.birds.length; });
    S.birds.forEach(function (b, n) {
      // Flocking: stay near the hand, keep your distance, fly the way your neighbours fly.
      var a = n * 2.4, ring = S.unit * (0.1 + 0.3 * ((n * 0.618) % 1)), tx = p.x + Math.cos(a + t * 0.35) * ring * 1.5, ty = Math.min(p.y, H * 0.66) + Math.sin(a + t * 0.35) * ring * 0.8, dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1, pull = Math.min(300, d * 1.4) * (0.5 + b.z * 0.7) * b.fold;
      b.vx += dx / d * pull * dt; b.vy += (dy / d * pull + Math.sin(t * 1.3 + b.seed) * 40) * dt;
      for (var k = 1; k < 5; k++) { var o = S.birds[(n + k) % S.birds.length], ox = b.x - o.x, oy = b.y - o.y, od = Math.hypot(ox, oy) || 1, room = S.unit * 0.13; if (od < room) { b.vx += ox / od * (room - od) * 9 * dt; b.vy += oy / od * (room - od) * 9 * dt; } b.vx += (o.vx - b.vx) * dt * 0.25; b.vy += (o.vy - b.vy) * dt * 0.25; }
      var v = Math.hypot(b.vx, b.vy), top = (170 + b.z * 190) * (1 + S.gust * 1.2) * calm; if (v > top) { b.vx *= 1 - (1 - top / v) * Math.min(1, dt * 5); b.vy *= 1 - (1 - top / v) * Math.min(1, dt * 5); }
      if (!b.fold || b.fold < 1) { b.fold = Math.min(1, b.fold + dt * 1.3); b.vx *= Math.exp(-dt); }
      b.x += b.vx * dt; b.y += b.vy * dt; b.face += ((b.vx > 0 ? 1 : -1) - b.face) * (1 - Math.exp(-dt * 7)); b.beat += dt * (1.5 + clamp(-b.vy / 160, -0.7, 1.3) + S.gust) * calm;
    });

    var drawn = 0, flock = function (limit) { while (drawn < S.birds.length && S.birds[drawn].z <= limit) { var b = S.birds[drawn++]; g.globalAlpha = 0.6 + b.z * 0.4; VIZ.drawBird(S, b, S.unit * (0.024 + b.z * b.z * 0.075)); g.globalAlpha = 1; } };
    S.ridges.forEach(function (pts, k) {
      flock(k * 0.17);
      var near = (k + 1) / 5, ox = -S.lx * 26 * near * (1 + k * 0.6), oy = -S.ly * 12 * near;
      var draw = function (dx, dy) { g.beginPath(); g.moveTo(-90, H + 40); pts.forEach(function (q) { g.lineTo(q[0] + dx, q[1] + dy + Math.sin(q[0] * 0.01 + t * 0.5 + k) * 1.5); }); g.lineTo(W + 90, H + 40); g.closePath(); };
      // A soft shadow on the sheet behind, the sheet, then its torn white edge.
      g.fillStyle = 'rgba(20,4,50,.20)'; draw(ox - 5, oy - 9); g.fill();
      var f = g.createLinearGradient(0, H * (0.42 + k * 0.09), 0, H * (0.85 + k * 0.05)); f.addColorStop(0, VIZ.solid(S, 0.5 - k * 0.125, 0.92 - k * 0.12)); f.addColorStop(1, VIZ.solid(S, 0.36 - k * 0.09, 0.8 - k * 0.14));
      draw(ox, oy); g.fillStyle = f; g.fill(); g.strokeStyle = VIZ.solid(S, 0.8 - k * 0.1, 1, 0.3); g.globalAlpha = 0.75 - k * 0.1; g.lineWidth = 1.3; g.stroke(); g.globalAlpha = 1;
    });
    flock(2);

    S.paper = S.paper.filter(function (q) {
      q.age += dt; if (q.age > q.life) return false;
      q.vx = q.vx * Math.exp(-dt * 1.6) + Math.sin(t * 3 + q.a) * 60 * dt; q.vy = q.vy * Math.exp(-dt * 1.6) + 130 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.w * dt;
      var c = Math.cos(q.a) * q.s, n = Math.sin(q.a) * q.s, flip = Math.cos(q.age * q.w); g.globalAlpha = smooth((q.life - q.age) * 2); g.fillStyle = VIZ.solid(S, q.tone, 1, 0.25 + 0.3 * Math.abs(flip));
      g.beginPath(); g.moveTo(q.x + c, q.y + n); g.lineTo(q.x - n * flip, q.y + c * flip); g.lineTo(q.x - c, q.y - n); g.lineTo(q.x + n * flip, q.y - c * flip); g.fill(); g.globalAlpha = 1;
      return true;
    });
  }
};
