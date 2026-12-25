/* Meteor: a rock from space burns above a mountain lake and strikes behind the ridge. A tap calls down the next one, the hand turns the sky. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.18,
  // Night, the Milky Way, mountains, fire, the white heart of the fire.
  colors: ['#050A18', '#6B7FB8', '#101722', '#FF8A2A', '#FFF0CF'],
  bg: '#050a18',

  music: { bpm: 63, root: 38.9, chords: [[0, 7, 14, 15], [-4, 3, 10, 12], [-7, 0, 8, 12], [-2, 5, 10, 17]], lead: 'sine' },
  sound: {
    drone: { notes: [38.9, 58.3, 77.8], cut: 140, open: 8, gain: 0.2, wind: 1.2, q: 1.2 },
    // The rock tears the air; the blow itself comes later, from land().
    tap: function (A, S, pan) { A.noise({ filter: 'bandpass', cut: 2400, cutTo: 240, q: 1.2, attack: 0.5, decay: 2, gain: 0.7, pan: pan, hall: 0.8 }); A.tone(620, { to: 70, type: 'sawtooth', cut: 1400, cutTo: 200, attack: 0.4, decay: 2, gain: 0.09, pan: -pan, hall: 0.9 }); },
    live: natureLive
  },
  live: function (A, S, dt) {
    if (Math.random() < dt * 0.5) A.tone(rand(1200, 2600), { to: rand(700, 1100), attack: 0.02, decay: 0.9, gain: 0.02, pan: rand(-0.9, 0.9), hall: 1, echo: 0.4 });   // small shooting stars
    if (S.landed) { S.landed = 0; boom(A, clamp(S.hit[0], -0.8, 0.8), 1.3, 46); A.kick(0, 1, 90); for (var i = 0; i < 7; i++) A.noise({ cut: 700, cutTo: 90, attack: 0.01, decay: 0.9, gain: 0.35, wait: 0.7 + i * 0.5 + rand(0, 0.3), pan: rand(-0.7, 0.7), hall: 0.9 }); }
  },

  // A: head of the meteor (x, y), how bright it burns, light over the land from the last impact. K: the impact itself.
  look: 'const vec2 way=vec2(.62,-.785);const float shore=-.27;' +
    'float ridge(float x,float l){return -.15+(l<.5?.2*fbm(vec2(x*1.1+3.,1.))+.05*n2(vec2(x*7.,2.)):l<1.5?.02+.24*fbm(vec2(x*1.6+9.,4.))-.07+.03*n2(vec2(x*15.,3.)):-.1+.16*fbm(vec2(x*2.6+5.,8.))+.02*n2(vec2(x*30.,1.)))-.1*l;}' +
    'vec3 blaze(vec2 q){if(A.z<.01)return vec3(0.);vec2 e=q-A.xy;float s=-dot(e,way),w=dot(e,vec2(-way.y,way.x));vec3 fi=lin(C[3]),wh=lin(C[4]);' +
    'float n=n2(vec2(s*5.+T*5.,w*16.))*.6+n2(vec2(s*13.+T*11.,w*42.))*.4;float wd=.014+.05*sqrt(max(s,0.))*(.55+.9*n);float tr=exp(-w*w/(wd*wd))*step(0.,s+.02)*exp(-max(s,0.)*1.25);' +
    'float core=exp(-w*w/(wd*wd*.09))*step(0.,s+.01)*exp(-max(s,0.)*3.6);vec3 c=mix(fi*vec3(1.,.5,.3),fi*1.6,n)*tr*2.*(.45+n)+wh*core*5.;float r=length(e*vec2(1.,1.));c+=wh*.0032/(r*r+.0006)+fi*.03/(r+.06)*exp(-r*1.6);' +
    // Pieces breaking off.
    'for(int i=0;i<5;i++){float k=float(i),a=fract(T*.55+k*.2);vec2 g=e+way*(.05+a*.6)+vec2(-way.y,way.x)*(h1(vec2(k,floor(T*.55+k*.2)))-.5)*.34*a;c+=fi*.0007/(dot(g,g)+.00006)*(1.-a);}return c*A.z;}' +
    'vec3 heaven(vec2 q){vec3 ni=lin(C[0]),mw=lin(C[1]);vec2 p=q+P*vec2(.1,.05);vec3 c=ni*(1.6-.8*smoothstep(0.,1.2,q.y))+mw*.12*exp(-max(q.y+.1,0.)*3.2);vec2 m=rot(-.72)*(p-vec2(.15,.45));float b=exp(-m.y*m.y*9.),du=fbm(m*vec2(2.6,4.6)+2.),d2=fbm(m*vec2(5.,9.)+8.);' +
    'c+=mw*b*(.12+.9*du*du)*smoothstep(.25,.62,d2*.6+du*.5)*.85+vec3(.5,.3,.3)*b*b*du*.09;for(int i=0;i<3;i++){float k=95.+float(i)*85.;vec2 g=p*k,f=fract(g)-.5,id=floor(g);float h=h1(id+float(i)*17.);vec2 of=(vec2(h1(id+3.),h1(id+8.))-.5)*.6;' +
    'float s=smoothstep(.985-.03*b,1.,h);c+=mix(vec3(.7,.82,1.),vec3(1.,.85,.68),h1(id+5.))*s*exp(-dot(f-of,f-of)*22.)*(.9+.5*sin(T*2.+h*90.))*(1.3-float(i)*.3);}' +
    // Thin clouds catch the light of the fire.
    'float cl=fbm(vec2(q.x*1.5+T*.015,q.y*4.6+1.))*.7+fbm(vec2(q.x*4.-T*.02,q.y*11.))*.3;cl=smoothstep(.47,.74,cl)*smoothstep(-.1,.25,q.y)*smoothstep(1.4,.5,q.y);float ml=A.z*exp(-length(q-A.xy)*1.9);vec3 fl=lin(C[3])*ml*1.5+(lin(C[4])*.9+lin(C[3])*.6)*A.w*exp(-length((q-vec2(K.x,shore))*vec2(.55,.8))*1.4);' +
    'c=mix(c,mw*.05+fl,cl*.8);return c+fl*.16;}' +
    // The blow behind the mountains: a dome of light, a rising cloud, a ring running outwards.
    'vec3 strike(vec2 q){if(K.w<.01)return vec3(0.);float a=K.z;vec2 e=q-vec2(K.x,-.12);float r=length(e*vec2(1.,1.05));vec3 fi=lin(C[3]),wh=lin(C[4]);vec3 c=(wh*3.*exp(-a*3.5)+fi*2.2*exp(-a*.75))*exp(-r*(2.2+a*.35))*K.w;' +
    'float rg=.16+a*.62,ri=exp(-pow((r-rg)*(26.-min(a,2.)*7.),2.))*exp(-a*1.25);c+=wh*ri*.6*K.w;' +
    'float hh=.12+.42*(1.-exp(-a*.55)),ca=length((e-vec2(0.,hh))*vec2(.85,1.25)),st=abs(e.x)*(1.+1.4*smoothstep(0.,hh,e.y));vec2 u=vec2(e.x*4.,e.y*4.-a*.8);float n=fbm(u+vec2(0.,2.))*.62+fbm(u*2.7+4.)*.38;float cap=smoothstep(.05,-.05,ca-.17*(1.-exp(-a*1.1))-(n-.5)*.24),stem=smoothstep(.02,-.03,st-.055-(n-.5)*.08)*step(e.y,hh);' +
    'float m=max(cap,stem)*smoothstep(.25,.9,a)*exp(-max(a-5.,0.)*.5);vec3 em=mix(fi*vec3(.55,.2,.12),mix(fi,wh,.35)*1.7,smoothstep(.38,.68,n))*exp(-a*.42)*1.4+lin(C[1])*.05*n;return mix(c,em,m*.92*K.w);}' +
    'vec3 land(vec2 q){vec3 c=heaven(q)+blaze(q);vec3 im=strike(q);c+=im;vec3 mt=lin(C[2]),fi=lin(C[3]);for(int i=0;i<3;i++){float l=float(i),x=q.x+P.x*(.02+.03*l)+l*2.3,h=ridge(x,l),e=.012;float y=q.y-h;if(y<.004){float sl=(ridge(x+e,l)-ridge(x-e,l))/(2.*e);' +
    // The side of the mountain that faces the light glows.
    'vec2 lp=A.xy-q;float tx=fbm(vec2(x*9.-y*2.,y*15.+l*4.)),face=clamp(.45+sl*-lp.x*1.6+(tx-.5)*2.2,0.,1.);float sn=smoothstep(.42,.6,tx+y*1.6*(1.-l*.3)+.12)*(l<1.5?1.:0.);vec3 al=mix(mt*.55,vec3(.32,.36,.45),sn);' +
    'vec3 li=lin(C[1])*.1+fi*1.5*A.z*face*exp(-length(lp)*1.1)+(fi*1.1+lin(C[4])*.7)*A.w*exp(-abs(q.x-K.x)*1.1)*(l<.5?.25:.55)*clamp(.3+tx+sl*clamp((q.x-K.x)*4.,-1.,1.)*-.6,0.,1.4);vec3 m=al*li*(1.-l*.2);' +
    'if(l>1.5)m*=.35;float mist=exp(-(q.y-shore)*(l<.5?13.:19.))*(.75-.22*l);m=mix(m,lin(C[1])*.075+im*.2+fi*.1*A.z,clamp(mist*(.6+.7*n2(vec2(x*2.+T*.04,l*3.+q.y*6.))),0.,.85));c=mix(c,m,smoothstep(.004,-.002,y));}}return c;}' +
    'vec3 look(vec2 q){if(q.y>shore)return land(q);float d=shore-q.y,z=.13/(d+.03);float a=.7+1.3*A.w;vec2 r=vec2(n2(vec2(q.x*z*3.,z*15.+T*.6))-.5,n2(vec2(q.x*z*7.+3.,z*33.-T*.9))-.5);' +
    'vec3 c=land(vec2(q.x+r.x*.045*(1.+d*2.)*a,shore+d*1.03+r.y*.11*(d+.05)*a+.003));c*=.62-.28*smoothstep(0.,1.,d);c=mix(c,lin(C[1])*.05,exp(-d*60.)*.6);' +
    // Stones on the near shore.
    'float ns=-.93+.1*n2(vec2(q.x*2.2,4.))+.055*n2(vec2(q.x*8.,6.));float s=fbm(q*vec2(9.,15.));float lt=smoothstep(.4,.8,s)*exp((q.y-ns)*2.6);vec3 st=vec3(.05,.055,.07)*(.3+s)*exp((q.y-ns)*1.2)+lin(C[3])*A.z*.05*lt+(lin(C[3])+lin(C[4])*.5)*A.w*.11*lt;return mix(c,st*.7,smoothstep(.012,-.012,q.y-ns));}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [-2, 2, 0, 0]; S.next = 0.6; S.stars = []; },
  think: function (S, dt) {
    var a = S.own, f = S.fall;
    if (f) {
      f.t += dt / f.long; var k = f.t;
      a[0] = f.x - 0.62 * (1 - k) * f.far; a[1] = f.y + 0.785 * (1 - k) * f.far; a[2] = Math.min(1, k * 4);
      if (k >= 1) { S.fall = null; a[2] = 0; a[3] = 1.5; S.hit = [f.x, f.y, 0, 1]; S.flash = 1; S.shake = 1.1; S.landed = 1; S.next = rand(6, 9); }
    } else if ((S.next -= dt) < 0 && (S.p.auto || S.hit[2] > 14)) VIZ.fire(S, rand(-0.45, 0.6), 1);
    a[3] *= Math.exp(-dt * 0.62);
    if (S.hit[2] > 9) S.hit[3] *= Math.exp(-dt * 0.8);
    if (Math.random() < dt * (S.preview ? 0.4 : 0.8 + S.rage * 2.4)) S.stars.push({ x: rand(-1.4, 1), y: rand(0.35, 1.1), t: 0, v: rand(0.7, 1.4), long: rand(0.25, 0.6) });
    S.stars = S.stars.filter(function (s) { s.t += dt; s.x += 0.62 * s.v * dt; s.y -= 0.785 * s.v * dt; return s.t < s.long; });
  },
  fire: function (S, x, slow) { S.fall = { x: x, y: -0.14, t: 0, far: 2, long: slow ? 3.4 : 1.9 }; },
  // The tap itself is not the impact: that comes when the rock has fallen.
  strike: function (S, x) { S.hit = S.old || [0, 0, 99, 0]; if (!S.fall) VIZ.fire(S, clamp(x, -S.W / S.unit * 0.9, S.W / S.unit * 0.9)); else S.fall.long *= 0.75; },
  over: function (S, g) {
    S.old = S.hit; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    S.stars.forEach(function (s) {
      var a = toScreen(S, s.x, s.y), b = toScreen(S, s.x - 0.62 * 0.16 * s.v, s.y + 0.785 * 0.16 * s.v), k = Math.sin(Math.PI * s.t / s.long), l = g.createLinearGradient(a[0], a[1], b[0], b[1]);
      l.addColorStop(0, 'rgba(255,248,230,' + (0.9 * k).toFixed(2) + ')'); l.addColorStop(1, 'rgba(255,190,120,0)'); g.strokeStyle = l; g.lineWidth = S.unit / 460; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    });
    g.globalCompositeOperation = 'source-over';
  }
};
