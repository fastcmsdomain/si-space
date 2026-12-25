/* Avalanche: a snow slope breaks away under a blue winter sky and rolls down as a cloud of powder.
   The hand is the wind and steers the cloud, a tap breaks the slope at that spot. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.1,
  // Deep sky, sky at the horizon, shadow on snow, rock, sunlight.
  colors: ['#0F3F86', '#9CC6E6', '#7FA3D0', '#4A4340', '#FFF1D6'],
  bg: '#9cc6e6',

  music: { bpm: 70, root: 43.7, chords: [[0, 7, 12, 16], [2, 9, 12, 17], [-3, 4, 9, 12], [-5, 2, 7, 14]], lead: 'sine' },
  sound: {
    drone: { notes: [43.7, 65.4, 87.3], cut: 150, open: 8, gain: 0.17, wind: 2.8, q: 0.7 },
    tap: function (A, S, pan) {
      // The slab lets go with a dull crack, and only then comes the roar.
      A.noise({ filter: 'bandpass', cut: 900, q: 1.2, attack: 0.001, decay: 0.16, gain: 1, pan: pan, hall: 0.9 }); A.tone(180, { to: 44, attack: 0.001, decay: 0.3, gain: 0.6, pan: pan, hall: 0.8 });
      boom(A, pan, 0.8, 50); A.noise({ cut: 180, cutTo: 1300, attack: 1.6, decay: 4, gain: 0.8, wait: 0.2, hall: 0.6 });
    },
    live: natureLive
  },
  live: function (A, S, dt) {
    if ((S.howl = (S.howl || 0) - dt) <= 0) { S.howl = rand(1, 2.6); A.noise({ filter: 'bandpass', cut: rand(420, 900), cutTo: rand(300, 1200), q: 5, attack: 0.7, decay: 1.4, gain: 0.22, pan: rand(-0.8, 0.8), hall: 0.8 }); }
    var run = S.own[0] < 11.5 ? 1 - S.own[0] / 12 : 0;
    if (run > 0 && (S.roar = (S.roar || 0) - dt) <= 0) { S.roar = 0.4; A.noise({ cut: 160 + run * 900, attack: 0.3, decay: 0.7, gain: 0.25 + run * 0.6, pan: rand(-0.4, 0.4), hall: 0.4 }); }
    if (Math.random() < dt * 0.7) A.tone(rand(1900, 3400), { fm: 0.6, ratio: 2.7, attack: 0.002, decay: 0.6, gain: 0.018, pan: rand(-0.9, 0.9), hall: 1 });
  },

  // A: how far away the front is, where it runs, how thick it has grown, how white the air around the camera is.
  look: 'float hill(vec2 p){float z=p.y,rise=pow(max(z-1.6,0.),1.2)*.3;float e=abs(n2(p*.33+vec2(4.,1.))*2.-1.),g=abs(n2(p*.8+7.)*2.-1.),l=abs(n2(p*1.9+3.)*2.-1.);float a=smoothstep(2.5,9.,z);' +
    'float h=rise+(1.-e)*(1.-e)*2.3*a+(1.-g)*.5*(.2+a)+(1.-l)*.15*(.1+a);h-=exp(-pow((p.x-.15*sin(z*.6))/(.9+z*.1),2.))*.8*a;return h+(n2(p*.7)-.5)*.35*(1.-a);}' +
    'float fine(vec2 p){return hill(p)+(fbm(p*3.7)-.5)*.13*smoothstep(2.,8.,p.y)+(n2(p*vec2(9.,4.))-.5)*.016;}' +
    'float powder(vec3 p,float g){float z=p.z-A.x,w=.6+A.z*.85,x=p.x-A.y-.15*sin(p.z*.6);if(z<-.9)return 0.;float th=A.z*(1.7*smoothstep(-.8,.45,z)*exp(-max(z,0.)*.2)+.05);' +
    'float side=smoothstep(w*1.75,w*.35,abs(x));vec3 s=vec3(p.x*.95,p.y*1.05-T*.4,p.z*.95+T*.8);float n=abs(n3(s*1.5)*2.-1.)*.85+abs(n3(s*3.4+4.)*2.-1.)*.45+abs(n3(s*7.3+2.)*2.-1.)*.22+n3(s*15.)*.08;' +
    'float y=(p.y-g)/max(th*side,.02);y*=1.+.45*y;return smoothstep(0.,.22,n*1.15-y+.08)*step(.02,side*th);}' +
    'vec3 sky(vec3 d,vec3 L){float y=max(d.y,0.);vec3 c=mix(lin(C[1]),lin(C[0]),smoothstep(0.,.62,y));float g=max(dot(d,L),0.);c+=lin(C[4])*(pow(g,6.)*.18+pow(g,220.)*2.5);float cl=fbm(d.xz/(y+.12)*vec2(.7,1.6)+vec2(T*.02,0.));return mix(c,vec3(.95),smoothstep(.52,.8,cl)*.55*smoothstep(.02,.2,y));}' +
    'vec3 look(vec2 q){vec3 L=normalize(vec3(-.62,.62,.12)),o=vec3(P.x*.3,.95+P.y*.1,0),d=normalize(vec3(q.x+P.x*.05,q.y+.42,1.75));vec3 sun=lin(C[4]),sh=lin(C[2]),rk=lin(C[3]);vec3 c=sky(d,L);float far=40.,t=.4,pt=.4;bool hit=false;' +
    'for(int i=0;i<88;i++){vec3 p=o+d*t;float v=p.y-fine(p.xz);if(v<.002*t){hit=true;break;}if(t>26.||p.y>13.)break;pt=t;t+=max(v*.45,.01+.007*t);}' +
    'if(hit){for(int i=0;i<4;i++){float m=(t+pt)*.5;vec3 p=o+d*m;if(p.y<fine(p.xz))t=m;else pt=m;}far=t;vec3 p=o+d*t;float e=.008+.004*t,h=fine(p.xz);vec3 n=normalize(vec3(h-fine(p.xz+vec2(e,0.)),e,h-fine(p.xz+vec2(0.,e))));' +
    // Shadow: a few steps towards the sun.
    'float s=1.;for(int i=1;i<9;i++){vec3 r=p+L*(float(i)*float(i)*.045+.05);s=min(s,.5+(r.y-hill(r.xz))*5./float(i));}s=smoothstep(0.,1.,s);' +
    'float steep=smoothstep(.74,.5,n.y+(fbm(p.xz*4.)-.5)*.34);float gr=fbm(vec2(p.x*7.,p.y*17.));vec3 stone=rk*(.35+1.1*gr);vec3 snow=vec3(.86,.9,.96);float dif=max(dot(n,L),0.)*s;' +
    'vec3 am=sh*(.34+.28*n.y);c=mix(snow,stone,steep);c*=sun*dif*1.5+am;c+=sun*(1.-steep)*dif*pow(max(h1(floor(p.xz*220.)),0.),90.)*.8*exp(-t*.5);' +
    // Forest at the foot of the mountain gives the size away.
    'vec2 f=p.xz*vec2(26.,11.),fi=floor(f),ff=fract(f)-.5-(vec2(h1(fi),h1(fi+7.))-.5)*.5;float fr=smoothstep(.42,.6,n2(p.xz*1.1+2.))*smoothstep(2.3,1.2,p.y)*smoothstep(2.6,3.8,p.z)*smoothstep(.45,.95,abs(p.x-.15*sin(p.z*.6)));float tr=smoothstep(.5,.3,length(ff*vec2(1.25,.8))+.25*h1(fi+3.))*step(h1(fi+9.),fr*.9);c=mix(c,vec3(.02,.042,.036)+vec3(.09,.12,.1)*dif*smoothstep(.2,-.4,ff.x),tr*.92);' +
    'float ps=smoothstep(.02,.3,powder(p+L*.45,h));c*=1.-.45*ps;c=mix(c,lin(C[1])*.95,1.-exp(-t*t*.0011));}' +
    // The powder cloud: white where the sun reaches, blue in its own shadow.
    'if(A.z>.01){float a=max(.3,(A.x-1.)/d.z),b=min(min(far,(A.x+9.)/d.z),a+6.5),st=(b-a)/54.,al=1.;vec3 s=vec3(0.);float tt=a+st*h1(gl_FragCoord.xy+fract(T)*61.);if(b>a)for(int i=0;i<54;i++){if(al<.02||tt>b)break;vec3 p=o+d*tt;float g=hill(p.xz);' +
    'if(p.y<g+3.6){float v=powder(p,g);if(v>.01){vec3 r=p+L*.2,r2=p+L*.55;float k=powder(r,hill(r.xz))*.6+powder(r2,hill(r2.xz))*.7;float li=exp(-k*3.);vec3 m=mix(sh*vec3(.5,.56,.66),mix(sun,vec3(1.),.8)*1.35,li)*(.62+.45*clamp((p.y-g)/max(A.z,.1),0.,1.));float ab=1.-exp(-v*st*(7.+3./st*.05));s+=mix(m,lin(C[1])*.95,1.-exp(-tt*tt*.0011))*ab*al;al*=1.-ab;}}tt+=st;}c=c*al+s;}' +
    // Inside the cloud there is nothing but white.
    'float w=A.w*(.75+.35*fbm(q*1.6+vec2(T*1.3,-T*.4)));return mix(c,vec3(.74,.82,.92)*(.75+.5*fbm(q*2.4+vec2(T*2.,T*.3))),clamp(w,0.,.97));}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [8.5, 0, 0.75, 0]; S.run = 1; S.rest = 0; },
  think: function (S, dt) {
    var a = S.own;
    if (S.run) {
      // It gathers speed and size on the way down.
      a[0] -= dt * (0.36 + (12 - Math.max(0, a[0])) * 0.06) * (0.8 + S.rage * 0.6); a[2] += (0.6 + (12 - Math.max(0, a[0])) * 0.075 + S.rage * 0.25 - a[2]) * dt * 1.2;
      a[1] += (S.look[0] * 0.9 - a[1]) * dt * 0.5; S.shake = Math.max(S.shake, clamp(1 - a[0] / 7, 0, 1) * 0.55);
      if (a[0] < 1.6) a[3] = Math.min(1.25, a[3] + dt * 0.9);
      if (a[0] < -2.5) { S.run = 0; S.rest = 5; }
    } else {
      a[3] = Math.max(0, a[3] - dt * 0.34); a[2] = 0;
      if ((S.rest -= dt) < 0 && S.p.auto) VIZ.release(S, rand(-0.5, 0.5));
    }
    var most = S.preview ? 30 : 150;
    while (S.bits.length < most) S.bits.push({ x: rand(-1.7, 1.7), y: rand(-1.6, 1.6), z: rand(0.3, 1), o: rand(0, TAU) });
    var wind = S.look[0] * 0.7 + 0.15 + a[3] * 1.6;
    S.bits.forEach(function (b) { b.o += dt * 2; b.x += (wind + Math.sin(b.o) * 0.12) * dt * b.z; b.y -= (0.16 + a[3] * 0.25) * dt * b.z; if (b.y < -1.6) b.y = 1.6; if (b.x > 1.7) b.x = -1.7; if (b.x < -1.7) b.x = 1.7; });
  },
  release: function (S, x) { S.run = 1; S.own[0] = 11; S.own[1] = x; S.own[2] = 0.3; },
  // While one avalanche is still far away a tap makes it larger; otherwise the slope breaks again.
  strike: function (S, x) { S.shake = 0.6; if (S.run && S.own[0] > 3) { S.own[2] = Math.min(1.9, S.own[2] + 0.55); S.own[1] = mix(S.own[1], x * 1.6, 0.4); } else if (!S.run) VIZ.release(S, clamp(x * 1.6, -1.6, 1.6)); },
  over: function (S, g) {
    S.bits.forEach(function (b) { var q = toScreen(S, b.x, b.y), s = b.z * b.z * S.unit / 330; g.fillStyle = 'rgba(255,255,255,' + (0.28 + 0.5 * b.z * b.z).toFixed(2) + ')'; g.beginPath(); g.arc(q[0], q[1], s, 0, TAU); g.fill(); });
  }
};
