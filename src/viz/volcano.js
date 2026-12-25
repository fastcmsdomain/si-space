/* Volcano: a mountain wakes at dusk. The hand turns the camera and stirs the magma, a tap sets off an eruption. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.12,
  // Rock, ash, dusk at the horizon, lava, white-hot lava.
  colors: ['#15131A', '#6A5F63', '#B5573F', '#FF4A12', '#FFD27A'],
  bg: '#0e0b12',

  music: { bpm: 72, root: 34.6, chords: [[0, 7, 12, 13], [0, 6, 12, 15], [1, 8, 13, 17], [-2, 5, 10, 13]], lead: 'triangle' },
  sound: {
    drone: { notes: [34.6, 51.9, 69.2], cut: 100, open: 10, gain: 0.28, wind: 1.6, q: 1.4 },
    tap: function (A, S, pan) {
      boom(A, pan, 1.15, 48); A.kick(0, 0.9, 110);
      for (var i = 0; i < 10; i++) A.noise({ filter: 'bandpass', cut: rand(200, 1100), q: 2, attack: 0.002, decay: rand(0.06, 0.25), gain: rand(0.2, 0.6), wait: 0.5 + rand(0, 2.2), pan: rand(-0.8, 0.8), hall: 0.6 });
    },
    live: natureLive
  },
  // The ground growls, lava bubbles.
  live: function (A, S, dt) {
    if ((S.growl = (S.growl || 0) - dt) <= 0) { S.growl = rand(1.5, 4); A.tone(rand(30, 46), { to: rand(24, 34), type: 'sawtooth', cut: 130, attack: 0.5, decay: 1.8, gain: 0.3 + S.rage * 0.3, pan: rand(-0.5, 0.5), hall: 0.5 }); }
    if (Math.random() < dt * (1.5 + S.rage * 4)) A.tone(rand(90, 200), { to: rand(220, 420), attack: 0.01, decay: 0.09, gain: 0.09, pan: rand(-0.8, 0.8), hall: 0.5 });
  },

  // A: wind at the top of the column, how hard it is blowing out, age of the last blast, position of the lightning.
  look: 'float ground(vec2 p){vec2 c=p-vec2(0.,12.);float r=length(c),a=atan(c.x,-c.y);float rid=n2(vec2(a*3.2+9.,r*.35))*.6+n2(vec2(a*7.5+4.,r*.8))*.4;' +
    'float h=5.*exp(-r*.36)-.62*smoothstep(.62,.1,r);h-=(1.-abs(rid*2.-1.))*.36*smoothstep(.3,2.2,r)*smoothstep(9.,3.,r);' +
    'return h+(fbm(p*.75+3.)-.5)*.62*smoothstep(.4,3.,r)+(n2(p*5.)-.5)*.07+(n2(p*13.)-.5)*.026;}' +
    // Rivers of lava in the gullies, and cracks in the plain.
    'float lava(vec2 p,float h){vec2 c=p-vec2(0.,12.);float r=length(c),a=atan(c.x,-c.y);float b=a+.16*(n2(vec2(r*1.3,2.))-.5)+.07*(n2(vec2(r*4.,7.))-.5);float w=.022+.1/(r+.8);float len=3.+5.*G;' +
    'float m=0.;m=max(m,smoothstep(w,w*.2,abs(b+.05)));m=max(m,smoothstep(w,w*.2,abs(b-.62))*.9);m=max(m,smoothstep(w*.8,w*.15,abs(b+.78))*.85);m=max(m,smoothstep(w*.6,.0,abs(b+.36+.05*r))*.8);' +
    'm*=smoothstep(len+1.5,len*.55,r+(n2(vec2(a*20.,1.))-.5)*2.);m*=.62+.75*n2(vec2(a*42.,r*2.3-T*1.1));' +
    'float k=abs(fbm(p*1.1+vec2(2.,5.))-.47);float cr=smoothstep(.034,.0,k)*smoothstep(8.6,4.5,p.y)*smoothstep(.62,.35,h)*(.45+.8*n2(p*2.3+T*.16));return max(m,cr*(.45+.7*G));}' +
    'vec3 glow(float v){return mix(lin(C[3])*1.5*smoothstep(0.,.5,v),lin(C[4])*2.4,smoothstep(.5,1.05,v));}' +
    'float ash(vec3 p){float h=(p.y-4.05)/3.4;if(h<0.)return 0.;vec2 c=p.xz-vec2(A.x*h*h*1.5,12.);float r=length(c),w=.34+1.05*pow(h,.7)+1.5*smoothstep(.55,1.5,h)+.3*A.y;vec3 s=vec3(c.x,p.y*.8-T*(.5+.4*A.y),c.y);' +
    'float n=n3(s*1.25)*.5+n3(s*2.7+1.)*.28+n3(s*5.8+3.)*.15+n3(s*12.)*.07;return smoothstep(.0,.26,(1.-r/w)*.6+(n-.5)*1.5+.03);}' +
    'vec3 look(vec2 q){vec3 o=vec3(P.x*1.1,1.05+P.y*.12,0),d=normalize(vec3(q.x-P.x*.1,q.y+.36,1.85));o.y=max(o.y,ground(o.xz)+.45);vec3 rk=lin(C[0]),as=lin(C[1]),dk=lin(C[2]),lv=lin(C[3]);' +
    'float y=max(d.y,0.);vec3 c=mix(dk*vec3(.2,.24,.36),vec3(.010,.014,.032),smoothstep(0.,.3,y));c+=(dk*.55+lv*.05)*exp(-y*13.);float cl=fbm(vec2(d.x*2.2/(y+.3)+T*.01,3./(y+.25)));c=mix(c,mix(as*.045,dk*.3,exp(-y*6.)),smoothstep(.45,.75,cl)*.75);' +
    'c+=vec3(.8,.85,1.)*step(.9982,h1(floor(q*230.)))*smoothstep(.25,.6,y)*(1.-smoothstep(.4,.6,cl))*.6;float vent=1.+.25*sin(T*9.)*sin(T*5.3)+A.y*2.2;float far=60.;' +
    'float t=.3,pt=.3;bool hit=false;for(int i=0;i<84;i++){vec3 p=o+d*t;float v=p.y-ground(p.xz);if(v<.003*t){hit=true;break;}if(t>24.||p.y>5.3&&d.y>0.)break;pt=t;t+=max(v*.5,.01+.008*t);}' +
    'if(hit){for(int i=0;i<4;i++){float m=(t+pt)*.5;vec3 p=o+d*m;if(p.y<ground(p.xz))t=m;else pt=m;}far=t;vec3 p=o+d*t;float e=.01+.005*t,h=ground(p.xz);vec3 n=normalize(vec3(h-ground(p.xz+vec2(e,0.)),e,h-ground(p.xz+vec2(0.,e))));' +
    'float sp=fbm(p.xz*7.);vec3 b=rk*(.5+1.3*sp);c=b*(dk*1.5*max(dot(n,normalize(vec3(-.8,.35,.3))),0.)+vec3(.2,.23,.42)*(.4+.6*n.y));vec3 vl=vec3(0.,5.3,12.)-p;float vd=length(vl);c+=b*lv*16.*vent*max(dot(n,vl/vd)+.3,0.)/(1.+vd*vd*.4);' +
    'c+=b*F*vec3(.7,.75,1.)*2.5*max(n.y,0.);float l=lava(p.xz,h),l2=lava(p.xz+vec2(.16,.1),h)+lava(p.xz-vec2(.16,-.1),h);c+=b*lv*3.2*l2;float cool=smoothstep(.35,.7,n2(p.xz*9.-vec2(0.,T*.12)));l*=1.-.55*cool;c=mix(c,vec3(.01),smoothstep(.05,.25,l)*.6)+glow(l*1.15)*smoothstep(.06,.3,l);' +
    'c=mix(c,mix(dk*vec3(.16,.17,.24),lv*.09,exp(-p.y*1.1)*G),1.-exp(-t*t*.0042));}' +
    // Glare of the crater.
    'vec3 vp=vec3(0.,4.62,12.)-o;vec2 vq=vec2(dot(vp,vec3(1.,0.,0.)),vp.y)/vp.z*1.85+vec2(P.x*.1,-.36);float gd=length((q-vq)*vec2(1.,1.25));c+=lv*vent*.0075/(gd*gd+.006)*smoothstep(-.12,.05,q.y-vq.y+.05)+lv*vent*.02*exp(-gd*2.2);' +
    // The ash column, lit from below by the vent and from within by lightning.
    'float zc=12.-o.z,b=zc/d.z,st=6./44.,al=1.;vec3 s=vec3(0.);float tt=b-3.+st*h1(gl_FragCoord.xy+fract(T)*61.);if(d.y>.08)for(int i=0;i<44;i++){if(tt>far||al<.02)break;vec3 p=o+d*tt;float v=ash(p);if(v>.01){float k=ash(p+vec3(-.24,.2,-.12));' +
    'float hh=p.y-4.2;vec3 m=as*(.05+.75*exp(-k*2.6))*mix(dk*1.7,vec3(.4,.38,.5),smoothstep(0.,3.4,hh));m+=lv*vent*1.1*exp(-hh*.95)*(.25+.75*exp(-ash(p-vec3(0.,.3,0.))*1.6));vec3 lp=p-vec3(A.w,6.1+.6*sin(A.w*9.),11.6);m+=F*vec3(.65,.6,1.)*3./(.25+dot(lp,lp)*2.);float ab=1.-exp(-v*st*11.);s+=m*ab*al;al*=1.-ab;}tt+=st;}c=c*al+s;' +
    // Fine ash in the air.
    'return c+lv*.012*vent*exp(-abs(q.y-vq.y)*1.5);}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [0, 0.2, 9, 0]; S.arcs = []; S.next = 2; },
  // Where the crater is on the screen, in the shader's coordinates.
  vent: function (S) { return [-S.look[0] * 1.1 / 12 * 1.85 + S.look[0] * 0.1, (4.55 - 1.05 - S.look[1] * 0.12) / 12 * 1.85 - 0.36]; },
  think: function (S, dt) {
    var a = S.own, v = VIZ.vent(S), n;
    a[0] += (S.look[0] * 0.9 + 0.35 - a[0]) * dt * 0.5; a[1] += (0.1 + S.rage * 0.35 - a[1]) * dt * 0.7;
    for (n = (S.preview ? 8 : 34) * (0.3 + a[1]) * dt; n > 0; n--) if (Math.random() < n) VIZ.bomb(S, v, 0.75 + a[1] * 0.4);
    S.bits = S.bits.filter(function (b) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= dt * 0.62; return b.t < b.life && b.y > v[1] - b.drop; });
    S.arcs = S.arcs.filter(function (q) { return (q.t += dt) < 0.32; });
    if ((S.next -= dt * (0.4 + S.rage)) < 0 && !S.calm) { S.next = rand(1.6, 4.5); VIZ.spark(S, v); }
  },
  bomb: function (S, v, k) { S.bits.push({ x: v[0] + rand(-0.03, 0.03), y: v[1], vx: rand(-0.24, 0.24) * k, vy: rand(0.25, 0.78) * k, t: 0, life: rand(1.2, 3), s: rand(0.5, 1.8), drop: rand(0.05, 0.4) }); },
  spark: function (S, v) {
    var x = v[0] + rand(-0.1, 0.18), y = v[1] + rand(0.22, 0.5), a = toScreen(S, x, y), b = toScreen(S, x + rand(-0.2, 0.2), y + rand(-0.24, -0.08));
    S.own[3] = (x - v[0]) * 6.5; S.flash = Math.max(S.flash, 0.75); S.arcs.push({ t: 0, list: [boltPath(a[0], a[1], b[0], b[1], 0.3)] });
    if (S.snd && !S.preview) S.snd.noise({ cut: 1800, cutTo: 90, attack: 0.004, decay: 1.4, gain: 0.3, wait: 0.25, pan: rand(-0.4, 0.4), hall: 0.9 });
  },
  strike: function (S) { var v = VIZ.vent(S), n = S.preview ? 25 : 130; S.own[1] = 1.25; S.shake = 1; while (n--) VIZ.bomb(S, v, rand(0.9, 1.7)); VIZ.spark(S, v); },
  over: function (S, g) {
    var U = S.unit; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    S.bits.forEach(function (b) {
      var q = toScreen(S, b.x, b.y), r = toScreen(S, b.x - b.vx * 0.03, b.y - b.vy * 0.03), k = clamp(1 - b.t / b.life, 0, 1);
      g.strokeStyle = S.col(0.75 + 0.25 * k * k, 0.25 + 0.75 * k); g.lineWidth = b.s * U / 460 * (0.5 + k * 0.6); g.beginPath(); g.moveTo(r[0], r[1]); g.lineTo(q[0], q[1] + 0.1); g.stroke();
    });
    S.arcs.forEach(function (a) { a.list.forEach(function (l) { lightning(g, l, (1 - a.t / 0.32) * 0.9, U / 900); }); });
    g.globalCompositeOperation = 'source-over';
  }
};
