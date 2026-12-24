/* Feedback: a camera pointed at its own screen. Every frame is made from the last one, turned, stretched and sharpened,
   so each finger is a whirlpool in a picture that keeps swallowing itself. */
var VIZ = {
  multi: true,
  gl: true,
  colors: ['#1B0B3B', '#FF2A6D', '#FF9A1F', '#FFF27A', '#0FD9A8', '#2F6BFF'],
  bg: '#1B0B3B',
  flat: true,
  glow: 0.12,

  // Berlin school, 104 beats a minute: a sequencer that slowly forgets its own pattern. Fingers add rows, turning them opens the filter.
  roots: [55, 55, 65.4, 49], row: [0, 7, 12, 3, 10, 7, 15, 12, 0, 14, 7, 19, 12, 10, 3, 7],
  sound: {
    bpm: 104,
    drone: { notes: [55, 82.4, 110], cut: 150, open: 9, gain: 0.17, q: 4 },
    step: function (A, S, n, w) {
      var root = VIZ.roots[(n >> 5) % 4], s = n % 16, L = S.level, open = 1 - S.cy / S.H, row = S.row = S.row || VIZ.row.slice();
      // The feedback of the music: now and then a step repeats another one, a little changed.
      if (Math.random() < 0.05 + S.energy * 0.1) row[Math.random() * 16 | 0] = row[Math.random() * 16 | 0] + (Math.random() < 0.3 ? 12 : 0); if (n % 128 === 0) S.row = VIZ.row.slice();
      if (n % 32 === 0) A.chord([root * 2, root * 3, root * 4.757], { cut: 500 + open * 1500, cutTo: 300, attack: 1.6, decay: 4, gain: 0.045, wait: w, hall: 1, dry: 0.5, fat: 15 });
      A.tone(root * 2 * Math.pow(2, (row[s] % 24) / 12), { type: 'sawtooth', cut: 260 + open * 2600 + S.grip * 2600, cutTo: 200, q: 7, attack: 0.003, decay: 0.16, gain: 0.1, wait: w, pan: -0.25, pump: true, hall: 0.2, echo: 0.35 });
      if (L > 1.7 && s % 4 !== 3) A.tone(root, { type: 'sawtooth', cut: 300, cutTo: 110, q: 3, attack: 0.004, decay: 0.17, gain: 0.26, wait: w, pump: true, hall: 0 });
      if (L > 2.6 && s % 3 === 0) A.tone(root * 8 * Math.pow(2, (row[(s * 5) % 16] % 12) / 12), { type: 'square', cut: 1600 + open * 2600, q: 3, attack: 0.003, decay: 0.11, gain: 0.04, wait: w, pan: 0.6, hall: 0.5, echo: 0.6 });
      if (L > 3.4 && s % 4 === 0) A.kick(w, 0.55, 120); if (L > 3.4 && s % 4 === 2) A.hat(w, 0.4);
      if (L > 4.3 && s === 12) A.noise({ filter: 'bandpass', cut: 1900, q: 1, attack: 0.002, decay: 0.2, gain: 0.26, wait: w, hall: 0.8 });
    },
    tap: function (A, S, pan) {
      var hz = [440, 523.3, 659.3, 784, 987.8][S.slot]; for (var i = 0; i < 6; i++) A.tone(hz * (1 + i * 0.012), { to: hz * 0.5, glide: 1, type: 'triangle', attack: 0.003, decay: 0.24, gain: 0.2 * Math.pow(0.72, i), wait: i * 0.13, pan: clamp(pan + (i % 2 ? 0.4 : -0.4), -1, 1), hall: 0.5, echo: 0.3 });
    },
    burst: function (A, S, k) {
      A.tone(1400, { to: 45, type: 'sawtooth', cut: 5000, cutTo: 200, q: 6, attack: 0.004, decay: 1.5, gain: 0.26 * k, hall: 0.7, echo: 0.5 }); A.kick(0, k, 190); A.noise({ filter: 'bandpass', cut: 5000, cutTo: 200, q: 1.5, attack: 0.004, decay: 1.3, gain: 0.5 * k, hall: 0.8 });
    },
    live: function (A, S) { A.shape(0.1 + S.energy * 0.5 + S.grip * 0.5, 1 + S.grip * 0.4 + S.energy * 0.05); }
  },

  init: function (S) { S.unit = Math.min(S.W, S.H); S.waves = []; S.turn = 0; S.fresh = 0; S.pts = new Float32Array(20); S.wav = new Float32Array(16); },
  build: function (S) {
    var x = S.gx = makeGL(S); if (!x) { S.gx = false; return; }
    var gl = x.gl, vertex = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}';
    // r: the pattern, g: which colour it carries.
    S.next = x.program(vertex, 'varying vec2 v;uniform sampler2D M;uniform vec2 A,D;uniform vec4 F[5];uniform vec4 Q[4];uniform float T,G,I,E;' +
      'float n(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}' +
      'void main(){vec2 p=(v-.5)*A,q=p;' +
      // The whole picture turns and grows a little; around a finger it turns much more.
      'float a=I*.012;q=mat2(cos(a),-sin(a),sin(a),cos(a))*q*(1.-.006*I);' +
      'for(int i=0;i<5;i++){vec2 d=q-F[i].xy;float w=F[i].z*exp(-dot(d,d)*(26.-G*15.));float b=F[i].w*w*(.085+G*.05)*I;d=mat2(cos(b),-sin(b),sin(b),cos(b))*d*(1.+w*I*(-.022+G*.075));q=F[i].xy+d;}' +
      'float inv=0.;for(int i=0;i<4;i++){vec2 d=p-Q[i].xy;float l=length(d),w=exp(-pow((l-Q[i].z)*15.,2.))*Q[i].w;q-=d/(l+.001)*w*.035*I;inv+=w;}' +
      'vec2 u=q/A+.5;u=1.-abs(1.-mod(u,2.));vec4 c=texture2D(M,u);' +
      'vec4 b=.2*(c+texture2D(M,u+vec2(D.x,0))+texture2D(M,u-vec2(D.x,0))+texture2D(M,u+vec2(0,D.y))+texture2D(M,u-vec2(0,D.y)));' +
      'vec4 l=vec4(0);for(int i=0;i<8;i++){float a=float(i)*.7854+.39;l+=.125*texture2D(M,u+D*3.7*vec2(cos(a),sin(a)));}' +
      // Sharpened against its own surroundings: that is what keeps the feedback alive and makes the stripes.
      'float r=b.r+(b.r-l.r)*(2.1+.5*sin(T*.31+p.x*2.))+(.5-l.r)*.05;r+=(n(v*917.+fract(T))-.5)*.035;r=mix(r,smoothstep(.12,.88,r),.3);' +
      'float g=mix(b.g,l.g,.2)+.0016*I;' +
      'for(int i=0;i<5;i++){vec2 d=p-F[i].xy;float l2=length(d),s=.042*F[i].z+.001;float w=smoothstep(s,s*.6,l2)*step(.05,F[i].z);r=mix(r,step(.5,fract(T*1.3+float(i)*.2+l2*20.)),w*.85);g=mix(g,fract(float(i)*.2+T*.05),w*.4);}' +
      'g+=inv*.02;r=mix(r,1.-r,clamp(inv*.22,0.,.3)*step(.4,fract(T*3.)));if(E>.5){r=.5+.5*sin(p.x*21.+sin(p.y*9.)*3.)*cos(p.y*17.);g=fract(length(p)*.9);}gl_FragColor=vec4(clamp(r,0.,1.),fract(g),0,1);}', 'M A D F Q T G I E');
    S.show = x.program(vertex, 'varying vec2 v;uniform sampler2D M;uniform vec2 D;uniform vec3 C[6];uniform float T;' +
      'vec3 pal(float t){t=fract(t)*5.;return t<1.?mix(C[1],C[2],t):t<2.?mix(C[2],C[3],t-1.):t<3.?mix(C[3],C[4],t-2.):t<4.?mix(C[4],C[5],t-3.):mix(C[5],C[1],t-4.);}' +
      'void main(){vec4 c=texture2D(M,v);float dx=texture2D(M,v+vec2(D.x,0)).r-texture2D(M,v-vec2(D.x,0)).r,dy=texture2D(M,v+vec2(0,D.y)).r-texture2D(M,v-vec2(0,D.y)).r;' +
      'vec3 n=normalize(vec3(-dx*1.6,-dy*1.6,1.));float s=pow(max(dot(n,normalize(vec3(-.5,.6,.75))),0.),18.);vec3 a=pal(c.g+c.r*.22),o=mix(C[0],a,smoothstep(.28,.62,c.r));o*=.72+.45*dot(n,normalize(vec3(-.5,.6,.6)));o+=s*.35*smoothstep(.3,.7,c.r);gl_FragColor=vec4(o,1.);}', 'M D C T');
    if (!S.next || !S.show) { S.gx = false; return; }
    x.screen(); S.sheets = null;
  },
  sheet: function (gl, w, h) {
    var t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t: t, f: f };
  },
  tap: function (S, x, y) { S.waves.push({ x: x, y: y, age: 0, k: 0.8 }); if (S.waves.length > 4) S.waves.shift(); },
  burst: function (S, x, y, k) { S.waves.push({ x: x, y: y, age: 0, k: 2.2 * k }); if (S.waves.length > 4) S.waves.shift(); },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, i, calm = S.calm ? 0.35 : 1; g.clearRect(0, 0, W, H);
    if (!S.gx && S.gx !== false) VIZ.build(S);
    var x = S.gx; if (!x || x.lost) return;
    var gl = x.gl, k = Math.min(1, Math.sqrt((S.preview ? 7e4 : 4.2e5) / (W * H))), n, m;
    if (x.size(W * k, H * k) || !S.sheets) { if (S.sheets) S.sheets.forEach(function (s) { gl.deleteTexture(s.t); gl.deleteFramebuffer(s.f); }); S.sheets = [0, 1].map(function () { return VIZ.sheet(gl, x.view.width, x.view.height); }); S.fresh = 0; }
    var w = x.view.width, h = x.view.height; S.pts.fill(0); S.wav.fill(0);
    S.f.slice(0, 5).forEach(function (f) { i = f.slot * 4; S.pts[i] = (f.x - W / 2) / U; S.pts[i + 1] = (H / 2 - f.y) / U; S.pts[i + 2] = f.on; S.pts[i + 3] = (f.slot % 2 ? -1 : 1) * (1 + Math.min(1.5, Math.hypot(f.vx, f.vy) / 900)); });
    S.waves = S.waves.filter(function (q) { q.age += dt; return q.age < 1.3; }); S.waves.forEach(function (q, i) { S.wav[i * 4] = (q.x - W / 2) / U; S.wav[i * 4 + 1] = (H / 2 - q.y) / U; S.wav[i * 4 + 2] = q.age * 1.3; S.wav[i * 4 + 3] = q.k * (1 - q.age / 1.3) * calm; });
    gl.viewport(0, 0, w, h); gl.useProgram(S.next.prog); var u = S.next.u; gl.uniform2f(u.A, W / U, H / U); gl.uniform2f(u.D, 1 / w, 1 / h); gl.uniform4fv(u.F, S.pts); gl.uniform4fv(u.Q, S.wav); gl.uniform1f(u.G, S.grip); gl.uniform1f(u.I, dt * 60 * calm * (1 + S.pulse * 0.25));
    // A new or resized picture is grown for a moment before it is first seen.
    for (n = S.fresh ? 1 : 40; n--;) { gl.uniform1f(u.T, S.t + n * 0.016); gl.uniform1f(u.E, S.fresh ? 0 : 1); S.fresh = 1; m = S.sheets[1]; gl.bindTexture(gl.TEXTURE_2D, S.sheets[0].t); gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.drawArrays(gl.TRIANGLES, 0, 3); S.sheets.reverse(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(S.show.prog); u = S.show.u; gl.uniform2f(u.D, 1 / w, 1 / h); gl.uniform3fv(u.C, x.colors(6)); gl.bindTexture(gl.TEXTURE_2D, S.sheets[0].t); gl.drawArrays(gl.TRIANGLES, 0, 3);
    g.imageSmoothingQuality = 'high'; g.drawImage(x.view, 0, 0, W, H);
  },
  end: function (S) { if (S.gx) S.gx.end(); }
};
