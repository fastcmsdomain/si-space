/* Backrooms: an endless maze of empty rooms, drawn by a shader. A swipe walks up, down, left or right through it.
   So does a tap on one side, or a wave of a hand in front of the camera. Walking into a wall slips through to another level,
   and a tap in the middle makes the lights fail. It wanders by itself only until somebody takes over. */
var VIZ = {
  // One colour for the walls of each level, in the order of LEVELS.
  colors: ['#D8BE5A', '#8D9A94', '#8A5A3A', '#BFE9E6', '#A8323A', '#D9D2CC'],
  bg: '#0b0a06',
  flat: true,
  glow: 0.16,
  swipe: true,
  settle: 3,

  // Effects only, no music: mains hum, footsteps, water, pipes, doors far away.
  sound: {
    drone: { notes: [120, 240.6], type: 'sawtooth', cut: 420, open: 4, gain: 0.22, wind: 0.5 },
    tap: function () { },          // a press may still turn out to be a swipe, so frame() decides what it was
    live: function (A, S, dt) {
      var L = S.level, v = LEVELS[L];
      A.shape(v.hum + (S.dark > 0 ? -0.4 : 0), v.bend * (S.dark > 0 ? 0.5 : 1));
      if ((S.nextNoise -= dt) > 0) return;
      S.nextNoise = rand(v.every[0], v.every[1]);
      v.ambience(A, rand(-0.9, 0.9));
    }
  },

  init: function (S) {
    if (S.gl === undefined) setup(S);
    if (S.level === undefined) { S.level = 0; S.moves = 0; S.nextNoise = 2; S.scale = 1; S.lag = 0.016; S.label = 0; S.wander = 1.5; S.dark = 0; S.glitch = 0; enter(S, 0); }
  },
  // Pressing starts a swipe; frame() watches where the finger goes next.
  tap: function (S, x, y) { if (!S.p.auto) S.press = { x: x, y: y, t: S.t }; },

  frame: function (S, dt) {
    var p = S.p, g = S.g, W = S.W, H = S.H, d = S.press;
    if (!p.auto && !S.preview && !S.mine) { S.mine = true; S.next = null; }
    if (d) {
      var dx = p.tx - d.x, dy = p.ty - d.y, far = Math.max(Math.abs(dx), Math.abs(dy));
      if (far > Math.min(46, Math.min(W, H) * 0.09)) {
        S.press = S.trail = null;
        swipe(S, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2), false);
      } else if (p.remote ? S.t - d.t > 0.45 : !p.down) { S.press = null; touch(S, d); }
    } else if (p.remote && !p.auto) wave(S); else S.trail = null;
    // The arrows show at the start, and again when the player stands still for a while.
    S.still = S.walk || S.dark > 0 ? 0 : (S.still || 0) + dt; S.hint = !S.used || S.still > 7;
    if (!S.mine && p.auto && !S.walk && !S.next && (S.wander -= dt) < 0) { S.wander = rand(0.8, 2.6); wander(S); }
    walk(S, dt);
    S.dark = Math.max(0, S.dark - dt); S.glitch = Math.max(0, S.glitch - dt * 1.5); S.label += dt;
    // Head: the pointer looks around a little, and the steps bob it.
    var k = 1 - Math.exp(-dt * 5), amp = !p.auto ? 1 : S.mine ? 0 : 0.35;
    S.look = S.look || [0, 0];
    S.look[0] += ((p.x / W * 2 - 1) * 0.36 * amp - S.look[0]) * k;
    S.look[1] += ((0.5 - p.y / H) * 0.34 * amp - S.look[1]) * k;

    // The picture is heavy, so it is drawn smaller on slow devices. A camcorder was never sharp anyway.
    S.lag += (dt - S.lag) * 0.03;
    if (S.lag > 0.024 && S.scale > 0.45) { S.scale *= 0.85; S.lag = 0.016; }
    g.clearRect(0, 0, W, H);
    if (S.gl) { render(S); g.drawImage(S.view, 0, 0, W, H); }
    else { var f = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7); f.addColorStop(0, '#2a2410'); f.addColorStop(1, S.col(S.level / 5, 1)); g.fillStyle = f; g.fillRect(0, 0, W, H); }
    if (!S.preview) overlay(S);
  }
};

/* ---- levels ----
   open and door: chance that the side of a room is missing or has a doorway, first across x, then across z. */
