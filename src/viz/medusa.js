/* Medusa: an electric jellyfish made of light. It swims after the pointer in pulses; a tap startles it and frees its young. */
var VIZ = {
  colors: ['#7A3CFF', '#FF5EA8', '#FFB08A', '#8DF7FF'],
  bg: '#0c0518',
  haze: 1,
  galaxy: function (S) { return [S.W * 0.8, S.H * 0.24, Math.max(S.W, S.H) * 0.44, 0.55]; },

  // Under an alien sea: bubbles along the path of the hand, now and then a whale-like answer; a tap is a full song.
  sound: {
    drone: { notes: [51.9, 77.8, 103.8, 155.6], type: 'triangle', cut: 170, open: 5, gain: 0.34 },
    tap: function (A, S, pan) {
      A.tone(155.6, { to: 311.1, type: 'triangle', cut: 900, attack: 0.25, decay: 1.5, gain: 0.3, pan: pan, hall: 1, echo: 0.4 });
      A.tone(466.2, { to: 233.1, attack: 0.5, decay: 1.9, gain: 0.13, wait: 0.5, pan: -pan, hall: 1, echo: 0.5 });
      A.tone(80, { to: 36, decay: 0.9, gain: 0.6, hall: 0.3 });
      for (var i = 0; i < 9; i++) { var hz = rand(280, 900); A.tone(hz, { to: hz * 2.1, attack: 0.01, decay: 0.09, gain: 0.09, wait: rand(0.05, 0.9), pan: rand(-0.8, 0.8), hall: 0.6 }); }
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.7);
      if (!S.every(70)) return;
      var hz = 240 * Math.pow(2, (1 - S.p.y / S.H) * 2) * rand(0.9, 1.1), pan = S.pan(S.p.x);
      A.tone(hz, { to: hz * 1.9, attack: 0.012, decay: 0.1, gain: 0.12, pan: pan, hall: 0.6, echo: 0.2 });
      if (Math.random() < 0.14) A.tone(hz * 0.5, { to: hz * 0.74, type: 'triangle', cut: 1200, attack: 0.3, decay: 0.9, gain: 0.12, pan: -pan, hall: 1, echo: 0.4 });
    }
  },

  init: function (S) {
    S.R = clamp(Math.min(S.W, S.H) * 0.2, 46, 165);
    S.x = S.W * 0.5; S.y = S.H * 0.42; S.dx = S.dy = 0; S.lean = 0; S.beat = 0; S.shock = 0;
    S.ropes = []; S.young = []; S.rings = []; S.arc = null; S.nextArc = 0;
    var n = S.preview ? 13 : 19, i, j;
    for (i = 0; i < n; i++) {
      var arm = i % 4 === 1, count = arm ? 15 : 24, rope = { u: (i + 0.5) / n * 2 - 1, arm: arm, seg: S.R * (arm ? 0.105 : 0.115) * rand(0.8, 1.25), seed: rand(0, TAU), pts: [] };
      for (j = 0; j < count; j++) rope.pts.push({ x: S.x + rope.u * S.R, y: S.y + j * rope.seg, ox: S.x + rope.u * S.R, oy: S.y + j * rope.seg });
      S.ropes.push(rope);
    }
    S.plankton = [];
    for (i = 0; i < (S.preview ? 60 : 170); i++) S.plankton.push({ x: rand(0, S.W), y: rand(0, S.H), s: rand(0.6, 1.9), seed: rand(0, TAU), heat: 0 });
  },

  tap: function (S, x, y) {
    S.shock = 1; S.beat = 0;
    S.rings.push({ x: S.x, y: S.y, age: 0 });
    S.dx += (x - S.x) * 1.5; S.dy += (y - S.y) * 1.5;
    for (var i = 0; i < 5; i++) S.young.push({ x: S.x + rand(-0.6, 0.6) * S.R, y: S.y, vx: rand(-90, 90), vy: rand(-60, 50), r: S.R * rand(0.09, 0.2), beat: rand(0, 1), age: 0, life: rand(4, 7), tone: rand(0.2, 1) });
    if (S.young.length > 24) S.young.splice(0, S.young.length - 24);
  },

  /* A dome of meridians and hoops. k is how far the bell is open: about 0.75 closed, 1.1 open. */
  bell: function (S, x, y, R, lean, k, spin, alpha, tone, lines) {
    var g = S.g, i, j, v, cos = Math.cos(lean), sin = Math.sin(lean);
    var at = function (v, a) {
      var r = R * k * Math.pow(Math.sin(v * Math.PI / 2), 0.75) * (v > 0.86 ? 1 - (v - 0.86) * 0.9 : 1), h = R * (1.75 - k * 0.75) * Math.cos(v * Math.PI / 2);
      var px = Math.cos(a) * r, py = -h + Math.sin(a) * r * 0.24 + R * 0.2;
      return [x + px * cos - py * sin, y + px * sin + py * cos];
    };
    var p;
    g.beginPath();
    for (i = 0; i <= 16; i++) { p = at(1 - i / 16, Math.PI); g.lineTo(p[0], p[1]); }
    for (i = 0; i <= 16; i++) { p = at(i / 16, 0); g.lineTo(p[0], p[1]); }
    for (i = 0; i <= 12; i++) { p = at(1, i / 12 * Math.PI); g.lineTo(p[0], p[1]); }
    var f = g.createRadialGradient(x, y - R * 0.2, 0, x, y - R * 0.2, R * 1.35);
    f.addColorStop(0, S.col(tone, 0.24 * alpha)); f.addColorStop(0.6, S.col(tone * 0.5, 0.12 * alpha)); f.addColorStop(1, S.col(0, 0.3 * alpha));
    g.fillStyle = f; g.fill();
    for (i = 0; i < lines; i++) {
      var a = i / lines * TAU + spin, front = Math.sin(a) > 0;
      g.beginPath();
      for (j = 0; j <= 10; j++) { p = at(0.04 + j / 10 * 0.96, a); g.lineTo(p[0], p[1]); }
      g.strokeStyle = S.col(tone + (front ? 0.2 : -0.2), alpha * (front ? 0.7 : 0.22)); g.lineWidth = front ? 1.3 : 0.8; g.stroke();
    }
    for (i = 1; i <= 5; i++) {
      v = i / 5; g.beginPath();
      for (j = 0; j <= 30; j++) { p = at(v, j / 30 * TAU); g.lineTo(p[0], p[1]); }
      g.strokeStyle = S.col(v, alpha * (i === 5 ? 0.95 : 0.3), i === 5 ? 0.35 : 0); g.lineWidth = i === 5 ? 2.2 : 0.9; g.stroke();
    }
    return at;
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, R = S.R, i, calm = S.calm ? 0.4 : 1;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = g.lineCap = 'round';

    // It swims in strokes: a quick squeeze pushes, a slow opening glides.
    S.beat += dt * (0.55 + S.shock * 0.8) * calm;
    var b = S.beat % 1, squeeze = b < 0.25 ? smooth(b / 0.25) : 1 - smooth((b - 0.25) / 0.75), open = 1.1 - squeeze * 0.36;
    S.shock *= Math.exp(-dt * 1.6);
    var tx = p.x - S.x, ty = p.y - R * 0.2 - S.y, far = Math.hypot(tx, ty) || 1, push = (b < 0.25 ? 5.2 : 0.7) * Math.min(1, far / R);
    S.dx = (S.dx + tx / far * push * R * dt * 2.2) * Math.exp(-dt * 1.5); S.dy = (S.dy + ty / far * push * R * dt * 2.2) * Math.exp(-dt * 1.5);
    S.x += S.dx * dt; S.y += S.dy * dt;
    S.lean += (clamp(S.dx / (R * 4), -0.75, 0.75) - S.lean) * (1 - Math.exp(-dt * 3));

    S.rings = S.rings.filter(function (r) { r.age += dt; return r.age < 1.4; });
    S.plankton.forEach(function (q) {
      q.y -= dt * 7 * q.s; q.x += Math.sin(S.t * 0.6 + q.seed) * dt * 9;
      if (q.y < -5) { q.y = S.H + 5; q.x = rand(0, S.W); }
      var near = smooth(1 - Math.hypot(q.x - p.x, q.y - p.y) / (R * 1.7)) * p.power;
      S.rings.forEach(function (r) { near = Math.max(near, smooth(1 - Math.abs(Math.hypot(q.x - r.x, q.y - r.y) - r.age * 620) / 80) * (1 - r.age / 1.4)); });
      q.heat = Math.max(near, q.heat * Math.exp(-dt * 1.5));
      g.fillStyle = S.col(0.6 + 0.4 * Math.sin(q.seed), 0.16 + 0.14 * Math.sin(S.t * 1.5 + q.seed) + q.heat * 0.8);
      g.beginPath(); g.arc(q.x, q.y, q.s * (1 + q.heat * 1.4), 0, TAU); g.fill();
    });

    var cos = Math.cos(S.lean), sin = Math.sin(S.lean);
    S.ropes.forEach(function (o) {
      var hx = o.u * R * open * (o.arm ? 0.35 : 0.9), hy = R * (0.2 + 0.1 * (1 - o.u * o.u)), pts = o.pts, n = pts.length, j, q;
      pts[0].x = S.x + hx * cos - hy * sin; pts[0].y = S.y + hx * sin + hy * cos;
      for (j = 1; j < n; j++) {
        q = pts[j];
        var vx = (q.x - q.ox) * 0.965, vy = (q.y - q.oy) * 0.965;
        q.ox = q.x; q.oy = q.y;
        // Tentacles drift on a current and are drawn towards the pointer when it is close.
        var ax = p.x - q.x, ay = p.y - q.y, d = Math.hypot(ax, ay) || 1, pull = smooth(1 - d / (R * 1.6)) * p.power * 260;
        q.x += clamp(vx, -30, 30) + (Math.sin(S.t * 1.3 + o.seed + j * 0.35) * 46 + ax / d * pull) * dt * dt * 6;
        q.y += clamp(vy, -30, 30) + (95 + ay / d * pull) * dt * dt * 6;
      }
      for (var k = 0; k < 3; k++) for (j = 1; j < n; j++) {
        var m = pts[j - 1]; q = pts[j];
        var ex = q.x - m.x, ey = q.y - m.y, l = Math.hypot(ex, ey) || 1, fix = (l - o.seg) / l;
        if (j === 1) { q.x -= ex * fix; q.y -= ey * fix; } else { q.x -= ex * fix * 0.5; q.y -= ey * fix * 0.5; m.x += ex * fix * 0.5; m.y += ey * fix * 0.5; }
      }
      var end = pts[n - 1], shade = g.createLinearGradient(pts[0].x, pts[0].y, end.x, end.y + 1);
      shade.addColorStop(0, S.col(0.35, 0.85)); shade.addColorStop(0.55, S.col(0.7, 0.5)); shade.addColorStop(1, S.col(1, 0.12));
      g.strokeStyle = shade;
      if (o.arm) {
        // Frilly mouth arms: the same curve, ruffled to both sides.
        for (var side = -1; side < 2; side += 2) {
          g.beginPath();
          for (j = 0; j < n; j++) { q = pts[j]; var w = Math.sin(j * 1.9 + S.t * 3 + o.seed) * R * 0.075 * (1 - j / n) * side; g.lineTo(q.x + w, q.y + w * 0.3); }
          g.lineWidth = 2; g.stroke();
        }
      } else {
        g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
        for (j = 1; j < n - 1; j++) g.quadraticCurveTo(pts[j].x, pts[j].y, (pts[j].x + pts[j + 1].x) / 2, (pts[j].y + pts[j + 1].y) / 2);
        g.lineWidth = 1.5; g.stroke();
        // A light travels down each tentacle.
        q = pts[Math.floor((S.t * 0.5 + o.seed) % 1 * n)];
        g.fillStyle = S.col(1, 0.95, 0.5); g.beginPath(); g.arc(q.x, q.y, 2.2, 0, TAU); g.fill();
      }
    });

    S.nextArc -= dt;
    if (S.nextArc <= 0) {
      S.nextArc = 0.07; S.arc = [];
      if (Math.random() < 0.5 + S.shock) for (i = 0; i < 1 + S.shock * 5; i++) {
        var A = S.ropes[Math.random() * S.ropes.length | 0].pts, B = S.ropes[Math.random() * S.ropes.length | 0].pts, c = A[A.length * rand(0.4, 1) | 0], e = B[B.length * rand(0.4, 1) | 0];
        if (Math.hypot(c.x - e.x, c.y - e.y) < R * 1.5) S.arc.push(boltPath(c.x, c.y, e.x, e.y, 0.22));
      }
    }
    S.arc.forEach(function (a) { S.bolt(a, 1, 0.75, 1); });

    var glow = 0.75 + squeeze * 0.25 + S.shock * 0.4;
    VIZ.bell(S, S.x, S.y, R, S.lean, open, S.t * 0.25, glow, 0.45, S.preview ? 14 : 22);
    // The four-lobed heart.
    for (i = 0; i < 4; i++) {
      var a = i * Math.PI / 2 + S.t * 0.25, lx = Math.cos(a) * R * 0.27 * open, ly = -R * 0.34 + Math.sin(a) * R * 0.1;
      g.save(); g.translate(S.x + lx * cos - ly * sin, S.y + lx * sin + ly * cos); g.rotate(S.lean); g.scale(1, 0.62);
      g.beginPath(); g.arc(0, 0, R * (0.13 + squeeze * 0.03), 0, TAU);
      g.fillStyle = S.col(1, 0.16 * glow); g.fill(); g.strokeStyle = S.col(1, 0.7 * glow); g.lineWidth = 1.5; g.stroke();
      g.restore();
    }

    S.young = S.young.filter(function (y) {
      y.age += dt; y.beat += dt * 1.3;
      var f = y.beat % 1, sq = f < 0.3 ? smooth(f / 0.3) : 1 - smooth((f - 0.3) / 0.7), fade = smooth(y.age * 3) * smooth((y.life - y.age));
      y.vx *= Math.exp(-dt); y.vy = (y.vy - (f < 0.3 ? 190 : 0) * dt) * Math.exp(-dt * 1.2);
      y.x += (y.vx + Math.sin(S.t + y.life * 9) * 12) * dt; y.y += y.vy * dt;
      if (y.age > y.life) return false;
      VIZ.bell(S, y.x, y.y, y.r, clamp(y.vx / 160, -0.5, 0.5), 1.1 - sq * 0.36, 0, fade * 0.9, y.tone, 6);
      g.strokeStyle = S.col(y.tone, fade * 0.6); g.lineWidth = 1;
      for (var k = -1; k < 2; k++) { g.beginPath(); g.moveTo(y.x + k * y.r * 0.5, y.y + y.r * 0.3); g.quadraticCurveTo(y.x + k * y.r * 0.5 + Math.sin(S.t * 3 + k) * y.r * 0.4, y.y + y.r, y.x + k * y.r * 0.4, y.y + y.r * (1.8 + sq * 0.5)); g.stroke(); }
      return true;
    });
  }
};
