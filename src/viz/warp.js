/* Warp: a tunnel of square gates. The pointer steers, a tap fires the engines. */
var VIZ = {
  colors: ['#FF1F4B', '#FF5A1F', '#FFB01F'],
  bg: '#170308',
  haze: 0.8,
  galaxy: function (S) { return [S.vx, S.vy, Math.max(S.W, S.H) * 0.7, 0.8]; },

  // An engine whose pitch and brightness are tied to the real speed of the flight; a tap is a riser, a boom and a fly-by.
  sound: {
    drone: { notes: [41.2, 61.7, 82.4], cut: 120, open: 16, gain: 0.3, q: 4, wind: 0.07 },
    tap: function (A, S, pan) {
      A.tone(48, { to: 190, type: 'sawtooth', cut: 200, cutTo: 3800, attack: 0.5, decay: 1.4, gain: 0.2, q: 5, pan: pan * 0.4, hall: 0.6 });
      A.tone(110, { to: 27, decay: 1.8, glide: 0.5, gain: 0.8, hall: 0.4 });
      A.noise({ filter: 'bandpass', cut: 260, cutTo: 5200, q: 1.6, attack: 0.45, decay: 0.8, gain: 0.6, pan: -0.7, hall: 0.6 });
      A.noise({ filter: 'bandpass', cut: 4200, cutTo: 160, q: 1.6, attack: 0.1, decay: 2.2, gain: 0.5, wait: 0.75, pan: 0.7, hall: 0.8 });
    },
    live: function (A, S, dt) {
      var rush = S.p.auto ? 0 : clamp((S.speed - 0.13) / 0.6, 0, 1);
      A.shape(0.1 + rush * 0.7 + S.energy * 0.45, 1 + rush * 0.75 + S.energy * 0.3);
      if (S.every(240) || Math.random() < dt * rush * 7) {
        // Steering throws the gates past on the side you came from.
        A.noise({ filter: 'bandpass', cut: rand(500, 1100), cutTo: 180, q: 2.5, attack: 0.07, decay: 0.4, gain: 0.25 + rush * 0.2, pan: S.p.vx > 0 ? -0.8 : 0.8, hall: 0.5 });
      }
    }
  },

  init: function (S) {
    var i;
    S.gates = []; S.stars = []; S.bolts = []; S.next = 0; S.speed = 0.16; S.boost = 0; S.turn = 0;
    S.vx = S.W / 2; S.vy = S.H / 2;
    for (i = 0; i < 22; i++) S.gates.push({ z: (i + 0.5) / 22, id: i });
    for (i = 0; i < (S.preview ? 50 : 110); i++) S.stars.push({ a: rand(0, TAU), r: rand(0.25, 1.4), z: Math.random() });
  },

  tap: function (S) { S.boost = 1; },

  // z runs from 1 (far) to 0 (at the glass).
  place: function (S, z) {
    var s = 0.09 / (z + 0.055), far = smooth(z * 1.15);
    return { s: s, x: mix(S.W / 2, S.vx, far), y: mix(S.H / 2, S.vy, far), rot: S.turn + z * 2.1 };
  },
  corner: function (q, unit, i) {
    var a = q.rot + Math.PI / 4 + i * Math.PI / 2, r = unit * q.s;
    return [q.x + Math.cos(a) * r, q.y + Math.sin(a) * r];
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, unit = Math.hypot(S.W, S.H) * 0.62, i;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    S.boost *= Math.exp(-dt * 1.3);
    var pace = (S.calm ? 0.35 : 1) * (0.13 + S.boost * 0.75);
    S.speed += (pace - S.speed) * (1 - Math.exp(-dt * 5));
    S.turn += dt * (0.12 + S.boost * 0.9) + p.vx * dt * 0.00035;
    var e = 1 - Math.exp(-dt * 5);
    S.vx += (mix(S.W / 2, p.x, 0.85) - S.vx) * e; S.vy += (mix(S.H / 2, p.y, 0.85) - S.vy) * e;

    var core = g.createRadialGradient(S.vx, S.vy, 0, S.vx, S.vy, unit * 0.3);
    core.addColorStop(0, S.col(1, 0.6 + S.boost * 0.4, 0.5)); core.addColorStop(0.09, S.col(0.7, 0.4 + S.boost * 0.2)); core.addColorStop(0.3, S.col(0.3, 0.16)); core.addColorStop(1, S.col(0, 0));
    g.fillStyle = core; g.fillRect(0, 0, S.W, S.H);

    g.lineCap = 'round';
    S.stars.forEach(function (s) {
      s.z -= S.speed * dt * 1.5;
      if (s.z < 0) { s.z += 1; s.a = rand(0, TAU); }
      var q = VIZ.place(S, s.z), w = VIZ.place(S, Math.min(1, s.z + 0.012 + S.speed * 0.13));
      g.strokeStyle = S.col(1 - s.z * 0.6, (1 - s.z) * 0.8); g.lineWidth = Math.min(3, 0.5 + q.s * 0.9);
      g.beginPath();
      g.moveTo(S.vx + Math.cos(s.a + S.turn) * unit * s.r * q.s, S.vy + Math.sin(s.a + S.turn) * unit * s.r * q.s);
      g.lineTo(S.vx + Math.cos(s.a + S.turn) * unit * s.r * w.s, S.vy + Math.sin(s.a + S.turn) * unit * s.r * w.s);
      g.stroke();
    });

    g.lineJoin = 'round';
    S.gates.forEach(function (t) {
      t.z -= S.speed * dt;
      if (t.z < 0) t.z += 1;
      var q = VIZ.place(S, t.z), fade = smooth((1 - t.z) * 3) * smooth(t.z * 14 + 0.15), major = t.id % 4 === 0;
      g.beginPath();
      for (i = 0; i < 4; i++) { var c = VIZ.corner(q, unit, i); g.lineTo(c[0], c[1]); }
      g.closePath();
      g.strokeStyle = S.col(1 - t.z, fade * (major ? 0.95 : 0.5)); g.lineWidth = clamp(q.s * (major ? 5 : 2.6), 0.8, 9); g.stroke();
      if (major) { g.strokeStyle = S.col(1, fade * 0.9, 0.7); g.lineWidth = clamp(q.s * 1.5, 0.6, 2.6); g.stroke(); }
    });

    // Lightning runs down the corners of the tunnel, from gate to gate.
    S.next -= dt;
    if (S.next <= 0) {
      S.next = 0.075; S.bolts = [];
      var count = Math.round((S.preview ? 2 : 3) + S.boost * 6);
      for (i = 0; i < count; i++) {
        var z = rand(0.05, 0.6), k = Math.random() * 4 | 0;
        var a = VIZ.corner(VIZ.place(S, z), unit, k), b = VIZ.corner(VIZ.place(S, z + rand(0.1, 0.3)), unit, k + (Math.random() < 0.3 ? 1 : 0));
        S.bolts.push({ pts: boltPath(a[0], a[1], b[0], b[1], 0.16), tone: rand(0.5, 1), w: clamp(0.35 / z, 0.8, 2.4) });
      }
    }
    S.bolts.forEach(function (b) { S.bolt(b.pts, b.tone, 0.85, b.w); });
  }
};
