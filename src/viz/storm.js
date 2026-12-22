/* Storm: a field of conductors. Lightning jumps from the nearest ones to the pointer; a tap calls a strike from the sky. */
var VIZ = {
  colors: ['#2F5BFF', '#38C6FF', '#A6F6FF'],
  bg: '#03071c',
  galaxy: function (S) { return [S.W * 0.74, S.H * 0.34, Math.max(S.W, S.H) * 0.62, 0.7]; },

  // Low D under a wind; static that follows the hand; a strike is a crack, a sub drop and thunder rolling away.
  sound: {
    drone: { notes: [36.7, 55, 73.4, 110.3], cut: 130, open: 5, gain: 0.34, wind: 0.05 },
    tap: function (A, S, pan) {
      A.noise({ filter: 'highpass', cut: 2400, cutTo: 700, attack: 0.002, decay: 0.16, gain: 0.55, pan: pan, hall: 0.7, echo: 0.25 });
      A.tone(150, { to: 28, attack: 0.004, decay: 1.5, glide: 0.4, gain: 0.75, pan: pan * 0.4, hall: 0.35 });
      A.noise({ cut: 900, cutTo: 55, attack: 0.05, decay: 3.4, gain: 0.8, q: 1.2, pan: pan * 0.5, hall: 0.9 });
      A.noise({ cut: 300, cutTo: 60, attack: 0.35, decay: 2.6, gain: 0.6, wait: 0.55, pan: -pan, hall: 0.9 });
    },
    live: function (A, S, dt) {
      A.shape(0.1 + S.energy * 0.8);
      if (!S.p.auto && Math.random() < dt * (3 + S.energy * 45)) {
        A.noise({ filter: 'bandpass', cut: rand(1800, 7500), q: rand(2, 9), attack: 0.001, decay: rand(0.012, 0.07), gain: rand(0.1, 0.42), pan: S.pan(S.p.x) + rand(-0.3, 0.3), hall: 0.35 });
      }
    }
  },

  init: function (S) {
    var pitch = S.preview ? 34 : clamp(S.W / 26, 34, 54);
    var cols = Math.ceil(S.W / pitch), rows = Math.ceil(S.H / pitch);
    var ox = (S.W - (cols - 1) * pitch) / 2, oy = (S.H - (rows - 1) * pitch) / 2;
    S.pitch = pitch;
    S.nodes = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      S.nodes.push({ x: ox + c * pitch, y: oy + r * pitch, heat: 0 });
    }
    S.reach = clamp(Math.min(S.W, S.H) * 0.42, 110, 300);
    S.arcs = []; S.strikes = []; S.rings = []; S.sparks = [];
    S.nextArc = 0; S.flash = 0; S.lastFlash = -9;
  },

  tap: function (S, x, y) {
    var top = x + rand(-0.22, 0.22) * S.W, pts = boltPath(top, -20, x, y, 0.16);
    var forks = [];
    for (var i = 0; i < 6; i++) {
      var k = 2 * Math.floor(rand(0.15, 0.85) * pts.length / 2), len = rand(0.12, 0.34) * S.H, a = Math.PI / 2 + rand(-1.1, 1.1);
      forks.push(boltPath(pts[k], pts[k + 1], pts[k] + Math.cos(a) * len, pts[k + 1] + Math.sin(a) * len, 0.22));
    }
    S.strikes.push({ pts: pts, forks: forks, age: 0 });
    S.rings.push({ x: x, y: y, age: 0 });
    for (i = 0; i < 26; i++) {
      var b = rand(0, TAU), v = rand(80, 460);
      S.sparks.push({ x: x, y: y, vx: Math.cos(b) * v, vy: Math.sin(b) * v - 90, age: 0, life: rand(0.35, 0.95) });
    }
    // The sky lights up at most twice a second, well under the limit for photosensitive viewers.
    if (!S.calm && S.t - S.lastFlash > 0.5) { S.flash = 1; S.lastFlash = S.t; }
    if (S.strikes.length > 4) S.strikes.shift();
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, i;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';

    if (S.flash > 0.01) {
      var sky = g.createLinearGradient(0, 0, 0, S.H);
      sky.addColorStop(0, S.col(0.3, 0.2 * S.flash)); sky.addColorStop(1, S.col(0, 0));
      g.fillStyle = sky; g.fillRect(0, 0, S.W, S.H);
      S.flash *= Math.exp(-dt * 6);
    }

    // Arcs are redrawn along a new path about 14 times a second: that is what makes them crackle.
    S.nextArc -= dt;
    if (S.nextArc <= 0) {
      S.nextArc = 0.07;
      S.arcs = [];
      var near = S.nodes.filter(function (n) { var d = Math.hypot(n.x - p.x, n.y - p.y); return d < S.reach && d > S.pitch; });
      var count = Math.min(near.length, Math.round((S.preview ? 5 : 8) * p.power));
      for (i = 0; i < count; i++) {
        var n = near[Math.floor(Math.random() * near.length)];
        n.heat = 1;
        S.arcs.push({ pts: boltPath(p.x, p.y, n.x, n.y, 0.2), tone: rand(0.1, 1), w: rand(0.7, 1.9) });
        // Some arcs hop on to a neighbour.
        if (Math.random() < 0.55) {
          var m = S.nodes[Math.floor(Math.random() * S.nodes.length)];
          if (Math.hypot(m.x - n.x, m.y - n.y) < S.reach * 0.7) { m.heat = 1; S.arcs.push({ pts: boltPath(n.x, n.y, m.x, m.y, 0.24), tone: rand(0, 0.6), w: 0.8 }); }
        }
      }
    }

    for (i = 0; i < S.nodes.length; i++) {
      var q = S.nodes[i];
      var lit = smooth(1 - Math.hypot(q.x - p.x, q.y - p.y) / S.reach) * p.power;
      S.rings.forEach(function (r) {
        var d = Math.hypot(q.x - r.x, q.y - r.y);
        var band = smooth(1 - Math.abs(d - r.age * 900) / 70) * (1 - r.age);
        if (band > q.heat) q.heat = band;
      });
      q.heat *= Math.exp(-dt * 4);
      var h = Math.max(lit * 0.6, q.heat), s = 1.3 + h * 3.2;
      g.fillStyle = S.col(0.15 + h * 0.85, 0.24 + h * 0.76);
      g.beginPath();
      g.moveTo(q.x, q.y - s * 1.5); g.lineTo(q.x + s, q.y); g.lineTo(q.x, q.y + s * 1.5); g.lineTo(q.x - s, q.y);
      g.fill();
    }

    S.arcs.forEach(function (a) { S.bolt(a.pts, a.tone, 0.9 * p.power, a.w); });

    var r0 = 5 + Math.sin(S.t * 20) * 1.2;
    g.fillStyle = S.col(1, 0.95 * p.power, 0.6);
    g.beginPath(); g.arc(p.x, p.y, r0, 0, TAU); g.fill();

    S.strikes = S.strikes.filter(function (s) {
      s.age += dt;
      var a = Math.pow(1 - s.age / 0.75, 1.6);
      if (!(a > 0)) return false;
      S.bolt(s.pts, 0.55, a, 3.4 * a + 0.6);
      s.forks.forEach(function (f) { S.bolt(f, 0.2, a * 0.8, 1.3); });
      return true;
    });
    S.rings = S.rings.filter(function (r) { r.age += dt; return r.age < 1; });

    g.lineCap = 'round';
    S.sparks = S.sparks.filter(function (s) {
      s.age += dt;
      if (s.age > s.life) return false;
      s.vy += 620 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      g.strokeStyle = S.col(1, 1 - s.age / s.life); g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); g.stroke();
      return true;
    });
  }
};