var LEVELS = [
  { name: 'LEVEL 0', open: [0.44, 0.44], door: [0.25, 0.25], post: 0.3, lamps: 0.9, bad: 0.1, height: 4, lintel: 3.1, fog: 0.028, hum: 0.55, bend: 1, step: 'carpet', every: [3, 8],
    ambience: function (A, pan) {
      if (Math.random() < 0.6) for (var i = 0; i < 5; i++) A.noise({ filter: 'bandpass', cut: 3400, q: 5, attack: 0.001, decay: 0.03, gain: 0.2, wait: i * rand(0.04, 0.12), pan: pan, hall: 0.3 });   // a tube that will not start
      else thud(A, pan, 0.4);
    } },
  { name: 'LEVEL 1', open: [0.8, 0.8], door: [0, 0], post: 1, lamps: 0.7, bad: 0.16, height: 4.8, lintel: 3.4, fog: 0.04, hum: 0.2, bend: 0.5, step: 'concrete', every: [1.5, 5],
    ambience: function (A, pan) { if (Math.random() < 0.7) drip(A, pan); else thud(A, pan, 0.8); } },
  { name: 'LEVEL 2', open: [0.3, 0.75], door: [0.35, 0.15], post: 0.6, lamps: 0.75, bad: 0.25, height: 3.5, lintel: 2.95, fog: 0.05, hum: 0.35, bend: 0.42, step: 'metal', every: [1.5, 4.5],
    ambience: function (A, pan) {
      if (Math.random() < 0.5) A.noise({ filter: 'highpass', cut: 2600, attack: 0.15, decay: rand(0.8, 1.8), gain: 0.16, pan: pan, hall: 0.6 });                  // steam
      else for (var i = 0; i < 3; i++) A.tone(rand(180, 330), { fm: 2.4, ratio: 2.76, attack: 0.001, decay: 0.5, gain: 0.14, wait: i * rand(0.14, 0.4), pan: pan, hall: 1 });   // knocking pipes
    } },
  { name: 'LEVEL 37', open: [0.52, 0.52], door: [0.34, 0.34], post: 0.55, lamps: 0.95, bad: 0, height: 5.6, lintel: 3.7, fog: 0.016, hum: 0.05, bend: 0.5, step: 'water', every: [0.8, 3],
    ambience: function (A, pan) { if (Math.random() < 0.6) drip(A, pan); else A.noise({ cut: 700, cutTo: 260, attack: 0.5, decay: 1.4, gain: 0.2, pan: pan, hall: 1 }); } },
  { name: 'LEVEL 5', open: [0.06, 0.94], door: [0.4, 0.05], post: 0, lamps: 0.85, bad: 0.12, height: 4, lintel: 3.05, fog: 0.034, hum: 0.12, bend: 0.5, step: 'carpet', every: [3, 7],
    ambience: function (A, pan) {
      if (Math.random() < 0.5) A.tone(rand(230, 300), { to: rand(320, 420), type: 'sawtooth', cut: 900, q: 9, attack: 0.2, decay: rand(0.4, 0.9), gain: 0.07, pan: pan, hall: 1 });   // a door creaks
      else [0, 0.32, 0.64].forEach(function (w) { A.tone(105, { to: 62, attack: 0.002, decay: 0.12, gain: 0.35, wait: w, pan: pan, hall: 0.9, dry: 0.3 }); });                              // three knocks
    } },
  { name: 'LEVEL !', open: [0.05, 0.97], door: [0.4, 0.03], post: 0, lamps: 1, bad: 0.35, height: 4, lintel: 3.1, fog: 0.03, hum: 0.4, bend: 0.8, step: 'concrete', every: [2.4, 3.4],
    ambience: function (A, pan) {
      A.tone(392, { to: 560, type: 'square', cut: 1300, attack: 0.25, decay: 0.7, gain: 0.05, pan: pan, dry: 0.3, hall: 1 });                                                                 // an alarm, far off
      if (Math.random() < 0.4) breath(A, pan);
    } }
];

/* ---- sound effects ---- */
function thud(A, pan, v) { A.tone(70, { to: 34, attack: 0.004, decay: 0.7, gain: 0.5 * v, pan: pan, dry: 0.2, hall: 1.2 }); A.noise({ cut: 420, attack: 0.003, decay: 0.3, gain: 0.35 * v, pan: pan, dry: 0.15, hall: 1.2 }); }
function drip(A, pan) { var hz = rand(900, 1700); A.tone(hz, { to: hz * 1.7, glide: 0.5, attack: 0.001, decay: 0.07, gain: 0.2, pan: pan, dry: 0.5, hall: 1.1, echo: 0.2 }); }
function breath(A, pan) { A.noise({ filter: 'bandpass', cut: 700, cutTo: 420, q: 2.2, attack: 0.5, decay: 0.9, gain: 0.3, pan: pan, dry: 0.5, hall: 0.5 }); A.noise({ filter: 'bandpass', cut: 480, cutTo: 300, q: 2.6, attack: 0.4, decay: 1.1, gain: 0.28, wait: 1.5, pan: pan, dry: 0.5, hall: 0.5 }); }
function footstep(A, kind, side) {
  var v = rand(0.8, 1.1), pan = side * 0.16;
  if (kind === 'water') {
    A.noise({ filter: 'bandpass', cut: rand(700, 1000), cutTo: 380, q: 0.8, attack: 0.02, decay: 0.32, gain: 0.5 * v, pan: pan, hall: 0.7 });
    A.noise({ filter: 'highpass', cut: 2600, attack: 0.03, decay: 0.2, gain: 0.1 * v, wait: 0.05, pan: pan, hall: 0.6 });
    A.tone(rand(300, 420), { to: rand(600, 800), attack: 0.004, decay: 0.09, gain: 0.12, wait: 0.12, pan: pan, hall: 0.8 });
  } else if (kind === 'metal') {
    A.tone(rand(210, 250), { fm: 1.8, ratio: 2.4, attack: 0.001, decay: 0.22, gain: 0.2 * v, pan: pan, hall: 0.5 });
    A.noise({ cut: 1500, attack: 0.001, decay: 0.07, gain: 0.4 * v, pan: pan, hall: 0.4 });
  } else if (kind === 'concrete') {
    A.noise({ filter: 'bandpass', cut: 1500, q: 1.1, attack: 0.001, decay: 0.045, gain: 0.6 * v, pan: pan, hall: 0.6 });
    A.tone(120, { to: 62, attack: 0.001, decay: 0.09, gain: 0.4 * v, pan: pan, hall: 0.4 });
  } else {
    A.noise({ cut: 620, attack: 0.012, decay: 0.12, gain: 0.7 * v, pan: pan, hall: 0.06 });
    A.tone(84, { to: 50, attack: 0.004, decay: 0.09, gain: 0.35 * v, pan: pan, hall: 0.04 });
  }
}
function tear(A) {
  // Slipping through a wall: a tape chewed up, then the pressure of a different place.
  A.noise({ filter: 'bandpass', cut: 5200, cutTo: 160, q: 1.6, attack: 0.02, decay: 0.75, gain: 0.55, hall: 0.4 });
  A.tone(1500, { to: 38, type: 'square', cut: 3200, cutTo: 160, attack: 0.004, decay: 0.6, gain: 0.13, hall: 0.4 });
  for (var i = 0; i < 9; i++) A.noise({ filter: 'bandpass', cut: rand(900, 5200), q: 9, attack: 0.001, decay: 0.035, gain: 0.45, wait: i * 0.055 + rand(0, 0.03), pan: rand(-0.8, 0.8), hall: 0.15 });
  A.tone(52, { to: 30, attack: 0.05, decay: 1.5, gain: 0.55, wait: 0.35, hall: 1 });
}

