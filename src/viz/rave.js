/* Rave: a warehouse at four in the morning. Lasers chase the hand, the crowd jumps on the kick; a tap is the drop. */
var VIZ = {
  colors: ['#00FF85', '#00C2FF', '#FF1FD1', '#7A2BFF'],
  bg: '#04020c',
  flat: true,
  glow: 0.6,

  // Techno, 132 beats a minute. Hand height opens the filter of the stab; a tap is a riser and a drop.
  sound: {
    bpm: 132,
    drone: { notes: [55, 55.4, 110], cut: 90, open: 8, gain: 0.2, q: 5 },
    step: function (A, S, n, w) {
      var s = n % 16, bar = n >> 4, open = 1 - S.p.y / S.H, root = [55, 55, 65.4, 49][(bar >> 1) % 4];
      if (s % 4 === 0) A.kick(w, 1);
      if (s % 4 === 2) A.hat(w, 1, true); else A.hat(w, 0.45);
      if (s === 4 || s === 12) A.clap(w, 0.8);
      if (s % 4) A.tone(root, { type: 'sawtooth', cut: 160 + S.energy * 900, cutTo: 90, q: 6, attack: 0.003, decay: 0.12, gain: 0.32, wait: w, pump: true, hall: 0 });
      if ([0, 3, 6, 10, 13].indexOf(s) >= 0) A.chord([root * 4, root * 4.757, root * 5.993], { cut: 380 + open * 4200, cutTo: 240, q: 5, attack: 0.003, decay: 0.2, gain: 0.075, wait: w, pump: true, hall: 0.35, echo: 0.3 });
    },
    tap: function (A, S, pan) {
      A.noise({ filter: 'bandpass', cut: 500, cutTo: 9000, q: 2, attack: 0.42, decay: 0.05, gain: 0.45, pan: pan, hall: 0.4 });
      A.tone(110, { to: 880, type: 'sawtooth', cut: 4000, attack: 0.42, decay: 0.04, gain: 0.13, hall: 0.4 });
      A.kick(0.47, 1.2, 240); A.noise({ cut: 9000, cutTo: 300, attack: 0.002, decay: 1.6, gain: 0.4, wait: 0.47, hall: 0.7 });
      A.chord([220, 261.6, 329.6], { cut: 6000, cutTo: 300, attack: 0.004, decay: 1.3, gain: 0.08, wait: 0.47, pump: true, hall: 0.7, echo: 0.4 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.8); }
  },

  paint: function (S) {
    S.puff = [0, 1, 2, 3].map(function (k) { var c = document.createElement('canvas'), x = c.getContext('2d'), f = x.createRadialGradient(32, 32, 0, 32, 32, 32); c.width = c.height = 64; f.addColorStop(0, S.col(k / 3, 0.17)); f.addColorStop(1, S.col(k / 3, 0)); x.fillStyle = f; x.fillRect(0, 0, 64, 64); return c; });
  },
  init: function (S) {
    VIZ.paint(S);
    S.unit = Math.min(S.W, S.H); S.drops = []; S.conf = []; S.mode = 0;
    S.lamps = [];
    for (var i = 0; i < 7; i++) S.lamps.push({ x: (i + 0.5) / 7, y: i % 2 ? 0.05 : 0.12, a: Math.PI / 2, tone: i / 6, s: rand(0, 9) });
    // Three rows of people, back to front. Each has their own jump and their own arms.
    S.rows = [0, 1, 2].map(function (k) {
      var r = S.unit * (0.02 + k * 0.012), list = [];
      for (var x = -r; x < S.W + r * 2; x += r * rand(1.7, 2.6)) list.push({ x: x, r: r * rand(0.85, 1.15), d: rand(0, 1), arms: Math.random() < 0.55 ? 1 + (Math.random() * 2 | 0) : 0, p: rand(0, 9), phone: Math.random() < 0.09 });
      return { y: S.H * (0.74 + k * 0.075), list: list, k: k };
    });
    S.smoke = []; for (i = 0; i < 7; i++) S.smoke.push({ x: rand(0, 1), y: rand(0.15, 0.8), r: rand(0.25, 0.6), v: rand(0.01, 0.04), t: Math.random() });
  },
  beat: function (S, n) { if (n % 32 === 0) S.mode = (S.mode + 1 + (Math.random() * 3 | 0)) % 5; },
  tap: function (S, x, y) {
    S.drops.push({ x: x, y: y, age: 0 }); if (S.drops.length > 3) S.drops.shift();
    for (var i = 0; i < (S.preview ? 40 : 110); i++) { var a = rand(0, TAU), v = rand(100, 900); S.conf.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, a: rand(0, TAU), w: rand(-14, 14), t: Math.random(), s: rand(3, 8), life: rand(1.5, 3.4) }); }
    if (S.conf.length > 330) S.conf.splice(0, S.conf.length - 330);
  },
  beam: function (S, x, y, a, len, wide, tone, alpha) {
    var g = S.g, ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, nx = -Math.sin(a) * wide, ny = Math.cos(a) * wide, f = g.createLinearGradient(x, y, ex, ey);
    f.addColorStop(0, S.col(tone, alpha, 0.5)); f.addColorStop(0.3, S.col(tone, alpha * 0.6)); f.addColorStop(1, S.col(tone, 0));
    g.fillStyle = f; g.beginPath(); g.moveTo(x, y); g.lineTo(ex + nx, ey + ny); g.lineTo(ex - nx, ey - ny); g.fill();
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, p = S.p, t = S.t, U = S.unit, i, k, far = Math.hypot(W, H), calm = S.calm ? 0.4 : 1;
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    // The wall: a grid of lamps behind the stage showing a restless spectrum.
    var cell = Math.max(12, U / 26), cols = Math.ceil(W / cell), rows = Math.ceil(H * 0.62 / cell);
    for (i = 0; i < cols; i++) {
      var near = Math.exp(-Math.pow((i * cell - p.x) / (U * 0.3), 2)), level = (0.18 + 0.4 * Math.abs(Math.sin(i * 0.9 + t * 1.7 * calm) * Math.sin(i * 0.37 - t * 2.3 * calm)) * (0.5 + S.pulse * 0.6) + near * 0.4) * rows;
      for (k = 0; k < rows; k++) { var on = k < level; g.fillStyle = S.col(k / rows, on ? 0.2 + near * 0.3 : 0.035); g.fillRect(i * cell + cell * 0.3, H * 0.66 - k * cell, cell * 0.4, cell * 0.4); }
    }
    S.smoke.forEach(function (s) {
      s.x += s.v * dt; if (s.x > 1.4) s.x = -0.4; var x = s.x * W, y = s.y * H, r = s.r * U; g.globalAlpha = 0.65 + S.pulse * 0.35; g.drawImage(S.puff[s.t * 4 | 0], x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
    });

    var drop = 0; S.drops.forEach(function (d) { drop = Math.max(drop, d.age > 0.42 ? 1 - (d.age - 0.42) / 1.6 : 0); });
    S.lamps.forEach(function (l, n) {
      var x = l.x * W, y = l.y * H, aim = Math.atan2(p.y - y, p.x - x), fan = S.preview ? 5 : 9, spread;
      var goal = S.mode === 1 ? Math.PI / 2 + Math.sin(t * 1.4 + n) * 0.8 : S.mode === 3 ? Math.PI / 2 + (n % 2 ? 1 : -1) * Math.sin(t * 2) * 0.9 : aim;
      l.a += Math.atan2(Math.sin(goal - l.a), Math.cos(goal - l.a)) * (1 - Math.exp(-dt * 9));
      spread = [0.5, 0.16, 1.3 + Math.sin(t) * 0.4, 0.3, 0.06][S.mode] * (0.6 + S.pulse * 0.7) + drop * 1.6;
      for (k = 0; k < fan; k++) {
        var u = k / (fan - 1) - 0.5, a = l.a + u * spread + Math.sin(t * 3 * calm + k * 1.7 + l.s) * 0.02;
        VIZ.beam(S, x, y, a, far, U * 0.009 + drop * U * 0.006, (l.tone + Math.abs(u) * 0.35 + drop * 0.3) % 1, 0.6 + S.pulse * 0.35 + drop * 0.05);
      }
      g.fillStyle = S.col(l.tone, 0.95, 0.75); g.beginPath(); g.arc(x, y, U * 0.008 * (1 + S.pulse), 0, TAU); g.fill();
    });
    // Jets of cold smoke on the drop, and light bursting from the place that was tapped.
    S.drops = S.drops.filter(function (d) {
      d.age += dt; if (d.age > 2.1) return false; var f = d.age - 0.42;
      if (f < 0) { g.strokeStyle = S.col(0.5, d.age * 2, 0.5); g.lineWidth = 2; g.beginPath(); g.arc(d.x, d.y, U * 0.5 * -f / 0.42 + 2, 0, TAU); g.stroke(); return true; }
      var e = Math.exp(-f * 2.4);
      for (k = 0; k < 26; k++) VIZ.beam(S, d.x, d.y, k / 26 * TAU + d.age * 0.9, U * (0.3 + smooth(f * 4) * 1.2), U * 0.016, k % 5 / 4, 0.75 * e);
      for (k = 0; k < 4; k++) { var x = W * (k + 0.5) / 4, top = H * (0.8 - 0.6 * smooth(f * 5)), w = U * 0.09 * smooth(f * 3), q = g.createLinearGradient(0, H * 0.8, 0, top); q.addColorStop(0, 'rgba(255,255,255,' + (0.42 * e).toFixed(3) + ')'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x - 5, H * 0.8); g.lineTo(x + 5, H * 0.8); g.lineTo(x + w, top); g.lineTo(x - w, top); g.fill(); }
      return true;
    });

    // People: solid shapes against the light, rimmed by it.
    g.globalCompositeOperation = 'source-over'; g.lineCap = g.lineJoin = 'round';
    S.rows.forEach(function (row) {
      var body = new Path2D(), arms = new Path2D(), w = row.list[0].r, lights = [];
      row.list.forEach(function (o) {
        var near = Math.exp(-Math.pow((o.x - p.x) / (U * 0.35), 2)), jump = (Math.pow(Math.abs(Math.sin((S.step / 4 + o.d * 0.25) * Math.PI)), 1) * 0.25 + S.pulse) * o.r * (0.35 + near * 1.1 + drop * 1.6) * calm, x = o.x + Math.sin(t * 2 + o.p) * o.r * 0.25, y = row.y - jump, r = o.r;
        body.moveTo(x + r * 0.72, y); body.arc(x, y, r * 0.72, 0, TAU);
        body.moveTo(x - r * 1.25, H + 9); body.quadraticCurveTo(x - r * 1.3, y + r * 0.9, x, y + r * 0.85); body.quadraticCurveTo(x + r * 1.3, y + r * 0.9, x + r * 1.25, H + 9);
        if (o.arms || drop > 0.3) for (var s = -1; s < 2; s += 2) {
          if (o.arms === 1 && s > 0 && drop < 0.3) continue;
          var sway = Math.sin(t * 5 + o.p) * r * 0.5, hx = x + s * r * 1.05 + sway, hy = y - r * (1.9 + near * 0.9);
          arms.moveTo(x + s * r * 0.95, y + r * 1.2); arms.quadraticCurveTo(x + s * r * 1.5, y, hx, hy); if (o.phone) lights.push([hx, hy, r]);
        }
      });
      g.fillStyle = 'rgb(' + [9, 5, 20].map(function (v) { return v * (1.6 - row.k * 0.6) | 0; }) + ')'; g.strokeStyle = S.col(0.3 + row.k * 0.3, 0.55 - row.k * 0.1 + S.pulse * 0.3); g.lineWidth = 1.6;
      g.stroke(body); g.lineWidth = w * 0.55 + 2.4; g.stroke(arms); g.fill(body); g.strokeStyle = g.fillStyle; g.lineWidth = w * 0.55; g.stroke(arms);
      lights.forEach(function (l) { g.fillStyle = '#dff2ff'; g.fillRect(l[0] - l[2] * 0.3, l[1] - l[2] * 0.5, l[2] * 0.6, l[2] * 0.95); });
    });

    S.conf = S.conf.filter(function (c) {
      c.life -= dt; if (c.life < 0) return false; c.vx *= Math.exp(-dt * 2.2); c.vy = c.vy * Math.exp(-dt * 2.2) + 240 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.w * dt;
      g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.scale(1, Math.cos(c.a * 1.7)); g.fillStyle = S.col(c.t, Math.min(1, c.life * 2), 0.25); g.fillRect(-c.s, -c.s / 2, c.s * 2, c.s); g.restore(); return true;
    });
  }
};
