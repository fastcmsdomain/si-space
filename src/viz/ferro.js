/* Ferro: magnetic liquid on a lab table. Every finger is a magnet; the black mirror climbs towards it and grows spikes. */
var VIZ = {
  multi: true,
  gl: true,
  colors: ['#FF5A1F', '#FF2E9A', '#5A3DFF', '#00C2D8'],
  bg: '#E8E5EF',
  flat: true,
  glow: 0,

  // Dark ambient, 60 beats a minute: a sub that breathes and bowed metal. The closer the magnets, the more it bristles.
  chords: [[55, 110, 130.8, 164.8], [51.9, 103.8, 130.8, 155.6], [43.7, 87.3, 130.8, 174.6], [49, 98, 123.5, 146.8]],
  sound: {
    bpm: 60,
    drone: { notes: [41.2, 55, 58.3], cut: 110, open: 12, gain: 0.26, q: 6 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 5) % 4], s = n % 16, L = S.level;
      if (n % 32 === 0) A.chord(c, { cut: 260 + S.grip * 1500, cutTo: 180, q: 3, attack: 2.4, decay: 6.5, gain: 0.06, wait: w, hall: 1, dry: 0.5, fat: 14 });
      if (L > 1.5 && (s === 0 || s === 9)) A.tone(c[0], { to: c[0] * 0.98, attack: 0.05, decay: 2.2, gain: 0.55, wait: w, hall: 0.1 });
      if (L > 2.4 && s % 8 === 4) A.tone(c[1 + (n >> 3) % 3] * 6.02, { fm: 2.2, ratio: 1.41, attack: 0.3, decay: 2.4, gain: 0.035, wait: w, pan: Math.sin(n) * 0.9, hall: 1, echo: 0.6 });
      if (L > 3.2 && [0, 5, 7, 11, 14].indexOf(s) >= 0) A.noise({ filter: 'bandpass', cut: 5200 + (s * 311) % 2600, q: 9, attack: 0.001, decay: 0.04, gain: 0.3, wait: w, pan: s % 2 ? 0.6 : -0.6, hall: 0.4, echo: 0.3 });
      if (L > 4.2 && (s === 0 || s === 6 || s === 13)) A.kick(w, 0.6, 80);
    },
    tap: function (A, S, pan) {
      // A thick drop, and a ring of steel.
      A.tone(420, { to: 90, glide: 0.4, attack: 0.002, decay: 0.16, gain: 0.5, pan: pan, hall: 0.3 }); A.tone(700, { to: 1500, attack: 0.01, decay: 0.06, gain: 0.12, wait: 0.12, pan: pan, hall: 0.5 });
      A.tone([220, 277, 330, 392, 466][S.slot] * 2.76, { fm: 1.6, ratio: 1.41, attack: 0.002, decay: 2.2, gain: 0.07, pan: pan, hall: 1, echo: 0.4 });
    },
    burst: function (A, S, k) {
      A.tone(140, { to: 30, attack: 0.003, decay: 1.6, gain: 0.9 * k, hall: 0.5 });
      for (var i = 0; i < 12; i++) A.tone(rand(300, 900), { to: rand(80, 200), attack: 0.002, decay: 0.12, gain: 0.18 * k, wait: 0.04 + i * 0.045, pan: rand(-0.9, 0.9), hall: 0.5 });
      A.tone(1244, { fm: 3, ratio: 1.41, attack: 0.002, decay: 3, gain: 0.08 * k, hall: 1, echo: 0.5 });
    },
    live: function (A, S) {
      A.shape(0.08 + S.energy * 0.45 + S.grip * 0.5, 1 + S.grip * 0.2);
      if (S.every(70)) A.tone(rand(1800, 3600), { fm: 1.2, ratio: 1.41, attack: 0.001, decay: 0.09, gain: 0.045, pan: S.pan(S.p.x), hall: 0.6 });
    }
  },

  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.shock = 0; S.flat = new Float32Array(40); S.drops = [];
    for (var i = 0; i < 10; i++) S.drops.push({ x: S.W / 2 + rand(-1, 1) * S.unit * 0.3, y: S.H / 2 + rand(-1, 1) * S.unit * 0.3, vx: 0, vy: 0, r: i < 5 ? rand(0.15, 0.19) : rand(0.07, 0.12), s: 0.4, n: rand(0, 99) });
  },
  build: function (S) {
    var x = S.gx = makeGL(S); if (!x) { S.gx = false; return; }
    S.prog = x.program('attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}',
      'uniform vec4 B[10];uniform vec2 R;uniform float T,K;uniform vec3 C[4];' +
      // One spike per cell of a honeycomb.
      'float comb(vec2 p){vec2 s=vec2(1,1.732),a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;float d=min(dot(a,a),dot(b,b));return max(0.,1.-sqrt(d)*1.75);}' +
      'vec2 body(vec2 p){float f=0.,s=0.;for(int i=0;i<10;i++){vec2 d=p-B[i].xy;float q=dot(d,d)/(B[i].z*B[i].z),e=exp(-q*1.5);f+=e;s+=B[i].w*exp(-q*.95);}return vec2(f,s);}' +
      'float high(vec2 p){vec2 f=body(p);float k=comb(p*K+vec2(sin(T*.31)*1.6+T*.12,cos(T*.27)*1.6)+.25*vec2(sin(p.y*9.+T),cos(p.x*9.-T)));k=pow(k,1.5);k=k<.62?k:.62+.2*(1.-exp((.62-k)/.2));float F=f.x+min(f.y,1.6)*(k-.28)*.5;float h=F-.42;return h<=0.?h:sqrt(h)*.13+min(f.y,1.8)*k*.155*smoothstep(0.,.3,h);}' +
      'vec3 pal(float t){t=clamp(t,0.,1.)*3.;return t<1.?mix(C[0],C[1],t):t<2.?mix(C[1],C[2],t-1.):mix(C[2],C[3],t-2.);}' +
      // The studio reflected in the liquid: two white softboxes, a coloured strip and a dark ceiling.
      'vec3 room(vec3 r){vec3 c=vec3(.015,.012,.03);c+=vec3(1.)*smoothstep(.3,.36,r.y)*smoothstep(.8,.7,r.y)*smoothstep(.6,.5,abs(r.x+.1))*1.1;c+=vec3(.75,.8,.95)*smoothstep(-.52,-.46,r.x)*smoothstep(-.3,-.36,r.x)*smoothstep(.95,.7,abs(r.y))*.95+vec3(.9,.92,1.)*smoothstep(.34,.38,r.x)*smoothstep(.5,.46,r.x)*smoothstep(.95,.7,abs(r.y))*.55;' +
      'float a=atan(r.y,r.x)/6.2832+.5;c+=pal(abs(fract(a+.1)*2.-1.))*smoothstep(.66,1.,length(r.xy))*.62*smoothstep(.05,.6,abs(r.x));c+=pal(r.x+.5)*smoothstep(-.18,-.3,r.y)*smoothstep(-.6,-.42,r.y)*.14*smoothstep(.5,.2,abs(r.x))+vec3(.5,.52,.62)*smoothstep(-.5,-.56,r.y)*smoothstep(-.75,-.68,r.y)*smoothstep(.45,.35,abs(r.x-.1));return c;}' +
      // The table is seen at a slant, so a spike hides what stands behind it: walk down the line of sight until it meets the liquid.
      'void main(){vec2 p=(gl_FragCoord.xy*vec2(1,-1)+vec2(0,R.y))/min(R.x,R.y);const float L=.85;vec2 far=body(p-vec2(.03,.05)),q=p;float h=0.,z=.42,hit=0.;' +
      'if(body(p).x+body(p+vec2(0,.16)).x+body(p+vec2(0,.32)).x>.02){for(int i=0;i<30;i++){h=high(p+vec2(0,z*L));if(h>z){hit=1.;break;}z-=.0142;if(z<.0005)break;}' +
      'if(hit>.5){float up=z+.0142;for(int i=0;i<5;i++){float m=(z+up)*.5;if(high(p+vec2(0,m*L))>m)z=m;else up=m;}q=p+vec2(0,z*L);h=high(q);}}' +
      'float shade=smoothstep(.05,.75,far.x),a=shade*.5;vec3 col=mix(vec3(.12,.08,.2),pal(p.x*.7),.25)*a;const float e=.0025;' +
      'if(hit>.5){vec2 g=vec2(high(q+vec2(e,0))-high(q-vec2(e,0)),high(q+vec2(0,e))-high(q-vec2(0,e)))/(2.*e);vec3 n=normalize(vec3(-g*.8,1.)),v=normalize(vec3(0,L,1)),r=reflect(-v,n);float f=.5+.5*pow(1.-max(dot(n,v),0.),3.);' +
      'vec3 m=room(vec3(r.x,-r.y,r.z))*f;m+=vec3(1)*pow(max(dot(n,normalize(vec3(-.35,-.1,1.))),0.),90.);col=m*(.55+.45*smoothstep(0.,.12,h));a=1.;}' +
      'gl_FragColor=vec4(col,a);}', 'B R T K C');
    if (!S.prog) { S.gx = false; return; }
    x.screen();
  },
  tap: function (S, x, y) {
    S.shock = 1;
    S.drops.forEach(function (o) { var dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) + 20, k = S.unit * S.unit * 0.75 / (d + S.unit * 0.12); o.vx += dx / d * k; o.vy += dy / d * k; });
  },
  burst: function (S, x, y, k) { S.shock = 1.8 * k; S.drops.forEach(function (o) { var a = rand(0, TAU), v = S.unit * rand(1.6, 4.2) * k; o.vx += Math.cos(a) * v; o.vy += Math.sin(a) * v; }); },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, t = S.t, list = S.f.filter(function (f) { return !f.gone; }), calm = S.calm ? 0.3 : 1;
    S.shock *= Math.exp(-dt * 2.2);
    S.drops.forEach(function (o, i) {
      var ax = 0, ay = 0, near = 0;
      if (list.length) {
        // Large drops belong to a finger each; small ones run to whichever is closest, and change their mind.
        var f = list[i % list.length];
        if (i > 4) list.forEach(function (q) { if (Math.hypot(q.x - o.x, q.y - o.y) + Math.sin(t + o.n + q.slot * 2) * U * 0.12 < Math.hypot(f.x - o.x, f.y - o.y)) f = q; });
        var wob = i < list.length ? 0.02 : 0.11 + (i % 3) * 0.05, a = t * (0.8 + (i % 4) * 0.35) * (i % 2 ? 1 : -1) + o.n, tx = f.x + Math.cos(a) * U * wob * (1 - S.grip), ty = f.y + Math.sin(a) * U * wob * (1 - S.grip);
        if (S.grip > 0.02) { tx = mix(tx, S.cx + Math.cos(a) * U * 0.05, S.grip); ty = mix(ty, S.cy + Math.sin(a) * U * 0.05, S.grip); }
        ax = (tx - o.x) * 34; ay = (ty - o.y) * 34; near = Math.exp(-Math.pow(Math.hypot(f.x - o.x, f.y - o.y) / (U * 0.2), 2)) * f.on;
      }
      var drag = Math.exp(-dt * 5.5); o.vx = (o.vx + ax * dt * calm) * drag; o.vy = (o.vy + ay * dt * calm) * drag; o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.x < 0 || o.x > W) { o.vx *= -0.7; o.x = clamp(o.x, 0, W); } if (o.y < 0 || o.y > H) { o.vy *= -0.7; o.y = clamp(o.y, 0, H); }
      o.s += (near * (0.75 + 0.25 * Math.sin(t * 2.3 + o.n)) + S.shock * 0.7 + S.grip * 0.35 - o.s) * (1 - Math.exp(-dt * 9));
      var b = S.flat; b[i * 4] = o.x / U; b[i * 4 + 1] = o.y / U; b[i * 4 + 2] = o.r * (1 + 0.05 * Math.sin(t * 3 + o.n) + S.pulse * 0.03); b[i * 4 + 3] = o.s;
    });
    g.clearRect(0, 0, W, H);
    if (!S.gx && S.gx !== false) VIZ.build(S);
    var x = S.gx; if (!x || x.lost) return;
    var gl = x.gl, u = S.prog.u, dpr = Math.min(g.canvas.width / W, Math.sqrt((S.preview ? 1.2e5 : 6e5) / (W * H))); x.size(W * dpr, H * dpr);
    gl.viewport(0, 0, x.view.width, x.view.height); gl.useProgram(S.prog.prog);
    gl.uniform4fv(u.B, S.flat); gl.uniform2f(u.R, x.view.width, x.view.height); gl.uniform1f(u.T, t); gl.uniform1f(u.K, 13 - S.grip * 3); gl.uniform3fv(u.C, x.colors(4));
    gl.drawArrays(gl.TRIANGLES, 0, 3); g.imageSmoothingQuality = 'high'; g.drawImage(x.view, 0, 0, W, H);
  },
  end: function (S) { if (S.gx) S.gx.end(); }
};
