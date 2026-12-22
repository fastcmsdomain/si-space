/* Noodles: endless glossy tubes that pile up on top of one another and never leave an empty spot. A tap lets a whole knot loose. */
var VIZ = {
  colors: ['#FF4D9D', '#FF9F45', '#FFE66D', '#4DE8C2', '#4D8BFF', '#A95CFF', '#FF4D9D'],
  bg: '#1a0933',
  flat: true,
  glow: 0.16,

  // Future bass, 150 beats a minute in half time: wide chords that gasp with the drum. The hand chooses how open they are.
  chords: [[174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 370], [164.8, 196, 246.9, 293.7], [220, 261.6, 329.6, 392]],
  sound: {
    bpm: 150,
    drone: { notes: [87.3, 130.8, 174.6], cut: 260, open: 6, gain: 0.16 },
    step: function (A, S, n, w) {
      var s = n % 16, c = VIZ.chords[(n >> 4) % 4], open = 1 - S.p.y / S.H;
      if (s === 0 || s === 6 || s === 10) A.kick(w, 0.95, 150); if (s === 8) { A.snare(w, 1, 230); A.clap(w, 0.8); } A.hat(w, s % 2 ? 0.3 : 0.65); if (s > 12 && Math.random() < 0.6) A.hat(w + 0.05, 0.4);
      if (s === 0 || s === 3 || s === 6 || s === 11) A.chord(c, { cut: 700 + open * 6000, cutTo: 500 + open * 1800, attack: 0.02, decay: s === 11 ? 0.42 : 0.28, gain: 0.07, wait: w, pump: true, hall: 0.35, fat: 16 });
      if (s === 0 || s === 6 || s === 10) A.tone(c[0] / 4, { type: 'triangle', attack: 0.006, decay: 0.34, gain: 0.6, wait: w, pump: true, hall: 0 });
      // A chopped little voice on top.
      if ([2, 4, 5, 9, 12, 14].indexOf(s) >= 0) A.tone(c[(n * 3 + (S.p.x / S.W * 4 | 0)) % 4] * 4, { to: c[(n * 3 + (S.p.x / S.W * 4 | 0)) % 4] * 4.04, fm: 0.6, ratio: 1, type: 'triangle', filter: 'bandpass', cut: 1500 + open * 1600, q: 2, attack: 0.012, decay: 0.12, gain: 0.2, wait: w, pan: Math.sin(n) * 0.6, hall: 0.3, echo: 0.35 });
    },
    tap: function (A, S, pan) {
      for (var i = 0; i < 8; i++) A.tone(260 * Math.pow(1.19, i), { to: 420 * Math.pow(1.19, i), attack: 0.004, decay: 0.09, gain: 0.2, wait: i * 0.04, pan: pan + rand(-0.4, 0.4), hall: 0.3, echo: 0.2 });
      A.chord([349.2, 440, 523.3], { cut: 600, cutTo: 8000, attack: 0.2, decay: 0.7, gain: 0.07, wait: 0.1, hall: 0.6, echo: 0.3 }); A.tone(160, { to: 42, attack: 0.003, decay: 0.7, gain: 0.7, hall: 0.2 });
    },
    live: function (A, S) { A.shape(0.12 + S.energy * 0.7); }
  },

  // Forty-eight colours, each as a ball for the head and as a slice of tube, shaded only across. A body is slices printed one after another.
  paint: function (S) {
    S.ball = []; S.slice = []; for (var n = 0; n < 48; n++) { var c = document.createElement('canvas'), x = c.getContext('2d'), q = S.rgb(n / 47), K = function (k, w) { return 'rgb(' + q.map(function (v) { return mix(v * k, 255, w || 0) | 0; }) + ')'; }, f = x.createRadialGradient(46, 28, 2, 48, 48, 47); c.width = c.height = 96; f.addColorStop(0, K(1, 0.75)); f.addColorStop(0.2, K(1, 0.2)); f.addColorStop(0.55, K(1)); f.addColorStop(0.82, K(0.62)); f.addColorStop(1, K(0.28)); x.fillStyle = f; x.beginPath(); x.arc(48, 48, 47, 0, TAU); x.fill(); S.ball.push(c);
      c = document.createElement('canvas'); x = c.getContext('2d'); c.width = 8; c.height = 96; f = x.createLinearGradient(0, 0, 0, 96); [[0, 0.3], [0.1, 0.72], [0.3, 1], [0.62, 1], [0.86, 0.62], [1, 0.25]].forEach(function (k) { f.addColorStop(k[0], K(k[1])); }); f.addColorStop(0.22, K(1, 0.25)); f.addColorStop(0.27, K(1, 0.85)); f.addColorStop(0.33, K(1, 0.3)); f.addColorStop(0.42, K(1)); x.fillStyle = f; x.fillRect(0, 0, 8, 96); S.slice.push(c); }
  },
  worm: function (S, x, y, a, k, life) { return { x: x, y: y, a: a, w: 0, r: S.unit * k, tone: Math.random(), run: rand(0.0006, 0.0022), style: Math.random() * 4 | 0, s: rand(0, 99), len: 0, life: life || 1e9, age: 0, v: rand(0.75, 1.3) }; },
  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.worms = []; S.rings = []; VIZ.paint(S); for (var i = 0; i < (S.preview ? 6 : 9); i++) S.worms.push(VIZ.worm(S, rand(0, S.W), rand(0, S.H), rand(0, TAU), [0.055, 0.035, 0.07, 0.024, 0.045][i % 5])); S.wide = 0;
  },
  tap: function (S, x, y) { for (var i = 0; i < 13; i++) { var w = VIZ.worm(S, x, y, i / 13 * TAU, rand(0.016, 0.05), rand(0.7, 1.7)); w.v = 2.1; S.worms.push(w); } if (S.worms.length > 48) S.worms.splice(9, S.worms.length - 48); },

  crawl: function (S, o, dt) {
    var p = S.p, U = S.unit, g = S.g, t = S.t + o.s, free = o.life > 1e8, dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy), bend = Math.sin(t * 1.3) * 2.6 + Math.sin(t * 3.1 + o.s) * 2.2; o.age += dt; if (o.age > o.life) return false;
    // Drawn to the hand from afar, circling it when close.
    if (free) { var want = Math.atan2(dy, dx) + (d < U * 0.3 ? 1.5 * (o.s % 2 > 1 ? 1 : -1) : 0), q = Math.atan2(Math.sin(want - o.a), Math.cos(want - o.a)); bend += q * (2.2 + p.power * 1.8); } else bend *= 1.8; o.w += (bend - o.w) * (1 - Math.exp(-dt * 7));
    var speed = U * 0.62 * o.v * (1 + S.pulse * 0.9 + S.energy) * (S.calm ? 0.4 : 1), n = Math.max(1, Math.ceil(speed * dt / Math.max(2, o.r * 0.14))), h = dt / n; while (n--) {
      o.a += o.w * h; o.x += Math.cos(o.a) * speed * h; o.y += Math.sin(o.a) * speed * h; o.len += speed * h; var r = o.r * (free ? 1 : smooth((o.life - o.age) * 2.2)) * (1 + S.pulse * 0.16 + (o.style === 3 ? 0.24 * Math.sin(o.len / o.r * 1.4) : 0)), k = o.tone + o.len * o.run; if (o.style === 1) k = o.tone + ((o.len / o.r * 0.55 | 0) % 2 ? 0.45 : 0) + o.len * o.run * 0.3; if (o.style === 2) k = o.tone + 0.13 * Math.sin(o.len / o.r * 0.8);
      k = ((k % 1) + 1) % 1; k = k * 47.99 | 0;
      // The light always falls from above, whichever way the tube is heading.
      var up = Math.cos(o.a) < 0 ? -1 : 1, long = speed * h + r * 0.3; g.save(); g.translate(o.x, o.y); g.rotate(o.a); g.scale(1, up); g.drawImage(S.slice[k], -long, -r, long, r * 2); g.restore(); o.k = k;
    }
    if (free) { var m = o.r * 1.2; if (o.x < -m) o.x = S.W + m; if (o.x > S.W + m) o.x = -m; if (o.y < -m) o.y = S.H + m; if (o.y > S.H + m) o.y = -m; }
    // A face at the front, printed over by the next step of the body.
    o.face = r; return true;
  },
  frame: function (S, dt) {
    var g = S.g, i, c = g.canvas; if (S.wide !== c.width) { S.wide = c.width; g.fillStyle = '#1a0933'; g.fillRect(0, 0, S.W, S.H); for (i = 0; i < 420; i++) { S.t += 0.016; S.worms.forEach(function (o) { VIZ.crawl(S, o, 0.016); }); } }
    // Older layers sink very slowly into the dark, so the newest tubes always stand out.
    S.dim = (S.dim || 0) + dt; if (S.dim > 0.12) { g.fillStyle = 'rgba(26,9,51,' + (S.dim * 0.13).toFixed(3) + ')'; g.fillRect(0, 0, S.W, S.H); S.dim = 0; }
    S.worms = S.worms.filter(function (o) { return VIZ.crawl(S, o, dt); });
    S.worms.forEach(function (o) { var r = o.face; // Half the tubes keep the whole ball, whose rim prints rings on the body; the others stay smooth.
      if (o.style % 3) g.drawImage(S.ball[o.k], o.x - r, o.y - r, r * 2, r * 2); else { g.save(); g.translate(o.x, o.y); g.rotate(o.a); g.scale(1, Math.cos(o.a) < 0 ? -1 : 1); g.drawImage(S.ball[o.k], 48, 0, 48, 96, 0, -r, r, r * 2); g.restore(); }
      var x = Math.cos(o.a), y = Math.sin(o.a), k; for (k = -1; k < 2; k += 2) { var ex = o.x + x * r * 0.35 - y * k * r * 0.42, ey = o.y + y * r * 0.35 + x * k * r * 0.42; g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, r * 0.27, 0, TAU); g.fill(); g.fillStyle = '#1a0933'; g.beginPath(); g.arc(ex + x * r * 0.1, ey + y * r * 0.1, r * 0.14, 0, TAU); g.fill(); } });
  }
};
