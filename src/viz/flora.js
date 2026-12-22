/* Flora: a flower no one has catalogued. It opens towards the pointer; each tap folds it up and grows a new species. */
var VIZ = {
  colors: ['#FF0A54', '#FF4D9D', '#FFA6D9', '#D4FF3D'],
  bg: '#12030c',
  haze: 0.95,
  galaxy: function (S) { return [S.W * 0.5, S.H * 0.45, Math.max(S.W, S.H) * 0.85, 0.5]; },

  // Something breathing: soft voices rise as it opens. A tap is an inhale, then a new chord for the new species.
  roots: [130.8, 146.8, 174.6, 196, 116.5],
  sound: {
    drone: { notes: [65.4, 98, 130.8, 196], type: 'triangle', cut: 260, open: 7, gain: 0.32 },
    tap: function (A, S, pan) {
      A.noise({ filter: 'bandpass', cut: 500, cutTo: 2600, q: 1.5, attack: 0.36, decay: 0.12, gain: 0.3, pan: pan, hall: 0.8 });
      var root = VIZ.roots[S.kind % 5];
      [1, 1.5, 2, 2.5, 3, 3.75, 4.5, 6].forEach(function (m, i) { A.tone(root * m, { type: 'triangle', cut: 3000, attack: 0.06 + i * 0.02, decay: 2.2, gain: 0.13 - i * 0.009, wait: 0.42 + i * 0.075, pan: (i % 2 ? 0.7 : -0.7) * i / 8, hall: 1, echo: 0.3 }); });
      A.tone(root / 2, { to: root / 4, attack: 0.02, decay: 1.6, gain: 0.45, wait: 0.4, hall: 0.4 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.75, VIZ.roots[S.kind % 5] / 130.8);
      if (!S.every(95)) return;
      var hz = VIZ.roots[S.kind % 5] * [1.5, 2, 2.25, 3, 3.75, 4, 4.5, 6][clamp(Math.round((1 - S.p.y / S.H) * 7 + rand(-0.5, 0.5)), 0, 7)];
      A.tone(hz, { type: 'triangle', cut: 2600, attack: 0.09, decay: 0.95, gain: 0.13, pan: S.pan(S.p.x), hall: 1, echo: 0.35 });
      A.tone(hz * 2.005, { attack: 0.14, decay: 0.7, gain: 0.04, pan: -S.pan(S.p.x), hall: 1 });
    }
  },

  species: [
    { n: 8, layers: 4, wide: 0.42, curl: -0.35, twist: 0.25, wave: 0.05, tip: 1 },
    { n: 5, layers: 5, wide: 0.72, curl: 0.25, twist: 0.7, wave: 0.12, tip: 0.6 },
    { n: 13, layers: 3, wide: 0.19, curl: -0.6, twist: 0.1, wave: 0.02, tip: 1.5 },
    { n: 3, layers: 6, wide: 1.05, curl: 0.2, twist: 1.05, wave: 0.18, tip: 0.7 },
    { n: 10, layers: 4, wide: 0.3, curl: 0.7, twist: -0.5, wave: 0.09, tip: 1.2 }
  ],

  init: function (S) {
    S.kind = S.kind || 0; S.L = Math.min(S.W * 0.5, S.H * 0.46); S.open = 0.2; S.fold = 0; S.pollen = []; S.arcs = []; S.next = 0; S.yaw = 0; S.tx = 0; S.ty = 1; S.flash = 0;
    for (var i = 0; i < (S.preview ? 30 : 80); i++) S.pollen.push({ x: rand(0, S.W), y: rand(0, S.H), vx: 0, vy: 0, s: rand(0.7, 2), seed: rand(0, TAU), tone: rand(0.4, 1) });
  },

  tap: function (S, x, y) {
    if (S.fold > 0.45) return;
    S.fold = 1; S.swapped = false;
    S.pollen.forEach(function (q) { var dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy) || 1, k = 420 * Math.exp(-d / 260); q.vx += dx / d * k; q.vy += dy / d * k; });
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, i, j, cx = S.W / 2, cy = S.H * 0.47, calm = S.calm ? 0.4 : 1;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = g.lineCap = 'round';

    var near = smooth(1.25 - Math.hypot(p.x - cx, p.y - cy) / (S.L * 1.5)) * p.power, goal = 0.45 + near * 0.55 + Math.sin(S.t * 0.7) * 0.06;
    if (S.fold > 0) {
      // Fold, swap species while closed, burst open.
      S.fold -= dt * 1.15;
      if (S.fold > 0.6) goal = -0.25;
      else if (!S.swapped) {
        S.swapped = true; S.kind = (S.kind + 1) % VIZ.species.length; S.flash = 1;
        for (i = 0; i < (S.preview ? 26 : 60); i++) { var b = rand(0, TAU), v = rand(60, 520); S.pollen.push({ x: cx, y: cy, vx: Math.cos(b) * v, vy: Math.sin(b) * v * 0.8, s: rand(0.8, 2.4), seed: rand(0, TAU), tone: rand(0.3, 1) }); }
        if (S.pollen.length > 240) S.pollen.splice(0, S.pollen.length - 240);
      } else goal = 1.15;
    }
    S.open += (goal - S.open) * (1 - Math.exp(-dt * (S.fold > 0 ? 9 : 2.6)));
    S.flash *= Math.exp(-dt * 2.6);
    S.yaw += dt * (0.16 + S.flash) * calm + p.vx * dt * 0.0009 * (p.auto ? 0 : 1);
    var e = 1 - Math.exp(-dt * 3);
    S.tx += ((p.x / S.W - 0.5) * 0.9 - S.tx) * e; S.ty += (1.02 + (p.y / S.H - 0.5) * 0.55 - S.ty) * e;

    var kind = VIZ.species[S.kind], ct = Math.cos(S.ty), st = Math.sin(S.ty), cr = Math.cos(S.tx * 0.6), sr = Math.sin(S.tx * 0.6);
    var project = function (x, y, z) {
      // z is up along the stem; tilt towards the viewer, lean to the side, then perspective.
      var py = y * st - z * ct, pz = y * ct + z * st, k = 2.6 / (2.6 - pz / S.L), qx = x * cr - py * sr, qy = x * sr + py * cr;
      return [cx + qx * k, cy + S.L * 0.1 + qy * k, pz];
    };
    var petal = function (layer, a, len, open, u, w) {
      var elev = mix(1.45, 0.16, open) + kind.curl * open * u * u * 0.9, half = kind.wide * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(u, kind.tip) * 0.98 + 0.02)), 0.8);
      var ang = a + w * half + kind.twist * u * (0.4 + 0.6 * open), r = len * u * Math.cos(elev) + S.L * 0.05, z = len * u * Math.sin(elev) - (1 - Math.abs(w)) * 0.05 * len * u + Math.sin(u * 9 + w * 3 - S.t * 2 + layer) * kind.wave * len * u * 0.5;
      return project(Math.cos(ang) * r, Math.sin(ang) * r, z);
    };

    var core = g.createRadialGradient(cx, cy, 0, cx, cy, S.L * 0.9);
    core.addColorStop(0, S.col(0.3, 0.12 + S.flash * 0.35)); core.addColorStop(1, S.col(0, 0));
    g.fillStyle = core; g.fillRect(0, 0, S.W, S.H);

    var threads = S.preview ? 3 : 5, steps = S.preview ? 10 : 14;
    for (var layer = 0; layer < kind.layers; layer++) {
      var inner = layer / (kind.layers - 1), len = S.L * mix(1, 0.4, inner), open = clamp(S.open * mix(1.12, 0.72, inner), -0.1, 1.2);
      for (i = 0; i < kind.n; i++) {
        var a = (i + (layer % 2) * 0.5) / kind.n * TAU + S.yaw * (layer % 2 ? -0.6 : 1) + layer * 0.2, tip = petal(layer, a, len, open, 1, 0), root = petal(layer, a, len, open, 0, 0), u, q;
        var depth = clamp(0.62 + tip[2] / S.L * 0.45, 0.25, 1), shade = g.createLinearGradient(root[0], root[1], tip[0] + 0.1, tip[1]);
        shade.addColorStop(0, S.col(0.05 + inner * 0.3, 0.02 * depth)); shade.addColorStop(0.6, S.col(0.15 + inner * 0.3, 0.12 * depth)); shade.addColorStop(1, S.col(0.45 + inner * 0.4, 0.3 * depth));
        // Outlines fade towards the heart, where dozens of them meet.
        var shade2 = g.createLinearGradient(root[0], root[1], tip[0] + 0.1, tip[1]);
        shade2.addColorStop(0, S.col(0.1, 0.06)); shade2.addColorStop(0.45, S.col(0.25 + inner * 0.3, 0.55 * depth)); shade2.addColorStop(1, S.col(0.6 + inner * 0.4, 0.95 * depth));
        g.beginPath();
        for (j = 0; j <= steps; j++) { q = petal(layer, a, len, open, j / steps, -1); g.lineTo(q[0], q[1]); }
        for (j = steps; j >= 0; j--) { q = petal(layer, a, len, open, j / steps, 1); g.lineTo(q[0], q[1]); }
        g.fillStyle = shade; g.fill();
        g.strokeStyle = shade2; g.lineWidth = 1.7; g.stroke();
        for (var h = 1; h <= threads; h++) {
          g.beginPath();
          for (j = 0; j <= steps; j++) { q = petal(layer, a, len, open, j / steps, h / (threads + 1) * 2 - 1); g.lineTo(q[0], q[1]); }
          g.strokeStyle = shade; g.lineWidth = 1.1; g.stroke();
        }
        // Light climbs every petal.
        u = (S.t * 0.35 + i * 0.37 + layer * 0.21) % 1; q = petal(layer, a, len, open, u, 0);
        g.fillStyle = S.col(1, Math.sin(u * Math.PI) * depth, 0.3); g.beginPath(); g.arc(q[0], q[1], 1.9, 0, TAU); g.fill();
      }
    }

    // Stamens reach for the pointer and spark when it comes close.
    var tips = [], count = S.preview ? 14 : 26;
    for (i = 0; i < count; i++) {
      var sa = i * 2.4 + S.yaw, sr0 = Math.sqrt((i + 0.5) / count), sway = Math.sin(S.t * 1.4 + i) * 0.06, l2 = S.L * (0.42 + 0.12 * Math.sin(i * 5)) * clamp(0.5 + S.open * 0.6, 0.4, 1.1), m, e1;
      var x1 = Math.cos(sa) * S.L * 0.24 * sr0 * S.open * 1.3 + sway * S.L, y1 = Math.sin(sa) * S.L * 0.24 * sr0 * S.open * 1.3;
      var b0 = project(0, 0, 0); m = project(x1 * 0.25, y1 * 0.25, l2 * 0.6); e1 = project(x1, y1, l2);
      e1[0] += (p.x - e1[0]) * 0.1 * near; e1[1] += (p.y - e1[1]) * 0.1 * near;
      g.strokeStyle = S.col(0.75, 0.5); g.lineWidth = 1.1; g.beginPath(); g.moveTo(b0[0], b0[1]); g.quadraticCurveTo(m[0], m[1], e1[0], e1[1]); g.stroke();
      g.fillStyle = S.col(1, 0.95, 0.15); g.beginPath(); g.arc(e1[0], e1[1], 2.4 + near * 1.4 + S.flash * 2, 0, TAU); g.fill();
      tips.push(e1);
    }
    S.next -= dt;
    if (S.next <= 0) {
      S.next = 0.075; S.arcs = [];
      if (near > 0.2) for (i = 0; i < 1 + near * 3; i++) { var o = tips[Math.random() * tips.length | 0]; S.arcs.push(boltPath(o[0], o[1], p.x, p.y, 0.18)); }
    }
    S.arcs.forEach(function (a) { S.bolt(a, 1, 0.75 * p.power, 1.1); });

    S.pollen.forEach(function (q) {
      q.vx = q.vx * Math.exp(-dt * 1.3) + Math.sin(S.t * 0.8 + q.seed) * 10 * dt; q.vy = q.vy * Math.exp(-dt * 1.3) - 5 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt - dt * 5;
      if (q.y < -8) { q.y = S.H + 8; q.x = rand(0, S.W); }
      g.fillStyle = S.col(q.tone, 0.45 + 0.35 * Math.sin(S.t * 2 + q.seed)); g.beginPath(); g.arc(q.x, q.y, q.s, 0, TAU); g.fill();
    });
  }
};
