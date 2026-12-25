/* Wildfire: a pine forest burns along the shore of a lake at night. The hand is the wind, a tap makes the trees flare up. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.16,
  // Night, smoke, the red edge of a flame, its body, its heart.
  colors: ['#0A0C14', '#4A2A22', '#D6310B', '#FF7A14', '#FFE2A0'],
  bg: '#0a0605',

  music: { bpm: 76, root: 41.2, chords: [[0, 7, 12, 15], [0, 8, 12, 15], [-5, 2, 7, 10], [-4, 3, 8, 12]] },
  sound: {
    drone: { notes: [41.2, 61.7, 82.4], cut: 130, open: 7, gain: 0.2, wind: 2.2, q: 0.9 },
    tap: function (A, S, pan) {
      A.noise({ cut: 240, cutTo: 2600, attack: 0.25, decay: 1.5, gain: 0.9, pan: pan, hall: 0.5 });
      for (var i = 0; i < 9; i++) A.noise({ filter: 'bandpass', cut: rand(900, 4200), q: 3, attack: 0.001, decay: rand(0.02, 0.09), gain: rand(0.3, 0.8), wait: rand(0, 0.7), pan: clamp(pan + rand(-0.4, 0.4), -1, 1), hall: 0.35 });
      boom(A, pan, 0.6, 70);
    },
    live: natureLive
  },
  // Wood that cracks and spits, all the time.
  live: function (A, S, dt) {
    if ((S.spit = (S.spit || 0) - dt) > 0) return; S.spit = rand(0.03, 0.22) / (0.5 + S.rage);
    A.noise({ filter: 'bandpass', cut: rand(1200, 5200), q: rand(1, 5), attack: 0.001, decay: rand(0.01, 0.06), gain: rand(0.05, 0.34), pan: rand(-0.9, 0.9), hall: 0.25 });
    if (Math.random() < 0.02) { A.noise({ cut: 900, attack: 0.002, decay: 0.3, gain: 0.6, pan: rand(-0.7, 0.7), hall: 0.6 }); A.tone(120, { to: 50, attack: 0.002, decay: 0.3, gain: 0.3, hall: 0.5 }); }
  },

  look: 'float burn(float x,float l){float k=x-K.x*(1.+l*.1);return clamp(.35+G*.55+.75*(n2(vec2(x*.8+l*9.,l*3.+T*.03))-.45)+1.1*K.w*exp(-K.z*.7)*exp(-k*k*7.),.12,1.8);}' +
    // Tongues of flame: noise that climbs, is bent by the wind and thins out towards the tips.
    'float fire(vec2 p,float l,float b){float w=A.x;p.x-=w*p.y*(.4+p.y*.35);p.x+=(n2(vec2(p.y*3.-T*2.,l))-.5)*.16*p.y*3.;float t=T*(1.5+l*.12);' +
    'float n=n3(vec3(p.x*3.6+l*7.,p.y*1.7-t*1.25,t*.35))*.52+n3(vec3(p.x*8.+l,p.y*3.3-t*2.1,t*.6))*.3+n3(vec3(p.x*17.,p.y*6.5-t*3.6,t))*.18;' +
    'float lick=n2(vec2(p.x*2.6-T*.25,l*5.+T*.6));return n*1.45-.22-p.y/(b*(.35+.85*lick)+.02);}' +
    'vec3 heat(float v){v=clamp(v*.86,0.,1.);vec3 r=lin(C[2]),o=lin(C[3]),y=lin(C[4]);return mix(mix(r*.8,o*1.35,smoothstep(.05,.5,v)),y*2.,smoothstep(.45,1.1,v))*smoothstep(0.,.16,v);}' +
    // One row of pines. Returns how much of the pixel a tree covers.
    'float pines(vec2 p,float l,float w){float m=0.;for(int j=-1;j<=1;j++){float i=floor(p.x/w)+float(j),r=h1(vec2(i,l*7.3)),hh=w*(1.9+2.3*r),x=p.x-(i+.5+.55*(h1(vec2(i,l+3.))-.5))*w,y=p.y/hh;' +
    'x+=(n2(vec2(T*.8+i,l))-.5+A.x*.35)*.12*w*y*y;if(y>1.||y<-.2)continue;float sd=x<0.?0.:.45,s=fract(y*(17.+9.*r)+sd-abs(x)*2.2/w),e=(1.-y)*(.2+.14*r)*w*(.55+.6*(1.-s));' +
    'e*=(.5+.95*n2(vec2(floor(y*(17.+9.*r)+sd)*1.7+i*5.,sd*9.)))*(.86+.3*n2(vec2(x*110./w,y*90.)));m=max(m,max(smoothstep(e+.004,e-.004,abs(x))*smoothstep(.07,.13,y+.05*n2(vec2(x*40./w,i))),smoothstep(.022*w+.002,.018*w,abs(x))));}return m;}' +
    'vec3 wood(vec2 q){vec3 nt=lin(C[0]),sm=lin(C[1]),or=lin(C[3]);float y=q.y;' +
    // Smoke: rolling banks, lit from below by the front.
    'vec2 s=vec2(q.x*.85-A.x*(y*.5+T*.16),y*1.05-T*.13);float a=fbm3(vec3(s*1.5,T*.07)),b=fbm3(vec3(s*1.5+vec2(.05,-.18),T*.07));float lit=exp(-max(y,0.)*1.35)*(.55+G*.8);' +
    'float dn=smoothstep(.34,.62,a+.06*(1.-y));vec3 c=nt*(.6+.4*y);c+=vec3(.8,.9,1.)*smoothstep(.9965,.9995,h1(floor(q*170.)))*(1.-dn)*.35*smoothstep(.5,1.2,y);' +
    'vec3 lo=mix(sm*.32,or*.95+lin(C[2])*.35,lit*clamp(.42+(b-a)*6.5,.03,1.3));c=mix(c,lo,dn*.94);c+=or*lit*.13;' +
    'float sc[4];sc[0]=.13;sc[1]=.2;sc[2]=.31;sc[3]=.5;float al=0.;' +
    'for(int i=0;i<4;i++){float l=float(i),w=i==0?.13:i==1?.2:i==2?.31:.5,x=q.x+P.x*(.03+.035*l)+l*1.37,g=.03-l*.035+.03*n2(vec2(x*1.7,l));vec2 p=vec2(x,y-g);float bn=burn(q.x,l)*(i==3?.45:1.);' +
    'float tr=pines(p,l,w);' +
    // Behind each row the front burns, and its light eats into the edges of the trees.
    'float f=fire(vec2(q.x*(1.15-l*.13)+l*2.,max(p.y,0.)*(1.25-l*.16)),l,bn*(.7+.12*l));vec3 h=heat(f*1.25)*(1.35-.12*l);c=c*(1.-.75*smoothstep(0.,.35,f))+h;' +
    'float hz=.32-.08*l;vec3 bark=vec3(.006,.005,.006)+or*hz*.07;float em=smoothstep(.62,.86,n3(vec3(p*vec2(95.,70.),T*.7+l)))*smoothstep(.9,.1,p.y/(w*3.))*bn;bark+=heat(.36+.3*em)*em*.9;c=mix(c,mix(bark,c,hz*.55),tr);' +
    // Fire inside the nearer crowns.
    'float f2=fire(vec2(q.x*1.7+l*5.,max(p.y-.02,0.)*1.7),l+4.,bn*.55);c+=heat(f2)*tr*.75*step(.5,l);c=mix(c,vec3(.008,.006,.006)+or*.03*(3.-l),smoothstep(.004,-.004,p.y));}' +
    'return c;}' +
    'vec3 look(vec2 q){float wl=-.34,sh=wl+.018*(n2(vec2(q.x*5.,2.))-.3);q.y+=.0;if(q.y>sh)return wood(vec2(q.x,q.y-wl))*1.05;' +
    // The lake: the same forest upside down, broken by ripples.
    'float d=sh-q.y,z=.12/(d+.035);vec2 r=vec2(n2(vec2(q.x*z*5.,z*22.+T*.9))-.5,n2(vec2(q.x*z*9.+3.,z*40.-T*1.3))-.5);' +
    'vec2 m=vec2(q.x+r.x*.05*(1.+d*3.),d*1.02+r.y*.14*(d+.08)+.0);vec3 c=wood(m)*(.62-.32*smoothstep(0.,1.,d));c+=lin(C[3])*pow(max(r.y+.5,0.),7.)*.35*exp(-d*2.)*(.5+G);' +
    'return c*vec3(.92,.9,.95)*smoothstep(0.,.02,d+.006);}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.seeds = S.preview ? 40 : 170; },
  think: function (S, dt) {
    S.own[0] += (S.look[0] * 1.1 - S.own[0]) * (1 - Math.exp(-dt * 1.4));
    if (S.bits.length < S.seeds && Math.random() < 0.8) S.bits.push(VIZ.spark(rand(-1.4, 1.4) , -0.3 + rand(0, 0.25), rand(0.1, 0.45)));
    S.bits = S.bits.filter(function (b) {
      b.age += dt; var w = S.own[0];
      b.vx += (w * 0.55 + Math.sin(b.age * b.f + b.o) * 0.35 - b.vx) * dt * 1.6; b.vy += (b.up - b.vy) * dt * 1.2;
      b.x += b.vx * dt; b.y += (b.vy + Math.cos(b.age * b.f * 1.3 + b.o) * 0.08) * dt; return b.age < b.life && b.y < 1.7;
    });
  },
  spark: function (x, y, up) { return { x: x, y: y, vx: rand(-0.2, 0.2), vy: up, up: rand(0.12, 0.42), age: 0, life: rand(1.4, 5), f: rand(1.5, 5), o: rand(0, TAU), s: rand(0.5, 1.7) * (Math.random() < 0.05 ? 2 : 1) }; },
  strike: function (S, x) { S.shake = 0.35; for (var i = 0; i < (S.preview ? 12 : 70); i++) S.bits.push(VIZ.spark(x + rand(-0.14, 0.14), rand(-0.3, 0.05), rand(0.5, 1.5))); },
  over: function (S, g) {
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    S.bits.forEach(function (b) {
      var q = toScreen(S, b.x, b.y), r = toScreen(S, b.x - b.vx * 0.022, b.y - b.vy * 0.022), k = clamp((b.life - b.age) * 1.2, 0, 1) * (0.65 + 0.35 * Math.sin(b.age * 17 + b.o));
      g.strokeStyle = S.col(0.5 + 0.4 * k, 0.85 * k, 0.1); g.lineWidth = b.s * S.unit / 520; g.beginPath(); g.moveTo(r[0], r[1]); g.lineTo(q[0], q[1] + 0.1); g.stroke();
    });
    g.globalCompositeOperation = 'source-over';
  }
};
