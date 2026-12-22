/* Tide: an opal ocean under an eclipse. The water rises to the hand; a tap calls down a meteor. */
var VIZ = {
  colors: ['#7C5CFF', '#FF9BF5', '#FFE9A8', '#9BFFD6', '#7FE3FF'],
  bg: '#05060f',
  haze: 0.9,
  galaxy: function (S) { return [S.W * 0.24, S.H * 0.17, Math.max(S.W, S.H) * 0.42, 0.7]; },

  // Slow surf that swells with the hand and drops of glass; a tap is a falling whistle, a splash and a bell from the deep.
  sound: {
    drone: { notes: [73.4, 110, 146.8, 185], type: 'triangle', cut: 330, open: 8, gain: 0.26, wind: 0.42, q: 0.8 },
    tap: function (A, S, pan) {
      A.tone(2600, { to: 180, attack: 0.02, decay: 0.24, gain: 0.12, pan: pan, hall: 0.7, echo: 0.3 });
      A.noise({ cut: 6500, cutTo: 260, attack: 0.02, decay: 1.7, gain: 0.55, wait: 0.2, pan: pan, hall: 0.9 });
      A.tone(110, { to: 40, decay: 1.5, gain: 0.7, wait: 0.2, hall: 0.4 });
      [293.7, 440, 587.3, 740].forEach(function (hz, i) { A.tone(hz, { fm: 0.5, ratio: 2, attack: 0.01, decay: 2.6, gain: 0.1, wait: 0.24 + i * 0.11, pan: (i - 1.5) * 0.4, hall: 1, echo: 0.4 }); });
    },
    live: function (A, S) {
      A.shape(0.12 + S.energy * 0.6 + 0.08 * Math.sin(S.t * 0.8));
      if (!S.every(80)) return;
      var hz = [587.3, 659.3, 740, 880, 1108.7, 1174.7, 1480, 1760][clamp(Math.round(S.p.x / S.W * 7 + rand(-0.6, 0.6)), 0, 7)];
      A.tone(hz * 0.72, { to: hz, glide: 0.12, attack: 0.004, decay: rand(0.3, 0.7), gain: 0.12, pan: S.pan(S.p.x), hall: 0.9, echo: 0.4 });
    }
  },

  init: function (S) {
    S.sky = S.H * 0.4; S.rows = S.preview ? 28 : 38; S.waves = []; S.drops = []; S.meteors = []; S.lift = 0;
    S.R = Math.min(S.W, S.H) * 0.12;
  },
  // d runs from 0 at the viewer's feet to 1 at the horizon.
  scale: function (d) { return 0.13 / (0.13 + d); },
  yAt: function (S, d) { var far = 0.13 / 1.13; return S.sky + (S.H * 1.08 - S.sky) * (VIZ.scale(d) - far) / (1 - far); },
  depthAt: function (S, y) { var far = 0.13 / 1.13, s = clamp((y - S.sky) / (S.H * 1.08 - S.sky), 0.004, 1) * (1 - far) + far; return 0.13 / s - 0.13; },

  height: function (S, x, z, hx, hz) {
    var t = S.t * (S.calm ? 0.4 : 1), h = Math.sin(x * 0.006 + t * 0.9) * 20 + Math.sin(z * 0.011 - t * 1.25 + x * 0.002) * 26 + Math.sin(x * 0.013 - z * 0.017 + t * 1.7) * 13;
    var d = (x - hx) * (x - hx) + (z - hz) * (z - hz), r = S.reach;
    if (d < r * r * 6) h += Math.exp(-d / (r * r)) * (120 + S.push * 60) * S.p.power;
    for (var i = 0; i < S.waves.length; i++) {
      var w = S.waves[i], q = Math.hypot(x - w.x, z - w.z), k = q - w.age * 620;
      if (w.age > 0 && k > -420 && k < 60) h += Math.sin(k * 0.03) * 95 * Math.exp(-w.age * 1.1) * smooth(1 - Math.abs(k + 180) / 240);
    }
    return h;
  },

  tap: function (S, x, y) {
    var d = VIZ.depthAt(S, Math.max(y, S.sky + (S.H - S.sky) * 0.12)), s = VIZ.scale(d), gy = VIZ.yAt(S, d);
    S.meteors.push({ x: x, y: gy, age: 0, from: x + rand(0.25, 0.5) * S.W * (Math.random() < 0.5 ? -1 : 1), s: s, hit: false });
    S.waves.push({ x: (x - S.W / 2) / s, z: d * 1500, age: -0.2 });
    if (S.waves.length > 5) S.waves.shift();
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, W = S.W, H = S.H, i, j;
    g.clearRect(0, 0, W, H);
    S.push = (S.push || 0) + (Math.min(1, Math.hypot(p.vx, p.vy) / 900) - (S.push || 0)) * (1 - Math.exp(-dt * 4));
    S.reach = 150;
    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 3; });
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = g.lineCap = 'round';

    // The eclipse, with a crown of light that stirs.
    var mx = W * 0.68 - (p.x / W - 0.5) * 24, my = S.sky * 0.56, R = S.R, crown = g.createRadialGradient(mx, my, R * 0.9, mx, my, R * 2.6);
    crown.addColorStop(0, S.col(0.45, 0.5)); crown.addColorStop(0.2, S.col(0.25, 0.2)); crown.addColorStop(1, S.col(0, 0));
    g.fillStyle = crown; g.beginPath(); g.arc(mx, my, R * 2.6, 0, TAU); g.fill();
    for (i = 0; i < 72; i++) {
      var a = i / 72 * TAU, l = R * (0.12 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(i * 2.7 + S.t * 0.8) * Math.sin(i * 0.9 - S.t * 0.5), 2));
      g.strokeStyle = S.col(i / 72, 0.5); g.lineWidth = 1.2; g.beginPath(); g.moveTo(mx + Math.cos(a) * R * 1.03, my + Math.sin(a) * R * 1.03); g.lineTo(mx + Math.cos(a + 0.05) * (R * 1.03 + l), my + Math.sin(a + 0.05) * (R * 1.03 + l)); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#020208'; g.beginPath(); g.arc(mx, my, R, 0, TAU); g.fill();
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = S.col(0.5, 1, 0.6); g.lineWidth = 2.2; g.beginPath(); g.arc(mx, my, R, 0, TAU); g.stroke();
    g.fillStyle = S.col(0.5, 1, 0.8); g.beginPath(); g.arc(mx + R * 0.72, my - R * 0.7, 4.5, 0, TAU); g.fill();

    var hd = VIZ.depthAt(S, Math.max(p.y, S.sky + 6)), hs = VIZ.scale(hd), hx = (p.x - W / 2) / hs, hz = hd * 1500;
    var shade = g.createLinearGradient(0, 0, W, 0), slide = S.t * 0.04;
    for (i = 0; i <= 8; i++) { var tone = Math.abs(((i / 8 + slide) % 2) - 1); shade.addColorStop(i / 8, S.col(tone, 1)); }

    // Far to near. Each ridge first erases what lies behind it, so waves really hide one another.
    var cols = Math.round(clamp(W / (S.preview ? 9 : 13), 34, 120)), crest = [];
    for (j = S.rows; j >= 0; j--) {
      var u = j / S.rows, d = Math.pow(u, 1.9), s = VIZ.scale(d), y = VIZ.yAt(S, d), z = d * 1500, line = [], amp = Math.min(1, s * 1.5) * clamp(H / 760, 0.55, 1.1);
      for (i = 0; i <= cols; i++) {
        var x = i / cols * W, h = VIZ.height(S, (x - W / 2) / s, z, hx, hz);
        line.push(x, y - h * amp);
        if (h > 52 && (i + j) % 2 === 0) crest.push(x, y - h * amp, Math.min(1, (h - 52) / 80), s);
      }
      tracePath(g, line); g.lineTo(W, y + 30 + 210 * amp); g.lineTo(0, y + 30 + 210 * amp);
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill();
      g.globalCompositeOperation = 'lighter';
      tracePath(g, line);
      var fade = smooth((1 - u) * 6 + 0.12) * mix(0.95, 0.5, u);
      g.strokeStyle = shade; g.globalAlpha = fade; g.lineWidth = 1 + s * 1.8; g.stroke();
      g.globalAlpha = 1;
    }
    for (i = 0; i < crest.length; i += 4) {
      g.fillStyle = S.col(Math.abs(((crest[i] / W + slide) % 2) - 1), crest[i + 2], 0.55); g.beginPath(); g.arc(crest[i], crest[i + 1], (0.8 + crest[i + 3] * 2.2) * (0.6 + crest[i + 2]), 0, TAU); g.fill();
    }
    // The path of light on the water below the eclipse.
    for (i = 0; i < 26; i++) {
      var v = Math.pow(i / 26, 1.6), yy = VIZ.yAt(S, 1 - Math.pow(v, 0.35)), wide = R * (0.5 + v * 1.6) * (0.55 + 0.45 * Math.sin(S.t * 2.2 + i * 1.9));
      g.strokeStyle = S.col(0.45, 0.34 * (1 - v)); g.lineWidth = 1.4 + v * 2; g.beginPath(); g.moveTo(mx - wide, yy); g.lineTo(mx + wide, yy); g.stroke();
    }

    S.meteors = S.meteors.filter(function (m) {
      m.age += dt;
      var k = Math.min(1, m.age / 0.2);
      if (k < 1) S.bolt([mix(m.from, m.x, Math.max(0, k - 0.45)), mix(-60, m.y, Math.max(0, k - 0.45)), mix(m.from, m.x, k), mix(-60, m.y, k)], 0.5, 1, 3.2);
      else {
        if (!m.hit) { m.hit = true; for (var q = 0; q < 34; q++) S.drops.push({ x: m.x, y: m.y, vx: rand(-210, 210), vy: rand(-620, -110), floor: m.y + rand(0, 24), tone: Math.random() }); }
        var f = 1 - (m.age - 0.2) / 0.9; if (f <= 0) return false;
        // A column of light where it went in, and lightning climbing back out.
        var beam = g.createLinearGradient(0, m.y, 0, 0); beam.addColorStop(0, S.col(0.4, 0.2 * f)); beam.addColorStop(1, S.col(0, 0));
        g.fillStyle = beam;
        for (var b = 1; b <= 7; b++) { var bw = b * b * 0.32 * f + 0.6; g.fillRect(m.x - bw, 0, bw * 2, m.y); }
        if (f > 0.35) S.bolt(boltPath(m.x, m.y, m.x + rand(-50, 50), m.y * 0.25, 0.09), 0.7, f, 1.6);
      }
      return true;
    });
    S.drops = S.drops.filter(function (q) {
      q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.y > q.floor && q.vy > 0) return false;
      g.strokeStyle = S.col(q.tone, 0.95, 0.4); g.lineWidth = 2; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.025, q.y - q.vy * 0.025); g.stroke();
      return true;
    });
  }
};
