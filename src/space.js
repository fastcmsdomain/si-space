/* Deep space behind every visualisation: nebula clouds you slowly sink into, a distant spiral galaxy, and stars drifting past. */
function makeSpace(S, tint) {
  var stars = [], i, count = S.preview ? 70 : 190;
  for (i = 0; i < count; i++) stars.push({ a: rand(0, TAU), r: rand(0.06, 1), z: Math.random(), hue: Math.random(), size: rand(0.5, 1.5) });

  function sheet(size, draw) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'); x.globalCompositeOperation = 'lighter'; draw(x, size);
    return c;
  }
  function blob(x, px, py, r, color, clear) {
    var f = x.createRadialGradient(px, py, 0, px, py, r);
    f.addColorStop(0, color); f.addColorStop(1, clear);
    x.fillStyle = f; x.fillRect(px - r, py - r, r * 2, r * 2);
  }

  var clouds, galaxy;
  function paint() {
    clouds = [0, 1].map(function () {
      return sheet(256, function (x, n) {
        // Puffs along a wandering path make filaments rather than round spots.
        for (var k = 0; k < 5; k++) {
          var px = rand(0.2, 0.8) * n, py = rand(0.2, 0.8) * n, a = rand(0, TAU), tone = k / 4;
          for (var j = 0; j < 26; j++) {
            a += rand(-0.7, 0.7); px += Math.cos(a) * 9; py += Math.sin(a) * 9;
            var edge = smooth(1.15 - Math.hypot(px - n / 2, py - n / 2) / (n * 0.46));
            blob(x, px, py, rand(12, 38), tint(tone, 0.075 * edge), tint(tone, 0));
          }
        }
      });
    });
    galaxy = sheet(512, function (x, n) {
      var m = n / 2;
      blob(x, m, m, m * 0.85, tint(0.3, 0.2), tint(0.3, 0));
      blob(x, m, m, m * 0.26, tint(1, 0.8, 0.6), tint(0.7, 0));
      for (var k = 0; k < 5200; k++) {
        var t = Math.pow(Math.random(), 0.65), arm = Math.floor(rand(0, 3)) * TAU / 3;
        var spread = (Math.random() + Math.random() - 1) * (0.5 + 0.5 * (1 - t)), a = arm + t * 6.4 + spread, r = t * m * 0.94;
        x.fillStyle = tint(1 - t * 0.9 + rand(-0.1, 0.1), rand(0.1, 0.75) * (1.05 - t), Math.random() * 0.6);
        var s = Math.random() < 0.04 ? 2.4 : rand(0.6, 1.4);
        x.fillRect(m + Math.cos(a) * r, m + Math.sin(a) * r, s, s);
      }
    });
  }
  paint();

  return {
    paint: paint,
    draw: function (x, dt, scale) {
      var W = S.W, H = S.H, big = Math.max(W, H), t = S.t, calm = S.calm ? 0.25 : 1;
      var lookX = (S.p.x / W - 0.5) * -1, lookY = (S.p.y / H - 0.5) * -1;
      x.save();
      x.scale(scale, scale);
      x.globalCompositeOperation = 'lighter';
      // Two cloud layers grow and fade in turn, so the dive never ends.
      clouds.forEach(function (c, k) {
        var f = (t * 0.03 * calm + k * 0.5) % 1, size = big * (1.1 + f * 2.1);
        x.globalAlpha = Math.pow(Math.sin(f * Math.PI), 1.2) * (VIZ.haze || 0.9);
        x.save();
        x.translate(W / 2 + lookX * 40 * (1 + f), H / 2 + lookY * 40 * (1 + f)); x.rotate(k * 2 + t * 0.012);
        x.drawImage(c, -size / 2, -size / 2, size, size);
        x.restore();
      });
      var g = VIZ.galaxy(S);
      x.globalAlpha = g[3];
      x.save();
      x.translate(g[0] + lookX * 26, g[1] + lookY * 26); x.rotate(-0.42); x.scale(1, 0.5); x.rotate(t * 0.05);
      x.drawImage(galaxy, -g[2] / 2, -g[2] / 2, g[2], g[2]);
      x.restore();
      stars.forEach(function (s) {
        s.z -= dt * 0.045 * calm;
        if (s.z <= 0) { s.z = 1; s.a = rand(0, TAU); s.r = rand(0.06, 1); }
        var k = 0.34 / (s.z + 0.12), px = W / 2 + Math.cos(s.a) * s.r * big * k * 0.6 + lookX * 60 * k, py = H / 2 + Math.sin(s.a) * s.r * big * k * 0.6 + lookY * 60 * k;
        if (px < 0 || py < 0 || px > W || py > H) return;
        x.globalAlpha = smooth((1 - s.z) * 4) * (0.65 + 0.35 * Math.sin(t * 2 + s.a * 9));
        x.fillStyle = tint(s.hue, 1, 0.65);
        var d = s.size * (0.5 + k * 0.75);
        x.fillRect(px - d / 2, py - d / 2, d, d);
      });
      x.restore();
    }
  };
}
