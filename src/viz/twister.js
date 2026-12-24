/* Twister: every finger is a tornado loose on the prairie, and it takes everything: cows, houses, cars, hay and one garden gnome. */
var VIZ = {
  multi: true,
  colors: ['#14202A', '#33564F', '#93A84F', '#F2CF6B', '#D8432F'],
  bg: '#33564F',
  flat: true,
  glow: 0.1,

  // Storm ambient, 58 beats a minute: low bowed chords, wind that follows the funnels, and a far-off bell. The cows are real enough.
  chords: [[65.4, 98, 155.6, 233.1], [58.3, 87.3, 146.8, 220], [51.9, 103.8, 155.6, 196], [77.8, 116.5, 146.8, 233.1]],
  sound: {
    bpm: 58,
    drone: { notes: [32.7, 49, 65.4], cut: 170, open: 9, gain: 0.24, q: 3, wind: 0.34 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 4) % 4], s = n % 16, L = S.level;
      if (s === 0) A.chord(c, { cut: 340 + S.energy * 900, cutTo: 220, attack: 1.5, decay: 4, gain: 0.06, wait: w, hall: 1, dry: 0.5, fat: 12 });
      if (L > 1.7 && s % 8 === 0) A.tone(c[0], { type: 'triangle', attack: 0.04, decay: 1.6, gain: 0.45, wait: w, hall: 0.2 });
      if (L > 2.5 && (s === 6 || s === 14)) A.tone(c[3] * 2, { to: c[2] * 2, type: 'sine', attack: 0.4, decay: 1.8, gain: 0.07, wait: w, pan: s > 8 ? 0.6 : -0.6, hall: 1, echo: 0.5 });
      if (L > 3.4 && [0, 3, 8, 10, 11].indexOf(s) >= 0) A.tone(95, { to: 48, attack: 0.002, decay: 0.3, gain: s ? 0.28 : 0.5, wait: w, hall: 0.6 });
      if (L > 4.3 && s % 2) A.noise({ filter: 'bandpass', cut: 2600, q: 5, attack: 0.02, decay: 0.05, gain: 0.12, wait: w, pan: Math.sin(n * 2), hall: 0.3 });
    },
    tap: function (A, S, pan) {
      A.noise({ filter: 'highpass', cut: 2400, attack: 0.001, decay: 0.07, gain: 0.6, pan: pan, hall: 0.5 });
      A.noise({ cut: 900, cutTo: 70, attack: 0.02, decay: 2.6, gain: 0.95, wait: 0.05, pan: pan, hall: 0.9 }); A.tone(70, { to: 28, attack: 0.01, decay: 1.4, gain: 0.6, wait: 0.05, hall: 0.4 });
    },
    burst: function (A, S, k) {
      A.noise({ filter: 'bandpass', cut: 200, cutTo: 2600, q: 0.8, attack: 0.25, decay: 1.1, gain: 0.55 * k, hall: 0.6 }); A.tone(60, { to: 26, attack: 0.01, decay: 1.8, gain: 0.8 * k, hall: 0.4 });
      for (var i = 0; i < 7; i++) A.noise({ filter: 'bandpass', cut: rand(500, 3800), q: 4, attack: 0.001, decay: 0.09, gain: 0.35 * k, wait: 0.5 + rand(0, 1), pan: rand(-0.9, 0.9), hall: 0.4 });
      VIZ.moo(S, 0, 0.8);
    },
    live: function (A, S) { A.shape(0.15 + S.energy * 0.45 + S.grip * 0.4, 1 + S.energy * 0.12 + S.grip * 0.25); }
  },
  moo: function (S, pan, v) {
    if (!S.snd || S.p.auto || S.t - (S.mooed || -9) < 1.1) return; S.mooed = S.t;
    var hz = rand(120, 175), len = rand(0.7, 1.1); [[480, 1], [1050, 0.45]].forEach(function (q) { S.snd.tone(hz, { to: hz * 0.72, type: 'sawtooth', filter: 'bandpass', cut: q[0] * 0.6, cutTo: q[0], q: 5, attack: 0.14, decay: len, gain: 0.5 * q[1] * v, pan: pan, hall: 0.5, echo: 0.25 }); });
  },

  /* The things, drawn standing on the point 0,0, about one unit tall. */
  things: {
    cow: function (g, r) { r('#F6F1E7'); g.fillRect(-0.55, -0.72, 0.95, 0.42); g.fillRect(-0.5, -0.35, 0.11, 0.35); g.fillRect(-0.3, -0.35, 0.11, 0.35); g.fillRect(0.12, -0.35, 0.11, 0.35); g.fillRect(0.28, -0.35, 0.11, 0.35); g.fillRect(0.34, -0.92, 0.32, 0.27); r('#2A2320'); g.fillRect(-0.38, -0.72, 0.24, 0.2); g.fillRect(0, -0.58, 0.2, 0.28); g.fillRect(0.3, -0.97, 0.1, 0.09); g.fillRect(0.5, -0.87, 0.05, 0.06); r('#F0A3A0'); g.fillRect(0.54, -0.78, 0.14, 0.13); g.fillRect(-0.12, -0.31, 0.14, 0.08); },
    house: function (g, r) { r('#EFE3C6'); g.fillRect(-0.7, -0.95, 1.4, 0.95); r('#7A2A22'); g.beginPath(); g.moveTo(-0.86, -0.9); g.lineTo(0, -1.6); g.lineTo(0.86, -0.9); g.fill(); g.fillRect(0.32, -1.6, 0.17, 0.42); r('#3B4A55'); g.fillRect(-0.13, -0.5, 0.28, 0.5); r('#FFDF7E'); g.fillRect(-0.54, -0.7, 0.26, 0.26); g.fillRect(0.3, -0.7, 0.26, 0.26); },
    barn: function (g, r) { r('#A8321F'); g.beginPath(); g.moveTo(-0.95, 0); g.lineTo(-0.95, -0.9); g.lineTo(-0.6, -1.4); g.lineTo(0, -1.65); g.lineTo(0.6, -1.4); g.lineTo(0.95, -0.9); g.lineTo(0.95, 0); g.fill(); g.strokeStyle = '#F4EBDD'; g.lineWidth = 0.07; g.strokeRect(-0.35, -0.75, 0.7, 0.75); g.beginPath(); g.moveTo(-0.35, -0.75); g.lineTo(0.35, 0); g.moveTo(0.35, -0.75); g.lineTo(-0.35, 0); g.stroke(); r('#2A1512'); g.fillRect(-0.16, -1.25, 0.32, 0.27); },
    car: function (g, r) { r('#2F7FB8'); g.beginPath(); g.moveTo(-0.8, -0.16); g.lineTo(-0.8, -0.45); g.lineTo(-0.48, -0.5); g.lineTo(-0.28, -0.8); g.lineTo(0.28, -0.8); g.lineTo(0.5, -0.48); g.lineTo(0.8, -0.42); g.lineTo(0.8, -0.16); g.fill(); r('#D9EEF2'); g.fillRect(-0.24, -0.72, 0.22, 0.23); g.fillRect(0.05, -0.72, 0.22, 0.23); r('#1C1B1F'); g.beginPath(); g.arc(-0.45, -0.15, 0.17, 0, TAU); g.arc(0.45, -0.15, 0.17, 0, TAU); g.fill(); },
    tree: function (g, r) { r('#4A3423'); g.fillRect(-0.09, -0.6, 0.18, 0.6); r('#2F5E34'); g.beginPath(); g.arc(-0.27, -0.85, 0.34, 0, TAU); g.arc(0.27, -0.9, 0.36, 0, TAU); g.arc(0, -1.2, 0.4, 0, TAU); g.fill(); r('#4C8440'); g.beginPath(); g.arc(-0.08, -1.28, 0.22, 0, TAU); g.fill(); },
    hay: function (g, r) { r('#D9A93B'); g.beginPath(); g.arc(0, -0.36, 0.36, 0, TAU); g.fill(); g.strokeStyle = '#A87922'; g.lineWidth = 0.05; [0.12, 0.23].forEach(function (q) { g.beginPath(); g.arc(0, -0.36, q, 0.4, 5.6); g.stroke(); }); },
    sign: function (g, r) { r('#8C8F93'); g.fillRect(-0.04, -1, 0.08, 1); r('#F2C230'); g.beginPath(); g.moveTo(0, -1.35); g.lineTo(0.33, -1.02); g.lineTo(0, -0.69); g.lineTo(-0.33, -1.02); g.fill(); r('#1C1B1F'); g.fillRect(-0.04, -1.2, 0.08, 0.22); g.fillRect(-0.04, -0.92, 0.08, 0.08); },
    gnome: function (g, r) { r('#2F62B0'); g.fillRect(-0.2, -0.42, 0.4, 0.42); r('#F1C7A2'); g.beginPath(); g.arc(0, -0.52, 0.17, 0, TAU); g.fill(); r('#FFFFFF'); g.beginPath(); g.moveTo(-0.17, -0.5); g.lineTo(0, -0.14); g.lineTo(0.17, -0.5); g.fill(); r('#D3281E'); g.beginPath(); g.moveTo(-0.21, -0.58); g.lineTo(0.02, -1.08); g.lineTo(0.21, -0.58); g.fill(); },
    chicken: function (g, r) { r('#FFFFFF'); g.beginPath(); g.ellipse(0, -0.28, 0.25, 0.18, 0, 0, TAU); g.arc(0.2, -0.5, 0.11, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-0.17, -0.3); g.lineTo(-0.4, -0.52); g.lineTo(-0.1, -0.42); g.fill(); r('#E2342B'); g.fillRect(0.15, -0.66, 0.12, 0.07); r('#F29A1F'); g.fillRect(0.3, -0.51, 0.1, 0.05); g.fillRect(-0.06, -0.12, 0.03, 0.12); g.fillRect(0.05, -0.12, 0.03, 0.12); }
  },
  order: ['cow', 'house', 'tree', 'hay', 'cow', 'car', 'chicken', 'barn', 'sign', 'cow', 'tree', 'gnome', 'chicken', 'hay', 'cow', 'house', 'tree', 'car', 'cow', 'sign'],
  tall: { cow: 0.075, house: 0.115, barn: 0.13, car: 0.085, tree: 0.105, hay: 0.07, sign: 0.075, gnome: 0.06, chicken: 0.065 },

  paint: function (S) {
    var W = S.W, H = S.H, c = S.land = document.createElement('canvas'), k = S.preview ? 1 : 1.5, g, f, i, j; c.width = W * k; c.height = H * k; g = c.getContext('2d'); g.scale(k, k);
    f = g.createLinearGradient(0, 0, 0, S.floor); f.addColorStop(0, S.col(0, 1)); f.addColorStop(0.42, S.col(0.25, 1)); f.addColorStop(0.8, S.col(0.5, 1)); f.addColorStop(1, S.col(0.75, 1, 0.15)); g.fillStyle = f; g.fillRect(0, 0, W, S.floor + 1);
    // Hills far away, then a field whose furrows run to one point.
    for (j = 0; j < 2; j++) { g.fillStyle = S.col(0.36 - j * 0.12, 1); g.beginPath(); g.moveTo(0, S.floor + 2); for (i = 0; i <= 40; i++) g.lineTo(i / 40 * W, S.floor - H * (0.035 - j * 0.014) * (1 + Math.sin(i * 0.4 + j * 3) + 0.5 * Math.sin(i * 1.1 + j))); g.lineTo(W, S.floor + 2); g.fill(); }
    f = g.createLinearGradient(0, S.floor, 0, H); f.addColorStop(0, S.col(0.6, 1)); f.addColorStop(1, S.col(0.2, 1)); g.fillStyle = f; g.fillRect(0, S.floor, W, H - S.floor);
    for (i = -16; i < 17; i++) { g.fillStyle = S.col(0.25, 0.3); g.beginPath(); g.moveTo(W * 0.55 + i * 5, S.floor); g.lineTo(W * 0.55 + i * W * 0.11, H); g.lineTo(W * 0.55 + (i + 0.45) * W * 0.11, H); g.fill(); }
    g.fillStyle = S.col(0.04, 1); for (i = 0; i < 9; i++) { var x = (i + 0.5) / 9 * W; g.fillRect(x, S.floor - H * 0.045, 2, H * 0.05); g.fillRect(x - H * 0.009, S.floor - H * 0.041, H * 0.02, 1.5); if (i) { g.strokeStyle = S.col(0.04, 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(x - W / 9, S.floor - H * 0.04); g.quadraticCurveTo(x - W / 18, S.floor - H * 0.025, x, S.floor - H * 0.04); g.stroke(); } }
    // One soft lump of cloud, stamped many times over the sky.
    S.lump = [0, 0.14, 0.3].map(function (tone) { var o = document.createElement('canvas'), q = o.getContext('2d'); o.width = o.height = 128; var v = q.createRadialGradient(64, 64, 0, 64, 64, 64); v.addColorStop(0, S.col(tone, 0.62)); v.addColorStop(0.55, S.col(tone, 0.4)); v.addColorStop(1, S.col(tone, 0)); q.fillStyle = v; q.fillRect(0, 0, 128, 128); return o; });
  },
  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.floor = S.H * 0.7; VIZ.paint(S); S.bolts = []; S.flash = 0; S.funnels = []; S.stuff = []; S.big = Math.max(S.unit, S.W * 0.55);
    for (var i = 0, n = S.preview ? 16 : 34; i < n; i++) S.stuff.push(VIZ.drop(S, { type: VIZ.order[i % 20], n: rand(0, 99) }, (i + rand(0.1, 0.9)) / n * S.W));
    S.puffs = []; for (i = 0; i < (S.preview ? 26 : 54); i++) S.puffs.push({ x: Math.random(), y: rand(-0.04, 0.2), r: rand(0.12, 0.3), v: rand(0.01, 0.05), k: Math.random() * 3 | 0 });
    S.dirt = []; for (i = 0; i < (S.preview ? 70 : 210); i++) S.dirt.push({ u: Math.random(), a: rand(0, TAU), v: rand(3, 9), r: rand(0.7, 1.7), i: i % 5, up: rand(0.1, 0.5) });
  },
  drop: function (S, o, x) { o.x = x; o.deep = rand(0.06, 0.92); o.y = S.floor + (S.H - S.floor) * o.deep; o.home = o.y; o.mode = 0; o.a = 0; o.w = 0; o.k = 1; o.vx = o.vy = 0; o.face = Math.random() < 0.5 ? -1 : 1; return o; },
  tap: function (S, x, y) {
    var x0 = x + rand(-0.2, 0.2) * S.W, end = Math.max(y, S.floor + 8); if (S.flash < 0.05) S.flash = 0.45;   // quick taps must not turn into a strobe
     S.bolts.push({ p: boltPath(x0, S.H * 0.08, x, end, 0.16), q: boltPath(mix(x0, x, 0.5), S.H * 0.35, x + rand(-0.25, 0.25) * S.W, S.floor, 0.2), age: 0 }); if (S.bolts.length > 5) S.bolts.shift();
    S.stuff.forEach(function (o) { var d = Math.abs(o.x - x); if (o.mode === 0 && d < S.unit * 0.16) VIZ.toss(S, o, (o.x - x) * 3 + rand(-120, 120), -S.unit * rand(0.7, 1.5)); });
  },
  toss: function (S, o, vx, vy) { o.mode = 2; o.vx = vx; o.vy = vy; o.w = rand(-7, 7); if (o.type === 'cow') VIZ.moo(S, S.pan(o.x), 0.7); if (o.type === 'chicken' && S.snd && !S.p.auto) S.snd.tone(rand(700, 1000), { to: 1500, type: 'square', filter: 'bandpass', cut: 1800, q: 3, attack: 0.005, decay: 0.1, gain: 0.14, pan: S.pan(o.x), hall: 0.3, echo: 0.2 }); },
  burst: function (S, x, y, k) { S.flash = 0.6; S.stuff.forEach(function (o) { if (o.mode === 1) { VIZ.toss(S, o, Math.cos(o.th) * S.unit * rand(1, 3) * k, -S.unit * rand(0.2, 1.8) * k); o.near = rand(0.4, 1.6); } }); },

  /* The centre and radius of a funnel at height u: 0 on the ground, 1 in the clouds. */
  at: function (S, f, u) { var q = u * 11.99, i = q | 0, k = q - i, x = mix(f.x[i], f.x[Math.min(12, i + 1)], k); return [x, mix(f.y, S.H * -0.04, u), S.unit * f.on * f.size * (0.018 + 0.05 * u + 0.2 * u * u * u)]; },
  thing: function (S, o, x, y, size) {
    var g = S.g; g.save(); g.translate(x, y); if (o.a) { g.translate(0, -size * 0.4); g.rotate(o.a); g.translate(0, size * 0.4); } g.scale(size * o.face, size);
    VIZ.things[o.type](g, function (c) { g.fillStyle = c; }); g.restore();
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, t = S.t, calm = S.calm ? 0.35 : 1, i, k, far = [], close = [];
    g.clearRect(0, 0, W, H); g.drawImage(S.land, 0, 0, W, H);

    // Funnels follow their fingers from the ground up, each higher piece a little late.
    S.f.forEach(function (f) {
      var o = S.funnels.filter(function (q) { return q.f === f; })[0]; if (!o) { o = { f: f, slot: f.slot, x: [], y: S.floor, on: 0, size: 1, n: rand(0, 99) }; for (i = 0; i < 13; i++) o.x.push(f.x); S.funnels.push(o); }
    });
    S.funnels = S.funnels.filter(function (o) {
      var f = o.f, alive = S.f.indexOf(f) >= 0, tx = mix(f.x, S.cx, S.grip * 0.92); o.on += ((alive && !f.gone ? 1 : 0) - o.on) * (1 - Math.exp(-dt * 3.2)); if (!alive && o.on < 0.03) return false;
      o.size += ((0.75 + 0.75 * clamp(1 - f.y / S.floor, 0, 1)) * (1 + S.grip * 1.1) - o.size) * (1 - Math.exp(-dt * 3)); o.y = S.floor + (H - S.floor) * (0.12 + 0.13 * o.slot);
      for (i = 0; i < 13; i++) { var want = i ? o.x[i - 1] + Math.sin(t * 1.6 * calm + i * 0.5 + o.n) * U * 0.011 * i : tx; o.x[i] += (want - o.x[i]) * (1 - Math.exp(-dt * (i ? 26 : 9))); }
      return true;
    });
    S.funnels.sort(function (a, b) { return a.y - b.y; });

    // What the wind does to the things.
    S.stuff.forEach(function (o) {
      var size = S.big * VIZ.tall[o.type] * (0.55 + 0.65 * o.deep), hit = null;
      if (o.mode !== 1) S.funnels.forEach(function (f) { if (f.on > 0.4 && Math.abs(f.x[0] - o.x) < U * 0.07 * f.size + size * 0.4 && o.y > S.floor - U * 0.3 && !(o.free > t)) hit = f; });
      if (hit) { o.mode = 1; o.fn = hit; o.u = clamp((o.y - hit.y) / (H * -0.04 - hit.y), 0, 0.5); o.th = o.x < hit.x[0] ? Math.PI : 0; o.w = rand(2, 6) * (Math.random() < 0.5 ? -1 : 1); o.lift = rand(0.12, 0.34); o.off = rand(1.1, 2); if (o.type === 'cow') VIZ.moo(S, S.pan(o.x), 0.6); }
      if (o.mode === 1) {
        var f = o.fn, c = VIZ.at(S, f, o.u), r = c[2] * o.off + U * 0.03; o.th += dt * calm * (3.2 + 0.35 * U / (r + U * 0.06)); o.u += o.lift * dt * calm * (1 - S.grip * 0.7); o.a += o.w * dt * calm;
        var x = c[0] + Math.cos(o.th) * r, y = c[1] + Math.sin(o.th) * r * 0.3; o.vx = (x - o.x) / dt; o.x = x; o.y = y; o.z = Math.sin(o.th);
        if (o.u > 0.86 || f.on < 0.25) { o.free = t + 1.2; VIZ.toss(S, o, clamp(o.vx, -U * 2, U * 2), rand(-0.5, 0.1) * U); o.near = 0; }
        (o.z > 0 ? close : far).push(o); return;
      }
      if (o.mode === 2) {
        o.vy += U * 1.9 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.w * dt; if (o.near) o.k = Math.min(3, o.k + o.near * dt * 1.3);
        if (o.x < -size) o.x = W + size; if (o.x > W + size) o.x = -size;
        if (o.y > o.home && o.vy > 0) {
          if (o.k > 1.25) { VIZ.drop(S, o, rand(0, W)); o.y = -size * 2; o.mode = 2; return; }   // flew past the viewer; another one falls from the sky
          if (S.snd && !S.p.auto && o.vy > U * 0.5 && S.t - (S.bump || 0) > 0.08) { S.bump = S.t; S.snd.tone(rand(90, 160), { to: 50, attack: 0.002, decay: 0.13, gain: 0.3, pan: S.pan(o.x), hall: 0.2 }); }
          o.y = o.home; o.vy *= -0.38; o.vx *= 0.55; o.w *= 0.5; if (Math.abs(o.vy) < U * 0.13) { o.mode = 0; o.vx = o.vy = 0; o.k = 1; }
        }
        close.push(o); return;
      }
      o.a *= Math.exp(-dt * 9); far.push(o);
    });
    far.sort(function (a, b) { return a.y - b.y; });
    var draw = function (o) {
      var size = S.big * VIZ.tall[o.type] * (0.55 + 0.65 * o.deep) * o.k, hop = 0, lean = 0;
      if (!o.mode) { var near = 0; S.funnels.forEach(function (f) { var d = f.x[0] - o.x; near += Math.exp(-Math.pow(d / (U * 0.24), 2)) * f.on * Math.sign(d); }); lean = near * 0.35 + Math.sin(t * 5 + o.n) * 0.02 * calm; hop = o.type === 'cow' || o.type === 'chicken' ? Math.abs(Math.sin(t * 6 + o.n)) * Math.abs(near) * size * 0.25 : 0; g.fillStyle = S.col(0, 0.35); g.beginPath(); g.ellipse(o.x, o.y, size * 0.7, size * 0.1, 0, 0, TAU); g.fill(); }
      var keep = o.a; o.a += lean; VIZ.thing(S, o, o.x, o.y - hop, size); o.a = keep;
    };
    far.forEach(draw);

    S.funnels.forEach(function (f) {
      // The body of the funnel, darker on one side, then rings of dust that turn around it.
      var left = [], right = [], n = 26, c; for (i = 0; i <= n; i++) { c = VIZ.at(S, f, i / n); var wob = 1 + 0.12 * Math.sin(i * 1.9 - t * 9 * calm + f.n); left.push([c[0] - c[2] * wob, c[1]]); right.push([c[0] + c[2] * wob, c[1]]); }
      var mid = VIZ.at(S, f, 0.6), shade = g.createLinearGradient(mid[0] - mid[2] * 1.6, 0, mid[0] + mid[2] * 1.6, 0); shade.addColorStop(0, S.col(0.45, 0.9)); shade.addColorStop(0.35, S.col(0.18, 0.92)); shade.addColorStop(1, S.col(0, 0.94));
      g.globalAlpha = Math.min(1, f.on * 1.3); g.fillStyle = shade; g.beginPath(); left.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); right.reverse().forEach(function (p) { g.lineTo(p[0], p[1]); }); g.fill();
      for (i = 0; i < 44; i++) {
        var u = (i / 44 + t * 0.05 * calm) % 1, a = t * calm * (9 - u * 5) + i * 2.4 + f.n; c = VIZ.at(S, f, u);
        g.strokeStyle = S.col(i % 3 ? 0.4 : 0.72, i % 3 ? 0.5 : 0.36); g.lineWidth = 1 + Math.min(c[2] * 0.08, U * 0.012); g.beginPath(); g.ellipse(c[0], c[1], c[2] * (1 + 0.16 * Math.sin(i * 7)), c[2] * 0.26, 0, a, a + 1.9); g.stroke();
      }
      // Dust boiling where it touches the ground.
      for (i = 0; i < 9; i++) { var q = (t * 0.9 * calm + i / 9) % 1, r = U * (0.05 + q * 0.09) * f.size, dx = Math.cos(i * 2.4 + t * 2) * U * 0.1 * f.size * q; g.globalAlpha = f.on * (1 - q); g.drawImage(S.lump[2], f.x[0] + dx - r, f.y - q * U * 0.07 - r * 0.7, r * 2, r * 1.4); }
      g.globalAlpha = 1;
    });
    if (S.funnels.length) S.dirt.forEach(function (d) {
      var f = S.funnels[d.i % S.funnels.length], c = VIZ.at(S, f, d.u), r = c[2] * d.r + U * 0.012; d.a += d.v * dt * calm; d.u += d.up * dt * calm; if (d.u > 1) d.u = 0;
      g.fillStyle = S.col(d.i % 2 ? 0.75 : 0.08, 0.85 * f.on); var s = U * 0.0045 * d.r; g.fillRect(c[0] + Math.cos(d.a) * r, c[1] + Math.sin(d.a) * r * 0.3, s * 2, s);
    });
    close.forEach(draw);

    // The ceiling of cloud, turning above it all.
    S.puffs.forEach(function (p) { p.x += p.v * dt * calm * (1 + S.energy * 3); if (p.x > 1.2) p.x = -0.2; var r = p.r * S.big * 0.75; g.drawImage(S.lump[p.k], p.x * W - r, p.y * H - r * 0.55, r * 2, r * 1.1); });
    S.flash *= Math.exp(-dt * 4); if (S.flash > 0.02) { g.fillStyle = 'rgba(255,250,225,' + (S.flash * 0.45 * calm).toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
    S.bolts = S.bolts.filter(function (b) { b.age += dt; if (b.age > 0.55) return false; var a = 1 - b.age / 0.55; S.bolt(b.p, 0.75, a, U * 0.006); S.bolt(b.q, 0.75, a * 0.7, U * 0.003); return true; });
    g.strokeStyle = S.col(0.75, 0.16, 0.5); g.lineWidth = 1; g.beginPath(); for (i = 0; i < (S.preview ? 30 : 90); i++) { var rx = (i * 0.6180 * W + t * -W * 0.35) % (W * 1.2), ry = (i * 0.377 * H + t * H * 1.9) % (H * 1.1); if (rx < 0) rx += W * 1.2; g.moveTo(rx, ry); g.lineTo(rx - 7, ry + 30); } g.stroke();
  }
};
