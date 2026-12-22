/* Orbit: a planet of points. The pointer spins it and pulls its surface up; a tap discharges across the globe. */
var VIZ = {
  colors: ['#00A7A0', '#1FFFE0', '#FFF04A'],
  bg: '#02100f',
  galaxy: function (S) { return [S.W * 0.2, S.H * 0.26, Math.max(S.W, S.H) * 0.5, 0.75]; },

  // Listening to a planet: a choir-like pad, sonar with a distant reply, and telemetry that answers the hand.
  sound: {
    drone: { notes: [65.4, 98, 146.8, 196, 293.7], type: 'triangle', cut: 340, open: 5, gain: 0.3 },
    tap: function (A, S, pan) {
      A.tone(1174.7, { to: 1108, decay: 1.6, gain: 0.3, pan: pan, hall: 1, echo: 0.7 });
      A.tone(587.3, { decay: 1.1, gain: 0.16, pan: pan, hall: 0.8 });
      A.tone(98, { to: 49, decay: 1.4, gain: 0.5, hall: 0.4 });
      A.tone(880, { to: 830, decay: 1.8, gain: 0.1, wait: 1.15, pan: -pan, dry: 0.15, hall: 1, echo: 0.5 });
    },
    live: function (A, S) {
      var spin = Math.min(1, Math.abs(S.wy) / 4);
      A.shape(0.15 + spin * 0.4 + S.energy * 0.4, S.p.auto ? 1 : 1 + clamp(S.wy - 0.25, -4, 4) * 0.02);
      if (S.every(110)) VIZ.sound.signal(A, S, S.p.x);
    },
    signal: function (A, S, x) {
      var hz = [784, 880, 1174.7, 1318.5, 1568, 1760][clamp(Math.round((1 - S.p.y / S.H) * 5 + rand(-1, 1)), 0, 5)], pan = S.pan(x), n = 1 + (Math.random() * 3 | 0);
      for (var i = 0; i < n; i++) A.tone(hz * (i % 2 ? 1.5 : 1), { attack: 0.004, decay: 0.09, gain: 0.08, wait: i * 0.085, pan: pan, hall: 0.7, echo: 0.4 });
    }
  },

  init: function (S) {
    var n = S.preview ? 520 : Math.round(clamp(S.W * S.H / 620, 650, 1500)), gold = Math.PI * (3 - Math.sqrt(5));
    S.dots = [];
    for (var i = 0; i < n; i++) {
      var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * gold;
      S.dots.push({ x: Math.cos(a) * r, y: y, z: Math.sin(a) * r, heat: 0, sx: 0, sy: 0, d: 0 });
    }
    S.R = Math.min(S.W, S.H) * 0.34;
    S.yaw = 0; S.pitch = -0.3; S.wy = 0.25; S.wx = 0; S.arcs = []; S.waves = []; S.next = 0.3;
  },

  turn: function (S, q) {
    var cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cx = Math.cos(S.pitch), sx = Math.sin(S.pitch);
    var x = q.x * cy + q.z * sy, z = -q.x * sy + q.z * cy;
    return { x: x, y: q.y * cx - z * sx, z: q.y * sx + z * cx };
  },
  project: function (S, v, lift) {
    var k = S.R * lift * 2.8 / (2.8 - v.z * lift);
    return [S.W / 2 + v.x * k, S.H / 2 + v.y * k];
  },

  arc: function (S, from, to) { S.arcs.push({ a: from, b: to, age: 0, life: rand(0.7, 1.5), tone: rand(0.45, 1) }); from.heat = 1; },

  tap: function (S, x, y) {
    var best = null, bd = 1e9;
    S.dots.forEach(function (q) { if (q.d < 0) return; var d = Math.hypot(q.sx - x, q.sy - y); if (d < bd) { bd = d; best = q; } });
    if (!best) return;
    S.waves.push({ q: best, age: 0 });
    for (var i = 0; i < 9; i++) VIZ.arc(S, best, S.dots[Math.random() * S.dots.length | 0]);
  },

  ring: function (S, size, tilt, spin, tone, front) {
    // One half of an orbit, so that the planet can sit between the two halves.
    var g = S.g, i, a, begun = false, ct = Math.cos(tilt), st = Math.sin(tilt);
    var at = function (a) {
      var x = Math.cos(a) * size, z = Math.sin(a) * size, y = z * 0.32 + Math.sin(S.pitch) * z * 0.4;
      return [S.W / 2 + (x * ct - y * st) * S.R, S.H / 2 + (x * st + y * ct) * S.R];
    };
    g.beginPath();
    for (i = 0; i <= 40; i++) { a = at((front ? 0 : Math.PI) + i / 40 * Math.PI); if (begun) g.lineTo(a[0], a[1]); else g.moveTo(a[0], a[1]); begun = true; }
    g.strokeStyle = S.col(tone, front ? 0.75 : 0.25); g.lineWidth = 1.4; g.stroke();
    var m = ((S.t * spin) % TAU + TAU) % TAU;
    if ((m < Math.PI) === front) { a = at(m); g.fillStyle = S.col(tone, 1, 0.6); g.beginPath(); g.arc(a[0], a[1], 4.5, 0, TAU); g.fill(); }
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, calm = S.calm ? 0.3 : 1;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    if (!p.auto) { S.wy += p.vx * dt * 0.0075; S.wx -= p.vy * dt * 0.006; }
    S.wy += (0.25 * calm - S.wy) * (1 - Math.exp(-dt * 1.2)); S.wx *= Math.exp(-dt * 2);
    S.yaw += S.wy * dt; S.pitch = clamp(S.pitch + S.wx * dt + (-0.3 - S.pitch) * dt * 0.3, -1.2, 1.2);

    VIZ.ring(S, 1.42, -0.35, 0.9, 1, false); VIZ.ring(S, 1.3, 0.75, -0.7, 0.4, false);

    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 1.6; });
    var reach = S.R * 0.62;
    S.dots.forEach(function (q) {
      var v = VIZ.turn(S, q), s = VIZ.project(S, v, 1);
      S.waves.forEach(function (w) {
        var angle = Math.acos(clamp(q.x * w.q.x + q.y * w.q.y + q.z * w.q.z, -1, 1));
        q.heat = Math.max(q.heat, smooth(1 - Math.abs(angle - w.age * 2.2) / 0.24) * (1 - w.age / 1.6));
      });
      q.heat *= Math.exp(-dt * 2.4);
      var near = v.z > 0 ? smooth(1 - Math.hypot(s[0] - p.x, s[1] - p.y) / reach) * p.power : 0;
      var h = Math.max(near, q.heat);
      if (h > 0.01) s = VIZ.project(S, v, 1 + h * 0.2);
      q.sx = s[0]; q.sy = s[1]; q.d = v.z;
      var depth = (v.z + 1) / 2, r = (0.6 + depth * 1.5 + h * 1.9) * clamp(S.R / 210, 0.7, 1.25);
      g.fillStyle = S.col(depth * 0.4 + h * 0.6, 0.1 + depth * depth * 0.75 + h * 0.3);
      g.beginPath(); g.arc(s[0], s[1], r, 0, TAU); g.fill();
    });

    S.next -= dt;
    if (S.next <= 0) {
      S.next = p.auto ? 0.55 : 0.22;
      var a = S.dots[Math.random() * S.dots.length | 0], b = S.dots[Math.random() * S.dots.length | 0];
      if (!p.auto) S.dots.forEach(function (q) { if (q.d > 0 && Math.hypot(q.sx - p.x, q.sy - p.y) < Math.hypot(a.sx - p.x, a.sy - p.y)) a = q; });
      VIZ.arc(S, a, b);
    }
    // Discharges leap over the surface along the shortest way round, then fade from the tail.
    S.arcs = S.arcs.filter(function (c) {
      c.age += dt;
      var life = c.age / c.life;
      if (life > 1) return false;
      var head = smooth(life * 2), tail = smooth(life * 2 - 1), pts = [], N = 22;
      for (var i = 0; i <= N; i++) {
        var u = mix(tail, head, i / N), x = mix(c.a.x, c.b.x, u), y = mix(c.a.y, c.b.y, u), z = mix(c.a.z, c.b.z, u), d = Math.hypot(x, y, z) || 1;
        var v = VIZ.turn(S, { x: x / d, y: y / d, z: z / d }), s = VIZ.project(S, v, 1 + Math.sin(u * Math.PI) * 0.32);
        var jag = i && i < N ? S.R * 0.018 : 0;
        pts.push(s[0] + rand(-jag, jag), s[1] + rand(-jag, jag));
      }
      if (head > 0.97) c.b.heat = Math.max(c.b.heat, 1 - tail);
      S.bolt(pts, c.tone, 0.85, 1.2);
      return true;
    });
    if (S.arcs.length > 40) S.arcs.splice(0, S.arcs.length - 40);

    VIZ.ring(S, 1.42, -0.35, 0.9, 1, true); VIZ.ring(S, 1.3, 0.75, -0.7, 0.4, true);
  }
};
