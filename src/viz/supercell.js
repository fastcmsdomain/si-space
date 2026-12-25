/* Supercell: a tornado crosses an open plain under a turning storm. The hand leads the funnel, a tap calls down lightning. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.1,
  // Cloud shadow, cloud light, the gap at the horizon, dust, fields.
  colors: ['#1B2326', '#8E9A97', '#E8C27A', '#7A5B3C', '#8A7A3E'],
  bg: '#12181a',

  music: { bpm: 84, root: 36.7, chords: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [0, 7, 14, 15]] },
  sound: {
    drone: { notes: [36.7, 55, 73.4], cut: 120, open: 9, gain: 0.24, wind: 2.6, q: 1.2 },
    tap: function (A, S, pan) {
      A.noise({ filter: 'highpass', cut: 1800, attack: 0.001, decay: 0.12, gain: 0.8, pan: pan, hall: 0.6 });
      for (var i = 0; i < 5; i++) A.noise({ cut: 2600 - i * 420, cutTo: 200, attack: 0.002, decay: 0.12, gain: 0.5, wait: 0.03 + i * rand(0.03, 0.08), pan: pan, hall: 0.7 });
      boom(A, pan, 1, 55);
    },
    live: natureLive
  },
  // The funnel roars, and now and then something heavy is torn loose.
  live: function (A, S, dt) {
    if ((S.gust = (S.gust || 0) - dt) > 0) return; S.gust = rand(0.5, 1.4) / (0.6 + S.rage);
    A.noise({ filter: 'bandpass', cut: rand(140, 420), cutTo: rand(90, 700), q: 1.6, attack: 0.6, decay: 1.6, gain: 0.3 + S.rage * 0.5, pan: clamp(S.own[0] / 4, -0.8, 0.8), hall: 0.5 });
    if (Math.random() < S.rage * 0.4) A.tone(rand(90, 240), { fm: 2.4, ratio: 1.47, attack: 0.002, decay: 0.5, gain: 0.1, pan: rand(-0.8, 0.8), hall: 0.9 });
  },

  look: 'vec2 ax(float y){return A.xy+vec2(sin(y*.9+T*.45)*.3,cos(y*1.2+T*.38)*.22)*(1.-y*.27);}' +
    // Funnel and the skirt of dust around its foot. x: density, y: how much of it is earth.
    'vec2 den(vec3 p){float h=clamp(p.y/3.4,0.,1.);vec2 e=p.xz-ax(p.y);float r=length(e),w=.13+.16*G+.2*h*h+2.3*pow(h,7.);' +
    'vec3 s=vec3(rot(T*2.6-p.y*1.7)*e*(1.1/(.35+w*.6)),p.y*1.25-T*.35);float n=n3(s*2.1)*.55+n3(s*4.7)*.3+n3(s*10.)*.15-.5;' +
    'float f=smoothstep(w,w*.45,r+n*(.16+w*.75));float b=.75+G*.9,y=p.y/(.62+.5*G);vec3 z=vec3(rot(T*1.3)*e*1.6,p.y*2.6-T*.8);' +
    'float m=n3(z)*.55+n3(z*2.3)*.3+n3(z*5.1)*.15;float d=smoothstep(1.,.25,length(vec2(r/b,y))+(m-.45)*2.3)*smoothstep(-.02,.1,p.y+(m-.5)*.12);return vec2(max(f,d*.75),d/(f+d+.01));}' +
    'float deck(vec2 p){vec2 e=p-A.xy;float r=length(e);e=rot(3.6*exp(-r*.16)+T*.045)*e;return fbm(e*.42+3.)*.7+fbm(e*vec2(1.3,.9)+T*.02)*.3;}' +
    'vec3 look(vec2 q){vec3 o=vec3(0,.2,0),d=normalize(vec3(q.x+P.x*.06,q.y+.3+P.y*.05,1.75));' +
    'vec3 dk=lin(C[0]),lt=lin(C[1]),gap=lin(C[2]),dirt=lin(C[3]),crop=lin(C[4]);vec3 L=normalize(vec3(.75,.22,.5));' +
    'float warm=smoothstep(-.9,.9,d.x);vec3 hor=mix(lt*.3,gap*.95,warm);vec3 c;float far;' +
    'if(d.y>0.){float t=(3.3-o.y)/max(d.y,.015);vec2 p=o.xz+d.xz*t;far=t;float k=deck(p),k2=deck(p+L.xz*.8);' +
    'vec3 cl=mix(dk*.35,lt*.36,smoothstep(.3,.75,k));cl*=1.+(k-k2)*3.;cl=mix(cl,cl*vec3(.78,1.02,.86),.7);' +
    'float r=length(p-A.xy);cl*=.42+.58*smoothstep(1.,9.,r);cl+=gap*.3*smoothstep(12.,34.,t)*warm*k;' +
    'cl+=F*vec3(.75,.85,1.1)*smoothstep(.35,.75,k)*2.2*exp(-abs(d.x-K.x*.5)*1.6);c=mix(cl,hor,1.-exp(-t*.028));' +
    // Curtains of rain in the distance.
    'float rn=n2(vec2(d.x*26.+T*.2,d.y*1.3+T*.9))*n2(vec2(d.x*4.-T*.03,3.));c=mix(c,dk*1.6+lt*.06,rn*.85*smoothstep(.42,.02,d.y)*smoothstep(.35,-.5,d.x));}' +
    'else{float t=-o.y/min(d.y,-.0012);vec3 p=o+d*t;far=t;vec2 g=p.xz;float w=n2(g*vec2(1.2,.5)+vec2(T*1.6,0.))*.6+n2(g*3.+vec2(T*3.,0.))*.4;' +
    'float s=fbm(g*vec2(9.,5.)),field=smoothstep(.42,.58,n2(g*vec2(.35,.16)+4.));float bl=n2(vec2(d.x/-d.y*70.,-1./d.y*2.4))*.6+n2(vec2(d.x/-d.y*160.,-1./d.y*5.))*.4;s=mix(s,bl,.5*exp(-t*.12));vec3 base=mix(crop,crop*vec3(.55,.72,.42),field);' +
    'c=base*(.05+.5*s*s+.3*w*w*s);c*=mix(.55,1.15,smoothstep(.35,.75,n2(g*.22-T*.06)));' +
    // A road with a worn centre line.
    'float x=g.x+1.05-.02*g.y,ed=abs(x)+(s-.5)*.05;vec3 road=vec3(.055,.06,.062)*(.7+.6*n2(g*vec2(30.,8.)))+.05*hor;road=mix(road,vec3(.5,.37,.08),smoothstep(.022,.012,abs(x))*step(.42,fract(g.y*.55))*.8);' +
    'c=mix(c,dirt*.22,smoothstep(.5,.4,ed));c=mix(c,road,smoothstep(.36,.34,ed));' +
    'c*=1.-.5*exp(-length(g-A.xy)*.9);c+=F*.12*vec3(.7,.8,1.);c=mix(c,hor*.62,1.-exp(-t*.05));}' +
    // Telegraph poles and sagging wires along the road.
    'float tp=(-.52-o.x)/d.x;if(d.x<0.&&tp>0.&&tp<far){vec3 p=o+d*tp;float s=mod(p.z,1.7),pole=min(s,1.7-s);float u=(s/1.7-.5);float aa=.0016*tp;' +
    'float m=smoothstep(.02+aa,.02,pole)*step(p.y,.92);m=max(m,smoothstep(.12+aa,.12,pole)*smoothstep(.012+aa,.01,abs(p.y-.85)));m=max(m,.75*smoothstep(.005+aa,.003,abs(p.y-.78-u*u*.4)));c=mix(c,mix(vec3(.012),hor*.5,1.-exp(-tp*.05)),m*step(p.y,1.));}' +
    // The funnel itself: light gathered step by step through turning dust.
    'vec2 a=A.xy-o.xz;float b=dot(a,d.xz)/dot(d.xz,d.xz),h=length(a-d.xz*b),rr=2.9;if(h<rr){float hw=sqrt(rr*rr-h*h)/length(d.xz),t=max(b-hw,.5),e=min(b+hw,far),st=(e-t)/46.;t+=st*h1(gl_FragCoord.xy+fract(T)*61.);float al=1.;vec3 s=vec3(0);' +
    'for(int i=0;i<46;i++){if(t>e||al<.02)break;vec3 p=o+d*t;if(p.y>3.35)break;vec2 v=den(p);if(v.x>.01){float sh=den(p+L*.22).x;float lit=exp(-sh*2.4);' +
    'vec3 m=mix(mix(dk*.55,lt*.75,lit),mix(dirt*.3,dirt*1.25+gap*.12,lit),v.y);m+=gap*.3*lit*warm;m+=F*vec3(.6,.7,.95)*(.25+lit*.6);float ab=1.-exp(-v.x*st*(9.+G*5.));s+=m*ab*al;al*=1.-ab;}t+=st;}' +
    's=mix(s,hor*.55*(1.-al),.22);c=c*al+s;}return c*1.1;}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [0, 9.5, 0, 0]; S.arcs = []; },
  think: function (S, dt) {
    S.own[0] += (S.look[0] * 3.6 - S.own[0]) * (1 - Math.exp(-dt * 0.9));
    S.arcs = S.arcs.filter(function (a) { return (a.t += dt) < 0.42; });
    var most = S.preview ? 26 : 90;
    while (S.bits.length < most) S.bits.push({ a: rand(0, TAU), r: rand(0.25, 1.5), y: Math.pow(Math.random(), 1.8) * 1.5, s: rand(0.6, 2.6), v: rand(1.8, 4), n: rand(0, TAU) });
    S.bits.forEach(function (b) { b.a += b.v * dt * (0.6 + S.rage); b.n += dt * 7; b.y += dt * 0.1; if (b.y > 1.6) b.y = 0; });
  },
  strike: function (S, x, y, px, py) {
    S.flash = 1; S.shake = 0.7;
    var foot = Math.max(py, S.H * 0.6);
    S.arcs.push({ t: 0, list: [boltPath(px + rand(-80, 80), -10, px, foot, 0.2), boltPath(px, foot * 0.45, px + rand(-160, 160), foot * 0.8, 0.26)] });
  },
  over: function (S, g) {
    var U = S.unit, base = S.own[1], i;
    // Boards, branches and straw circling the funnel.
    S.bits.forEach(function (b) {
      var z = base + Math.sin(b.a) * b.r, x = S.own[0] + Math.cos(b.a) * b.r, f = 1.75 / z, q = toScreen(S, x * f - S.look[0] * 0.06, (b.y - 0.2) * f - 0.3 - S.look[1] * 0.05), s = b.s * U / 760;
      g.fillStyle = Math.sin(b.a) > 0 ? 'rgba(34,29,24,.5)' : 'rgba(20,17,14,.9)';
      g.save(); g.translate(q[0], q[1]); g.rotate(b.n); g.fillRect(-s * 2, -s * 0.5, s * 4, s * Math.max(0.35, Math.abs(Math.sin(b.n)))); g.restore();
    });
    S.arcs.forEach(function (a) { var k = a.t < 0.1 ? 1 : (1 - a.t / 0.42); g.globalCompositeOperation = 'lighter'; a.list.forEach(function (l, n) { lightning(g, l, k * (n ? 0.5 : 1), U / 420); }); g.globalCompositeOperation = 'source-over'; });
  }
};
