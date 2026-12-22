/* Riot: a poster that shouts. Rows of giant type stretch towards the hand; a tap blows the letters off the wall. */
var VIZ = {
  colors: ['#FF2A12', '#FFF6E5', '#E8FF00', '#120608'],
  bg: '#120608',
  flat: true,
  glow: 0,
  words: ['BASS', 'BOOM', 'DROP', 'RAVE', 'LOUD', 'NOISE', 'JUNGLE', 'WOW', 'PANIC', 'DUB', '174', 'ULTRA'],
  face: '900 200px Impact, "Haettenschweiler", "Arial Narrow Bold", "Helvetica Neue", Arial, sans-serif',

  // Drum and bass, 174 beats a minute. The hand bends the bass; a tap rewinds the record.
  sound: {
    bpm: 174,
    drone: { notes: [43.7, 44, 87.3], cut: 90, open: 9, gain: 0.2, q: 3 },
    step: function (A, S, n, w) {
      var s = n % 16, bar = (n >> 4) % 4, root = [43.7, 43.7, 51.9, 38.9][bar], high = 1 - S.p.y / S.H;
      if (s === 0 || s === 10 || (bar === 3 && s === 6)) A.kick(w, 1, 190);
      if (s === 4 || s === 12) A.snare(w, 1.1, 240); if ((s === 7 || s === 9 || s === 15) && Math.random() < 0.6) A.snare(w, 0.28, 280);
      A.hat(w, s % 2 ? 0.4 : 0.85, s === 14);
      if (s === 0 || s === 6 || s === 11) [-14, 14].forEach(function (d) { A.tone(root * (s === 11 ? 1.335 : 1), { type: 'sawtooth', detune: d, cut: 260 + high * 1900, cutTo: 120, q: 4, wob: 3 + S.energy * 9, attack: 0.008, decay: s ? 0.34 : 0.46, gain: 0.26, wait: w, pump: true, hall: 0.03 }); });
      if (bar === 1 && s === 8) A.chord([349.2, 415.3, 523.3], { cut: 3000, cutTo: 400, attack: 0.004, decay: 0.3, gain: 0.06, wait: w, hall: 0.5, echo: 0.5 });
    },
    tap: function (A, S, pan) {
      A.tone(90, { to: 1300, type: 'sawtooth', cut: 2500, q: 2, attack: 0.3, decay: 0.1, gain: 0.2, pan: pan, hall: 0.15 });
      A.noise({ filter: 'bandpass', cut: 400, cutTo: 6000, q: 3, attack: 0.3, decay: 0.08, gain: 0.35, hall: 0.2 });
      A.kick(0.42, 1.2, 260); A.tone(87.3, { to: 32, attack: 0.004, decay: 1.5, gain: 0.7, wait: 0.42, hall: 0.2 }); A.snare(0.42, 1, 200);
      A.tone(440, { to: 410, type: 'square', cut: 1800, attack: 0.01, decay: 0.45, gain: 0.12, wait: 0.42, hall: 0.4, echo: 0.6 }); A.tone(587.3, { to: 550, type: 'square', cut: 1800, attack: 0.01, decay: 0.45, gain: 0.12, wait: 0.42, hall: 0.4, echo: 0.6 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.8, 1 + S.energy * 0.12); }
  },

  // Each letter is cut out once per colour and afterwards only stretched. The box is the exact outline, so type fills its row.
  paint: function (S) {
    S.cut = {}; var m = document.createElement('canvas').getContext('2d'); m.font = VIZ.face; var all = VIZ.words.join('').split('');
    all.forEach(function (ch) {
      if (S.cut[ch]) return; var q = m.measureText(ch), l = q.actualBoundingBoxLeft, w = Math.ceil(l + q.actualBoundingBoxRight), up = q.actualBoundingBoxAscent, h = Math.ceil(up + q.actualBoundingBoxDescent);
      S.cut[ch] = { w: w, h: h, c: [0, 1, 2, 3].map(function (k) { var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w + 2; c.height = h + 2; x.font = VIZ.face; x.fillStyle = S.col(k / 3, 1); x.fillText(ch, l + 1, up + 1); return c; }) };
    });
  },
  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.rows = []; S.bits = []; S.quake = 0; S.holes = []; VIZ.paint(S);
    var n = S.preview ? 5 : Math.max(6, Math.round(S.H / 125)); for (var i = 0; i < n; i++) S.rows.push(VIZ.row(i));
  },
  pairs: [[0, 1], [3, 0], [1, 3], [0, 3], [2, 3], [1, 0], [3, 1], [0, 1]],
  row: function (i) { var k = VIZ.pairs[(i + (Math.random() * 2 | 0) * 3) % 8]; return { word: VIZ.words[Math.random() * VIZ.words.length | 0], bg: k[0], ink: k[1], x: rand(0, 900), v: rand(60, 210) * (i % 2 ? 1 : -1), want: rand(0.5, 1.6), h: 1, slant: 0, flip: 0 }; },
  beat: function (S, n) {
    if (n % 4) return; S.rows.forEach(function (r) { r.want = Math.random() < 0.3 ? rand(1.8, 3.4) : rand(0.35, 1.2); });
    if (n % 8 === 0) { var i = Math.random() * S.rows.length | 0, r = VIZ.row(i), o = S.rows[i]; o.word = r.word; o.bg = r.bg; o.ink = r.ink; o.v = r.v; o.flip = 1; }
  },
  tap: function (S, x, y) {
    S.quake = 1; S.holes.push({ x: x, y: y, age: 0, a: rand(0, 9) }); if (S.holes.length > 3) S.holes.shift();
    var word = VIZ.words[Math.random() * VIZ.words.length | 0] + VIZ.words[Math.random() * VIZ.words.length | 0] + 'BOOM';
    for (var i = 0; i < (S.preview ? 10 : 20); i++) { var a = rand(0, TAU), v = rand(200, 1100); S.bits.push({ ch: word[i % word.length], x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, a: rand(0, TAU), w: rand(-9, 9), s: S.unit * rand(0.06, 0.24), c: Math.random() * 4 | 0, life: rand(1.3, 2.6), age: 0 }); }
    if (S.bits.length > 70) S.bits.splice(0, S.bits.length - 70);
  },
  letter: function (S, ch, c, x, y, w, h) { S.g.drawImage(S.cut[ch].c[c], x, y, w, h); },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, p = S.p, t = S.t, i, calm = S.calm ? 0.35 : 1, sum = 0, y = 0; S.quake *= Math.exp(-dt * 3.2);
    g.save(); g.translate(rand(-1, 1) * S.quake * U * 0.018 * calm, rand(-1, 1) * S.quake * U * 0.018 * calm); g.fillStyle = S.col(1, 1); g.fillRect(-40, -40, W + 80, H + 80);
    // Whoever is under the hand takes the room from the others.
    var at = 0, total = S.rows.reduce(function (a, r) { return a + r.h; }, 0); S.rows.forEach(function (r) { var mid = (at + r.h / 2) / total * H, near = Math.exp(-Math.pow((mid - p.y) / (H * 0.13), 2)) * p.power; at += r.h; r.near = near; r.h += (r.want * (1 - near * 0.5) + near * 3.6 - r.h) * (1 - Math.exp(-dt * 11 * calm)); sum += r.h; });
    S.rows.forEach(function (r, n) {
      var h = r.h / sum * H, wave = S.holes[S.holes.length - 1], pad = h * 0.06; r.flip *= Math.exp(-dt * 9);
      g.save(); g.beginPath(); g.rect(-40, y - 0.5, W + 80, h + 1); g.clip(); g.fillStyle = S.col(r.bg / 3, 1); g.fillRect(-40, y - 0.5, W + 80, h + 1);
      r.x += (r.v + p.vx * r.near * 0.55) * dt * calm;
      // Letters are as wide as their row is loud: near the hand they fatten, far away they thin out.
      var word = r.word, base = U * (0.13 + r.near * 0.1 + S.pulse * 0.012), widths = [], len = 0; for (i = 0; i < word.length; i++) { widths[i] = base * S.cut[word[i]].w / 95; len += widths[i] + base * 0.07; } len += base * 0.22;
      var x = ((r.x % len) + len) % len - len, c = 0; g.transform(1, 0, -clamp(r.v + p.vx * r.near, -900, 900) / 2600, 1, (y + h) * clamp(r.v + p.vx * r.near, -900, 900) / 2600, 0);
      for (x -= len; x < W + len + 60; ) {
        for (i = 0; i < word.length; i++, c++) {
          var fat = 1 + 0.75 * Math.exp(-Math.pow((x - p.x) / (U * 0.17), 2)) * r.near, lift = Math.sin(x * 0.011 + t * 5 + n) * h * 0.05 * (0.4 + S.pulse), hh = (h - pad * 2) * (1 - r.flip), w = widths[i] * fat;
          if (x > -w - 200 && x < W + 200 && hh > 1) VIZ.letter(S, word[i], r.ink, x, y + pad + lift + (h - pad * 2 - hh) / 2, w, hh); x += w + base * 0.07;
        }
        x += base * 0.22;
      }
      g.restore(); y += h;
    });

    // A torn star where the wall was hit.
    S.holes = S.holes.filter(function (o) {
      o.age += dt; if (o.age > 1.5) return false; var f = smooth(o.age * 9) * smooth((1.5 - o.age) * 3), k; [3, 0, 2].forEach(function (c, z) { g.fillStyle = S.col(c / 3, 1); g.beginPath(); for (k = 0; k < 26; k++) { var a = k / 26 * TAU + o.a, r = U * f * (0.34 - z * 0.075) * (k % 2 ? 0.5 : 0.8 + 0.35 * Math.abs(Math.sin(k * 7.3 + o.a))); g.lineTo(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r); } g.fill(); }); return true;
    });
    S.bits = S.bits.filter(function (b) {
      b.age += dt; if (b.age > b.life) return false; b.vy += 1300 * dt; b.vx *= Math.exp(-dt * 0.6); b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; var q = S.cut[b.ch], w = b.s * q.w / q.h, h = b.s; g.save(); g.translate(b.x, b.y); g.rotate(b.a); var s = Math.min(1, b.age * 8); g.scale(s, s); g.globalAlpha = 1; VIZ.letter(S, b.ch, b.c === 3 ? 1 : 3, -w / 2 + h * 0.05, -h / 2 + h * 0.05, w, h); VIZ.letter(S, b.ch, b.c, -w / 2, -h / 2, w, h); g.restore(); return true;
    });
    // The pointer is a hand-drawn ring.
    g.strokeStyle = S.col(2 / 3, 1); g.lineWidth = U * 0.012; g.lineCap = 'round'; g.beginPath(); for (i = 0; i <= 30; i++) { var a = i / 30 * TAU * 1.12 + (S.step >> 1), r = U * 0.055 * (1 + S.pulse * 0.3) * (1 + 0.05 * Math.sin(i * 1.7 + S.step)); g.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.85); } g.strokeStyle = S.col(1, 1); g.lineWidth = U * 0.026; g.stroke(); g.strokeStyle = S.col(2 / 3, 1); g.lineWidth = U * 0.012; g.stroke(); g.restore();
  }
};
