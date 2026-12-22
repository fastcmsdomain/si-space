/* Prism: a sheet of triangles on springs. The pointer bends it, a tap shatters it, and the shards fly back into place. */
var VIZ = {
  colors: ['#5B1BFF', '#C41BFF', '#FF2BC2', '#FF9AE8'],
  bg: '#0d0221',

  init: function (S) {
    var cell = S.preview ? 52 : clamp(S.W / 17, 56, 96), row = cell * 0.86;
    var cols = Math.ceil(S.W / cell) + 3, rows = Math.ceil(S.H / row) + 3, pts = [], c, r;
    for (r = 0; r < rows; r++) for (c = 0; c < cols; c++) {
      var x = (c - 1 + (r & 1) * 0.5) * cell + rand(-0.2, 0.2) * cell, y = (r - 1) * row + rand(-0.2, 0.2) * row;
      pts.push({ bx: x, by: y, x: x, y: y, vx: 0, vy: 0 });
    }
    S.pts = pts; S.tris = []; S.waves = []; S.arcs = []; S.nextArc = 0;
    var add = function (a, b, d) {
      S.tris.push({ a: pts[a], b: pts[b], c: pts[d], x: 0, y: 0, rot: 0, vx: 0, vy: 0, vr: 0, out: 0, seed: Math.random() * TAU, heat: 0 });
    };
    for (r = 0; r < rows - 1; r++) for (c = 0; c < cols - 1; c++) {
      var i = r * cols + c, d = i + cols;
      if (r & 1) { add(i, i + 1, d + 1); add(i, d + 1, d); } else { add(i, i + 1, d); add(i + 1, d + 1, d); }
    }
    S.reach = clamp(Math.min(S.W, S.H) * 0.4, 110, 290);
  },

  tap: function (S, x, y) {
    S.waves.push({ x: x, y: y, age: 0 });
    S.tris.forEach(function (t) {
      var dx = (t.a.bx + t.b.bx + t.c.bx) / 3 - x, dy = (t.a.by + t.b.by + t.c.by) / 3 - y, d = Math.hypot(dx, dy) || 1;
      var k = smooth(1 - d / (S.reach * 1.25));
      if (k <= 0) return;
      var v = k * rand(420, 1150);
      t.vx += dx / d * v; t.vy += dy / d * v; t.vr += rand(-9, 9) * k; t.out = 1; t.heat = 1;
    });
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p;
    g.clearRect(0, 0, S.W, S.H);
    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 1.2; });

    var hot = [];
    S.pts.forEach(function (q) {
      var dx = q.bx - p.x, dy = q.by - p.y, d = Math.hypot(dx, dy) || 1, k = smooth(1 - d / S.reach) * p.power;
      var gx = q.bx + dx / d * k * 46 + Math.sin(S.t * 0.8 + q.by * 0.012) * 5;
      var gy = q.by + dy / d * k * 46 + Math.cos(S.t * 0.7 + q.bx * 0.012) * 5;
      q.vx = (q.vx + (gx - q.x) * 70 * dt) * Math.exp(-dt * 6);
      q.vy = (q.vy + (gy - q.y) * 70 * dt) * Math.exp(-dt * 6);
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (k > 0.25) hot.push(q);
    });

    g.lineJoin = 'round';
    S.tris.forEach(function (t) {
      if (t.out) {
        t.vx = (t.vx - t.x * 24 * dt) * Math.exp(-dt * 3.4); t.vy = (t.vy - t.y * 24 * dt) * Math.exp(-dt * 3.4);
        t.vr = (t.vr - t.rot * 24 * dt) * Math.exp(-dt * 3.4);
        t.x += t.vx * dt; t.y += t.vy * dt; t.rot += t.vr * dt;
        if (Math.abs(t.x) + Math.abs(t.y) < 0.3 && Math.abs(t.vx) + Math.abs(t.vy) < 3) t.x = t.y = t.rot = t.vx = t.vy = t.vr = t.out = 0;
      }
      var mx = (t.a.x + t.b.x + t.c.x) / 3, my = (t.a.y + t.b.y + t.c.y) / 3;
      var near = smooth(1 - Math.hypot(mx + t.x - p.x, my + t.y - p.y) / S.reach) * p.power;
      S.waves.forEach(function (w) {
        t.heat = Math.max(t.heat, smooth(1 - Math.abs(Math.hypot(mx - w.x, my - w.y) - w.age * 850) / 90) * (1 - w.age / 1.2));
      });
      t.heat *= Math.exp(-dt * 1.8);
      // Light rolls slowly across the sheet; each facet catches it at its own angle.
      var facet = 0.5 + 0.5 * Math.sin(t.seed + S.t * 0.6 + mx * 0.004), roll = 0.5 + 0.5 * Math.sin(mx * 0.005 - my * 0.004 + S.t * 0.7);
      var h = Math.max(near, t.heat), cos = Math.cos(t.rot), sin = Math.sin(t.rot), size = 1 - h * 0.12;
      g.beginPath();
      [t.a, t.b, t.c].forEach(function (q) {
        var x = (q.x - mx) * size, y = (q.y - my) * size;
        g.lineTo(mx + t.x + x * cos - y * sin, my + t.y + x * sin + y * cos);
      });
      g.closePath();
      g.fillStyle = S.col(roll * 0.4 + facet * 0.12 + h * 0.26, 0.05 + facet * roll * 0.24 + h * 0.36 * (0.35 + facet)); g.fill();
      g.strokeStyle = S.col(roll * 0.4 + h * 0.6, 0.2 + roll * 0.2 + h * 0.6, h * 0.45); g.lineWidth = 0.9 + h * 1.5; g.stroke();
    });

    S.nextArc -= dt;
    if (S.nextArc <= 0) {
      S.nextArc = 0.08; S.arcs = [];
      for (var i = 0; i < 4 && hot.length > 2; i++) {
        var a = hot[Math.random() * hot.length | 0], b = hot[Math.random() * hot.length | 0];
        if (a !== b) S.arcs.push(boltPath(a.x, a.y, b.x, b.y, 0.16));
      }
    }
    g.globalCompositeOperation = 'lighter';
    S.arcs.forEach(function (a) { S.bolt(a, 0.9, 0.75 * p.power, 1.1); });
  }
};
