/* Arcade: a coin-operated war in big square pixels. The hand is the ship and never stops firing; a tap is the smart bomb. */
var VIZ = {
  colors: ['#FF3B6B', '#FFD23D', '#3DFF7A', '#3DC8FF', '#C04DFF'],
  bg: '#05030f',
  flat: true,
  glow: 0.55,

  // Chiptune, 150 beats a minute: three voices of a game console. The hand picks the tune, explosions keep the time.
  bass: [110, 110, 130.8, 98],
  sound: {
    bpm: 150,
    drone: { notes: [110, 220], type: 'square', cut: 150, open: 3, gain: 0.05 },
    step: function (A, S, n, w) {
      var s = n % 16, bar = (n >> 4) % 4, r = VIZ.bass[bar], sq = { type: 'square', cut: 9000, attack: 0.001, decay: 0.075, gain: 0.14, wait: w, hall: 0.03 };
      if (s % 2 === 0) A.tone(r * (s % 4 ? 2 : 1), { type: 'triangle', attack: 0.001, decay: 0.14, gain: 0.7, wait: w, hall: 0 });
      if (s % 8 === 0) A.tone(260, { to: 50, type: 'triangle', attack: 0.001, decay: 0.1, gain: 0.6, wait: w, hall: 0 }); if (s % 8 === 4) A.noise({ cut: 6000, attack: 0.001, decay: 0.1, gain: 0.33, wait: w, hall: 0 }); if (s % 4 === 2) A.noise({ filter: 'highpass', cut: 7000, attack: 0.001, decay: 0.02, gain: 0.18, wait: w, hall: 0 });
      // One voice pretending to be a chord, the oldest trick of the trade.
      sq.pan = -0.35; A.tone(r * [4, 4.757, 5.993, 8][n % 4], sq);
      var up = Math.round((1 - S.p.y / S.H) * 5), step = [0, 2, 4, 1, 3, 5, 2, 4][(n + bar * 3) % 8]; if (s % 3 !== 2) { sq.pan = 0.35; sq.gain = 0.12; sq.echo = 0.25; A.tone(440 * Math.pow(2, [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24][clamp(up + step, 0, 10)] / 12), sq); }
    },
    tap: function (A, S, pan) {
      A.noise({ cut: 7000, cutTo: 120, attack: 0.001, decay: 0.8, gain: 0.55, pan: pan, hall: 0.1 }); for (var i = 0; i < 9; i++) A.tone(1760 - i * 170, { type: 'square', to: 1500 - i * 170, attack: 0.001, decay: 0.045, gain: 0.12, wait: i * 0.045, pan: pan, hall: 0.05 });
      [523.3, 659.3, 784, 1046.5].forEach(function (hz, i) { A.tone(hz, { type: 'square', attack: 0.001, decay: 0.08, gain: 0.1, wait: 0.5 + i * 0.07, hall: 0.05, echo: 0.3 }); });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.4); }
  },
  art: [['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'], ['...##...', '..####..', '.######.', '##.##.##', '########', '..#..#..', '.#.##.#.', '#.#..#.#'], ['....####....', '.##########.', '############', '###..##..###', '############', '...##..##...', '..##.##.##..', '##........##'], ['.######.', '########', '#..##..#', '#..##..#', '########', '########', '########', '#.##.##.'], ['..####..', '.#....#.', '#.#..#.#', '#......#', '#.#..#.#', '#..##..#', '.#....#.', '..####..']],
  ship: ['.....#.....', '....###....', '....###....', '.#..###..#.', '.#.#####.#.', '###########', '###########', '##.#.#.#.##'],
  font: { 0: 31599, 1: 11415, 2: 29671, 3: 29647, 4: 23497, 5: 31183, 6: 31215, 7: 29257, 8: 31727, 9: 31695, x: 2728 },

  init: function (S) {
    S.k = Math.max(2, Math.round(Math.min(S.W, S.H) / (S.preview ? 105 : 135))); S.w = Math.ceil(S.W / S.k); S.h = Math.ceil(S.H / S.k); S.low = document.createElement('canvas'); S.low.width = S.w; S.low.height = S.h; S.x = S.low.getContext('2d');
    S.foe = []; S.shot = []; S.bit = []; S.star = []; S.pop = []; S.bomb = []; S.score = 0; S.combo = 0; S.cool = 0; S.wave = 0; for (var i = 0; i < 70; i++) S.star.push({ x: rand(0, S.w), y: rand(0, S.h), v: rand(4, 40) }); for (i = 0; i < 4; i++) VIZ.army(S);
  },
  army: function (S) { var kind = Math.random() * 5 | 0, mode = [0, 1, 1, 2, 3][Math.random() * 5 | 0], n = S.preview ? 8 : 18, tone = Math.random() * 5 | 0, side = Math.random() < 0.5 ? -1 : 1; for (var i = 0; i < n; i++) S.foe.push({ kind: kind, tone: tone, mode: mode, i: i, t: -i * 0.17, side: side, x: -30, y: -30, hp: kind % 2 ? 2 : 1, big: 1, hurt: 0 }); if (Math.random() < 0.45) S.foe.push({ kind: Math.random() * 5 | 0, tone: (tone + 2) % 5, mode: 4, i: 0, t: -1, side: side, x: -60, y: -60, hp: 16, big: 3, hurt: 0 }); },
  tap: function (S, x, y) { S.bomb.push({ x: x / S.k, y: y / S.k, age: 0 }); if (S.bomb.length > 3) S.bomb.shift(); },
  beat: function (S, n) { if (n % 2 === 0) S.fire = true; if (n % 32 === 0 && S.foe.length < (S.preview ? 26 : 62)) VIZ.army(S); },
  boom: function (S, f, x) {
    var a = VIZ.art[f.kind], b = f.big; for (var j = 0; j < a.length; j++) for (var i = 0; i < a[j].length; i++) if (a[j][i] === '#' && (b === 1 || Math.random() < 0.8)) { var dx = (i - a[j].length / 2) * b, dy = (j - 4) * b; S.bit.push({ x: f.x + dx, y: f.y + dy, vx: dx * rand(3, 11) + rand(-12, 12), vy: dy * rand(3, 11) + rand(-12, 12), tone: Math.random() < 0.25 ? -1 : f.tone, life: rand(0.25, 0.9), s: b }); }
    if (S.bit.length > 1300) S.bit.splice(0, S.bit.length - 1300); S.combo++; S.last = 0; S.score += 10 * b * S.combo; S.pop.push({ x: f.x, y: f.y, n: 10 * b * S.combo, life: 0.7, tone: f.tone }); if (S.pop.length > 14) S.pop.shift();
  },
  stamp: function (x, art, cx, cy, b, flip) { var w = art[0].length, X = Math.round(cx - w * b / 2), Y = Math.round(cy - art.length * b / 2); for (var j = 0; j < art.length; j++) for (var i = 0, run; i < w; i++) { if (art[j][i] !== '#') continue; run = i; while (art[j][i + 1] === '#') i++; x.fillRect(X + run * b, Y + (flip && j === art.length - 1 ? j - 0.5 : j) * b | 0, (i - run + 1) * b, b); } },
  text: function (x, s, X, Y, b) { s = String(s); for (var n = 0; n < s.length; n++) { var m = VIZ.font[s[n]]; for (var i = 0; i < 15; i++) if (m >> (14 - i) & 1) x.fillRect((X | 0) + n * 4 * b + i % 3 * b, (Y | 0) + (i / 3 | 0) * b, b, b); } },

  frame: function (S, dt) {
    var g = S.g, x = S.x, w = S.w, h = S.h, p = S.p, t = S.t, sx = p.x / S.k, sy = p.y / S.k, calm = S.calm ? 0.4 : 1, i; dt *= calm; x.fillStyle = '#05030f'; x.fillRect(0, 0, w, h);
    // A floor of light, a city block of nothing: just enough place to fight over.
    S.star.forEach(function (s) { s.y += s.v * dt * (1 + S.energy); if (s.y > h) { s.y = 0; s.x = rand(0, w); } x.fillStyle = S.col(s.v / 40, 0.25 + s.v / 60, 0.4); x.fillRect(s.x | 0, s.y | 0, 1, s.v > 26 ? 3 : 1); });
    var hor = h * 0.7 | 0; for (i = 0; i < 9; i++) { var q = Math.pow((i + (t * 1.4) % 1) / 9, 2.4); x.fillStyle = S.col(0.95, 0.12 + q * 0.5); x.fillRect(0, hor + q * (h - hor) | 0, w, 1); } x.fillStyle = S.col(0.95, 0.35); for (i = -14; i < 15; i++) { var bx = w / 2 + (w / 2 - sx) * 0.12; for (var yy = hor; yy < h; yy++) { var X = bx + i * (3 + (yy - hor) * 0.55); if (X > 0 && X < w) x.fillRect(X | 0, yy, 1, 1); } }

    S.foe = S.foe.filter(function (f) {
      f.t += dt * (0.55 + S.wave * 0.02); if (f.t < 0) return true; var u = f.t, R = Math.min(w, h); f.hurt -= dt;
      if (f.mode === 0) { f.x = w / 2 + f.side * Math.sin(u * 1.3) * w * 0.44; f.y = h * (0.1 + u * 0.09) + Math.sin(u * 5) * 5; } if (f.mode === 1) { var rr = R * (0.16 + 0.2 * Math.abs(Math.sin(u * 0.6))), a = u * 1.7 * f.side + f.i * 0.1; f.x = w * (0.5 + 0.25 * Math.sin(u * 0.4)) + Math.cos(a) * rr * 1.5; f.y = h * 0.4 + Math.sin(a) * rr; } if (f.mode === 2) { f.x = f.side > 0 ? -12 + u * w * 0.21 : w + 12 - u * w * 0.21; f.y = h * (0.3 + 0.22 * Math.sin(u * 3.1)); } if (f.mode === 3) { f.x = w * ((f.i % 8 + 1) / 9) + Math.sin(u * 2) * 9; f.y = h * (0.1 + (f.i / 8 | 0) * 0.1) + Math.max(0, u - 3 - (f.i * 37 % 16) * 0.2) * h * 0.4; } if (f.mode === 4) { f.x = w / 2 + Math.sin(u * 0.7) * w * 0.33; f.y = h * 0.2 + Math.sin(u * 1.3) * h * 0.09; }
      x.fillStyle = f.hurt > 0 ? '#fff' : S.col(f.tone / 4, 1); VIZ.stamp(x, VIZ.art[f.kind], f.x, f.y - S.pulse * 1.5, f.big, S.step & 4); return f.t < 13 && f.y < h + 20 && f.x > -40 && f.x < w + 40;
    });

    S.cool -= dt; if ((S.fire || (Math.hypot(p.vx, p.vy) > 1100 && S.cool < 0))) { S.fire = false; S.cool = 0.07; [-1, 1].forEach(function (k) { S.shot.push({ x: sx + k * 4, y: sy - 5, vx: k * 9 + p.vx * 0.02, vy: -210, tone: (S.step >> 2) % 5 }); }); }
    S.shot = S.shot.filter(function (o) {
      o.x += o.vx * dt; o.y += o.vy * dt; x.fillStyle = S.col(o.tone / 4, 1, 0.55); x.fillRect(o.x | 0, o.y | 0, 1, 5);
      for (i = 0; i < S.foe.length; i++) { var f = S.foe[i]; if (f.t > 0 && Math.abs(f.x - o.x) < 6 * f.big && Math.abs(f.y - o.y) < 6 * f.big) { if (--f.hp <= 0) { VIZ.boom(S, f); S.foe.splice(i, 1); } else f.hurt = 0.06; return false; } } return o.y > -6;
    });
    S.bomb = S.bomb.filter(function (b) {
      b.age += dt; var r = b.age * Math.max(w, h) * 1.1; if (b.age > 1) return false; for (i = S.foe.length - 1; i >= 0; i--) { var f = S.foe[i]; if (f.t > 0 && Math.hypot(f.x - b.x, f.y - b.y) < r) { VIZ.boom(S, f); S.foe.splice(i, 1); } }
      for (var k = 0; k < 3; k++) { var q = Math.max(0, r - k * 6), n = Math.max(12, q * 1.6 | 0); x.fillStyle = S.col(((k + (b.age * 12 | 0)) % 5) / 4, 1 - b.age, 0.2); for (i = 0; i < n; i++) x.fillRect(b.x + Math.cos(i / n * TAU) * q | 0, b.y + Math.sin(i / n * TAU) * q | 0, 2, 2); } return true;
    });
    if (S.foe.length < (S.preview ? 12 : 44)) { VIZ.army(S); S.wave++; }
    S.bit = S.bit.filter(function (b) { b.life -= dt; if (b.life < 0) return false; b.vx *= 1 - dt; b.vy += 40 * dt; b.x += b.vx * dt; b.y += b.vy * dt; x.fillStyle = b.tone < 0 ? '#fff' : S.col(b.tone / 4, b.life < 0.2 ? 0.5 : 1); x.fillRect(b.x | 0, b.y | 0, b.s, b.s); return true; });
    S.pop.forEach(function (o) { o.life -= dt; if (o.life > 0) { x.fillStyle = S.col(o.tone / 4, 1, 0.5); VIZ.text(x, o.n, o.x - 5, o.y - (0.7 - o.life) * 20, 1); } }); S.last = (S.last || 0) + dt; if (S.last > 1.3) S.combo = 0;
    x.fillStyle = '#fff'; VIZ.stamp(x, VIZ.ship, sx, sy, 1); x.fillStyle = S.col(0, 1); x.fillRect(sx - 1 | 0, sy | 0, 2, 2); x.fillStyle = S.col(0.25 * (S.step & 1), 1); x.fillRect(sx - 3 | 0, sy + 5 | 0, 2, 2 + (S.step & 3)); x.fillRect(sx + 2 | 0, sy + 5 | 0, 2, 2 + (S.step & 3));
    if (!S.preview) { x.fillStyle = '#fff'; var sc = String(S.score); VIZ.text(x, sc, w / 2 - sc.length * 4, 70 / S.k, 2); if (S.combo > 2) { x.fillStyle = S.col(((S.step >> 1) % 5) / 4, 1); VIZ.text(x, S.combo + 'x', w - 24 - String(S.combo).length * 8, 70 / S.k, 2); } }

    g.imageSmoothingEnabled = false; g.drawImage(S.low, 0, 0, w * S.k, h * S.k); g.imageSmoothingEnabled = true; g.fillStyle = 'rgba(0,0,0,.24)'; for (i = 0; i < h; i++) g.fillRect(0, i * S.k + S.k * 0.66, S.W, S.k * 0.34);
  }
};
