/* Silk: a sheet of real cloth in a storm. Fingers grab it, drag it and tear it; the threads find each other again. */
var VIZ = {
  multi: true,
  gl: true,
  colors: ['#FF2E7E', '#FF7A3D', '#FFD36B', '#C04DFF', '#3D5BFF'],
  bg: '#06282B',
  flat: true,
  glow: 0.1,

  // Slow shoegaze, 70 beats a minute: wide chords under a soft filter. Pulling the cloth opens it, ripping it is heard.
  chords: [[110, 164.8, 220, 277.2, 415.3], [92.5, 138.6, 220, 277.2, 329.6], [146.8, 220, 293.7, 370, 440], [82.4, 164.8, 246.9, 311.1, 370]],
  sound: {
    bpm: 70,
    drone: { notes: [55, 82.4, 110], cut: 220, open: 8, gain: 0.16, wind: 0.09 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 4) % 4], s = n % 16, L = S.level;
      if (s === 0) A.chord(c.slice(0, L > 2 ? 5 : 3), { cut: 500 + S.stretch * 2600, cutTo: 350, attack: 1.1, decay: 3.6, gain: 0.042, wait: w, hall: 1, dry: 0.55, fat: 18 });
      if (L > 1.6 && (s === 0 || s === 11)) A.tone(c[0] / 2, { type: 'triangle', attack: 0.03, decay: 1.8, gain: 0.42, wait: w, hall: 0.15 });
      if (L > 2.5 && s % 4 === 2) A.tone(c[1 + (n >> 2) % 4] * 2, { attack: 0.05, decay: 1.5, gain: 0.09, wait: w, pan: Math.sin(n) * 0.8, hall: 0.9, echo: 0.6 });
      if (L > 3.4) { if (s === 0 || s === 6) A.kick(w, 0.5, 100); if (s === 8) A.noise({ filter: 'bandpass', cut: 1500, q: 0.8, attack: 0.004, decay: 0.3, gain: 0.22, wait: w, hall: 1 }); }
      if (L > 4.3 && s % 2) A.hat(w, 0.22);
    },
    tap: function (A, S, pan) {
      A.noise({ filter: 'bandpass', cut: 300, cutTo: 1500, q: 0.8, attack: 0.05, decay: 0.3, gain: 0.55, pan: pan, hall: 0.5 });
      A.tone(VIZ.chords[0][S.slot] * 2, { attack: 0.03, decay: 1.8, gain: 0.14, pan: pan, hall: 1, echo: 0.5 });
    },
    burst: function (A, S, k) {
      for (var i = 0; i < 9; i++) A.noise({ filter: 'bandpass', cut: rand(1200, 4200), q: 2, attack: 0.002, decay: rand(0.04, 0.14), gain: 0.6 * k, wait: i * 0.028, pan: rand(-0.8, 0.8), hall: 0.3 });
      A.chord([220, 277.2, 329.6, 415.3], { cut: 5000, cutTo: 300, attack: 0.02, decay: 3, gain: 0.05 * k, hall: 1, fat: 20 }); A.tone(80, { to: 34, attack: 0.004, decay: 1, gain: 0.7 * k, hall: 0.3 });
    },
    live: function (A, S) { A.shape(0.1 + S.stretch * 0.7 + S.energy * 0.3, 1 + S.stretch * 0.06); }
  },

  init: function (S) {
    var U = S.unit = Math.min(S.W, S.H), nx = S.nx = S.preview ? 30 : 58, ny = S.ny = S.preview ? 26 : 42, n = nx * ny, i, j, k;
    S.P = new Float32Array(n * 3); S.O = new Float32Array(n * 3); S.data = new Float32Array(n * 8); S.links = []; S.shred = []; S.stretch = 0; S.waves = [];
    S.gapX = S.W * 1.12 / (nx - 1); S.gapY = S.H * 0.92 / (ny - 1);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      k = (j * nx + i) * 3; S.P[k] = S.O[k] = i * S.gapX - S.W * 0.06; S.P[k + 1] = S.O[k + 1] = j * S.gapY - S.H * 0.03; S.P[k + 2] = S.O[k + 2] = Math.sin(i * 0.55) * U * 0.03;
    }
    // Sideways there is more cloth than room, which is what makes the folds.
    S.right = new Float32Array(n); S.below = new Float32Array(n);      // 0: whole, above 0: torn, seconds until it mends
    S.rx = S.gapX * 1.16; S.ry = S.gapY * 1.02; S.index = new Uint16Array((nx - 1) * (ny - 1) * 6);
  },
  build: function (S) {
    var x = S.gx = makeGL(S, true); if (!x) { S.gx = false; return; }
    var gl = x.gl, p = S.prog = x.program('attribute vec3 a;attribute vec3 b;attribute vec2 c;uniform vec2 R;varying vec3 N;varying vec2 U;varying float Z;void main(){N=b;U=c;Z=a.z;float k=1./(1.-a.z*.55);vec2 q=(a.xy-.5*R)*k+.5*R;gl_Position=vec4(q.x/R.x*2.-1.,1.-q.y/R.y*2.,-a.z*.5,1.);}',
      'varying vec3 N;varying vec2 U;varying float Z;uniform vec3 C[5];uniform float T;' +
      'vec3 pal(float t){t=fract(t)*5.;vec3 a=C[4],b=C[0];if(t<1.){a=C[0];b=C[1];}else if(t<2.){a=C[1];b=C[2];}else if(t<3.){a=C[2];b=C[3];}else if(t<4.){a=C[3];b=C[4];}return mix(a,b,smoothstep(0.,1.,fract(t)));}' +
      'void main(){vec3 n=normalize(N);float back=step(n.z,0.);n*=1.-2.*back;' +
      'float turn=n.x*.35+n.y*.2;vec3 base=pal(U.x*.55+U.y*.35+turn+T*.012+back*.45);' +
      'vec3 l=normalize(vec3(-.55,-.6,.62)),h=normalize(l+vec3(0,0,1));float d=max(dot(n,l),0.),s=pow(max(dot(n,h),0.),26.),r=pow(1.-n.z,2.2);' +
      // Silk shines along its folds: a second, long highlight across the threads.
      'float sheen=pow(max(1.-abs(n.x*.9-.25),0.),9.);' +
      'vec3 c=base*(.16+.85*d)+mix(base,vec3(1),.6)*(s*.75+sheen*.16)+pal(turn*1.4+.35)*r*.55;c*=.975+.025*sin(U.x*620.+U.y*620.);c*=clamp(.72+Z*1.6,.35,1.25)*(1.-.35*back);gl_FragColor=vec4(c,1.);}', 'R C T', ['a', 'b', 'c']);
    if (!p) { S.gx = false; return; }
    S.vb = gl.createBuffer(); S.ib = gl.createBuffer(); gl.enable(gl.DEPTH_TEST);
  },
  /* A press on the cloth: a dent that runs outwards. */
  tap: function (S, x, y) { S.waves.push({ x: x, y: y, age: 0, k: 1 }); if (S.waves.length > 7) S.waves.shift(); },
  burst: function (S, x, y, k) { S.waves.push({ x: x, y: y, age: 0, k: -1.3 * k }); VIZ.rip(S, x, y, S.unit * 0.13 * k); },
  rip: function (S, x, y, r) {
    for (var k = 0, n = S.nx * S.ny; k < n; k++) { var d = Math.hypot(S.P[k * 3] - x, S.P[k * 3 + 1] - y); if (d < r * rand(0.4, 1.3)) { if (Math.random() < 0.75) VIZ.snap(S, k, S.right); if (Math.random() < 0.75) VIZ.snap(S, k, S.below); } }
  },
  snap: function (S, k, list) {
    if (list[k] > 0) return;
    list[k] = rand(4, 7); var x = S.P[k * 3], y = S.P[k * 3 + 1];
    if (S.shred.length < 160) S.shred.push({ x: x, y: y, vx: rand(-160, 160), vy: rand(-220, 60), a: rand(0, TAU), w: rand(-6, 6), l: rand(8, 26), life: rand(1, 2.4), t: Math.random() });
    if (S.snd && !S.p.auto && S.t - (S.ripped || 0) > 0.035) { S.ripped = S.t; S.snd.noise({ filter: 'bandpass', cut: rand(1500, 5200), q: 3, attack: 0.001, decay: rand(0.03, 0.08), gain: 0.4, pan: S.pan(x), hall: 0.2 }); }
  },
  pull: function (S, a, b, rest, list, tear) {
    if (list[a] > 0) return;
    var P = S.P, i = a * 3, j = b * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d <= rest) return;
    if (tear && d > rest * (S.p.auto ? 9 : 3.6)) { VIZ.snap(S, a, list); return; }
    if (d > S.far) S.far = d;
    var e = (d - rest) / d * 0.46; dx *= e; dy *= e; dz *= e; P[i] += dx; P[i + 1] += dy; P[i + 2] += dz; P[j] -= dx; P[j + 1] -= dy; P[j + 2] -= dz;
  },

  move: function (S, dt) {
    var P = S.P, O = S.O, nx = S.nx, ny = S.ny, U = S.unit, t = S.t, i, j, k, q, calm = S.calm ? 0.25 : 1, h = dt * dt, damp = Math.pow(0.32, dt), back = 1 - Math.exp(-dt * 0.9);
    var gust = (0.7 + 0.5 * Math.sin(t * 0.6) + 0.4 * Math.sin(t * 1.43) + S.energy) * calm;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      k = (j * nx + i) * 3; var x = P[k], y = P[k + 1], z = P[k + 2];
      if (S.right[k / 3] > 0) S.right[k / 3] -= dt; if (S.below[k / 3] > 0) S.below[k / 3] -= dt;
      var a = Math.sin(x / U * 4.2 - t * 1.9 + y / U * 1.7) + Math.sin(y / U * 5.1 - t * 2.7 + x / U * 1.3) * 0.7, fz = a * U * 1.5 * gust, fx = Math.cos(y / U * 3.3 + t * 1.1) * U * 0.7 * gust, fy = U * 0.9;
      for (q = 0; q < S.waves.length; q++) { var w = S.waves[q], ex = x - w.x, ey = y - w.y, d = Math.sqrt(ex * ex + ey * ey) + 1, m = Math.exp(-Math.pow((d - w.age * U * 1.5) / (U * 0.07), 2)) * (1 - w.age) * w.k; fz -= m * U * 13; fx += ex / d * Math.abs(m) * U * 7; fy += ey / d * Math.abs(m) * U * 7; }
      P[k] += (x - O[k]) * damp + fx * h; P[k + 1] += (y - O[k + 1]) * damp + fy * h; P[k + 2] += (z - O[k + 2]) * damp + fz * h;
      // A faint memory of where it hung brings torn pieces back.
      P[k] += (i * S.gapX - S.W * 0.06 - P[k]) * back; P[k + 1] += (j * S.gapY * 0.98 - S.H * 0.03 - P[k + 1]) * back; P[k + 2] -= P[k + 2] * back;
      O[k] = x; O[k + 1] = y; O[k + 2] = z;
    }
    S.waves.forEach(function (w) { w.age += dt; }); S.waves = S.waves.filter(function (w) { return w.age < 1; });

    // Each finger holds the patch it landed on.
    S.f.forEach(function (f) {
      if (f.gone) { f.held = null; return; }
      if (!f.held || (!f.held.length && Math.random() < 0.1)) {
        f.held = []; var r = U * (S.preview ? 0.1 : 0.075);
        for (k = nx; k < nx * ny; k++) { var ax = P[k * 3] - f.x, ay = P[k * 3 + 1] - f.y, l = Math.hypot(ax, ay); if (l < r) f.held.push([k * 3, ax, ay, 1 - l / r]); }
      }
      f.held.forEach(function (o) {
        var k = o[0], s = 1 - S.grip * 0.7, tx = mix(f.x, S.cx, S.grip * 0.55) + o[1] * s, ty = mix(f.y, S.cy, S.grip * 0.55) + o[2] * s, e = f.on * (S.p.auto ? 0.05 : 0.14 + o[3] * 0.34);
        P[k] += (tx - P[k]) * e; P[k + 1] += (ty - P[k + 1]) * e; P[k + 2] += (U * (0.1 + 0.22 * o[3] + S.grip * 0.1) - P[k + 2]) * e;
      });
    });
    S.far = 0;
    for (q = 0; q < 7; q++) {
      for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { k = j * nx + i; if (i < nx - 1) VIZ.pull(S, k, k + 1, S.rx, S.right, q === 6); if (j < ny - 1) VIZ.pull(S, k, k + nx, S.ry, S.below, q === 6); }
      for (i = 0; i < nx; i++) { k = i * 3; P[k] = i * S.gapX - S.W * 0.06; P[k + 1] = -S.H * 0.03; P[k + 2] = Math.sin(i * 0.55 + t * 0.4) * U * 0.035; }
    }
    S.stretch += (clamp((S.far / S.ry - 1.1) / 1.6, 0, 1) - S.stretch) * (1 - Math.exp(-dt * 5));
    // Everything stays within reach of the camera.
    for (k = 2; k < P.length; k += 3) P[k] = clamp(P[k], -U * 0.7, U * 0.7);
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, nx = S.nx, ny = S.ny, i, j, k, q = 0;
    VIZ.move(S, dt); g.clearRect(0, 0, W, H);
    if (!S.gx && S.gx !== false) VIZ.build(S);
    var x = S.gx; if (!x || x.lost) return;
    var gl = x.gl, P = S.P, D = S.data, u = S.prog.u, dpr = Math.min(g.canvas.width / W, 2); x.size(W * dpr, H * dpr);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      k = j * nx + i; var a = (i ? k - 1 : k) * 3, b = (i < nx - 1 ? k + 1 : k) * 3, c = (j ? k - nx : k) * 3, d = (j < ny - 1 ? k + nx : k) * 3, o = k * 8;
      var ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[d] - P[c], by = P[d + 1] - P[c + 1], bz = P[d + 2] - P[c + 2];
      D[o] = P[k * 3]; D[o + 1] = P[k * 3 + 1]; D[o + 2] = P[k * 3 + 2] / U; D[o + 3] = ay * bz - az * by; D[o + 4] = az * bx - ax * bz; D[o + 5] = ax * by - ay * bx; D[o + 6] = i / (nx - 1); D[o + 7] = j / (ny - 1);
      if (i < nx - 1 && j < ny - 1 && !(S.right[k] > 0) && !(S.below[k] > 0) && !(S.right[k + nx] > 0) && !(S.below[k + 1] > 0)) { S.index[q++] = k; S.index[q++] = k + 1; S.index[q++] = k + nx; S.index[q++] = k + 1; S.index[q++] = k + nx + 1; S.index[q++] = k + nx; }
    }
    gl.viewport(0, 0, x.view.width, x.view.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(S.prog.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.vb); gl.bufferData(gl.ARRAY_BUFFER, D, gl.DYNAMIC_DRAW);
    [[3, 0], [3, 12], [2, 24]].forEach(function (v, n) { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, v[0], gl.FLOAT, false, 32, v[1]); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, S.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, S.index.subarray(0, q), gl.DYNAMIC_DRAW);
    gl.uniform2f(u.R, W, H); gl.uniform3fv(u.C, x.colors(5)); gl.uniform1f(u.T, S.t); gl.drawElements(gl.TRIANGLES, q, gl.UNSIGNED_SHORT, 0);
    g.drawImage(x.view, 0, 0, W, H);

    g.lineCap = 'round'; g.lineWidth = 1.6;
    S.shred = S.shred.filter(function (s) {
      s.life -= dt; if (s.life < 0) return false; s.vy += 260 * dt; s.vx *= Math.exp(-dt * 1.5); s.vy *= Math.exp(-dt * 2); s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.w * dt;
      var c = Math.cos(s.a) * s.l, d = Math.sin(s.a) * s.l; g.strokeStyle = S.col(s.t, Math.min(1, s.life), 0.3); g.beginPath(); g.moveTo(s.x - c, s.y - d); g.quadraticCurveTo(s.x - d * 0.6, s.y + c * 0.6, s.x + c, s.y + d); g.stroke(); return true;
    });
  },
  end: function (S) { if (S.gx) S.gx.end(); }
};
