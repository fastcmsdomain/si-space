/* Tsunami: a wall of water stands up behind a lighthouse. The hand moves the crest and draws the sea higher, a tap makes it break. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.12,
  // Deep water, water with light behind it, storm cloud, the low sun, foam.
  colors: ['#04181E', '#1F8A86', '#39464C', '#E9C48C', '#E6F1F0'],
  bg: '#0a1518',

  music: { bpm: 66, root: 32.7, chords: [[0, 7, 12, 16], [-3, 4, 9, 12], [-7, 0, 5, 9], [-5, 2, 7, 11]], lead: 'sine' },
  sound: {
    drone: { notes: [32.7, 49, 65.4], cut: 110, open: 9, gain: 0.24, wind: 3, q: 0.7 },
    tap: function (A, S, pan) {
      boom(A, pan, 1, 58);
      A.noise({ cut: 300, cutTo: 3800, attack: 0.5, decay: 1.2, gain: 0.9, pan: pan, hall: 0.6 });
      A.noise({ filter: 'highpass', cut: 2600, attack: 0.7, decay: 3.4, gain: 0.34, wait: 0.25, pan: -pan, hall: 0.8 });
    },
    live: natureLive
  },
  // Swell rolling past, gulls that have already left, and a fog horn.
  live: function (A, S, dt) {
    if ((S.roll = (S.roll || 0) - dt) <= 0) { S.roll = rand(1.6, 3.4); A.noise({ cut: rand(260, 700), cutTo: rand(900, 2200), attack: 1.1, decay: 2, gain: 0.3 + S.rage * 0.4, pan: rand(-0.8, 0.8), hall: 0.6 }); }
    if ((S.horn = (S.horn === undefined ? 5 : S.horn) - dt) <= 0) { S.horn = rand(17, 26); A.chord([98, 123.5], { cut: 420, attack: 0.3, decay: 2.4, gain: 0.05, hall: 1, dry: 0.3 }); }
  },

  // A: distance of the crest, its height, how much of it is breaking, where along the shore it is highest.
  look: 'float swell(vec2 p){float t=T*.7;return (n2(p*.55+vec2(0.,t*.5))-.5)*.34+(n2(p*1.35+vec2(t*.3,t*.8))-.5)*.16;}' +
    'float ripple(vec2 p){float t=T;return (n2(p*3.4+vec2(t*.5,t*1.1))-.5)*.075+(n2(p*8.+vec2(-t,t*1.7))-.5)*.032+(n2(p*19.+t*2.)-.5)*.011;}' +
    'float top(float x){float k=x-A.w;return A.y*(.72+.34*exp(-k*k*.09)+.16*(n2(vec2(x*.45+T*.05,3.))-.5)+.07*(n2(vec2(x*1.9-T*.1,9.))-.5));}' +
    // The crest leans forward: the higher the point, the closer to the camera its water is taken from.
    'float wave(vec3 p,out float u,out float h){h=top(p.x);float y=clamp(p.y/h,0.,1.3);u=p.z-A.x-1.1*sin(p.x*.22+.6)+y*y*y*1.25;float s=u<0.?exp(-u*u*(1.1-.35*y)):exp(-u*u*.05);return h*s;}' +
    'float sea(vec3 p){float u,h;float w=wave(p,u,h);return p.y-w-swell(p.xz)*(1.-.45*w/h)-ripple(vec2(p.x,p.z+p.y*1.2-w*.2));}' +
    'vec3 sky(vec3 d){vec3 st=lin(C[2]),su=lin(C[3]);float y=max(d.y,0.);vec2 p=d.xz/(y+.16);float a=fbm(p*.55+vec2(T*.02,0.)),b=fbm(p*.55+vec2(T*.02,0.)+vec2(.22,.12));' +
    'vec3 c=mix(st*.35,st*1.7,smoothstep(.28,.75,a))*(1.+(a-b)*3.2);float g=max(dot(d,normalize(vec3(.42,.2,1.))),0.);c+=su*(pow(g,7.)*.75+pow(g,60.)*1.4)*(.35+.9*smoothstep(.4,.7,a));' +
    'c=mix(c,mix(st*1.3,su*.8,pow(g,3.)),exp(-y*7.));return c+F*vec3(.7,.8,1.)*smoothstep(.3,.7,a);}' +
    'vec3 look(vec2 q){vec3 o=vec3(P.x*.25,.62+P.y*.08+swell(vec2(0.,0.))*.5,0),d=normalize(vec3(q.x+P.x*.04,q.y+.1,1.7));vec3 dp=lin(C[0]),tl=lin(C[1]),fo=lin(C[4]),su=lin(C[3]);vec3 L=normalize(vec3(.42,.26,1.));' +
    'float t=.35,pt=.35,v,pv=1.;bool hit=false;for(int i=0;i<96;i++){vec3 p=o+d*t;v=sea(p);if(v<.004*t){hit=true;break;}if(t>34.||p.y>5.5&&d.y>0.)break;pt=t;pv=v;t+=max(v*.42,.012+.006*t);}' +
    'vec3 c;float far=60.;if(!hit)c=sky(d);else{for(int i=0;i<4;i++){float m=(t+pt)*.5;if(sea(o+d*m)<0.)t=m;else pt=m;}far=t;vec3 p=o+d*t;vec2 e=vec2(.012+.004*t,0.);' +
    'vec3 n=normalize(vec3(sea(p+e.xyy)-sea(p-e.xyy),sea(p+e.yxy)-sea(p-e.yxy),sea(p+e.yyx)-sea(p-e.yyx)));float u,h;float w=wave(p,u,h),y=clamp(p.y/h,0.,1.2),face=smoothstep(.12,.45,w/h)*step(u,.6);' +
    'float fr=.03+.97*pow(1.-max(dot(n,-d),0.),5.);vec3 rf=reflect(d,n);rf.y=abs(rf.y);' +
    // Light comes through where the wall is thin, near the top.
    'float thin=face*smoothstep(.35,1.,y)*(.35+.65*pow(max(dot(d,L),0.),3.));vec3 body=dp*(.8+.8*max(n.y,0.))+tl*(.05+.13*max(dot(n,L),0.)+.1*face*y)+tl*thin*(1.1+su*.6);' +
    'c=mix(body,sky(rf),fr*.85);c+=su*pow(max(dot(rf,L),0.),90.)*1.3;' +
    // Foam: lace pulled up the face, a boiling crest, white water at the foot.
    'vec2 k=vec2(p.x*1.6,p.y*.75-T*.55+p.z*.35);k.x+=.35*(n2(k*1.7)-.5);float f1=n2(vec2(k.x*2.6,k.y*1.1))*.5+n2(vec2(k.x*6.,k.y*2.3))*.3+n2(vec2(k.x*14.,k.y*6.))*.2;float f2=abs(f1-.5)*2.;' +
    'float lace=smoothstep(.16,.02,f2)*(.25+.75*smoothstep(.35,.7,n2(k*.8+4.)));float br=n2(vec2(p.x*2.3,T*.7))*.22+n2(vec2(p.x*7.,T*1.6+p.y*3.))*.1;' +
    'float cr=smoothstep(.97-A.z*.42,1.06-A.z*.3,y+br*.75)*step(u,1.2);float ft=smoothstep(.34,.06,y+(f1-.5)*.5)*smoothstep(-2.7,-1.1,u)*step(u,.2)*(.5+.5*G);' +
    'float flat_=(1.-face)*smoothstep(.63,.78,fbm(p.xz*vec2(1.1,1.7)+vec2(0.,T*.25)))*.8;float foam=clamp(lace*face*(.45+.5*y)+cr+ft*(.35+f1)+flat_*(.4+f1*.8),0.,1.);' +
    'float fs=.5+.6*n2(p.xy*vec2(9.,9.)+T)+.35*n2(p.xy*24.);c=mix(c,fo*fs*(.34+.62*max(dot(n,normalize(vec3(.3,.8,-.35))),0.)+su*.35*thin+F*.7),foam);' +
    'c=mix(c,sky(normalize(vec3(d.x,.03,d.z)))*.9,1.-exp(-t*t*.0022));}' +
    // Spindrift torn off the crest, seen against the sky.
    'float zc=A.x-.9,tc=(zc-o.z)/d.z;vec3 s=o+d*tc;float ht=top(s.x),up=(s.y-ht*.93)/ht;if(up>-.12&&up<.5&&tc<far+3.){float m=fbm(vec2(s.x*2.3+T*.4+s.y*.5,s.y*2.1-T*1.1))*.8+fbm(vec2(s.x*13.,s.y*8.-T*4.))*.26;float a=smoothstep(.38,.92,m+A.z*.24-up*1.25+.03)*smoothstep(-.12,.02,up);c=mix(c,fo*(.55+su*.5+F),a*.72);}' +
    // The lighthouse on its rock, for scale.
    'float zl=5.2;if(far>zl/d.z){vec3 r=o+d*((zl-o.z)/d.z);vec2 b=r.xy-vec2(1.55,.0);float rk=.2*(1.-pow(abs(b.x)/.62,1.6))+.13*(fbm(vec2(b.x*5.,1.))-.4)+.05*n2(vec2(b.x*21.,2.));vec3 fog=sky(normalize(vec3(d.x,.05,1.)))*.3;' +
    'float bw=.062-.02*clamp((b.y-.1)/.75,0.,1.),y=b.y-.12;float tw=smoothstep(bw+.004,bw-.002,abs(b.x))*step(0.,y)*step(y,.62);float sh=.35+.65*smoothstep(-1.,.8,b.x/bw);vec3 st=mix(vec3(.62),vec3(.34,.03,.02),step(.5,fract(y*3.2+.1)));' +
    'c=mix(c,st*sh*.42+fog*.4,tw);float gl=step(abs(b.x),.05)*step(.62,y)*step(y,.72);c=mix(c,vec3(.03),smoothstep(.075,.07,abs(b.x))*step(.61,y)*step(y,.635));float an=T*.9,on=pow(max(cos(an),0.),24.);c=mix(c,vec3(1.,.86,.55)*(.8+3.*on),gl*step(.012,abs(abs(b.x)-.024)));' +
    'c=mix(c,vec3(.03),step(abs(b.x),.056*(1.-(y-.72)/.09))*step(.72,y)*step(y,.81));vec2 lb=b-vec2(0.,.79);float ba=exp(-abs(lb.y+lb.x*.02)*(16./(.25+abs(lb.x))))*smoothstep(3.6,0.,abs(lb.x))*pow(abs(sin(an)),1.5)*step(0.,lb.x*sin(an));c+=vec3(1.,.85,.6)*ba*.3+vec3(1.,.8,.5)*exp(-dot(lb,lb)*170.)*(.35+1.6*on);' +
    'c=mix(c,vec3(.02,.022,.022)*(.6+2.6*fbm(b*13.))+fog*.25,step(b.y,rk));float sp=fbm(vec2(b.x*6.,b.y*7.-T*1.6));c=mix(c,fo*.6,smoothstep(.42,.75,sp+.32-(b.y-.02)*2.3*(1.-.5*G)-abs(b.x)*.35)*smoothstep(1.,.7,abs(b.x))*.85*step(b.y,.7));}' +
    'return c;}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [8.6, 2.2, 0.3, 0]; },
  think: function (S, dt) {
    var a = S.own, k = 1 - Math.exp(-dt * 0.8);
    a[1] += (2 + S.rage * 1.5 + Math.sin(S.t * 0.23) * 0.2 - a[1]) * k; a[0] += (8.7 - S.rage * 1.5 + Math.sin(S.t * 0.17) * 0.5 - a[0]) * k;
    a[2] += (0.22 + S.rage * 0.45 - a[2]) * dt * 0.35; a[3] += (S.look[0] * 5 - a[3]) * k;
    S.bits = S.bits.filter(function (b) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= dt * 0.75; b.vx *= 1 - dt * 0.6; return b.t < b.life; });
    var n = (S.preview ? 0.15 : 0.9) * S.rage;
    if (Math.random() < n) VIZ.spray(S, rand(-1.4, 1.4), VIZ.crest(S), 2, 0.25);
  },
  crest: function (S) { return (S.own[1] * 0.98 - 0.62) / (S.own[0] - 1.1) * 1.7 - 0.1; },
  spray: function (S, x, y, n, k) { while (n--) S.bits.push({ x: x + rand(-0.06, 0.06), y: y + rand(-0.03, 0.03), vx: rand(-0.4, 0.4) * k, vy: rand(0.1, 1) * k, t: 0, life: rand(0.7, 2.2), s: rand(0.4, 1.8) }); },
  strike: function (S, x) { S.own[2] = 1.15; S.shake = 0.9; S.flash = 0.25; VIZ.spray(S, x, VIZ.crest(S), S.preview ? 20 : 130, 0.95); },
  over: function (S, g) {
    S.bits.forEach(function (b) {
      var q = toScreen(S, b.x, b.y), k = Math.min(1, (b.life - b.t) * 1.6), s = b.s * S.unit / 640;
      g.fillStyle = 'rgba(226,240,240,' + (0.62 * k).toFixed(3) + ')'; g.beginPath(); g.ellipse(q[0], q[1], s * 0.8, s * (1 + Math.min(2, Math.abs(b.vy) * 2)), Math.atan2(b.vx, b.vy || 0.01), 0, TAU); g.fill();
    });
  }
};