/* ---- the maze: 5 by 5 cells to a room, walls one cell thick. It follows from a seed, so it has no end and no memory. ---- */
var ROOM = 5, MAP = 128, REACH = 12;
function dice(S, x, z, n) {
  var h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(n + S.seed, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
// The side of room x, z towards lower x (axis 0) or lower z (axis 1): 0 nothing, 1 wall, 2 doorway.
function edge(S, x, z, axis) {
  var v = LEVELS[S.level], r = dice(S, x, z, 1 + axis);
  return r < v.open[axis] ? 0 : r < v.open[axis] + v.door[axis] ? 2 : 1;
}
function cell(S, x, z) {
  var mx = Math.floor(x / ROOM), mz = Math.floor(z / ROOM), lx = x - mx * ROOM, lz = z - mz * ROOM, e;
  if (lx && lz) return 0;
  if (!lx && !lz) return edge(S, mx, mz, 0) || edge(S, mx, mz, 1) || edge(S, mx, mz - 1, 0) || edge(S, mx - 1, mz, 1) || dice(S, mx, mz, 5) < LEVELS[S.level].post ? 1 : 0;
  e = lx ? edge(S, mx, mz, 1) : edge(S, mx, mz, 0);
  return e === 2 ? ((lx || lz) === 2 || (lx || lz) === 3 ? 2 : 1) : e;
}
// 0 dark, 1 steady, 2 failing
function lamp(S, mx, mz) { var v = LEVELS[S.level], r = dice(S, mx, mz, 7); return r > v.lamps ? 0 : r < v.lamps * v.bad ? 2 : 1; }

// Fills part of the map around the visitor: what stands in each cell, and how much light reaches it.
function fill(S, x0, x1, z0, z1) {
  var pad = 9, w = x1 - x0 + pad * 2, h = z1 - z0 + pad * 2, solid = new Uint8Array(w * h), x, z, i, a, b, s;
  for (z = 0; z < h; z++) for (x = 0; x < w; x++) solid[z * w + x] = cell(S, x + x0 - pad, z + z0 - pad);
  for (z = z0; z < z1; z++) for (x = x0; x < x1; x++) {
    var kind = solid[(z - z0 + pad) * w + x - x0 + pad], mx = Math.floor(x / ROOM), mz = Math.floor(z / ROOM), lx = x - mx * ROOM, lz = z - mz * ROOM, steady = 0, failing = 0;
    if (kind !== 1) for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) {
      var on = lamp(S, mx + a, mz + b); if (!on) continue;
      var tx = (mx + a) * ROOM + 3, tz = (mz + b) * ROOM + 2.5, dx = tx - x - 0.5, dz = tz - z - 0.5, d2 = dx * dx + dz * dz, n = Math.ceil(Math.sqrt(d2) * 1.4), clear = d2 < 72;
      for (s = 1; s < n && clear; s++) clear = solid[(Math.floor(z + 0.5 + dz * s / n) - z0 + pad) * w + Math.floor(x + 0.5 + dx * s / n) - x0 + pad] !== 1;
      if (!clear) continue;
      var power = 0.8 / (1 + d2 * 0.12) * (1 - d2 / 72);
      if (on === 1) steady += power; else failing += power;
    }
    i = ((z & MAP - 1) * MAP + (x & MAP - 1)) * 4;
    S.map[i] = kind === 1 ? 255 : kind ? 128 : 0;
    S.map[i + 1] = lz === 2 && (lx === 2 || lx === 3) ? [0, 255, 128][lamp(S, mx, mz)] : 0;
    S.map[i + 3] = 255;
    S.lit[i] = Math.min(255, steady * 230); S.lit[i + 1] = Math.min(255, failing * 230); S.lit[i + 3] = 255;
  }
  S.fresh = true;
}
function survey(S) {
  var mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), o = S.at, lo = -REACH, hi = REACH + 1;
  if (o && o[0] === mx && o[1] === mz) return;
  var X0 = (mx + lo) * ROOM, X1 = (mx + hi) * ROOM, Z0 = (mz + lo) * ROOM, Z1 = (mz + hi) * ROOM;
  if (!o || Math.abs(mx - o[0]) + Math.abs(mz - o[1]) > 1) fill(S, X0, X1, Z0, Z1);
  else if (mx > o[0]) fill(S, X1 - ROOM, X1, Z0, Z1); else if (mx < o[0]) fill(S, X0, X0 + ROOM, Z0, Z1);
  else if (mz > o[1]) fill(S, X0, X1, Z1 - ROOM, Z1); else fill(S, X0, X1, Z0, Z0 + ROOM);
  S.at = [mx, mz];
}

/* ---- walking: directions are 0 ahead (+z), 1 right (+x), 2 back, 3 left ---- */
var STEP = [[0, 1], [1, 0], [0, -1], [-1, 0]];
function way(S, mx, mz, dir) { return edge(S, mx + (dir === 1 ? 1 : 0), mz + (dir === 0 ? 1 : 0), dir % 2 ? 0 : 1); }

