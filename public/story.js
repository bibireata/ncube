// Figures for "Every link has length one". Every figure is a small
// simulation drawn on a canvas; nothing is pre-recorded.
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAU = Math.PI * 2;

  // ---- colours come from the page's CSS variables, so both themes work ----
  var C = {};
  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    ["surface", "ink", "sub", "mut", "line", "faint", "blue", "blue-soft", "blue-pale", "orange"]
      .forEach(function (n) { C[n] = cs.getPropertyValue("--" + n).trim(); });
  }
  function rgb(hex) {
    var h = hex.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  readColors();

  function prep(canvas, w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  function ease(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }

  // ---- a figure plays when it scrolls into view and stops when it leaves ----
  var figures = {};
  function figure(name, el, opts) {
    var raf = 0, t0 = 0;
    function tick(now) {
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      if (opts.loop) { opts.draw(t); raf = requestAnimationFrame(tick); return; }
      opts.draw(Math.min(t, opts.duration));
      raf = t < opts.duration ? requestAnimationFrame(tick) : 0;
    }
    var fig = {
      play: function () { cancelAnimationFrame(raf); t0 = 0; raf = requestAnimationFrame(tick); },
      stop: function () { cancelAnimationFrame(raf); raf = 0; },
      still: function () { opts.draw(opts.loop ? opts.stillAt : opts.duration); },
      redraw: function () {
        if (opts.refresh) opts.refresh();
        if (!raf) opts.draw(opts.loop ? opts.stillAt : (fig.seen ? opts.duration : 0));
      },
      seen: false
    };
    opts.draw(0);
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          fig.seen = true;
          if (reduceMotion) fig.still(); else fig.play();
        } else {
          fig.stop();
        }
      });
    }, { threshold: 0.3 }).observe(el);
    figures[name] = fig;
    return fig;
  }

  // The three bands used wherever "how much has arrived" is drawn: the
  // value relative to the peak.
  var BANDS = [0.6, 0.25, 0.06];
  function bandOf(q) { return q >= BANDS[0] ? 0 : q >= BANDS[1] ? 1 : q >= BANDS[2] ? 2 : -1; }
  function bandColors() { return [C.blue, C["blue-soft"], C["blue-pale"]]; }

  // =====================================================================
  // A square grid drawn with its two families of links meeting at any
  // angle. Node (i, j) sits at (i + j cos a, j sin a): every link has
  // length 1 whatever the angle.
  // =====================================================================
  function drawLeaning(ctx, W, H, R, scale, angleDeg, o) {
    var a = angleDeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    function X(i, j) { return W / 2 + (i + j * ca) * scale; }
    function Y(i, j) { return H / 2 - j * sa * scale; }
    var i, j;
    ctx.clearRect(0, 0, W, H);
    if (o.cell) {             // shade one cell so the square-to-diamond change is easy to follow
      ctx.fillStyle = C["blue-pale"];
      ctx.beginPath();
      ctx.moveTo(X(0, 0), Y(0, 0)); ctx.lineTo(X(1, 0), Y(1, 0));
      ctx.lineTo(X(1, 1), Y(1, 1)); ctx.lineTo(X(0, 1), Y(0, 1));
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = o.edgeColor; ctx.lineWidth = o.edgeWidth;
    ctx.beginPath();
    for (j = -R; j <= R; j++) { ctx.moveTo(X(-R, j), Y(-R, j)); ctx.lineTo(X(R, j), Y(R, j)); }
    for (i = -R; i <= R; i++) { ctx.moveTo(X(i, -R), Y(i, -R)); ctx.lineTo(X(i, R), Y(i, R)); }
    ctx.stroke();
    o.passes.forEach(function (pass) {
      ctx.fillStyle = pass.color;
      ctx.beginPath();
      for (j = -R; j <= R; j++) for (i = -R; i <= R; i++) {
        if (!pass.test(i, j)) continue;
        var x = X(i, j), y = Y(i, j);
        ctx.moveTo(x + pass.radius, y); ctx.arc(x, y, pass.radius, 0, TAU);
      }
      ctx.fill();
    });
  }

  // ---- 1. The picture is not part of the network ----
  (function () {
    var canvas = document.getElementById("fig-lean"), readout = document.getElementById("fig-lean-read");
    var W = 460, H = 250, R = 4, ctx = prep(canvas, W, H);
    function draw(t) {
      var angle = 90 - 32 * (0.5 - 0.5 * Math.cos(TAU * t / 7));
      drawLeaning(ctx, W, H, R, 26, angle, {
        cell: true, edgeColor: C["blue-soft"], edgeWidth: 1.5,
        passes: [{ color: C.blue, radius: 3.6, test: function () { return true; } }]
      });
      readout.textContent = "links meet at " + Math.round(angle) + "°";
    }
    figure("lean", canvas, { loop: true, stillAt: 0, draw: draw });
  })();

  // =====================================================================
  // Networks drawn from a list of points: the square grid of section 2
  // and the square-triangle tiling of section 3.
  // =====================================================================
  function squareGrid(halfWidth) {
    var n = 2 * halfWidth + 1, pts = [], adj = [], edges = [];
    function id(i, j) { return (i + halfWidth) * n + (j + halfWidth); }
    for (var i = -halfWidth; i <= halfWidth; i++) for (var j = -halfWidth; j <= halfWidth; j++) {
      pts.push([i, j]); adj.push([]);
    }
    for (i = -halfWidth; i <= halfWidth; i++) for (j = -halfWidth; j <= halfWidth; j++) {
      if (i < halfWidth) { edges.push([id(i, j), id(i + 1, j)]); adj[id(i, j)].push(id(i + 1, j)); adj[id(i + 1, j)].push(id(i, j)); }
      if (j < halfWidth) { edges.push([id(i, j), id(i, j + 1)]); adj[id(i, j)].push(id(i, j + 1)); adj[id(i, j + 1)].push(id(i, j)); }
    }
    return { pts: pts, adj: adj, edges: edges, center: id(0, 0) };
  }

  // The squares of a network, each as four node indices in order round
  // the square: two links at a node that meet at a right angle, plus the
  // node that completes them.
  function findSquares(net) {
    function key(x, y) { return Math.round(x * 1000) + "," + Math.round(y * 1000); }
    var index = new Map(), squares = [];
    net.pts.forEach(function (p, i) { index.set(key(p[0], p[1]), i); });
    net.pts.forEach(function (p, a) {
      var nb = net.adj[a];
      for (var i = 0; i < nb.length; i++) for (var k = i + 1; k < nb.length; k++) {
        var b = net.pts[nb[i]], c = net.pts[nb[k]];
        if (Math.abs((b[0] - p[0]) * (c[0] - p[0]) + (b[1] - p[1]) * (c[1] - p[1])) > 0.01) continue;
        var d = index.get(key(b[0] + c[0] - p[0], b[1] + c[1] - p[1]));
        if (d !== undefined && a < nb[i] && a < nb[k] && a < d) squares.push([a, nb[i], d, nb[k]]);
      }
    });
    return squares;
  }

  // Screen positions of the nodes that fall inside the canvas, plus a
  // cached layer with all the links drawn once (and, if asked, the squares
  // shaded so that the pattern of tiles is easy to see).
  function networkView(net, W, scale, shadeSquares) {
    var half = W / 2, cx = net.pts[net.center][0], cy = net.pts[net.center][1];
    var view = { W: W, half: half, scale: scale, nodes: [], layer: null };
    var squares = shadeSquares ? findSquares(net) : [];
    net.pts.forEach(function (p, i) {
      var x = half + (p[0] - cx) * scale, y = half - (p[1] - cy) * scale;
      if (x > -3 && x < W + 3 && y > -3 && y < W + 3) view.nodes.push({ x: x, y: y, i: i });
    });
    view.build = function () {
      view.layer = document.createElement("canvas");
      var ectx = prep(view.layer, W, W);
      if (squares.length) {
        ectx.fillStyle = C.line;
        ectx.beginPath();
        squares.forEach(function (sq) {
          sq.forEach(function (i, k) {
            var x = half + (net.pts[i][0] - cx) * scale, y = half - (net.pts[i][1] - cy) * scale;
            if (k === 0) ectx.moveTo(x, y); else ectx.lineTo(x, y);
          });
          ectx.closePath();
        });
        ectx.fill();
      }
      ectx.strokeStyle = C.faint; ectx.lineWidth = 1;
      ectx.beginPath();
      net.edges.forEach(function (e) {
        var a = net.pts[e[0]], b = net.pts[e[1]];
        ectx.moveTo(half + (a[0] - cx) * scale, half - (a[1] - cy) * scale);
        ectx.lineTo(half + (b[0] - cx) * scale, half - (b[1] - cy) * scale);
      });
      ectx.stroke();
    };
    view.build();
    view.dots = function (ctx, test, color, radius) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (var k = 0; k < view.nodes.length; k++) {
        var v = view.nodes[k];
        if (test(v.i)) { ctx.moveTo(v.x + radius, v.y); ctx.arc(v.x, v.y, radius, 0, TAU); }
      }
      ctx.fill();
    };
    view.circle = function (ctx, radius) {
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = C.sub; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(half, half, radius * scale, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    };
    return view;
  }

  // ---- 2 and 3. A message flooding a network, hop by hop ----
  function floodFigure(name, canvas, readout, net, o) {
    var W = o.size, ctx = prep(canvas, W, W);
    var view = networkView(net, W, o.scale, o.shadeSquares);
    var dist = hopDistances(net.adj, net.center);
    var tEnd = o.maxHop / o.hopsPerSec;
    // Mirror axes through the start node, faded in once the front has
    // stopped: solid lines and dashed lines are two separate lists of angles.
    function axes(alpha) {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = 0.85 * alpha; ctx.strokeStyle = C.orange; ctx.lineWidth = 1;
      [[o.axes.solid, []], [o.axes.dashed, [3, 5]]].forEach(function (group) {
        ctx.setLineDash(group[1]);
        ctx.beginPath();
        group[0].forEach(function (deg) {
          var a = deg * Math.PI / 180, dx = Math.cos(a) * W, dy = Math.sin(a) * W;
          ctx.moveTo(view.half - dx, view.half + dy); ctx.lineTo(view.half + dx, view.half - dy);
        });
        ctx.stroke();
      });
      ctx.restore();
    }
    function draw(t) {
      var r = Math.min(o.maxHop, Math.floor(t * o.hopsPerSec));
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      view.dots(ctx, function (i) { return dist[i] > r; }, C.mut, o.dotR * 0.7);
      view.dots(ctx, function (i) { return dist[i] >= 0 && dist[i] < r; }, C.blue, o.dotR);
      view.dots(ctx, function (i) { return dist[i] === r; }, C.orange, o.dotR * 1.45);
      if (r > 0) view.circle(ctx, r * o.reach);
      axes(Math.min(1, (t - tEnd - 0.2) / 0.6));
      readout.textContent = "hop " + r;
    }
    return figure(name, canvas, { duration: tEnd + 0.9, draw: draw, refresh: view.build });
  }

  floodFigure("grid", document.getElementById("fig-grid"), document.getElementById("fig-grid-read"),
    squareGrid(22), { size: 440, scale: 10, maxHop: 20, hopsPerSec: 4, reach: 1, dotR: 2,
      axes: { solid: [0, 45, 90, 135], dashed: [] } });

  // The perfect dodecagonal quasicrystal. About its centre it has exact
  // six-fold symmetry: mirror axes every 30 degrees.
  var tiling = squareTriangleQuasicrystal(36);
  (function () {
    var c = 0, best = Infinity;
    tiling.pts.forEach(function (p, i) { var d = p[0] * p[0] + p[1] * p[1]; if (d < best) { best = d; c = i; } });
    tiling.center = c;
  })();
  // ---- 3a. The quasicrystal by itself, and a copy of it that can be turned ----
  (function () {
    var canvas = document.getElementById("fig-turn"), readout = document.getElementById("fig-turn-read");
    var W = 460, SCALE = 15, RADIUS = 14.6, ctx = prep(canvas, W, W);
    var view = networkView(tiling, W, SCALE, true), half = W / 2;
    function key(x, y) { return Math.round(x * 1000) + "," + Math.round(y * 1000); }
    var index = new Set();
    tiling.pts.forEach(function (p) { index.add(key(p[0], p[1])); });
    // the part that gets turned: everything within RADIUS of the centre
    var inside = tiling.pts.map(function (p) { return p[0] * p[0] + p[1] * p[1] <= RADIUS * RADIUS; });
    var nodes = tiling.pts.filter(function (p, i) { return inside[i]; });
    var links = tiling.edges.filter(function (e) { return inside[e[0]] && inside[e[1]]; })
      .map(function (e) { return [tiling.pts[e[0]], tiling.pts[e[1]]]; });

    function turned(p, a) { return [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)]; }
    function sx(q) { return half + q[0] * SCALE; }
    function sy(q) { return half - q[1] * SCALE; }

    function base() {
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      view.dots(ctx, function () { return true; }, C.mut, 1.6);
      // the six mirror axes of the tiling
      ctx.save();
      ctx.globalAlpha = 0.7; ctx.strokeStyle = C.orange; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var k = 0; k < 6; k++) {
        var a = k * Math.PI / 6, dx = Math.cos(a) * W, dy = Math.sin(a) * W;
        ctx.moveTo(half - dx, half + dy); ctx.lineTo(half + dx, half - dy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draws the copy turned by `deg`. When `settled`, nodes that have
    // landed on a node of the tiling are blue and the rest are orange.
    function render(deg, settled) {
      var a = deg * Math.PI / 180, i, q, landed = 0;
      base();
      if (deg === 0 && !settled) return;
      ctx.strokeStyle = C.blue; ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (i = 0; i < links.length; i++) {
        var q0 = turned(links[i][0], a), q1 = turned(links[i][1], a);
        ctx.moveTo(sx(q0), sy(q0)); ctx.lineTo(sx(q1), sy(q1));
      }
      ctx.stroke();
      var hit = [], miss = [];
      for (i = 0; i < nodes.length; i++) {
        q = turned(nodes[i], a);
        if (settled && index.has(key(q[0], q[1]))) { hit.push(q); landed++; } else miss.push(q);
      }
      [[hit, C.blue, 2.4], [miss, settled ? C.orange : C.blue, settled ? 3.2 : 2.4]].forEach(function (g) {
        ctx.fillStyle = g[1];
        ctx.beginPath();
        g[0].forEach(function (p) { ctx.moveTo(sx(p) + g[2], sy(p)); ctx.arc(sx(p), sy(p), g[2], 0, TAU); });
        ctx.fill();
      });
      if (settled) {
        readout.textContent = "turned by " + deg + "°: " + (landed === nodes.length ? "all " : landed + " of ") +
          nodes.length + " nodes land on a node" + (landed === nodes.length ? "" : " (" + Math.round(100 * landed / nodes.length) + "%)");
      } else {
        readout.textContent = "turning…";
      }
    }

    var raf = 0, shown = 0, settledNow = false;
    function turn(target) {
      cancelAnimationFrame(raf);
      if (reduceMotion) { shown = target; settledNow = true; render(target, true); return; }
      var t0 = 0, DUR = 700 + 15 * target;
      function step(now) {
        if (!t0) t0 = now;
        var x = Math.min(1, (now - t0) / DUR);
        shown = target * ease(x); settledNow = x >= 1;
        render(settledNow ? target : shown, settledNow);
        raf = x < 1 ? requestAnimationFrame(step) : 0;
      }
      raf = requestAnimationFrame(step);
    }
    document.querySelectorAll("[data-turn]").forEach(function (btn) {
      btn.addEventListener("click", function () { turn(+btn.getAttribute("data-turn")); });
    });

    render(0, false);
    readout.textContent = nodes.length + " nodes shown";
    var started = false;
    new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting || started) return;
      started = true;
      if (!reduceMotion) setTimeout(function () { turn(60); }, 700);
    }, { threshold: 0.5 }).observe(canvas);
    figures.turn = { redraw: function () { view.build(); render(settledNow ? Math.round(shown) : 0, settledNow); } };
  })();

  // reach 0.929: on this tiling the front's corners sit 0.929 length units
  // out per hop (measured; the sides sit at 0.899). The solid axes are
  // mirror axes of the tiling itself and pass through the front's corners;
  // the dashed ones pass through its sides and are mirror axes of the
  // front only.
  floodFigure("tiling", document.getElementById("fig-tiling"), document.getElementById("fig-tiling-read"),
    tiling, { size: 460, scale: 9, maxHop: 26, hopsPerSec: 5, reach: 0.929, dotR: 1.7, shadeSquares: true,
      axes: { solid: [0, 30, 60, 90, 120, 150], dashed: [15, 45, 75, 105, 135, 165] } });

  // =====================================================================
  // 5. Sharing with neighbours. At every tick each node moves its number
  // toward each neighbour's number by a fixed fraction of the difference.
  // =====================================================================

  // ---- on the square grid, side by side with the message flood ----
  (function () {
    var G = 121, mid = (G - 1) / 2, W = 300;
    var STEPS_PER_SEC = 370, DURATION = 5.2, MAX_HOP = 53, SHARE = 1 / 8;
    var readout = document.getElementById("fig-two-read");
    var fctx = prep(document.getElementById("fig-flood"), W, W);
    var actx = prep(document.getElementById("fig-avg"), W, W);

    var small = document.createElement("canvas");
    small.width = G; small.height = G;
    var sctx = small.getContext("2d");
    var img = sctx.createImageData(G, G);

    var u = new Float32Array(G * G), v = new Float32Array(G * G), steps = 0;
    function reset() { u.fill(0); u[mid * G + mid] = 1; steps = 0; }
    function stepOnce() {
      for (var y = 1; y < G - 1; y++) for (var x = 1; x < G - 1; x++) {
        var i = y * G + x;
        v[i] = u[i] + SHARE * (u[i - 1] + u[i + 1] + u[i - G] + u[i + G] - 4 * u[i]);
      }
      var tmp = u; u = v; v = tmp; steps++;
    }
    reset();

    function paint(ctx, band) {
      var cols = bandColors().map(rgb), d = img.data;
      for (var y = 0; y < G; y++) for (var x = 0; x < G; x++) {
        var b = band(x, y), o = (y * G + x) * 4;
        if (b < 0) { d[o + 3] = 0; continue; }
        d[o] = cols[b][0]; d[o + 1] = cols[b][1]; d[o + 2] = cols[b][2]; d[o + 3] = 255;
      }
      sctx.putImageData(img, 0, 0);
      ctx.clearRect(0, 0, W, W);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, W, W);
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, W - 1);
    }

    function draw(t) {
      var target = Math.floor(t * STEPS_PER_SEC);
      if (target < steps) reset();
      while (steps < target) stepOnce();
      var r = MAX_HOP * t / DURATION;
      paint(fctx, function (x, y) {         // reached within r hops; stronger = earlier
        var h = Math.abs(x - mid) + Math.abs(y - mid);
        if (h > r) return -1;
        return h <= r / 3 ? 0 : h <= 2 * r / 3 ? 1 : 2;
      });
      var peak = u[mid * G + mid] || 1;
      paint(actx, function (x, y) { return bandOf(u[y * G + x] / peak); });
      readout.textContent = "tick " + steps;
    }
    figure("two", document.getElementById("fig-avg"), { duration: DURATION, draw: draw });
  })();

  // ---- on the square-triangle tiling ----
  (function () {
    var canvas = document.getElementById("fig-tiling-avg"), readout = document.getElementById("fig-tiling-avg-read");
    var W = 460, ctx = prep(canvas, W, W), view = networkView(tiling, W, 9, true);
    var STEPS_PER_SEC = 100, DURATION = 5, SHARE = 1 / 12;
    var n = tiling.pts.length, adj = tiling.adj, c = tiling.center;
    var u = new Float64Array(n), v = new Float64Array(n), steps = 0;
    function reset() { u.fill(0); u[c] = 1; steps = 0; }
    function stepOnce() {
      for (var i = 0; i < n; i++) {
        var s = 0, nb = adj[i];
        for (var k = 0; k < nb.length; k++) s += u[nb[k]] - u[i];
        v[i] = u[i] + SHARE * s;
      }
      var tmp = u; u = v; v = tmp; steps++;
    }
    reset();

    function draw(t) {
      var target = Math.floor(t * STEPS_PER_SEC);
      if (target < steps) reset();
      while (steps < target) stepOnce();
      var peak = u[c] || 1, cols = bandColors();
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      view.dots(ctx, function (i) { return bandOf(u[i] / peak) < 0; }, C.mut, 1.2);
      [2, 1, 0].forEach(function (b) {
        view.dots(ctx, function (i) { return bandOf(u[i] / peak) === b; }, cols[b], 2.3);
      });
      // The circle is fitted to the values themselves: least squares for
      // -ln(value / peak) = a r^2, then drawn where the outer band ends.
      var num = 0, den = 0, cx = tiling.pts[c][0], cy = tiling.pts[c][1];
      for (var i = 0; i < n; i++) {
        var q = u[i] / peak;
        if (q >= BANDS[0] || q < BANDS[2]) continue;
        var dx = tiling.pts[i][0] - cx, dy = tiling.pts[i][1] - cy, r2 = dx * dx + dy * dy;
        num += r2 * -Math.log(q); den += r2 * r2;
      }
      if (den > 0 && steps > 20) view.circle(ctx, Math.sqrt(-Math.log(BANDS[2]) / (num / den)));
      readout.textContent = "tick " + steps;
    }
    figure("tilingAvg", canvas, { duration: DURATION, draw: draw, refresh: view.build });
  })();

  // =====================================================================
  // 6. The spread chooses the picture: the leaning grid with the spread
  // drawn on it, and a slider for the angle.
  // =====================================================================
  (function () {
    var canvas = document.getElementById("fig-choose"), readout = document.getElementById("fig-choose-read");
    var slider = document.getElementById("choose-angle");
    var W = 460, H = 330, R = 20, SCALE = 6.6, TICKS = 150, SHARE = 1 / 8;
    var ctx = prep(canvas, W, H);
    var G = 2 * R + 1, u = new Float64Array(G * G), v = new Float64Array(G * G);
    function at(i, j) { return (j + R) * G + (i + R); }
    u[at(0, 0)] = 1;
    for (var s = 0; s < TICKS; s++) {
      for (var j = -R + 1; j < R; j++) for (var i = -R + 1; i < R; i++) {
        var k = at(i, j);
        v[k] = u[k] + SHARE * (u[k - 1] + u[k + 1] + u[k - G] + u[k + G] - 4 * u[k]);
      }
      var tmp = u; u = v; v = tmp;
    }
    var peak = u[at(0, 0)];
    // where the outer band ends, measured in grid steps at 90 degrees
    var num = 0, den = 0;
    for (j = -R; j <= R; j++) for (i = -R; i <= R; i++) {
      var q = u[at(i, j)] / peak;
      if (q >= BANDS[0] || q < BANDS[2]) continue;
      var r2 = i * i + j * j; num += r2 * -Math.log(q); den += r2 * r2;
    }
    var outer = Math.sqrt(-Math.log(BANDS[2]) / (num / den));

    function render(angle) {
      var cols = bandColors();
      drawLeaning(ctx, W, H, R, SCALE, angle, {
        edgeColor: C.faint, edgeWidth: 0.8,
        passes: [
          { color: C.mut, radius: 1.1, test: function (i, j) { return bandOf(u[at(i, j)] / peak) < 0; } },
          { color: cols[2], radius: 2.4, test: function (i, j) { return bandOf(u[at(i, j)] / peak) === 2; } },
          { color: cols[1], radius: 2.4, test: function (i, j) { return bandOf(u[at(i, j)] / peak) === 1; } },
          { color: cols[0], radius: 2.4, test: function (i, j) { return bandOf(u[at(i, j)] / peak) === 0; } }
        ]
      });
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = C.sub; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(W / 2, H / 2, outer * SCALE, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      var shown = Math.round(angle);
      if (shown === 90) {
        readout.textContent = "links meet at 90°: the spread is a circle";
      } else {
        // a circle in grid steps becomes an ellipse with this axis ratio
        var ca = Math.abs(Math.cos(angle * Math.PI / 180));
        readout.textContent = "links meet at " + shown + "°: the spread is an ellipse, " +
          Math.sqrt((1 + ca) / (1 - ca)).toFixed(2) + " times as long as it is wide";
      }
    }

    var raf = 0, current = 90;
    function set(angle) { current = angle; slider.value = String(Math.round(angle)); render(angle); }
    slider.addEventListener("input", function () { cancelAnimationFrame(raf); raf = 0; current = +slider.value; render(current); });

    // On first view, lean over and come back upright once, to show what the slider does.
    var started = false;
    new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting || started) return;
      started = true;
      if (reduceMotion) return;
      var t0 = 0, DUR = 3200;
      function step(now) {
        if (!t0) t0 = now;
        var x = Math.min(1, (now - t0) / DUR);
        set(90 - 30 * Math.sin(Math.PI * ease(x)));
        raf = x < 1 ? requestAnimationFrame(step) : 0;
      }
      raf = requestAnimationFrame(step);
    }, { threshold: 0.4 }).observe(canvas);

    set(90);
    figures.choose = { redraw: function () { render(current); } };
  })();

  // ---- replay buttons, and a redraw if the colour theme changes ----
  document.querySelectorAll("[data-replay]").forEach(function (btn) {
    btn.addEventListener("click", function () { figures[btn.getAttribute("data-replay")].play(); });
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
    readColors();
    Object.keys(figures).forEach(function (k) { figures[k].redraw(); });
  });
})();
