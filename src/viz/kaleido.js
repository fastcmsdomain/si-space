/* Kaleido: you paint, sixteen mirrors copy, and everything already painted sinks away into the depth. */
var VIZ = {
  colors: ['#FF2D95', '#FFB52D', '#3DFFB0', '#2DA8FF', '#B44DFF', '#FF2D95'],
  bg: '#07020f',
  flat: true,
  glow: 0.4,

  // Mirrored sound: every note is answered on the other side by its reflection. A tap runs up and down at once.
  scale: [196, 220, 261.6, 293.7, 349.2, 392, 440, 523.3, 587.3, 698.5, 784, 880, 1046.5, 1174.7],
  sound: {
    drone: { notes: [98, 146.8, 196, 220], type: 'sine', cut: 900, open: 4, gain: 0.26 },
    tap: function (A, S) {
      for (var i = 0; i < 10; i++) {
        A.tone(VIZ.scale[2 + i], { fm: 1.1, ratio: 3.98, attack: 0.002, decay: 0.9, gain: 0.12, wait: i * 0.055, pan: -0.8 + i * 0.09, hall: 0.8, echo: 0.3 });
        A.tone(VIZ.scale[11 - i], { fm: 1.1, ratio: 3.98, attack: 0.002, decay: 0.9, gain: 0.12, wait: i * 0.055, pan: 0.8 - i * 0.09, hall: 0.8, echo: 0.3 });
      }
      A.tone(98, { to: 49, decay: 1.2, gain: 0.5, hall: 0.4 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.7);
      if (!S.every(64)) return;
      var far = clamp(Math.hypot(S.p.x - S.W / 2, S.p.y - S.H / 2) / (Math.min(S.W, S.H) * 0.6), 0, 1), n = Math.round(far * 9);
      A.tone(VIZ.scale[n], { fm: 1.3, ratio: 3.98, attack: 0.002, decay: 0.8, gain: 0.14, pan: -0.75, hall: 0.7, echo: 0.25 });
      A.tone(VIZ.scale[13 - n], { fm: 1.3, ratio: 3.98, attack: 0.002, decay: 0.8, gain: 0.1, wait: 0.11, pan: 0.75, hall: 0.7, echo: 0.25 });
    }
  },

  init: function (S) {
    S.copy = document.createElement('canvas'); S.brush = []; S.stamps = []; S.last = null; S.dir = 1;
    for (var i = 0; i < 6; i++) S.brush.push({ a: rand(0.1, 0.45), b: rand(0.21, 0.7), p: rand(0, TAU), kind: i % 3, x: null, y: null });
    S.R = Math.hypot(S.W, S.H) / 2; S.unit = Math.min(S.W, S.H);
  },

  tap: function (S, x, y) {
    S.dir = -S.dir;
    S.stamps.push({ r: Math.hypot(x - S.W / 2, y - S.H * 0.47), a: Math.atan2(y - S.H * 0.47, x - S.W / 2), age: 0, kind: Math.random() * 4 | 0, tone: Math.random() });
    if (S.stamps.length > 5) S.stamps.shift();
  },

  // Runs one drawing sixteen times: eight turns, each with its mirror image.
  mirror: function (S, draw) {
    var g = S.g;
    for (var i = 0; i < 16; i++) { g.save(); g.translate(S.W / 2, S.H * 0.47); g.rotate((i >> 1) * TAU / 8); if (i & 1) g.scale(1, -1); draw(g); g.restore(); }
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, c = g.canvas, k = S.copy, t = S.t, calm = S.calm ? 0.35 : 1, i;
    if (k.width !== c.width || k.height !== c.height) { k.width = c.width; k.height = c.height; }
    // Fading in small steps rather than every frame: tiny fades round to nothing and would leave a grey fog.
    S.dim = (S.dim || 0) + dt; var fade = 1; if (S.dim > 0.06) { fade = Math.exp(-S.dim * 1.35); S.dim = 0; }
    // The last picture comes back a touch larger, turned and dimmer: that is the endless tunnel.
    var x = k.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(c, 0, 0);
    g.clearRect(0, 0, S.W, S.H);
    g.save(); g.translate(S.W / 2, S.H * 0.47);
    var grow = Math.exp(dt * 0.8 * calm); g.rotate(dt * 0.1 * S.dir * calm); g.scale(grow, grow); g.translate(-S.W / 2, -S.H * 0.47);
    g.globalAlpha = fade; g.drawImage(k, 0, 0, S.W, S.H); g.restore();
    g.globalAlpha = 1;
    g.lineCap = g.lineJoin = 'round';

    var cx = S.W / 2, cy = S.H * 0.47, tone = (t * 0.09) % 1;
    S.brush.forEach(function (b, n) {
      var r = S.unit * (0.06 + 0.42 * Math.pow(0.5 + 0.5 * Math.sin(t * b.a * calm + b.p), 1.3)), a = Math.PI / 8 * (0.5 + 0.5 * Math.sin(t * b.b * 1.7 * calm + b.p * 2)), nx = Math.cos(a) * r, ny = Math.sin(a) * r, hue = (tone + n * 0.31) % 1;
      if (b.x !== null) VIZ.mirror(S, function (g) {
        if (b.kind === 0) { g.strokeStyle = S.col(hue, 0.95); g.lineWidth = 2.4; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(nx, ny); g.stroke(); }
        if (b.kind === 1) { g.fillStyle = S.col(hue, 0.9, 0.3); g.beginPath(); g.arc(nx, ny, 1.5 + 2.5 * Math.abs(Math.sin(t * 5)), 0, TAU); g.fill(); }
        if (b.kind === 2) { var s = 5 + 9 * (r / S.unit); g.strokeStyle = S.col(hue, 0.7); g.lineWidth = 1.2; g.beginPath(); g.moveTo(nx + s, ny); g.lineTo(nx, ny + s * 0.6); g.lineTo(nx - s, ny); g.lineTo(nx, ny - s * 0.6); g.closePath(); g.stroke(); }
      });
      b.x = nx; b.y = ny;
    });

    var hx = p.x - cx, hy = p.y - cy, speed = Math.hypot(p.vx, p.vy);
    if (S.last && speed > 8) {
      var w = clamp(1.5 + speed * 0.006, 1.5, 9) * p.power, l = S.last, hand = (tone + 0.5) % 1;
      VIZ.mirror(S, function (g) {
        g.strokeStyle = S.col(hand, 0.9); g.lineWidth = w; g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(hx, hy); g.stroke();
        g.strokeStyle = S.col(hand, 0.95, 0.75); g.lineWidth = Math.max(1, w * 0.3); g.stroke();
      });
    }
    S.last = [hx, hy];

    S.stamps = S.stamps.filter(function (s) {
      var beat = s.age / 0.09 | 0; s.age += dt; var f = s.age / 0.9; if (f > 1) return false;
      // Printed a few times while it grows, not every frame, so the outlines stay separate.
      if (s.beat === beat) return true; s.beat = beat;
      var size = S.unit * 0.2 * smooth(f), hue = (s.tone + f * 0.6) % 1, bx = Math.cos(s.a) * s.r, by = Math.sin(s.a) * s.r, line = 1.5 + 2 * (1 - f);
      VIZ.mirror(S, function (g) {
        g.translate(bx, by); g.rotate(s.a + f * 1.5); g.strokeStyle = S.col(hue, 1 - f * 0.5, 0.25); g.lineWidth = line; g.beginPath();
        var j, a, r, n = [3, 4, 6, 5][s.kind];
        if (s.kind === 2) for (j = 0; j < 6; j++) { a = j / 6 * TAU; g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a - 0.5) * size * 0.8, Math.sin(a - 0.5) * size * 0.8, Math.cos(a) * size, Math.sin(a) * size); g.quadraticCurveTo(Math.cos(a + 0.5) * size * 0.8, Math.sin(a + 0.5) * size * 0.8, 0, 0); }
        else for (j = 0; j <= n * 2; j++) { a = j / (n * 2) * TAU; r = size * (j % 2 ? 0.45 : 1); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.stroke();
      });
      return true;
    });
    // A jewel at the centre hides the point where all mirrors meet.
    var j = g.createRadialGradient(cx, cy, 0, cx, cy, S.unit * 0.05); j.addColorStop(0, S.col(tone, 0.5, 0.8)); j.addColorStop(1, S.col(tone, 0)); g.fillStyle = j; g.beginPath(); g.arc(cx, cy, S.unit * 0.05, 0, TAU); g.fill();
  }
};