function enter(S, level) {
  S.level = level; S.seed = Math.random() * 1e6 | 0; S.label = 0; S.moves = 0; S.at = null;
  var mx = rand(-200, 200) | 0, mz = rand(-200, 200) | 0, best = -1, dir = 0, i, j;
  // Start where there is something to see: the longest clear view of a few tries.
  for (i = 0; i < 24; i++) for (j = 0; j < 4; j++) {
    var n = 0, x = mx + i, z = mz;
    while (n < 7 && way(S, x, z, j) !== 1) { n++; x += STEP[j][0]; z += STEP[j][1]; }
    if (n > best) { best = n; dir = j; S.home = [mx + i, mz]; }
  }
  S.x = S.home[0] * ROOM + 3; S.z = S.home[1] * ROOM + 3; S.dir = dir; S.yaw = dir * Math.PI / 2;
  if (S.map) survey(S);
}
function another(S) { var n; do n = Math.random() * LEVELS.length | 0; while (n === S.level || n === S.before); S.before = S.level; return n; }

// A tap: on one side a single room that way, in the middle, between the arrows, the lights.
function dial(S) { return clamp(Math.min(S.W, S.H) * 0.13, 46, 92); }
function touch(S, d) {
  var dx = d.x - S.W / 2, dy = d.y - S.H * 0.46;
  if (Math.hypot(dx, dy) < dial(S) * 0.7) blackout(S);
  else swipe(S, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2), false, 1);
}
// A hand in front of the camera cannot press and drag, so a quick wave counts as a swipe. The hand coming back does not.
function wave(S) {
  var x = S.p.tx / S.W, y = S.p.ty / S.H, l = S.trail = (S.trail || []).filter(function (q) { return S.t - q.t < 0.45; });
  l.push({ x: x, y: y, t: S.t });
  var dx = x - l[0].x, dy = y - l[0].y, dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2), since = S.t - (S.waved || -9);
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.3 || since < 0.7 || (since < 1.6 && dir === (S.wavedTo + 2) % 4)) return;
  S.waved = S.t; S.wavedTo = dir; S.trail = null;
  swipe(S, dir, false);
}
function swipe(S, turn, auto, rooms) {
  if (!auto) S.used = true;
  if (S.walk) { if (S.walk.k > 0.3 || auto) S.next = { turn: turn, auto: auto, rooms: rooms }; return; }
  var dir = (S.dir + turn) % 4, mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), n = 0, from = S.yaw;
  while (n < (rooms || 2) && way(S, mx, mz, dir) !== 1) { n++; mx += STEP[dir][0]; mz += STEP[dir][1]; }
  S.moves++;
  // After a while any passage may lead somewhere else. A wall always does.
  var slip = !n || S.moves > 6;
  S.dir = dir;
  S.walk = { k: 0, x: S.x, z: S.z, dx: STEP[dir][0], dz: STEP[dir][1], len: n ? n * ROOM : 3.2, from: from, to: from + [0, 1, 2, -1][turn] * Math.PI / 2, turn: turn ? (turn === 2 ? 0.75 : 0.5) : 0, slip: slip, foot: 0, auto: auto };
  S.walk.time = S.walk.len / 5.2 + S.walk.turn * 0.75;
}
function wander(S) {
  var mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), pick = [0, 0, 0, 1, 3].filter(function (t) { return way(S, mx, mz, (S.dir + t) % 4) !== 1; });
  swipe(S, pick.length && Math.random() < 0.94 ? pick[Math.random() * pick.length | 0] : [0, 1, 3][Math.random() * 3 | 0], true);
}
function walk(S, dt) {
  var w = S.walk, gait = 0;
  if (w) {
    // Less motion: no walk and no turn, just the next place.
    w.k = S.calm ? 1 : Math.min(1, w.k + dt / w.time);
    var s = w.k * w.time, turning = w.turn ? smooth(s / w.turn) : 1, begin = w.turn * 0.6, go = clamp((s - begin) / (w.time - begin), 0, 1);
    // Ease in and out over a short stretch only, or repeated swipes would feel like stop and go.
    var e = 0.16, way01 = go < e ? go * go / (2 * e) : go > 1 - e ? 1 - e - (1 - go) * (1 - go) / (2 * e) : go - e / 2; way01 /= 1 - e;
    S.yaw = mix(w.from, w.to, turning);
    S.x = w.x + w.dx * w.len * way01; S.z = w.z + w.dz * w.len * way01;
    gait = way01 * w.len / 1.7;
    if (Math.floor(gait) > w.foot - 1 && go > 0.02 && go < 0.98) { w.foot = Math.floor(gait) + 1; S.side = -(S.side || 1); if (S.snd && !w.auto) footstep(S.snd, LEVELS[S.level].step, S.side); }
    S.bob = Math.sin(gait * Math.PI) * Math.min(1, Math.min(go, 1 - go) * 8);
    if (w.slip && !w.torn && go > 0.55) { w.torn = true; S.glitch = 1; if (S.snd && !w.auto) tear(S.snd); }
    if (w.slip && go > 0.8) { S.walk = null; enter(S, another(S)); S.glitch = 0.85; }
    else if (w.k >= 1) S.walk = null;
    if (!S.walk) { S.bob = 0; if (S.next) { var n = S.next; S.next = null; swipe(S, n.turn, n.auto, n.rooms); } }
  }
  if (S.map) survey(S);
}
// The lights fail, and for a moment somebody stands further down the hall.
function blackout(S) {
  S.dark = 1.7; S.used = true;
  var mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), n = 0, d = STEP[S.dir];
  while (n < 3 && way(S, mx, mz, S.dir) !== 1) { n++; mx += d[0]; mz += d[1]; }
  S.figure = n > 1 ? [mx * ROOM + 3 + d[1] * 0.5, mz * ROOM + 3 + d[0] * 0.5] : null;
  if (!S.snd) return;
  var A = S.snd; A.noise({ filter: 'bandpass', cut: 1900, q: 2, attack: 0.001, decay: 0.05, gain: 0.8, hall: 0.5 }); thud(A, 0, 0.9);
  for (var i = 0; i < 10; i++) A.noise({ filter: 'bandpass', cut: 3300, q: 6, attack: 0.001, decay: 0.03, gain: 0.35, wait: 0.35 + i * rand(0.08, 0.13), pan: rand(-0.4, 0.4), hall: 0.3 });
  if (S.figure) breath(A, 0);
}

