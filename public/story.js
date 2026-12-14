// Figures for "Matchstick graphs". Every figure is a small simulation
// drawn on a canvas. One measurement, the spread-distance circle on the
// quasicrystal, is made in advance by tools/make-spread-data.js.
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

  // ---- 1. A graph lacks geometrical structure ----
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
  // Graphs drawn from a list of points: the square grid of section 2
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

  // The squares of a graph, each as four node indices in order round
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

  // ---- 2 and 3. A message floods the graph hop by hop; then a walk goes
  // once round the circle it has reached, and the hops are counted ----
  function floodFigure(name, canvas, readout, net, o) {
    var W = o.size, ctx = prep(canvas, W, W);
    var view = networkView(net, W, o.scale, o.shadeSquares);
    var dist = hopDistances(net.adj, net.center);
    var cx = net.pts[net.center][0], cy = net.pts[net.center][1];
    var walk = circleWalk(net, net.center, o.maxHop), hops = walk.length - 1;
    var tEnd = o.maxHop / o.hopsPerSec;           // the front stops
    var tWalk = tEnd + 1.1;                       // the walk sets off
    var tDone = tWalk + hops / o.walkHopsPerSec;  // the walk is back where it started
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
    function sx(i) { return view.half + (net.pts[i][0] - cx) * o.scale; }
    function sy(i) { return view.half - (net.pts[i][1] - cy) * o.scale; }
    // The first `done` hops of the walk.
    function trail(done) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8; ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(sx(walk[0]), sy(walk[0]));
      for (var k = 1; k <= done; k++) ctx.lineTo(sx(walk[k]), sy(walk[k]));
      ctx.stroke();
    }
    function draw(t) {
      var r = Math.min(o.maxHop, Math.floor(t * o.hopsPerSec));
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      view.dots(ctx, function (i) { return dist[i] > r; }, C.mut, o.dotR * 0.7);
      view.dots(ctx, function (i) { return dist[i] >= 0 && dist[i] < r; }, C.blue, o.dotR);
      var done = t < tWalk ? -1 : Math.min(hops, Math.floor((t - tWalk) * o.walkHopsPerSec));
      if (done >= 0) trail(done);                 // under the circle's nodes, so they stay visible
      view.dots(ctx, function (i) { return dist[i] === r; }, C.orange, o.dotR * 1.45);
      if (r > 0) view.circle(ctx, r * o.reach);
      axes(Math.min(1, (t - tEnd - 0.2) / 0.6));
      if (done < 0) { readout.textContent = "hop " + r; return; }
      ctx.fillStyle = C.ink;                      // the walker
      ctx.beginPath(); ctx.arc(sx(walk[done]), sy(walk[done]), o.dotR * 2.2, 0, TAU); ctx.fill();
      readout.textContent = done < hops
        ? "radius " + o.maxHop + " hops · walked " + done + " hops"
        : "radius " + o.maxHop + " hops · once round " + hops + " hops · π = " + hops + " ÷ " +
          (2 * o.maxHop) + " = " + (hops / (2 * o.maxHop)).toFixed(2);
    }
    return figure(name, canvas, { duration: tDone + 0.1, draw: draw, refresh: view.build });
  }

  floodFigure("grid", document.getElementById("fig-grid"), document.getElementById("fig-grid-read"),
    squareGrid(22), { size: 440, scale: 10, maxHop: 20, hopsPerSec: 4, walkHopsPerSec: 32, reach: 1, dotR: 2,
      axes: { solid: [0, 45, 90, 135], dashed: [] } });

  // The perfect dodecagonal quasicrystal. About its centre it has exact
  // six-fold symmetry: mirror axes every 30 degrees.
  var tiling = squareTriangleQuasicrystal(36);
  (function () {
    var c = 0, best = Infinity;
    tiling.pts.forEach(function (p, i) { var d = p[0] * p[0] + p[1] * p[1]; if (d < best) { best = d; c = i; } });
    tiling.center = c;
  })();
  // reach 0.929: on this tiling the front's corners sit 0.929 length units
  // out per hop (measured; the sides sit at 0.899). The solid axes are
  // mirror axes of the tiling itself and pass through the front's corners;
  // the dashed ones pass through its sides and are mirror axes of the
  // front only.
  floodFigure("tiling", document.getElementById("fig-tiling"), document.getElementById("fig-tiling-read"),
    tiling, { size: 460, scale: 9, maxHop: 26, hopsPerSec: 5, walkHopsPerSec: 32, reach: 0.929, dotR: 1.7, shadeSquares: true,
      axes: { solid: [0, 30, 60, 90, 120, 150], dashed: [15, 45, 75, 105, 135, 165] } });

  // =====================================================================
  // 4. Distance from spreading.
  //
  // The spread on the square grid: write 1 on a node; at every tick, along
  // every link, an eighth of the difference between its two ends moves from
  // the fuller end to the emptier. After `ticks` ticks the node has made a
  // pattern. The spread distance between two nodes is the root of the summed
  // squared differences between their two patterns.
  //
  // On the grid every pattern is a shifted copy of every other, so the sum
  // can be done as a Fourier sum on a grid that wraps round after M nodes
  // (far more than the spread reaches). Returns a function of the offset
  // (x, y) between the two nodes.
  // =====================================================================
  function gridSpreadDistance(ticks) {
    var M = 256, cs = new Float64Array(M), w = new Float64Array(M * M), a, b;
    for (a = 0; a < M; a++) cs[a] = Math.cos(TAU * a / M);
    for (a = 0; a < M; a++) for (b = 0; b < M; b++) {
      w[a * M + b] = Math.pow(1 - (4 - 2 * cs[a] - 2 * cs[b]) / 8, 2 * ticks);
    }
    return function (x, y) {
      x = Math.abs(x); y = Math.abs(y);
      var s = 0;
      for (var a = 0; a < M; a++) {
        var ca = cs[(a * x) % M], row = 0;
        for (var b = 0; b < M; b++) row += w[a * M + b] * (1 - ca * cs[(b * y) % M]);
        s += row;
      }
      return Math.sqrt(2 * s / (M * M));
    };
  }

  // ---- the distances to the nodes around one node, as the wait grows ----
  (function () {
    var canvas = document.getElementById("fig-near"), readout = document.getElementById("fig-near-read");
    var W = 440, R = 2, STEP = 88, DUR = 7, ctx = prep(canvas, W, W);
    var WAITS = [1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 300, 500, 800, 1000];
    // one row per wait: the distance to (x, y) for 0 <= y <= x <= 2, in units of the distance to a neighbour
    var table = WAITS.map(function (ticks) {
      var D = gridSpreadDistance(ticks), unit = D(1, 0), row = {};
      for (var x = 0; x <= R; x++) for (var y = 0; y <= x; y++) row[x + "," + y] = D(x, y) / unit;
      return row;
    });
    function X(i) { return W / 2 + i * STEP; }
    function Y(j) { return W / 2 - j * STEP - 8; }
    function draw(t) {
      var k = Math.min(WAITS.length - 1, Math.floor(t / DUR * WAITS.length)), row = table[k], i, j;
      ctx.clearRect(0, 0, W, W);
      ctx.strokeStyle = C.faint; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (j = -R; j <= R; j++) { ctx.moveTo(X(-R) - 30, Y(j)); ctx.lineTo(X(R) + 30, Y(j)); }
      for (i = -R; i <= R; i++) { ctx.moveTo(X(i), Y(-R) + 30); ctx.lineTo(X(i), Y(R) - 30); }
      ctx.stroke();
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.font = "600 15px system-ui, -apple-system, 'Segoe UI', sans-serif";
      for (j = -R; j <= R; j++) for (i = -R; i <= R; i++) {
        var a = Math.max(Math.abs(i), Math.abs(j)), b = Math.min(Math.abs(i), Math.abs(j)), here = a === 0;
        ctx.fillStyle = here ? C.orange : C.blue;
        ctx.beginPath(); ctx.arc(X(i), Y(j), here ? 6 : 4.5, 0, TAU); ctx.fill();
        // a patch of background behind the number, so the link under it does not cross the digits
        ctx.fillStyle = C.surface; ctx.fillRect(X(i) - 20, Y(j) + 9, 40, 19);
        ctx.fillStyle = here ? C.orange : C.ink;
        ctx.fillText(here ? "0" : row[a + "," + b].toFixed(2), X(i), Y(j) + 11);
      }
      readout.textContent = "after " + WAITS[k].toLocaleString("en") + (WAITS[k] === 1 ? " tick" : " ticks") +
        " · diagonal " + row["1,1"].toFixed(2) + " · two links " + row["2,0"].toFixed(2) +
        " · knight’s move " + row["2,1"].toFixed(2);
    }
    figure("near", canvas, { duration: DUR, draw: draw });
  })();

  // =====================================================================
  // 5. Third geometrical measurement: the circle measured again, with a
  // ruler laid along short steps whose lengths are spread distances.
  // `measure()` returns { dist, loop, length } as ruledCircle does, plus
  // `lens`, the length of each step of the loop; or null if there is nothing
  // to show.
  // =====================================================================
  function ringFigure(name, canvas, readout, net, o, measure, label) {
    var W = o.size, ctx = prep(canvas, W, W);
    var view = networkView(net, W, o.scale, o.shadeSquares);
    var cx = net.pts[net.center][0], cy = net.pts[net.center][1];
    var T_FILL = 1.2, T_GO = 1.6, T_ROUND = 3.2;
    function sx(i) { return view.half + (net.pts[i][0] - cx) * o.scale; }
    function sy(i) { return view.half - (net.pts[i][1] - cy) * o.scale; }
    function draw(t) {
      var m = measure();
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      if (!m || !m.loop) {
        view.dots(ctx, function () { return true; }, C.mut, o.dotR * 0.7);
        readout.textContent = "the spread distances for this figure did not load";
        return;
      }
      var dist = m.dist, loop = m.loop, steps = loop.length - 1;
      var reach = o.radius * Math.min(1, t / T_FILL);
      view.dots(ctx, function (i) { return !(dist[i] < reach); }, C.mut, o.dotR * 0.7);
      view.dots(ctx, function (i) { return dist[i] < reach; }, C.blue, o.dotR);
      var done = t < T_GO ? -1 : Math.min(steps, Math.floor((t - T_GO) / T_ROUND * steps));
      if (done >= 0) {
        ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8; ctx.lineJoin = "round";
        ctx.beginPath(); ctx.moveTo(sx(loop[0]), sy(loop[0]));
        for (var k = 1; k <= done; k++) ctx.lineTo(sx(loop[k]), sy(loop[k]));
        ctx.stroke();
        ctx.fillStyle = C.orange;
        ctx.beginPath();
        for (k = 0; k <= done; k++) { ctx.moveTo(sx(loop[k]) + o.dotR * 1.45, sy(loop[k])); ctx.arc(sx(loop[k]), sy(loop[k]), o.dotR * 1.45, 0, TAU); }
        ctx.fill();
      }
      if (t >= T_FILL) view.circle(ctx, o.drawnRadius);
      var head = label() + " · radius " + o.radius;
      if (done < 0) { readout.textContent = head; return; }
      var walked = 0;
      for (k = 0; k < done; k++) walked += m.lens[k];
      readout.textContent = done < steps
        ? head + " · walked " + walked.toFixed(1)
        : head + " · once round " + m.length.toFixed(1) + " · π = " + m.length.toFixed(1) + " ÷ " +
          (2 * o.radius) + " = " + (m.length / (2 * o.radius)).toFixed(2);
    }
    return figure(name, canvas, { duration: T_GO + T_ROUND + 0.1, draw: draw, refresh: view.build });
  }

  // ---- on the square grid, after a wait of 1,000 ticks; the longest step allowed is chosen with buttons ----
  (function () {
    var H = 27, N = 2 * H + 1, RADIUS = 20, net = squareGrid(H);
    var D = gridSpreadDistance(1000), unit = D(1, 0), kinds = [], x, y;
    for (x = -5; x <= 5; x++) for (y = -5; y <= 5; y++) {
      var drawn = Math.hypot(x, y);
      if (drawn > 0 && drawn <= 5) kinds.push({ x: x, y: y, drawn: drawn, length: 0 });
    }
    var cache = {};
    kinds.forEach(function (k) {       // the grid's symmetry: eight offsets share each distance
      var a = Math.max(Math.abs(k.x), Math.abs(k.y)), b = Math.min(Math.abs(k.x), Math.abs(k.y)), key = a + "," + b;
      if (!(key in cache)) cache[key] = D(a, b) / unit;
      k.length = cache[key];
    });
    var limit = 5, results = {};
    function measure() {
      if (results[limit]) return results[limit];
      var use = kinds.filter(function (k) { return k.drawn <= limit + 1e-9; }), band = 0;
      use.forEach(function (k) { band = Math.max(band, k.length); });
      function steps(i) {
        var p = net.pts[i], to = [], len = [];
        for (var q = 0; q < use.length; q++) {
          var a = p[0] + use[q].x, b = p[1] + use[q].y;
          if (a >= -H && a <= H && b >= -H && b <= H) { to.push((a + H) * N + (b + H)); len.push(use[q].length); }
        }
        return [to, len];
      }
      var m = ruledCircle(net.pts, net.center, steps, RADIUS, band);
      m.kinds = use.length;
      m.lens = [];
      for (var q = 1; q < m.loop.length; q++) {
        var a = Math.abs(net.pts[m.loop[q]][0] - net.pts[m.loop[q - 1]][0]);
        var b = Math.abs(net.pts[m.loop[q]][1] - net.pts[m.loop[q - 1]][1]);
        m.lens.push(cache[Math.max(a, b) + "," + Math.min(a, b)]);
      }
      return (results[limit] = m);
    }
    function label() {
      return limit === 1 ? "steps along links only"
        : limit === 1.5 ? "steps along links and diagonals"
        : "steps up to " + limit + " links (" + measure().kinds + " kinds)";
    }
    var fig = ringFigure("ring", document.getElementById("fig-ring"), document.getElementById("fig-ring-read"),
      net, { size: 440, scale: 7.8, dotR: 1.7, radius: RADIUS, drawnRadius: RADIUS }, measure, label);
    var buttons = document.querySelectorAll("[data-step]");
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        limit = +btn.getAttribute("data-step");
        buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        fig.seen = true;
        if (reduceMotion) fig.still(); else fig.play();
      });
    });
  })();

  // ---- on the quasicrystal. Its spread distances take about a minute to
  // compute, so this one measurement is made in advance, with the same
  // ruledCircle, by tools/make-spread-data.js. spread-data.js lists the nodes
  // near the circle by their coordinates, each one's distance from the
  // centre, and the route round the circle. ----
  (function () {
    var S = window.SPREAD_DATA, result = null, tried = false;
    function bytes(text) {
      var bin = atob(text), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    function measure() {
      if (tried) return result;
      tried = true;
      if (!S) return null;
      var xy = bytes(S.nodes), dd = bytes(S.dist), index = new Map(), ids = [], k;
      function int16(q) { var v = xy[2 * q] | (xy[2 * q + 1] << 8); return v > 32767 ? v - 65536 : v; }
      tiling.pts.forEach(function (p, i) { index.set(Math.round(p[0] * 1000) + "," + Math.round(p[1] * 1000), i); });
      var dist = new Float64Array(tiling.pts.length).fill(Infinity);
      for (k = 0; k < S.count; k++) {
        var id = index.get(int16(2 * k) + "," + int16(2 * k + 1));
        if (id === undefined) return null;           // the file is for a different tiling
        ids.push(id);
        dist[id] = (dd[2 * k] | (dd[2 * k + 1] << 8)) / S.scale;
      }
      result = { dist: dist, loop: S.loop.map(function (q) { return ids[q]; }), length: S.length, lens: S.steps };
      return result;
    }
    ringFigure("ringTiling", document.getElementById("fig-ring-tiling"), document.getElementById("fig-ring-tiling-read"),
      tiling, { size: 460, scale: 9, dotR: 1.7, shadeSquares: true, radius: S ? S.radius : 20, drawnRadius: S ? S.radius : 20 }, measure,
      function () { return "steps up to " + (S ? String(S.limit).replace(".5", "½") : "") + " links"; });
  })();

  // =====================================================================
  // 6. From hops to spreading: a message that fades.
  //
  // At every tick each node passes what it holds to its four neighbours in
  // equal shares, and the fraction `loss` of it is lost on the way. `total`
  // is everything that ever arrives at each node, which is the sum over all
  // routes from the centre of (1 - loss)/4 per step. It is found by sweeping
  // "a node's total is what its neighbours send it, plus 1 at the centre"
  // until the totals stop changing. The distance of a node from the centre
  // is minus the logarithm of its total over the centre's own.
  // =====================================================================
  function fadingTotals(half, loss) {
    var n = 2 * half + 1, pass = (1 - loss) / 4, u = new Float64Array(n * n), v = new Float64Array(n * n);
    var centre = half * n + half, i, j, k, sweep;
    for (sweep = 1; sweep <= 6000; sweep++) {
      var change = 0;
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
        k = i * n + j;
        var s = (i > 0 ? u[k - n] : 0) + (i < n - 1 ? u[k + n] : 0) + (j > 0 ? u[k - 1] : 0) + (j < n - 1 ? u[k + 1] : 0);
        v[k] = pass * s + (k === centre ? 1 : 0);
        if (v[k] > 1e-300 && (v[k] - u[k]) / v[k] > change) change = (v[k] - u[k]) / v[k];
      }
      var tmp = u; u = v; v = tmp;
      if (change < 1e-10 && sweep > 2 * half) break;
    }
    return function (x, y) { return -Math.log(u[(x + half) * n + (y + half)] / u[centre]); };
  }
  (function () {
    var canvas = document.getElementById("fig-fade"), readout = document.getElementById("fig-fade-read");
    var slider = document.getElementById("fade-loss");
    var HALF = 34, W = 440, SCALE = 7.6, REACH = 14, net = squareGrid(28);
    var LOSS = [0.9999, 0.999, 0.99, 0.9, 0.5, 0.2, 0.05, 0.01];
    var NAMES = ["99.99%", "99.9%", "99%", "90%", "50%", "20%", "5%", "1%"];
    var ctx = prep(canvas, W, W), view = networkView(net, W, SCALE, false), shapes = [];
    function shape(k) {
      if (shapes[k]) return shapes[k];
      var d = fadingTotals(HALF, LOSS[k]), edge = d(REACH, 0), inside = new Uint8Array(net.pts.length), q;
      net.pts.forEach(function (p, i) { if (d(p[0], p[1]) <= edge + 1e-9) inside[i] = 1; });
      // how far the circle reaches along the diagonal, in links as the crow flies
      for (q = 1; d(q, q) <= edge; q++) { /* the last diagonal node inside */ }
      var diagonal = (q - 1 + (edge - d(q - 1, q - 1)) / (d(q, q) - d(q - 1, q - 1))) * Math.SQRT2;
      return (shapes[k] = { inside: inside, short: 1 - diagonal / REACH });
    }
    function render(k) {
      var s = shape(k);
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      view.dots(ctx, function (i) { return !s.inside[i]; }, C.mut, 1.2);
      view.dots(ctx, function (i) { return s.inside[i] === 1; }, C.blue, 1.9);
      view.dots(ctx, function (i) { return i === net.center; }, C.orange, 3.2);
      view.circle(ctx, REACH);
      var pct = 100 * s.short;
      readout.textContent = NAMES[k] + " lost · the circle reaches " +
        (Math.abs(pct) < 0.95 ? pct.toFixed(1) : pct.toFixed(0)) + "% less far along the diagonal than along a link";
    }
    var current = 0;
    function set(k) { current = k; slider.value = String(k); render(k); }
    slider.addEventListener("input", function () { started = true; clearTimeout(timer); current = +slider.value; render(current); });

    // On first view, step from heavy loss to light once, to show what the slider does.
    var started = false, timer = 0;
    new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting || started) return;
      started = true;
      if (reduceMotion) { set(LOSS.length - 1); return; }
      var k = 0;
      (function next() { set(k); if (++k < LOSS.length) timer = setTimeout(next, 900); })();
    }, { threshold: 0.4 }).observe(canvas);

    set(0);
    figures.fade = { redraw: function () { view.build(); render(current); } };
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
