/* Marbles: polished planets with real weight. They gather round the pointer and knock together; a tap blows the cluster apart. */
var VIZ = {
  colors: ['#FF3D71', '#FFB800', '#00E0C6', '#3D6BFF', '#C34DFF'],
  bg: '#0f0b2b',
  flat: true,
  glow: 0.3,

  // The collisions are the music: every knock is a wooden bar, small marbles high, large ones low.
  scale: [130.8, 146.8, 174.6, 196, 220, 261.6, 293.7, 349.2, 392, 440, 523.3, 587.3, 698.5, 784],
  sound: {
    drone: { notes: [65.4, 98, 130.8, 174.6], type: 'triangle', cut: 240, open: 4, gain: 0.26 },
    tap: function (A, S, pan) {
      A.tone(300, { to: 45, attack: 0.002, decay: 0.5, gain: 0.8, pan: pan * 0.5, hall: 0.35 });
      A.noise({ cut: 3000, cutTo: 200, attack: 0.002, decay: 0.3, gain: 0.4, pan: pan, hall: 0.4 });
      A.tone(65.4, { to: 523.3, attack: 0.05, decay: 0.5, gain: 0.12, wait: 0.05, pan: -pan, hall: 0.8, echo: 0.5 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.7); },
    knock: function (A, S, a, b, force) {
      var r = Math.min(a.r, b.r) / S.unit, hz = VIZ.scale[clamp(Math.round((0.105 - r) / 0.085 * 13), 0, 13)], v = clamp(force / 420, 0.08, 1), pan = S.pan((a.x + b.x) / 2);
      A.tone(hz, { attack: 0.001, decay: 0.42, gain: 0.3 * v, pan: pan, hall: 0.4, echo: 0.12 });
      A.tone(hz * 3.93, { attack: 0.001, decay: 0.09, gain: 0.13 * v, pan: pan, hall: 0.3 });
    }
  },

  // Three finishes per colour: lacquer, glass and a banded planet. Lit from the right; each is turned to face the light.
  paint: function (S) {
    S.skins = [];
    for (var n = 0; n < 15; n++) {
      var c = document.createElement('canvas'), x = c.getContext('2d'), tone = (n % 5) / 4, kind = n / 5 | 0, R = 127, i; c.width = c.height = 256; x.translate(128, 128);
      var K = function (k, w) { var q = S.rgb(tone); return 'rgb(' + (mix(q[0] * k, 255, w || 0) | 0) + ',' + (mix(q[1] * k, 255, w || 0) | 0) + ',' + (mix(q[2] * k, 255, w || 0) | 0) + ')'; };
      x.beginPath(); x.arc(0, 0, R, 0, TAU); x.clip();
      var f = x.createRadialGradient(55, 0, 6, 10, 0, 142);
      if (kind === 1) {
        f.addColorStop(0, S.col(tone, 0.1)); f.addColorStop(0.62, S.col(tone, 0.2)); f.addColorStop(0.86, S.col(tone, 0.65)); f.addColorStop(1, S.col(tone, 1, 0.5)); x.fillStyle = f; x.fillRect(-128, -128, 256, 256);
        var h = x.createRadialGradient(-62, 0, 4, -40, 0, 84); h.addColorStop(0, S.col(tone, 0.85, 0.5)); h.addColorStop(1, S.col(tone, 0)); x.fillStyle = h; x.fillRect(-128, -128, 256, 256);
      } else {
        f.addColorStop(0, K(1, 0.45)); f.addColorStop(0.28, K(1)); f.addColorStop(0.68, K(0.5)); f.addColorStop(0.92, K(0.16)); f.addColorStop(1, K(0.32)); x.fillStyle = f; x.fillRect(-128, -128, 256, 256);
        if (kind === 2) { x.globalCompositeOperation = 'overlay'; for (i = -6; i < 7; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.45)'; x.beginPath(); x.ellipse(0, i * 21, 150, 9 + (i * i % 5) * 2, 0.12, 0, TAU); x.fill(); } x.globalCompositeOperation = 'source-over'; }
        // Bounce light on the shaded rim.
        var b = x.createRadialGradient(24, 0, 114, 24, 0, 152); b.addColorStop(0, S.col((tone + 0.5) % 1, 0)); b.addColorStop(1, S.col((tone + 0.5) % 1, 0.7)); x.fillStyle = b; x.fillRect(-128, -128, 256, 256);
      }
      x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.ellipse(82, 0, 10, 26, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(64, 38, 5, 10, 0.7, 0, TAU); x.fill();
      S.skins.push(c);
    }
    // One soft disc per colour for the blurred giants in the background.
    S.soft = [0, 1, 2, 3, 4].map(function (k) { var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128; var f = x.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, S.col(k / 4, 0.55)); f.addColorStop(0.72, S.col(k / 4, 0.4)); f.addColorStop(1, S.col(k / 4, 0)); x.fillStyle = f; x.fillRect(0, 0, 128, 128); return c; });
  },

  init: function (S) {
    S.unit = clamp(Math.min(S.W, S.H * 0.95), 200, 820); S.balls = []; S.hits = []; S.waves = []; S.far = [];
    for (var i = 0; i < (S.preview ? 30 : 54); i++) VIZ.add(S, rand(0, S.W), rand(0, S.H * 0.8), i);
    for (i = 0; i < 11; i++) S.far.push({ x: rand(0, 1), y: rand(0, 1), r: rand(0.07, 0.24), z: rand(0.15, 0.7), k: i % 5, s: rand(0, 9) });
    VIZ.paint(S);
  },
  add: function (S, x, y, i) { var r = S.unit * (0.02 + Math.pow(Math.random(), 2.1) * 0.085); S.balls.push({ x: x, y: y, vx: rand(-60, 60), vy: rand(-60, 60), r: r, m: r * r, skin: (i % 5) + (Math.random() < 0.5 ? 0 : Math.random() < 0.55 ? 5 : 10), z: Math.random(), hot: 0, pop: 0 }); },

  tap: function (S, x, y) {
    S.waves.push({ x: x, y: y, age: 0 });
    S.balls.forEach(function (b) { var dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, k = 1750 * Math.exp(-d / (S.unit * 0.42)); b.vx += dx / d * k + rand(-60, 60); b.vy += dy / d * k + rand(-60, 60); });
    for (var i = 0; i < 3; i++) VIZ.add(S, x + rand(-9, 9), y + rand(-9, 9), Math.random() * 5 | 0);
    var max = S.preview ? 38 : 72; if (S.balls.length > max) S.balls.splice(0, S.balls.length - max);
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, B = S.balls, W = S.W, H = S.H, i, j, n, t = S.t, calm = S.calm ? 0.5 : 1, U = S.unit;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    var room = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(W, H) * 0.75); room.addColorStop(0, S.col(0.8, 0.34)); room.addColorStop(0.45, S.col(0.7, 0.12)); room.addColorStop(1, S.col(0.7, 0)); g.fillStyle = room; g.fillRect(0, 0, W, H);
    S.far.forEach(function (f) {
      var r = f.r * U, x = f.x * W + Math.sin(t * 0.13 + f.s) * 60 - (p.x / W - 0.5) * 110 * f.z, y = f.y * H + Math.cos(t * 0.11 + f.s) * 40 - (p.y / H - 0.5) * 80 * f.z; g.globalAlpha = 0.2 + f.z * 0.28; g.drawImage(S.soft[f.k], x - r, y - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;

    B.forEach(function (b) {
      var dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / (U * 0.16)) * 900 * (0.4 + p.power * 0.6) * calm;
      b.vx = (b.vx + (dx / d * k + Math.sin(t + b.z * 9) * 30) * dt) * Math.exp(-dt * 1.15); b.vy = (b.vy + (dy / d * k + Math.cos(t * 1.1 + b.z * 7) * 30) * dt) * Math.exp(-dt * 1.15);
      b.hot *= Math.exp(-dt * 5); b.pop = Math.min(1, b.pop + dt * 4);
    });
    // Two smaller steps per frame keep fast marbles from passing through each other.
    var knocks = 0, hand = U * 0.05;
    for (n = 0; n < 2; n++) {
      B.forEach(function (b) {
        b.x += b.vx * dt / 2; b.y += b.vy * dt / 2;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.7; } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.7; } if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * 0.7; } if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * 0.7; }
        // The pointer itself is a solid ball.
        var dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1, over = b.r + hand - d; if (over > 0) { b.x += dx / d * over; b.y += dy / d * over; var rel = (b.vx - p.vx * 0.5) * dx / d + (b.vy - p.vy * 0.5) * dy / d; if (rel < 0) { b.vx -= dx / d * rel * 1.5; b.vy -= dy / d * rel * 1.5; } }
      });
      for (i = 0; i < B.length; i++) for (j = i + 1; j < B.length; j++) {
        var a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, s = a.r + b.r; if (dx > s || dx < -s || dy > s || dy < -s) continue;
        var d = Math.hypot(dx, dy) || 0.01; if (d >= s) continue;
        dx /= d; dy /= d; var over = (s - d) * 0.8, M = a.m + b.m; a.x -= dx * over * b.m / M; a.y -= dy * over * b.m / M; b.x += dx * over * a.m / M; b.y += dy * over * a.m / M;
        var v = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy; if (v >= 0) continue;
        var J = -(1 + 0.72) * v / M; a.vx -= dx * J * b.m; a.vy -= dy * J * b.m; b.vx += dx * J * a.m; b.vy += dy * J * a.m;
        if (v < -85) {
          var x = a.x + dx * a.r, y = a.y + dy * a.r; a.hot = b.hot = 1;
          if (S.hits.length < 40) S.hits.push({ x: x, y: y, age: 0, f: clamp(-v / 500, 0.15, 1), a: Math.atan2(dy, dx) });
          if (S.snd && !p.auto && knocks < 2 && t - (S.rang || -1) > 0.035) { knocks++; S.rang = t; VIZ.sound.knock(S.snd, S, a, b, -v); }
        }
      }
    }

    // Shadows first, all of them, so they fall on neighbours and never on the marble itself.
    g.fillStyle = 'rgba(4,0,24,.3)';
    B.forEach(function (b) { var dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1, k = b.r * 0.32; g.beginPath(); g.arc(b.x + dx / d * k, b.y + dy / d * k, b.r * 1.03, 0, TAU); g.fill(); });
    B.forEach(function (b) {
      var r = b.r * smooth(b.pop); g.save(); g.translate(b.x, b.y); g.rotate(Math.atan2(p.y - b.y, p.x - b.x)); g.drawImage(S.skins[b.skin], -r, -r, r * 2, r * 2); g.restore();
      if (b.hot > 0.05) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = b.hot * 0.5; g.drawImage(S.soft[b.skin % 5], b.x - r * 1.3, b.y - r * 1.3, r * 2.6, r * 2.6); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    });

    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    // The light itself.
    var l = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, hand * 2.6); l.addColorStop(0, 'rgba(255,255,255,' + (0.8 * p.power).toFixed(2) + ')'); l.addColorStop(0.28, S.col(0.25, 0.7 * p.power, 0.6)); l.addColorStop(1, S.col(0.25, 0)); g.fillStyle = l; g.beginPath(); g.arc(p.x, p.y, hand * 2.6, 0, TAU); g.fill();
    S.hits = S.hits.filter(function (h) {
      h.age += dt; var f = 1 - h.age / 0.28; if (f <= 0) return false; g.strokeStyle = 'rgba(255,255,255,' + (f * h.f).toFixed(3) + ')'; g.lineWidth = 1.8;
      for (var k = 0; k < 6; k++) { var a = h.a + Math.PI / 2 + (k - 2.5) * 0.24 + (k % 2 ? Math.PI : 0), r0 = (1 - f) * 34 * h.f + 3, r1 = r0 + 13 * f * h.f; g.beginPath(); g.moveTo(h.x + Math.cos(a) * r0, h.y + Math.sin(a) * r0); g.lineTo(h.x + Math.cos(a) * r1, h.y + Math.sin(a) * r1); g.stroke(); }
      return true;
    });
    S.waves = S.waves.filter(function (w) { w.age += dt; var f = 1 - w.age / 0.7; if (f <= 0) return false; g.strokeStyle = S.col(0.25, f, 0.6); g.lineWidth = 14 * f * f + 1; g.beginPath(); g.arc(w.x, w.y, (1 - f * f) * U * 0.62, 0, TAU); g.stroke(); return true; });
  }
};
