// Shared by every page of the story: colours taken from the page's CSS, a
// canvas set up for sharp drawing, figures that play when they scroll into
// view, and graphs drawn from a list of points.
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
  // Graphs drawn from a list of points.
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

  // Call once, after every figure on the page has been made: replay
  // buttons, and a redraw if the colour theme changes.
  function wire() {
    document.querySelectorAll("[data-replay]").forEach(function (btn) {
      btn.addEventListener("click", function () { figures[btn.getAttribute("data-replay")].play(); });
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      readColors();
      Object.keys(figures).forEach(function (k) { figures[k].redraw(); });
    });
  }

  window.Fig = {
    C: C, TAU: TAU, reduceMotion: reduceMotion, prep: prep, rgb: rgb, figure: figure, figures: figures,
    squareGrid: squareGrid, findSquares: findSquares, networkView: networkView, wire: wire
  };
})();
