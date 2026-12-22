/* Horizon: a black hole that bends the light of its own disc. The pointer tilts it; a tap feeds it a star, and it answers with jets. */
var VIZ = {
  colors: ['#3A1CFF', '#8E5BFF', '#FFC9F2', '#FFF6CF'],
  bg: '#030208',
  haze: 0.75,
  galaxy: function (S) { return [S.W * 0.16, S.H * 0.22, Math.max(S.W, S.H) * 0.4, 0.6]; },

  // Gravity you can hear: every note falls. A tap is a long breath in, silence, then an eruption far below hearing.
  sound: {
    drone: { notes: [32.7, 49, 65.4, 69.3], cut: 90, open: 6, gain: 0.42, q: 3, wind: 0.03 },
    tap: function (A, S, pan) {
      A.noise({ filter: 'bandpass', cut: 180, cutTo: 3200, q: 1.2, attack: 0.85, decay: 0.07, gain: 0.5, pan: pan, hall: 0.3 });
      A.tone(98, { to: 392, type: 'sawtooth', cut: 300, cutTo: 2600, attack: 0.85, decay: 0.07, gain: 0.14, pan: pan, hall: 0.2 });
      A.tone(120, { to: 22, attack: 0.004, decay: 2.8, glide: 0.35, gain: 0.95, wait: 0.98, hall: 0.6 });
      A.noise({ cut: 5200, cutTo: 120, attack: 0.01, decay: 2.6, gain: 0.5, wait: 0.98, hall: 0.9 });
      [523.3, 554.4, 784].forEach(function (hz, i) { A.tone(hz, { to: hz / 4, attack: 0.02, decay: 3, gain: 0.07, wait: 1 + i * 0.05, pan: i - 1, hall: 1, echo: 0.5 }); });
    },
    live: function (A, S) {
      A.shape(0.1 + S.energy * 0.8, 1 - S.energy * 0.12);
      if (!S.every(120)) return;
      var hz = [392, 466.2, 523.3, 622.3, 784, 932.3][clamp(Math.round((1 - S.p.y / S.H) * 5 + rand(-0.6, 0.6)), 0, 5)];
      A.tone(hz, { to: hz * 0.25, attack: 0.01, decay: 1.3, gain: 0.12, pan: S.pan(S.p.x), hall: 0.9, echo: 0.45 });
    }
  },

  init: function (S) {
    S.rs = clamp(Math.min(S.W, S.H) * 0.13, 30, 110);
    S.cx = S.W / 2; S.cy = S.H * 0.44; S.tilt = 0.26; S.roll = -0.2; S.jet = 0; S.feed = 0; S.meal = []; S.bolts = []; S.next = 0;
    S.dust = [];
    for (var i = 0; i < (S.preview ? 420 : 1150); i++) {
      var u = Math.pow(Math.random(), 1.5);
      S.dust.push({ r: 1.55 + u * 3.6, a: rand(0, TAU), lift: rand(-1, 1) * 0.05 * (1 + u), w: rand(0.6, 1.7), glow: rand(0.35, 1) });
    }
  },

  tap: function (S, x, y) {
    S.feed = 0.98;
    for (var i = 0; i < (S.preview ? 50 : 110); i++) {
      var a = rand(0, TAU), v = Math.random() * 46, dx = S.cx - x, dy = S.cy - y, d = Math.hypot(dx, dy) || 1, spin = Math.sqrt(d) * 9;
      S.meal.push({ x: x + Math.cos(a) * rand(0, 14), y: y + Math.sin(a) * rand(0, 14), vx: Math.cos(a) * v - dy / d * spin, vy: Math.sin(a) * v + dx / d * spin, age: 0, tone: rand(0.3, 1) });
    }
    if (S.meal.length > 500) S.meal.splice(0, S.meal.length - 500);
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, rs = S.rs, i, calm = S.calm ? 0.35 : 1, e = 1 - Math.exp(-dt * 2.4);
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    S.cx += (mix(S.W / 2, p.x, 0.22) - S.cx) * e; S.cy += (mix(S.H * 0.44, p.y, 0.2) - S.cy) * e;
    S.tilt += (mix(0.07, 0.62, clamp(p.y / S.H, 0, 1)) - S.tilt) * e; S.roll += (mix(0.42, -0.42, p.x / S.W) - S.roll) * e;
    if (S.feed > 0) { S.feed -= dt; if (S.feed <= 0) S.jet = 1; }
    S.jet *= Math.exp(-dt * 0.95);
    var cr = Math.cos(S.roll), sr = Math.sin(S.roll), E = rs * 1.32, pace = (1 + S.jet * 1.6) * calm;
    var spot = function (x, y) { return [S.cx + x * cr - y * sr, S.cy + x * sr + y * cr]; };

    // Jets leave along the axis of the disc.
    if (S.jet > 0.03) {
      var reach = Math.hypot(S.W, S.H) * 0.75, wide = rs * (0.35 + S.jet * 0.5);
      for (i = -1; i < 2; i += 2) {
        var tip = spot(0, i * reach), l, r, f = g.createLinearGradient(S.cx, S.cy, tip[0], tip[1]);
        f.addColorStop(0, S.col(0.7, 0.2 * S.jet)); f.addColorStop(0.35, S.col(0.35, 0.12 * S.jet)); f.addColorStop(1, S.col(0, 0));
        g.fillStyle = f;
        // Nested cones: bright along the axis, soft at the sides.
        for (var c = 1; c <= 7; c++) {
          var cw = Math.pow(c / 7, 1.6) * wide;
          l = spot(-cw, i * rs * 0.7); r = spot(cw, i * rs * 0.7);
          var tl = spot(-cw * 2.6, i * reach), tr = spot(cw * 2.6, i * reach);
          g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(tl[0], tl[1]); g.lineTo(tr[0], tr[1]); g.lineTo(r[0], r[1]); g.fill();
        }
      }
      S.next -= dt;
      if (S.next <= 0) {
        S.next = 0.07; S.bolts = [];
        for (i = 0; i < 4; i++) { var s = i % 2 ? 1 : -1, a0 = spot(rand(-0.4, 0.4) * rs, s * rs * 0.8), a1 = spot(rand(-2, 2) * wide, s * reach * rand(0.4, 0.9)); S.bolts.push(boltPath(a0[0], a0[1], a1[0], a1[1], 0.08)); }
      }
      S.bolts.forEach(function (b) { S.bolt(b, 0.8, Math.min(1, S.jet * 1.6), 1.8); });
    }

    /* Light from behind the hole reaches us along two bent paths: one over the top, one, fainter, underneath. */
    var front = [];
    var streak = function (q, bend, dim) {
      var from, to, k, a, x, y, b, m;
      for (k = 0; k < 2; k++) {
        a = q.a - k * (0.075 + 0.05 * q.w) * (1 + S.jet);
        x = Math.cos(a) * q.r * rs; y = Math.sin(a) * q.r * rs * S.tilt + q.lift * rs;
        if (bend) {
          b = Math.hypot(x, y) || 1;
          m = bend * (Math.sqrt(b * b + 4 * E * E) + bend * b) / 2 / b;
          x *= m; y *= m;
        }
        if (k) to = spot(x, y); else from = spot(x, y);
      }
      // The side that turns towards us burns brighter.
      var doppler = 0.42 + 0.58 * (0.5 - 0.5 * Math.cos(q.a)), hot = Math.pow(clamp(1.1 - (q.r - 1.55) / 3.1, 0, 1), 1.6);
      g.strokeStyle = S.col(hot, q.glow * doppler * dim * (0.45 + hot * 0.4) * (1 + S.jet * 0.5)); g.lineWidth = q.w * (0.8 + hot * 0.7) * clamp(rs / 80, 0.6, 1.3);
      g.beginPath(); g.moveTo(from[0], from[1]); g.lineTo(to[0], to[1]); g.stroke();
    };
    S.dust.forEach(function (q) {
      q.a += dt * 3.4 / Math.pow(q.r, 1.5) * pace;
      q.r -= dt * 0.028 * pace;
      if (q.r < 1.5) { q.r = rand(3.4, 5.1); q.a = rand(0, TAU); }
      if (q.a > TAU) q.a -= TAU;
      if (q.a > Math.PI) { streak(q, 1, 0.95); if (q.r < 3.2) streak(q, -1, 0.5); } else front.push(q);
    });

    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000'; g.beginPath(); g.arc(S.cx, S.cy, rs * 1.06, 0, TAU); g.fill();
    g.globalCompositeOperation = 'lighter';
    [[1.09, 1.8, 0.95, 0.55], [1.17, 0.8, 0.5, 0.2], [1.25, 5, 0.12, 0]].forEach(function (o) {
      g.strokeStyle = S.col(0.85, o[2] * (0.85 + S.jet * 0.6), o[3]); g.lineWidth = o[1]; g.beginPath(); g.arc(S.cx, S.cy, rs * o[0], 0, TAU); g.stroke();
    });
    front.forEach(function (q) { streak(q, 0, 1); });

    // The torn star: real gravity, a little friction, and no way back.
    S.meal = S.meal.filter(function (m) {
      m.age += dt;
      var dx = S.cx - m.x, dy = S.cy - m.y, d = Math.hypot(dx, dy) || 1, pull = rs * 5200 / Math.max(d, rs * 0.6) * (1 + m.age * 2.4);
      m.vx = (m.vx + dx / d * pull * dt) * Math.exp(-dt * 0.7); m.vy = (m.vy + dy / d * pull * dt) * Math.exp(-dt * 0.7);
      var ox = m.x, oy = m.y;
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (d < rs * 1.05 || m.age > 3.5) return false;
      g.strokeStyle = S.col(m.tone, 0.95, 0.3); g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(m.x + (m.x - ox), m.y + (m.y - oy)); g.lineTo(ox - m.vx * 0.022, oy - m.vy * 0.022); g.stroke();
      return true;
    });
  }
};