/* ---- drawing ---- */
var VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
var FRAGMENT = [
  'precision highp float;',
  'uniform sampler2D M,Q;uniform vec2 R;uniform vec3 C,W;uniform vec4 V,G,E;uniform float T,L,Z,B;',     // V: yaw, pitch, roll, lens. G: figure x, z, shown. E: height, lintel, fog, light. B: failing lamps
  'float ht;vec3 hn;float hk;',                                                                         // what trace() hit: distance, normal, kind (0 floor, 1 ceiling, 2 wall, 3 nothing)
  'float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.31);}',
  'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}',
  'float fb(vec2 p){return ns(p)*.55+ns(p*2.3+7.)*.3+ns(p*5.1+3.)*.15;}',
  'float ln(float x,float w){x=abs(fract(x)-.5);return smoothstep(.5-w,.5,x);}',                         // a thin line at every whole number
  'vec4 at(vec2 c){return texture2D(M,(c+.5)/128.);}',
  'void trace(vec3 o,vec3 d){',
  ' vec2 c=floor(o.xz),q=d.xz+vec2(1e-5)*(step(0.,d.xz)*2.-1.),s=sign(q),v=abs(1./q),e=(s*(c-o.xz)+s*.5+.5)*v,m=vec2(0);',
  ' float t=0.,p=d.y>0.?(E.x-o.y)/d.y:-o.y/min(d.y,-1e-5);hk=3.;ht=60.;hn=vec3(0);',
  ' for(int i=0;i<96;i++){',
  '  if(t>60.)break;',
  '  float w=at(c).r;',
  '  if(w>.75){hk=2.;ht=t;hn=vec3(-m.x*s.x,0,-m.y*s.y);break;}',
  '  float n=min(e.x,e.y);',
  '  if(w>.25){float y=o.y+d.y*t;if(y>E.y&&t>0.){hk=2.;ht=t;hn=vec3(-m.x*s.x,0,-m.y*s.y);break;}',
  '   if(d.y>0.){float u=(E.y-o.y)/d.y;if(u<n&&u>=t){hk=2.;ht=u;hn=vec3(0,-1,0);break;}}}',
  '  if(p<n){ht=p;hk=d.y>0.?1.:0.;hn=vec3(0,d.y>0.?-1.:1.,0);break;}',
  '  m=e.x<e.y?vec2(1,0):vec2(0,1);t=n;c+=s*m;e+=v*m;',
  ' }}',
  'vec3 lampc(){return L<.5?vec3(1.,.93,.66):L<1.5?vec3(.86,1.,.94):L<2.5?vec3(1.,.52,.2):L<3.5?vec3(.86,1.,1.):L<4.5?vec3(1.,.72,.4):vec3(1.,.13,.1);}',
  'vec3 mist(){return L<.5?vec3(.17,.135,.04):L<1.5?vec3(.05,.065,.065):L<2.5?vec3(.05,.018,.006):L<3.5?vec3(.42,.66,.68):L<4.5?vec3(.045,.012,.008):vec3(.12,.0,.0);}',
  // Colour of the thing just hit, already lit. The fourth value is how much it mirrors.
  'vec4 shade(vec3 o,vec3 d){',
  ' float t=ht,far=smoothstep(5.,26.,t),gl=0.;vec3 p=o+d*t,c=vec3(0),em=vec3(0);vec2 u=abs(hn.x)>.5?vec2(p.z,p.y):vec2(p.x,p.y);',
  ' if(hk>2.5)return vec4(mist(),0.);',
  ' vec4 q=texture2D(Q,(p.xz+hn.xz*.5)/128.);float li=(q.r+q.g*B)*E.w,H=E.x;',
  ' if(hk>1.5&&abs(hn.y)<.5){',                                                                          // walls
  '  li*=mix(.7,1.08,smoothstep(0.,H,u.y))*(abs(hn.x)>.5?1.:.88);li*=.62+.38*smoothstep(0.,.5,u.y)*smoothstep(H,H-.35,u.y);',
  '  float st=fb(u*vec2(.55,.35)+floor(p.xz*.2)*3.1);',
  '  if(L<.5){li*=1.22;float z=abs(fract(u.x*2.)-.5),a=ln(u.y*2.2+z*1.1,.09)*step(.5,fract(u.x)),b=ln(u.x*2.,.05);c=W*(.93-.17*a*(1.-far)-.1*b*(1.-far)+.05*step(.5,fract(u.x)));',
  '   c*=1.-.5*smoothstep(.56,.85,st)*vec3(.6,.8,1.);c*=1.-.28*smoothstep(1.1,0.,u.y)*fb(u*3.);if(u.y<.3){c=W*vec3(.86,.8,.72)*(.75+.35*smoothstep(.0,.26,u.y));c*=1.-.6*smoothstep(.27,.3,u.y);}}',
  '  else if(L<1.5){c=W*(.62+.34*st+.1*ns(u*14.)*(1.-far));c*=1.-.45*ln(u.y/1.6,.012)*(1.-far)-.35*ln(u.x/5.,.004);c*=1.-.5*smoothstep(.5,.8,fb(vec2(u.x*2.4,u.y*.25)))*smoothstep(4.8,1.,u.y);',
  '   float band=smoothstep(.02,.0,abs(u.y-1.25)-.22);c=mix(c,vec3(.72,.6,.1)*(.5+.5*st),band*.8*step(.3,ns(u*3.)));}',
  '  else if(L<2.5){vec2 k=u*vec2(1.3,3.2);k.x+=.5*mod(floor(k.y),2.);c=W*(.45+.5*h1(floor(k)))*(1.-.5*max(ln(k.x,.04),ln(k.y,.08))*(1.-far))*(.6+.6*st);',
  '   float y=(u.y-1.85)/.42;if(y>0.&&y<3.){float f=fract(y)-.5,r=sqrt(max(0.,1.-f*f*4.6));vec3 k2=floor(y)<.5?vec3(.42,.12,.07):floor(y)<1.5?vec3(.3,.3,.27):vec3(.2,.27,.2);c=mix(c*.25,k2*(.35+r*1.1)*(.6+.7*fb(u*vec2(1.2,3.)))+vec3(.35)*pow(max(0.,1.-abs(f+.17)*7.),2.),step(.12,r));c*=1.-.45*ln(u.x/2.4+floor(y)*.3,.03);}}',
  '  else if(L<3.5){vec2 k=u*2.6;float g=max(ln(k.x,.05),ln(k.y,.05))*(1.-far);c=W*(.92+.1*h1(floor(k)))*(1.-.28*g);c=mix(c,W*vec3(.35,.72,.8),smoothstep(.02,0.,abs(u.y-1.5)-.18)*.75);',
  '   float w=ns(u*2.+T*.35)+ns(u*2.3-T*.3+9.);c+=vec3(.2,.32,.32)*pow(1.-abs(w-1.),9.)*smoothstep(4.4,0.,u.y);}',
  '  else if(L<4.5){if(u.y<1.45){float a=fract(u.x/1.25),v=smoothstep(.07,.1,a)*smoothstep(.93,.9,a)*smoothstep(.3,.34,u.y)*smoothstep(1.24,1.2,u.y);c=vec3(.2,.085,.035)*(.75+.5*ns(vec2(u.x*2.,u.y*22.)))*(.72+.4*v);c+=vec3(.12,.07,.03)*smoothstep(.05,.0,abs(u.y-1.4));}',
  '   else{vec2 k=vec2(u.x*1.5,u.y*1.05);k.y+=.5*mod(floor(k.x),2.);k=fract(k)-.5;float r=length(k*vec2(1.,.85)),a=atan(k.x,k.y),f=smoothstep(.03,.0,abs(r-.25-.1*cos(a*6.))-.018)+smoothstep(.02,0.,abs(r-.08));c=W*(.55+.25*st)+vec3(.5,.34,.12)*f*(1.-far)*.24;}}',
  '  else{c=W*(.8+.2*st);c*=1.-.25*ln(u.x/2.5,.008);if(u.y<1.3)c*=vec3(.5,.56,.55);c*=1.-.5*smoothstep(.05,.0,abs(u.y-1.3));c*=1.-.55*smoothstep(.6,.85,fb(u*vec2(1.6,.5)+5.));}',
  ' }else if(hk>1.5){c=W*.6;li*=.55;}',                                                                   // underside of a doorway
  ' else if(hk>.5){',                                                                                    // ceiling, with the lamps
  '  vec4 m=at(floor(p.xz));vec2 k=vec2(mod(p.x,5.)-2.,mod(p.z,5.)-2.);float on=m.g>.75?1.:m.g>.25?B:0.,sh;',
  '  sh=L<.5?step(.07,k.x)*step(k.x,1.93)*step(.07,k.y)*step(k.y,.93):L<1.5||L>4.5?smoothstep(.13,.1,abs(k.y-.5)):L<2.5?smoothstep(.22,.18,length(k-vec2(1.,.5))):L<3.5?step(.1,k.x)*step(k.x,1.9)*step(.1,k.y)*step(k.y,.9):smoothstep(.44,.4,length(k-vec2(1.,.5)));sh*=step(.1,m.g);',
  '  float st=fb(p.xz*.4);li=li*.62+.02;',
  '  if(L<.5){c=vec3(.8,.75,.56)*(1.-.12*ns(p.xz*22.)*(1.-far))*(1.-.45*max(ln(p.x,.035),ln(p.z,.035))*(1.-far*.7));c*=1.-.5*smoothstep(.62,.8,st)*vec3(.5,.75,1.);}',
  '  else if(L<1.5){c=vec3(.42,.45,.44)*(.6+.5*st)*(1.-.5*step(.86,fract(p.z/2.5)));}',
  '  else if(L<2.5){float f=fract(p.x*1.4)-.5,r=sqrt(max(0.,1.-f*f*4.4));c=vec3(.3,.2,.14)*(.2+r)*(.5+.8*fb(p.xz*vec2(3.,.7)));}',
  '  else if(L<3.5){vec2 g=p.xz*2.6;c=W*(1.-.25*max(ln(g.x,.05),ln(g.y,.05))*(1.-far));float w=ns(p.xz*1.7+T*.3)+ns(p.xz*2.1-T*.27+4.);c+=vec3(.16,.3,.3)*pow(1.-abs(w-1.),8.);li+=.12;}',
  '  else if(L<4.5)c=vec3(.5,.36,.22)*(.75+.3*st)*(1.-.4*ln(p.x/2.5+.1,.02));',
  '  else c=vec3(.6)*(1.-.4*max(ln(p.x,.03),ln(p.z,.03))*(1.-far));',
  '  float glare=.86+.14*sin(k.x*40.)*(1.-far);em=lampc()*sh*mix(.07,2.6*glare,on*E.w/(E.w+.05)*(E.w>.02?1.:0.));c*=1.-sh;',
  ' }else{',                                                                                             // floor
  '  float st=fb(p.xz*.33);vec2 f=p.xz;',
  '  if(L<.5){c=vec3(.6,.49,.25)*(.72+.34*ns(f*17.)*(1.-far)+.15*far)*(1.-.42*smoothstep(.5,.75,st));}',
  '  else if(L<1.5){c=vec3(.3,.32,.31)*(.6+.6*st);float ln2=smoothstep(.06,.04,abs(mod(f.x,5.)-.5))*step(.35,ns(f*4.));c=mix(c,vec3(.6,.58,.4),ln2*.4);gl=smoothstep(.42,.6,fb(f*.27+4.));c*=1.-.45*gl;gl=.12+.6*gl;}',
  '  else if(L<2.5){vec2 k=abs(fract(f*3.)-.5);float g=step(.4,max(k.x,k.y));c=mix(vec3(.025,.02,.018),vec3(.3,.26,.22)*(.6+.6*st),mix(g,.45,far));gl=.08;}',
  '  else if(L<3.5){vec2 z=f+.07*vec2(ns(f*2.+T*.8),ns(f*2.2-T*.7+5.)),g=z*2.6;c=W*vec3(.36,.8,.86)*(1.-.3*max(ln(g.x,.05),ln(g.y,.05))*(1.-far));float w=ns(z*1.9+T*.4)+ns(z*2.3-T*.36+3.);c+=vec3(.3,.45,.42)*pow(1.-abs(w-1.),8.);gl=.75;}',
  '  else if(L<4.5){vec2 k=f*1.1;float a=abs(fract(k.x+k.y)-.5),b=abs(fract(k.x-k.y)-.5),m=min(a,b);c=mix(vec3(.3,.035,.045),vec3(.5,.29,.09),smoothstep(.09,.05,abs(m-.13)))*(1.-far)+vec3(.35,.09,.055)*far;c=mix(c,vec3(.05,.02,.06),smoothstep(.36,.4,max(a,b))*.6*(1.-far));c*=.75+.3*ns(f*18.)*(1.-far);}',
  '  else{vec2 g=floor(f);c=vec3(.55,.53,.5)*(.75+.25*mod(g.x+g.y,2.))*(.7+.4*st);gl=.42;}',
  ' }',
  ' vec3 lc=mix(vec3(1),lampc(),L<2.5&&L>1.5?.75:L>4.5?.93:.5);',
  ' c=c*lc*(li*(L<.5?1.6:1.5)+.012+.05*step(2.5,L)*step(L,3.5))+em;',
  ' return vec4(mix(mist()*(.25+.75*E.w),c,exp(-t*E.z)),gl);}',
  // Somebody thin and far too tall.
  'float body(vec2 p){float s=length(p-vec2(.03,3.12))-.2;s=min(s,length(vec2(p.x,p.y-clamp(p.y,1.7,2.75)))-.2-.1*smoothstep(1.7,2.7,p.y));p.x=abs(p.x);',
  ' s=min(s,length(vec2(p.x-.3-.05*(2.6-p.y),p.y-clamp(p.y,1.05,2.62)))-.055);return min(s,length(vec2(p.x-.12,p.y-clamp(p.y,.05,1.8)))-.085);}',
  'void main(){',
  ' vec2 f=gl_FragCoord.xy,u=(f*2.-R)/R.y,k=f/R;',
  ' if(Z>0.){float r=floor(k.y*26.+T*3.),j=floor(T*6.);u.x+=(h1(vec2(r,j))-.5)*Z*Z*1.5;u.y+=(h1(vec2(j,3.))-.5)*Z*Z*.6;if(h1(floor(k*vec2(9.,16.))+j)<Z*.22)u=floor(u*14.)/14.;}',
  ' u*=V.w*(1.+.05*dot(u,u));u=mat2(cos(V.z),-sin(V.z),sin(V.z),cos(V.z))*u;',
  ' vec3 d=normalize(vec3(u.x,u.y,1.));float a=cos(V.y),b=sin(V.y);d=vec3(d.x,d.y*a+d.z*b,d.z*a-d.y*b);a=cos(V.x);b=sin(V.x);d=vec3(d.x*a+d.z*b,d.y,d.z*a-d.x*b);',
  ' trace(C,d);float t=ht;vec4 s=shade(C,d);vec3 c=s.rgb;',
  ' if(hk<.5&&s.a>0.){vec3 p=C+d*t,n=vec3(0,1,0);',
  '  if(L>2.5&&L<3.5)n.xz+=.05*vec2(ns(p.xz*3.+T)-ns(p.xz*3.-T+8.),ns(p.xz*3.3-T*1.1)-ns(p.xz*3.1+T+2.));else n.xz+=.02*(vec2(ns(p.xz*9.),ns(p.xz*9.+5.))-.5);',
  '  vec3 r=reflect(d,normalize(n));p.y+=.001;float fr=s.a*(.12+.88*pow(1.-max(0.,-d.y),3.))*exp(-t*E.z);trace(p,r);c=mix(c,shade(p,r).rgb,fr);}',
  ' if(G.z>0.){vec2 e=G.xy-C.xz;float l=length(e);e/=l;float q=dot(d.xz,e);if(q>.05){float z=l/q;if(z<t){vec3 p=C+d*z;float x=dot(p.xz-G.xy,vec2(e.y,-e.x));c=mix(c,vec3(.004),G.z*smoothstep(.03,-.03,body(vec2(x,p.y))));}}}',
  // Camcorder: exposure, edges, grain.
  ' c=1.-exp(-c*1.75);c=pow(c,vec3(.88));c*=1.-.3*dot(k-.5,k-.5)*2.4;c+=(h1(f+fract(T)*311.)-.5)*.055;',
  ' if(Z>0.){float r=h1(vec2(floor(k.y*40.),floor(T*5.)));c=mix(c,c.brg*1.5,step(r,Z*.4));c+=Z*Z*.1*step(.93,r);}',
  ' gl_FragColor=vec4(c,1.);}'
].join('\n');

