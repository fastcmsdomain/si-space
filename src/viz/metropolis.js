/* Metropolis: an endless isometric city at night. Towers grow under the pointer; a tap blacks the city out and brings it back. */
var VIZ = {
  colors: ['#00E5FF', '#FF2FA0', '#FFC24B'],
  bg: '#05030f',
  flat: true,
  glow: 0.6,

  // The city is a sequencer: moving steps through a bass line. A tap is a power cut, then the grid coming back up.
  riff: [87.3, 174.6, 130.8, 207.7, 87.3, 261.6, 155.6, 207.7, 77.8, 155.6, 116.5, 196, 77.8, 233.1, 155.6, 311.1],
  sound: {
    drone: { notes: [43.7, 87.3, 130.8], cut: 110, open: 9, gain: 0.26, q: 4 },
    tap: function (A, S, pan) {
      A.tone(420, { to: 24, type: 'sawtooth', cut: 2400, cutTo: 60, attack: 0.004, decay: 0.8, gain: 0.34, pan: pan, hall: 0.4 });
      A.noise({ filter: 'bandpass', cut: 3800, q: 3, attack: 0.002, decay: 0.12, gain: 0.4, pan: pan, hall: 0.5 });
      A.tone(43.7, { to: 174.6, type: 'sawtooth', cut: 120, cutTo: 3000, attack: 0.7, decay: 0.6, gain: 0.2, wait: 0.55, q: 4, hall: 0.6 });
      [174.6, 207.7, 261.6, 311.1, 392].forEach(function (hz, i) { A.tone(hz, { type: 'sawtooth', cut: 500, cutTo: 2600, attack: 0.05, decay: 2.2, gain: 0.07, wait: 1.15 + i * 0.03, pan: (i - 2) * 0.35, hall: 1, echo: 0.3 }); });
    },
    live: function (A, S) {
      A.shape(0.12 + S.energy * 0.7);
      if (!S.every(72)) return;
      S.note = ((S.note || 0) + 1) % 16;
      var hz = VIZ.riff[S.note] * (S.p.y < S.H * 0.4 ? 2 : 1);
      A.tone(hz, { type: 'sawtooth', cut: 700 + S.energy * 3800, cutTo: 160, q: 7, attack: 0.003, decay: 0.24, gain: 0.17, pan: S.pan(S.p.x) * 0.6, hall: 0.35, echo: 0.4 });
    }
  },

  hash: function (i, j, k) { var h = Math.imul(i * 374761393 + j * 668265263 + k * 982451653, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; },

  // Lit windows, drawn once per facade and colour, then stretched over the walls.
  paint: function (S) {
    S.walls = [];
    for (var n = 0; n < 9; n++) {
      var c = document.createElement('canvas'), x = c.getContext('2d'), kind = n % 3, tone = (n / 3 | 0) / 2; c.width = 48; c.height = 420;
      for (var r = 0; r < 60; r++) for (var q = 0; q < 6; q++) {
        if (kind === 0 && Math.random() < 0.5) { x.fillStyle = S.col(tone, rand(0.35, 1), rand(0, 0.6)); x.fillRect(q * 8 + 2, r * 7 + 2, 4, 3); }
        if (kind === 1 && r % 2 === 0 && Math.random() < 0.72) { x.fillStyle = S.col(tone, rand(0.3, 0.9), 0.3); x.fillRect(q * 8, r * 7 + 2, 8, 2.4); }
        if (kind === 2 && q % 2 === 0 && Math.random() < 0.85) { x.fillStyle = S.col(tone, rand(0.3, 0.8), 0.15); x.fillRect(q * 8 + 3, r * 7, 2.4, 7); }
      }
      S.walls.push(c);
    }
  },

  init: function (S) {
    S.tw = S.preview ? 50 : clamp(S.W / 13, 62, 116); S.th = S.tw / 2;
    S.cam = S.cam || 0; S.waves = []; S.bolts = []; S.rise = {};
    VIZ.paint(S);
  },

  tap: function (S, x, y) {
    S.waves.push({ x: x, y: y, age: 0 });
    if (S.waves.length > 3) S.waves.shift();
    S.bolts.push({ x: x, y: y, age: 0 });
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, tw = S.tw, th = S.th, W = S.W, H = S.H, t = S.t;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    S.cam += dt * (S.calm ? 0.1 : 0.42);
    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 3.2; });
    var ink = function (tone, k) { var c = S.rgb(tone); return 'rgb(' + (c[0] * k | 0) + ',' + (c[1] * k | 0) + ',' + (c[2] * k | 0) + ')'; };
    var baseX = W / 2 - (p.x / W - 0.5) * 50, baseY = -th * 2 - (p.y / H - 0.5) * 30, reach = Math.min(W, H) * 0.36, next = {}, ease = 1 - Math.exp(-dt * 6);
    var rows = Math.ceil((H + 330) / (th / 2)) + 4, span = Math.ceil(W / tw) + 2, whole = Math.floor(S.cam), part = S.cam - whole;

    for (var d = 0; d < rows; d++) for (var e = -span; e <= span; e++) {
      if ((d + e) & 1) continue;
      var a = (d + e) / 2, b = (d - e) / 2, sx = baseX + (a - b) * tw / 2, sy = baseY + (a + b + part * 2 - 2) * th / 2;
      if (sx < -tw || sx > W + tw) continue;
      // World coordinates: the camera glides along the diagonal, so streets keep arriving at the top.
      var i = a - whole, j = b - whole, mi = ((i % 4) + 4) % 4, mj = ((j % 4) + 4) % 4, fog = smooth((sy + 60) / (H * 0.42)), power = 1, boost = 0;
      for (var w = 0; w < S.waves.length; w++) {
        var v = S.waves[w], dist = Math.hypot(sx - v.x, (sy - v.y) * 1.6), since = v.age - dist / 1500;
        if (since > 0) { power = Math.min(power, since < 0.55 ? 0.03 : smooth((since - 0.55 - (i * 7 + j * 3 & 3) * 0.12) * 5)); boost = Math.max(boost, smooth((since - 0.7) * 3) * smooth((2.2 - since) * 1.2)); }
      }

      if (mi === 0 || mj === 0) {
        g.fillStyle = ink(0.5, 0.045); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + tw / 2, sy + th / 2); g.lineTo(sx, sy + th); g.lineTo(sx - tw / 2, sy + th / 2); g.fill();
        if (mi === 0 && mj === 0) continue;
        // Traffic: one light every few blocks, white one way, coloured the other.
        for (var lane = 0; lane < 2; lane++) {
          var along = mi === 0 ? j : i, across = mi === 0 ? i : j, dir = lane ? 1 : -1, speed = (1.1 + VIZ.hash(across, lane, 5) * 1.3) * dir;
          var f = (((along - t * speed + VIZ.hash(across, lane, 9) * 5) % 5) + 5) % 5; f = 5 - f; if (f > 1.0001) continue;
          var off = lane ? 0.3 : 0.7, u = mi === 0 ? off : f, q = mi === 0 ? f : off, lx = sx + (u - q) * tw / 2, ly = sy + (u + q) * th / 2, ax = mi === 0 ? -1 : 1;
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = S.col(lane ? 1 : 0.5, fog, lane ? 0.5 : 0); g.lineWidth = 2; g.lineCap = 'round';
          g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx - ax * tw * 0.16 * dir, ly - th * 0.16 * dir); g.stroke();
          g.globalCompositeOperation = 'source-over';
        }
        continue;
      }

      var h0 = VIZ.hash(i, j, 1), tall = 14 + Math.pow(h0, 2.6) * tw * 2.9 + (mi === 2 && mj === 2 ? tw * 0.7 : 0), key = i + ',' + j;
      var near = smooth(1 - Math.hypot(sx - p.x, (sy - tall * 0.5 - p.y) * 1.25) / reach) * p.power, goal = near * tw * (0.6 + h0 * 1.1) + boost * tw * 0.4;
      var lift = S.rise[key] || 0; lift += (goal - lift) * ease; if (lift > 0.3) next[key] = lift;
      var h = tall + lift, tone = VIZ.hash(i, j, 2), m = 0.09, l = sx - tw / 2 * (1 - m * 2), r = sx + tw / 2 * (1 - m * 2), top = sy + th * m * 2 - h, mid = sy + th / 2 - h, low = sy + th * (1 - m * 2) - h;
      if (low > H + 10 && top > H) continue;
      var hot = clamp(near + boost * 0.7, 0, 1);

      // Three solid faces, so towers truly stand in front of one another.
      g.fillStyle = ink(tone, 0.07 + hot * 0.1); g.beginPath(); g.moveTo(l, mid); g.lineTo(sx, low); g.lineTo(sx, low + h); g.lineTo(l, mid + h); g.fill();
      g.fillStyle = ink(tone, 0.12 + hot * 0.16); g.beginPath(); g.moveTo(r, mid); g.lineTo(sx, low); g.lineTo(sx, low + h); g.lineTo(r, mid + h); g.fill();
      g.fillStyle = ink(tone, 0.16 + hot * 0.4); g.beginPath(); g.moveTo(sx, top); g.lineTo(r, mid); g.lineTo(sx, low); g.lineTo(l, mid); g.fill();
      if (h > 20) {
        var img = S.walls[(VIZ.hash(i, j, 3) * 3 | 0) + (tone < 0.4 ? 0 : tone < 0.75 ? 3 : 6)], half = sx - l, slope = (low - mid) / half, cut = Math.min(420, h * 1.45);
        g.globalAlpha = power * fog * (0.5 + hot * 0.5);
        g.save(); g.transform(1, slope, 0, 1, l, mid); g.drawImage(img, 0, 0, 48, cut, 0, 0, half, h); g.restore();
        g.globalAlpha = power * fog * (0.75 + hot * 0.25);
        g.save(); g.transform(1, -slope, 0, 1, sx, low); g.drawImage(img, 0, 0, 48, cut, 0, 0, half, h); g.restore();
        g.globalAlpha = 1;
      }
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = S.col(tone, power * fog * (0.3 + hot * 0.7), hot * 0.3); g.lineWidth = 1 + hot * 1.2;
      g.beginPath(); g.moveTo(sx, top); g.lineTo(r, mid); g.lineTo(sx, low); g.lineTo(l, mid); g.closePath(); g.moveTo(sx, low); g.lineTo(sx, low + h * 0.98); g.stroke();
      if (h0 > 0.84) {
        // The tallest carry a mast with a slow beacon.
        g.beginPath(); g.moveTo(sx, mid); g.lineTo(sx, mid - tw * 0.4); g.stroke();
        g.fillStyle = S.col(0.5, power * fog * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + i + j), 4)), 0.3); g.beginPath(); g.arc(sx, mid - tw * 0.4, 2.8, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    S.rise = next;

    g.globalCompositeOperation = 'lighter';
    // A searchlight from above follows the hand.
    var beam = g.createLinearGradient(0, 0, 0, p.y); beam.addColorStop(0, S.col(0, 0)); beam.addColorStop(1, S.col(0, 0.16 * p.power));
    g.fillStyle = beam; g.beginPath(); g.moveTo(p.x - 6, 0); g.lineTo(p.x + 6, 0); g.ellipse(p.x, p.y, reach * 0.42, reach * 0.21, 0, 0, Math.PI); g.fill();
    g.strokeStyle = S.col(0, 0.5 * p.power); g.lineWidth = 1.4; g.beginPath(); g.ellipse(p.x, p.y, reach * 0.42, reach * 0.21, 0, 0, TAU); g.stroke();
    S.bolts = S.bolts.filter(function (o) {
      o.age += dt; var f = 1 - o.age / 0.5; if (f <= 0) return false;
      S.bolt(boltPath(o.x + 40, -20, o.x, o.y, 0.14), 0, f, 3);
      return true;
    });
    S.waves.forEach(function (o) {
      var f = 1 - o.age / 0.9; if (f <= 0) return;
      g.strokeStyle = S.col(0.5, f, 0.3); g.lineWidth = 3 * f + 0.5; g.beginPath(); g.ellipse(o.x, o.y, o.age * 1500, o.age * 1500 / 1.6, 0, 0, TAU); g.stroke();
    });
  }
};
