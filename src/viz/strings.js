/* Strings: a harp of light. Cross a string and it rings; two loud neighbours throw a spark between them. */
function pluckTone(snd, hz, v, pan, bright) {
  snd.tone(hz, { type: 'sawtooth', cut: Math.min(12000, hz * bright), cutTo: hz * 1.1, attack: 0.003, decay: 2.1 - hz / 1400, gain: 0.2 * v, pan: pan, hall: 0.6, echo: 0.22 });
  snd.tone(hz * 2.003, { attack: 0.002, decay: 0.9, gain: 0.07 * v, pan: pan, hall: 0.9 });
}

var VIZ = {
  colors: ['#FF2E63', '#FF8A1F', '#FFE93B', '#2BFFB1', '#22B8FF', '#A24BFF'],
  bg: '#0b0716',
  galaxy: function (S) { return [S.W * 0.5, S.H * 0.3, Math.max(S.W, S.H) * 0.66, 0.75]; },

  // A real instrument: every string has its own note, low on the left, high on the right, in one Lydian-flavoured scale.
  scale: [0, 2, 4, 7, 9, 11],
  note: function (S, s, y, force) {
    if (!S.snd || S.p.auto || S.t - (s.rang || -1) < 0.09) return;
    s.rang = S.t;
    var n = Math.round(s.k * 23), hz = 87.3 * Math.pow(2, (Math.floor(n / 6) * 12 + VIZ.scale[n % 6]) / 12), v = clamp(Math.abs(force), 0.15, 1);
    var pan = (s.k * 2 - 1) * 0.8;
    // Plucked near the end a string sounds thin, in the middle round.
    pluckTone(S.snd, hz, v, pan, mix(5.5, 13, Math.abs(y / S.H - 0.5) * 2));
  },
  sound: {
    drone: { notes: [43.7, 65.4, 87.3, 130.8, 164.8], type: 'triangle', cut: 190, open: 5, gain: 0.3 },
    tap: function (A) { A.tone(87.3, { to: 43.6, decay: 1.6, gain: 0.45, hall: 0.6 }); },
    live: function (A, S) { A.shape(0.2 + S.energy * 0.6); }
  },

  init: function (S) {
    var n = Math.round(clamp(S.W / (S.preview ? 17 : 30), 15, 52));
    S.str = [];
    for (var i = 0; i < n; i++) S.str.push({ k: i / (n - 1), modes: [0, 0, 0, 0], phase: 0, loud: 0, w: mix(17, 34, i / (n - 1)) });
    S.sparks = []; S.arcs = []; S.waves = []; S.nextArc = 0; S.px = S.p.x; S.py = S.p.y;
    S.amp = clamp(S.W / n * 1.5, 24, 46);
  },

  // The strings fan out towards the bottom of the frame.
  xAt: function (S, k, y) { return S.W * (0.5 + (k - 0.5) * mix(0.62, 1.3, y / S.H)); },

  pluck: function (S, s, y, force) {
    var u = clamp(y / S.H, 0.06, 0.94);
    // Where a string is touched decides its overtones, as on a real one.
    for (var m = 0; m < 4; m++) s.modes[m] = clamp(s.modes[m] + force * Math.sin((m + 1) * Math.PI * u) / (m + 1), -1.2, 1.2);
    s.loud = Math.min(1, s.loud + Math.abs(force));
    VIZ.note(S, s, y, force);
  },

  tap: function (S, x, y) { S.waves.push({ x: x, y: y, age: 0, done: {} }); },

  frame: function (S, dt) {
    var g = S.g, p = S.p, n = S.str.length;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';

    S.waves = S.waves.filter(function (w) {
      w.age += dt;
      S.str.forEach(function (s, i) {
        var d = Math.abs(VIZ.xAt(S, s.k, w.y) - w.x);
        if (!w.done[i] && d < w.age * 1100) { w.done[i] = 1; VIZ.pluck(S, s, w.y, 1.1 * Math.exp(-d / (S.W * 0.4))); }
      });
      return w.age < 1.6;
    });

    var points = Math.max(18, Math.min(34, S.H / 22 | 0));
    S.str.forEach(function (s, i) {
      var before = S.px - VIZ.xAt(S, s.k, S.py), after = p.x - VIZ.xAt(S, s.k, p.y);
      if (before * after < 0) {
        VIZ.pluck(S, s, p.y, clamp(Math.abs(p.vx) / 900, 0.25, 1) * p.power * (after > 0 ? 1 : -1));
        for (var j = 0; j < 5; j++) S.sparks.push({ x: p.x, y: p.y, vx: rand(-150, 150) + p.vx * 0.12, vy: rand(-210, 90), age: 0, life: rand(0.3, 0.8), k: s.k });
      }
      s.phase += s.w * dt;
      for (var m = 0; m < 4; m++) s.modes[m] *= Math.exp(-dt * (0.85 + m * 0.6));
      s.loud *= Math.exp(-dt * 1.1);

      var glow = s.loud, near = smooth(1 - Math.abs(after) / 90) * p.power;
      // Three passes at different moments of the swing: the blur of a ringing string.
      for (var pass = glow > 0.06 ? 0 : 2; pass < 3; pass++) {
        g.beginPath();
        for (var q = 0; q <= points; q++) {
          var u = q / points, y = u * S.H, off = 0;
          for (m = 0; m < 4; m++) off += s.modes[m] * Math.sin((m + 1) * Math.PI * u) * Math.cos(s.phase * (m + 1) - (2 - pass) * 1.1);
          off = off * S.amp + Math.sin(u * Math.PI) * Math.sin(S.t * 0.8 + i * 0.35 + u * 3) * 4;
          g.lineTo(VIZ.xAt(S, s.k, y) + off, y);
        }
        if (pass < 2) { g.strokeStyle = S.col(s.k, 0.34 * glow); g.lineWidth = 2.4; g.stroke(); continue; }
        g.strokeStyle = S.col(s.k, 0.3 + glow * 0.5 + near * 0.25); g.lineWidth = 1.6 + glow * 3; g.stroke();
        g.strokeStyle = S.col(s.k, 0.3 + glow * 0.7, 0.35 + glow * 0.5); g.lineWidth = 0.9 + glow * 0.6; g.stroke();
      }
    });
    S.px = p.x; S.py = p.y;

    S.nextArc -= dt;
    if (S.nextArc <= 0) {
      S.nextArc = 0.075; S.arcs = [];
      for (var i = 0; i < n - 1; i++) {
        if (S.str[i].loud + S.str[i + 1].loud < 0.8 || Math.random() > 0.4) continue;
        var y0 = rand(0.12, 0.88) * S.H, y1 = clamp(y0 + rand(-50, 50), 0, S.H);
        S.arcs.push({ pts: boltPath(VIZ.xAt(S, S.str[i].k, y0), y0, VIZ.xAt(S, S.str[i + 1].k, y1), y1, 0.3), k: S.str[i].k });
      }
    }
    S.arcs.forEach(function (a) { S.bolt(a.pts, a.k, 0.95, 1.2); });

    S.sparks = S.sparks.filter(function (s) {
      s.age += dt;
      if (s.age > s.life) return false;
      s.vy += 500 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      g.fillStyle = S.col(s.k, 1 - s.age / s.life, 0.4);
      g.fillRect(s.x - 1.2, s.y - 1.2, 2.4, 2.4);
      return true;
    });
  }
};