/* The picture is gone: hand the graphics card back now instead of waiting for the browser to tidy up. */
VIZ.end = function (S) {
  var x = S.gl && S.gl.getExtension('WEBGL_lose_context');
  if (x) x.loseContext();
};

function setup(S) {
  var c = S.view = document.createElement('canvas'), gl = S.gl = c.getContext('webgl', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true });
  S.map = new Uint8Array(MAP * MAP * 4); S.lit = new Uint8Array(MAP * MAP * 4);
  if (!gl) return;
  c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); S.gl = null; });
  c.addEventListener('webglcontextrestored', function () { S.gl = gl; build(S); });
  build(S);
}
function build(S) {
  var gl = S.gl, prog = gl.createProgram(), names = ['M', 'Q', 'R', 'C', 'W', 'V', 'G', 'E', 'T', 'L', 'Z', 'B'];
  [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(prog, o); });
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { S.gl = null; return; }
  gl.useProgram(prog);
  S.u = {}; names.forEach(function (n) { S.u[n] = gl.getUniformLocation(prog, n); });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
  S.tex = [gl.NEAREST, gl.LINEAR].map(function (f, i) {
    var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    return t;
  });
  gl.uniform1i(S.u.M, 0); gl.uniform1i(S.u.Q, 1);
  S.fresh = true;
}
function render(S) {
  var gl = S.gl, u = S.u, v = LEVELS[S.level], k = S.W / S.H, wall = S.rgb(S.level / 5), t = S.t, c = S.view;
  var room = (S.preview ? 1.3e5 : 6e5) * S.scale * S.scale, w = Math.min(S.g.canvas.width, Math.sqrt(room * k)) | 0, h = w / k | 0;
  if (Math.abs(c.width - w) > 1 || Math.abs(c.height - h) > 1) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
  if (S.fresh) { S.fresh = false; [S.map, S.lit].forEach(function (d, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MAP, MAP, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); }); }
  // Failing lamps stutter. With reduced motion, or in the strobe after a tap, changes stay slow enough to be gentle on the eyes.
  var n = Math.sin(t * 2.1) + Math.sin(t * 3.7 + 1) + Math.sin(t * 9.3 + 2) * 0.6, failing = S.calm ? 0.8 : clamp(0.62 + n * 0.5, 0.06, 1), light = 1, s = S.dark;
  if (s > 0) light = s > 1.35 ? 0.015 : S.calm ? 1 - s / 1.35 : s > 1 ? 0.5 : s > 0.72 ? 0.03 : s > 0.4 ? 0.65 : s > 0.2 ? 0.05 : 1 - s;
  var red = S.level === 5 && !S.calm ? 0.72 + 0.28 * Math.sin(t * 2.6) : 1, bob = S.calm ? 0 : S.bob || 0;
  gl.uniform2f(u.R, c.width, c.height);
  gl.uniform3f(u.C, S.x, 2.32 + Math.abs(bob) * 0.09, S.z);
  gl.uniform3f(u.W, wall[0] / 255, wall[1] / 255, wall[2] / 255);
  gl.uniform4f(u.V, S.yaw + S.look[0], S.look[1] - 0.03, bob * 0.008 + Math.sin(t * 0.4) * 0.006, clamp(0.68 + (1 - k) * 0.5, 0.68, 1.02));
  gl.uniform4f(u.G, S.figure ? S.figure[0] : 0, S.figure ? S.figure[1] : 0, S.figure && s > 0.2 && s < 1.35 ? 1 : 0, 0);
  gl.uniform4f(u.E, v.height, v.lintel, v.fog, light * red);
  gl.uniform1f(u.T, t % 600); gl.uniform1f(u.L, S.level); gl.uniform1f(u.Z, S.calm ? 0 : S.glitch); gl.uniform1f(u.B, failing);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function overlay(S) {
  var g = S.g, W = S.W, H = S.H, U = Math.min(W, H), a = clamp(Math.min(S.label * 3, 3 - S.label), 0, 1), i;
  if (a > 0) {
    g.font = '700 ' + Math.round(clamp(U * 0.06, 20, 46)) + 'px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,' + (a * 0.55).toFixed(2) + ')'; g.fillText(LEVELS[S.level].name, W / 2 + 2, H * 0.24 + 2);
    g.fillStyle = 'rgba(255,255,240,' + (a * 0.92).toFixed(2) + ')'; g.fillText(LEVELS[S.level].name, W / 2, H * 0.24);
  }
  // Four arrows. Tapping beside them walks too.
  S.hintA = (S.hintA === undefined ? 1 : S.hintA) + ((S.hint ? 1 : 0) - (S.hintA === undefined ? 1 : S.hintA)) * 0.08;
  if (S.hintA < 0.02) return;
  var r = dial(S), q = r * 0.2, beat = Math.floor(S.t * 1.6) % 4;
  g.lineCap = g.lineJoin = 'round';
  for (i = 0; i < 4; i++) {
    g.save(); g.translate(W / 2, H * 0.46); g.rotate(i * Math.PI / 2); g.translate(0, -r - (beat === i ? r * 0.12 : 0));
    g.beginPath(); g.moveTo(-q, q * 0.6); g.lineTo(0, -q * 0.4); g.lineTo(q, q * 0.6);
    g.strokeStyle = 'rgba(0,0,0,' + (0.4 * S.hintA).toFixed(2) + ')'; g.lineWidth = 7; g.stroke();
    g.strokeStyle = 'rgba(255,255,240,' + ((beat === i ? 0.95 : 0.5) * S.hintA).toFixed(2) + ')'; g.lineWidth = 3.5; g.stroke(); g.restore();
  }
}
