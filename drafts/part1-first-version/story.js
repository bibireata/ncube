// Figures for "A space you could build". Every figure is a small simulation
// drawn on a canvas; nothing is pre-recorded.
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
      redraw: function () { if (opts.refresh) opts.refresh(); if (!raf) opts.draw(opts.loop ? opts.stillAt : (fig.seen ? opts.duration : 0)); },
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
  // 1 and 2. A message flooding a network, hop by hop
  // =====================================================================
  function floodFigure(name, canvas, readout, net, o) {
    var W = o.size, half = W / 2;
    var ctx = prep(canvas, W, W);
    var dist = hopDistances(net.adj, net.center);
    var cx = net.pts[net.center][0], cy = net.pts[net.center][1];

    var nodes = [];
    net.pts.forEach(function (p, i) {
      var x = half + (p[0] - cx) * o.scale, y = half - (p[1] - cy) * o.scale;
      if (x > -3 && x < W + 3 && y > -3 && y < W + 3) nodes.push({ x: x, y: y, d: dist[i] });
    });

    var edgeLayer = null;
    function buildEdges() {
      edgeLayer = document.createElement("canvas");
      var ectx = prep(edgeLayer, W, W);
      ectx.strokeStyle = C.faint;
      ectx.lineWidth = 1;
      ectx.beginPath();
      net.edges.forEach(function (e) {
        var a = net.pts[e[0]], b = net.pts[e[1]];
        ectx.moveTo(half + (a[0] - cx) * o.scale, half - (a[1] - cy) * o.scale);
        ectx.lineTo(half + (b[0] - cx) * o.scale, half - (b[1] - cy) * o.scale);
      });
      ectx.stroke();
    }
    buildEdges();

    function dots(test, color, radius) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (var i = 0; i < nodes.length; i++) {
        var v = nodes[i];
        if (test(v.d)) { ctx.moveTo(v.x + radius, v.y); ctx.arc(v.x, v.y, radius, 0, TAU); }
      }
      ctx.fill();
    }

    function draw(t) {
      var r = Math.min(o.maxHop, Math.floor(t * o.hopsPerSec));
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(edgeLayer, 0, 0, W, W);
      dots(function (d) { return d > r; }, C.mut, o.dotR * 0.7);
      dots(function (d) { return d >= 0 && d < r; }, C.blue, o.dotR);
      dots(function (d) { return d === r; }, C.orange, o.dotR * 1.45);
      if (r > 0) {
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = C.sub;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(half, half, r * o.reach * o.scale, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      readout.textContent = "hop " + r;
    }

    return figure(name, canvas, {
      duration: o.maxHop / o.hopsPerSec + 0.05,
      draw: draw,
      refresh: buildEdges
    });
  }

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

  floodFigure("grid", document.getElementById("fig-grid"), document.getElementById("fig-grid-read"),
    squareGrid(22), { size: 440, scale: 10, maxHop: 20, hopsPerSec: 4, reach: 1, dotR: 2 });

  (function () {
    var T = squareTriangleTiling(2, 12);
    var c = 0, best = Infinity;
    T.pts.forEach(function (p, i) { var d = p[0] * p[0] + p[1] * p[1]; if (d < best) { best = d; c = i; } });
    T.center = c;
    // reach 0.928: on this tiling the front's corners sit 0.928 length units
    // out per hop (measured; the sides sit at 0.898).
    floodFigure("tiling", document.getElementById("fig-tiling"), document.getElementById("fig-tiling-read"),
      T, { size: 460, scale: 9, maxHop: 26, hopsPerSec: 5, reach: 0.928, dotR: 1.7 });
  })();

  // =====================================================================
  // 3. A point charge radiates and falls in; a ring of charge does not
  // =====================================================================
  (function () {
    var W = 260, mid = W / 2, A = 92;
    var PERIOD = 7.2, FALL = 5.2, OMEGA0 = 2.4, WAVE_SPEED = 52, WAVE_EVERY = 0.42, WAVE_LIFE = 2.1;

    // Classical radiating orbit: radius shrinks as (1 - t/T)^(1/3) and the
    // angular speed rises as radius^(-3/2).
    function orbit(u) {
      var s = Math.max(0, 1 - u / FALL);
      var a = A * Math.pow(s, 1 / 3);
      var th = 2 * OMEGA0 * FALL * (1 - Math.sqrt(s));
      return [mid + a * Math.cos(th), mid - a * Math.sin(th)];
    }

    var pctx = prep(document.getElementById("fig-point"), W, W);
    function drawPoint(t) {
      var u = t % PERIOD, ctx = pctx, k, p;
      ctx.clearRect(0, 0, W, W);
      // radiation
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = C.orange;
      for (k = 0; k * WAVE_EVERY <= Math.min(u, FALL); k++) {
        var age = u - k * WAVE_EVERY;
        if (age > WAVE_LIFE) continue;
        p = orbit(k * WAVE_EVERY);
        ctx.globalAlpha = 0.55 * (1 - age / WAVE_LIFE);
        ctx.beginPath(); ctx.arc(p[0], p[1], age * WAVE_SPEED, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // path so far
      ctx.strokeStyle = C.faint; ctx.lineWidth = 1.2;
      ctx.beginPath();
      var end = Math.min(u, FALL);
      for (var s = 0; s <= end; s += 0.02) { p = orbit(s); if (s === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
      // proton and electron
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(mid, mid, 4, 0, TAU); ctx.fill();
      if (u < FALL) {
        p = orbit(u);
        ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(p[0], p[1], 5.5, 0, TAU); ctx.fill();
      }
    }
    figure("point", document.getElementById("fig-point"), { loop: true, stillAt: 2.6, draw: drawPoint });

    var rctx = prep(document.getElementById("fig-ring"), W, W);
    function drawRing(t) {
      var ctx = rctx;
      ctx.clearRect(0, 0, W, W);
      ctx.strokeStyle = C["blue-soft"]; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(mid, mid, A, 0, TAU); ctx.stroke();
      // moving dashes: the charge is flowing, but the picture never changes
      ctx.strokeStyle = C.blue; ctx.lineWidth = 3;
      ctx.setLineDash([10, 14]);
      ctx.lineDashOffset = t * OMEGA0 * A;
      ctx.beginPath(); ctx.arc(mid, mid, A, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(mid, mid, 4, 0, TAU); ctx.fill();
    }
    figure("ring", document.getElementById("fig-ring"), { loop: true, stillAt: 0, draw: drawRing });
  })();

  // =====================================================================
  // 4. The hypercube, built by doubling
  // =====================================================================
  (function () {
    var canvas = document.getElementById("fig-cube"), readout = document.getElementById("fig-cube-read");
    var addBtn = document.getElementById("cube-add"), resetBtn = document.getElementById("cube-reset");
    var W = 460, H = 340, ctx = prep(canvas, W, H);
    // The direction in which each new copy slides. Later copies slide farther,
    // so the picture stays a recognisable "two of the previous thing, joined".
    var DIRS = [[1, 0], [0, 1], [0.5, 0.38], [1.95, 0.24], [0.32, 1.9], [4.4, 0.6], [0.7, 4.3]];
    var MAXN = DIRS.length;
    var n = 0, anim = null, raf = 0, timer = 0, autoTarget = 0;

    function view(m) {
      var minx = 0, maxx = 0, miny = 0, maxy = 0;
      for (var b = 0; b < (1 << m); b++) {
        var x = 0, y = 0;
        for (var k = 0; k < m; k++) if (b >> k & 1) { x += DIRS[k][0]; y += DIRS[k][1]; }
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
      var w = maxx - minx, h = maxy - miny;
      var s = Math.min((W - 60) / Math.max(w, 1e-6), (H - 60) / Math.max(h, 1e-6), 110);
      return { cx: (minx + maxx) / 2, cy: (miny + maxy) / 2, s: s };
    }
    function ease(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }

    function render(frac) {
      var m = frac > 0 ? n + 1 : n, e = ease(frac);
      var v0 = view(n), v1 = frac > 0 ? view(n + 1) : v0;
      var s = v0.s + (v1.s - v0.s) * e, vx = v0.cx + (v1.cx - v0.cx) * e, vy = v0.cy + (v1.cy - v0.cy) * e;
      var N = 1 << m, px = new Float32Array(N), py = new Float32Array(N), b, k;
      for (b = 0; b < N; b++) {
        var x = 0, y = 0;
        for (k = 0; k < m; k++) if (b >> k & 1) {
          var f = (k === n && frac > 0) ? e : 1;
          x += DIRS[k][0] * f; y += DIRS[k][1] * f;
        }
        px[b] = W / 2 + (x - vx) * s; py[b] = H / 2 - (y - vy) * s;
      }
      ctx.clearRect(0, 0, W, H);
      for (k = 0; k < m; k++) {
        var isNew = (k === n && frac > 0);
        ctx.strokeStyle = isNew ? C.orange : C["blue-soft"];
        ctx.lineWidth = isNew ? 1.6 : (m > 5 ? 0.8 : 1.2);
        ctx.beginPath();
        for (b = 0; b < N; b++) if (!(b >> k & 1)) { ctx.moveTo(px[b], py[b]); ctx.lineTo(px[b | (1 << k)], py[b | (1 << k)]); }
        ctx.stroke();
      }
      var rad = Math.max(1.8, 6.5 - m * 0.75);
      ctx.fillStyle = C.blue;
      ctx.beginPath();
      for (b = 0; b < N; b++) { ctx.moveTo(px[b] + rad, py[b]); ctx.arc(px[b], py[b], rad, 0, TAU); }
      ctx.fill();
    }

    function describe() {
      if (n === 0) { readout.textContent = "1 node"; }
      else {
        readout.textContent = n + (n === 1 ? " dimension · " : " dimensions · ") + (1 << n) + " nodes · " +
          n + (n === 1 ? " link" : " links") + " per node · farthest node " + n + (n === 1 ? " hop away" : " hops away");
      }
      addBtn.disabled = !!anim || n >= MAXN;
    }

    function step(now) {
      var frac = Math.min(1, (now - anim.t0) / anim.dur);
      render(frac);
      if (frac < 1) { raf = requestAnimationFrame(step); return; }
      n++; anim = null; raf = 0; render(0); describe();
      if (n < autoTarget) timer = setTimeout(add, 450);
    }
    function add() {
      if (anim || n >= MAXN) return;
      anim = { t0: performance.now(), dur: 1100 };
      describe();
      raf = requestAnimationFrame(step);
    }
    function halt() { cancelAnimationFrame(raf); clearTimeout(timer); raf = 0; anim = null; autoTarget = 0; }

    addBtn.addEventListener("click", function () { autoTarget = 0; clearTimeout(timer); add(); });
    resetBtn.addEventListener("click", function () { halt(); n = 0; render(0); describe(); });

    render(0); describe();
    var started = false;
    new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting || started) return;
      started = true;
      if (reduceMotion) { n = 4; render(0); describe(); }
      else { autoTarget = 4; timer = setTimeout(add, 500); }
    }, { threshold: 0.4 }).observe(canvas);

    figures.cube = { redraw: function () { if (!anim) render(0); } };
  })();

  // =====================================================================
  // 6. One grid, two rules
  // =====================================================================
  (function () {
    var G = 121, mid = (G - 1) / 2, W = 300;
    var STEPS_PER_SEC = 370, DURATION = 5.2, MAX_HOP = 53;
    var readout = document.getElementById("fig-two-read");
    var fctx = prep(document.getElementById("fig-flood"), W, W);
    var actx = prep(document.getElementById("fig-avg"), W, W);

    var small = document.createElement("canvas");
    small.width = G; small.height = G;
    var sctx = small.getContext("2d");
    var img = sctx.createImageData(G, G);

    var u = new Float32Array(G * G), v = new Float32Array(G * G), steps = 0;
    function reset() { u.fill(0); u[mid * G + mid] = 1; steps = 0; }
    // Rule B: keep half, take an eighth from each of the four neighbours.
    function stepOnce() {
      for (var y = 1; y < G - 1; y++) for (var x = 1; x < G - 1; x++) {
        var i = y * G + x;
        v[i] = 0.5 * u[i] + 0.125 * (u[i - 1] + u[i + 1] + u[i - G] + u[i + G]);
      }
      var tmp = u; u = v; v = tmp; steps++;
    }
    reset();

    function paint(ctx, bandOf) {
      var bands = [rgb(C.blue), rgb(C["blue-soft"]), rgb(C["blue-pale"])];
      var d = img.data;
      for (var y = 0; y < G; y++) for (var x = 0; x < G; x++) {
        var b = bandOf(x, y), o = (y * G + x) * 4;
        if (b < 0) { d[o + 3] = 0; continue; }
        d[o] = bands[b][0]; d[o + 1] = bands[b][1]; d[o + 2] = bands[b][2]; d[o + 3] = 255;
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
      // Rule A: reached within r hops; darker = reached earlier
      paint(fctx, function (x, y) {
        var h = Math.abs(x - mid) + Math.abs(y - mid);
        if (h > r) return -1;
        return h <= r / 3 ? 0 : h <= 2 * r / 3 ? 1 : 2;
      });
      // Rule B: darker = more has arrived, relative to the peak
      var peak = u[mid * G + mid] || 1;
      paint(actx, function (x, y) {
        var q = u[y * G + x] / peak;
        return q >= 0.6 ? 0 : q >= 0.25 ? 1 : q >= 0.06 ? 2 : -1;
      });
      readout.textContent = "tick " + steps;
    }

    figure("two", document.getElementById("fig-avg"), { duration: DURATION, draw: draw });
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
