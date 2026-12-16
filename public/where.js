// Figures for Part 3, "Where am I?". Every figure works its numbers out in
// the browser, using the helpers in figures.js.
(function () {
  "use strict";

  var F = window.Fig, C = F.C, TAU = F.TAU, prep = F.prep, figure = F.figure;

  function quasicrystal(radius) {
    var net = squareTriangleQuasicrystal(radius), c = 0, best = Infinity;
    net.pts.forEach(function (p, i) { var d = p[0] * p[0] + p[1] * p[1]; if (d < best) { best = d; c = i; } });
    net.center = c;
    return net;
  }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function signed(n) { return n < 0 ? "−" + (-n) : String(n); }

  // A small repeatable source of random numbers, so that a figure plays the
  // same way each time the page is opened.
  function randomSource(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- the compass ----
  // On the drawing, every link points along one of twelve directions, 30
  // degrees apart. direction() returns which: 0 for 0 degrees, 1 for 30, ...
  function direction(net, u, v) {
    var a = Math.atan2(net.pts[v][1] - net.pts[u][1], net.pts[v][0] - net.pts[u][0]) * 6 / Math.PI;
    return ((Math.round(a) % 12) + 12) % 12;
  }
  // What one step in each direction adds to an address of four whole
  // numbers. The numbers count steps at 0, 30, 60 and 90 degrees. A step at
  // 120 degrees is a step at 60 followed by a step back along 0 (the two
  // other sides of a triangle); likewise 150 is 90 less 30. The six opposite
  // directions subtract.
  var STEP = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [-1, 0, 1, 0], [0, -1, 0, 1]];
  for (var k = 0; k < 6; k++) STEP.push(STEP[k].map(function (x) { return -x; }));

  // The address of every node: start from the centre and add up steps.
  function addresses(net) {
    var addr = new Array(net.pts.length), queue = [net.center];
    addr[net.center] = [0, 0, 0, 0];
    for (var h = 0; h < queue.length; h++) {
      var u = queue[h], nb = net.adj[u];
      for (var i = 0; i < nb.length; i++) {
        if (addr[nb[i]]) continue;
        var d = STEP[direction(net, u, nb[i])];
        addr[nb[i]] = addr[u].map(function (x, j) { return x + d[j]; });
        queue.push(nb[i]);
      }
    }
    return addr;
  }

  // =====================================================================
  // 1. How many nodes are within r hops? The flood of Part 2, with the
  // count read off at 10, 20 and 40 hops.
  // =====================================================================
  (function () {
    var W = 300, TICKS = 40, PER_SEC = 6, MARKS = [10, 20, 40];
    function panel(canvas, label, net, scale, dotR) {
      var ctx = prep(canvas, W, W), view = F.networkView(net, W, scale, false);
      var hop = hopDistances(net.adj, net.center), counts = [];
      for (var t = 0; t <= TICKS; t++) counts.push(0);
      for (var i = 0; i < hop.length; i++) if (hop[i] >= 0) for (t = hop[i]; t <= TICKS; t++) counts[t]++;
      return {
        view: view, counts: counts,
        draw: function (r) {
          ctx.clearRect(0, 0, W, W);
          ctx.drawImage(view.layer, 0, 0, W, W);
          view.dots(ctx, function (i) { return hop[i] >= 0 && hop[i] <= r && MARKS.indexOf(hop[i]) < 0; }, C["blue-soft"], dotR);
          view.dots(ctx, function (i) { return hop[i] <= r && MARKS.indexOf(hop[i]) >= 0; }, C.orange, dotR * 1.2);
          var seen = MARKS.filter(function (m) { return m <= r; });
          label.textContent = seen.length
            ? seen.map(function (m) { return m + " hops: " + commas(counts[m]); }).join(" · ")
            : commas(counts[r]) + (counts[r] === 1 ? " node" : " nodes");
        }
      };
    }
    var a = panel(document.getElementById("fig-count-a"), document.getElementById("fig-count-a-read"), F.squareGrid(41), 3.55, 1.25);
    var b = panel(document.getElementById("fig-count-b"), document.getElementById("fig-count-b-read"), quasicrystal(42), 3.55, 1.25);
    var readout = document.getElementById("fig-count-read");
    figure("count", document.getElementById("fig-count"), {
      duration: TICKS / PER_SEC + 0.05,
      draw: function (t) {
        var r = Math.min(TICKS, Math.floor(t * PER_SEC));
        a.draw(r); b.draw(r);
        readout.textContent = "within " + r + (r === 1 ? " hop" : " hops");
      },
      refresh: function () { a.view.build(); b.view.build(); }
    });
  })();

  // =====================================================================
  // 2. A compass. The links of the quasicrystal, one direction at a time.
  // A link along 30 degrees is also a link along 210, so there are six
  // lines and twelve directions.
  // =====================================================================
  (function () {
    var canvas = document.getElementById("fig-compass"), readout = document.getElementById("fig-compass-read");
    var W = 440, ctx = prep(canvas, W, W), net = quasicrystal(23), view = F.networkView(net, W, 9.6, true);
    var HOLD = 1.5, byLine = [[], [], [], [], [], []], odd = 0;
    net.edges.forEach(function (e) {
      var a = Math.atan2(net.pts[e[1]][1] - net.pts[e[0]][1], net.pts[e[1]][0] - net.pts[e[0]][0]) * 6 / Math.PI;
      if (Math.abs(a - Math.round(a)) > 1e-6) odd++;           // a link off the twelve directions (there are none)
      byLine[direction(net, e[0], e[1]) % 6].push(e);
    });
    function px(i) { var p = net.pts[i], c = net.pts[net.center]; return [view.half + (p[0] - c[0]) * view.scale, view.half - (p[1] - c[1]) * view.scale]; }
    function rose(line) {
      var x = 38, y = 38, R = 26;
      ctx.fillStyle = C.surface; ctx.beginPath(); ctx.arc(x, y, R + 8, 0, TAU); ctx.fill();
      for (var k = 0; k < 12; k++) {
        var on = k % 6 === line, a = k * Math.PI / 6;
        ctx.strokeStyle = on ? C.orange : C.mut; ctx.lineWidth = on ? 2.4 : 1;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + R * Math.cos(a), y - R * Math.sin(a)); ctx.stroke();
      }
    }
    figure("compass", canvas, {
      loop: true, stillAt: 0,
      draw: function (t) {
        var line = Math.floor(t / HOLD) % 6, list = byLine[line];
        ctx.clearRect(0, 0, W, W);
        ctx.drawImage(view.layer, 0, 0, W, W);
        ctx.strokeStyle = C.orange; ctx.lineWidth = 2; ctx.lineCap = "round";
        ctx.beginPath();
        list.forEach(function (e) { var p = px(e[0]), q = px(e[1]); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); });
        ctx.stroke();
        rose(line);
        readout.textContent = "links along " + line * 30 + "° and " + (line * 30 + 180) + "° · " +
          commas(list.length) + " of " + commas(net.edges.length) + (odd ? " · " + odd + " links fit no direction" : "");
      },
      refresh: function () { view.build(); }
    });
  })();

  // =====================================================================
  // 3 and 4. An address. Two different routes from the start to the same
  // node. Each route adds up its own steps; the two totals are compared in
  // the readout. Click a node to choose another.
  // =====================================================================
  function routes(name, ids, net, scale, dotR, shade, firstTarget, show) {
    var canvas = document.getElementById(ids.canvas), W = 440, ctx = prep(canvas, W, W);
    var read = [document.getElementById(ids.read1), document.getElementById(ids.read2)];
    var view = F.networkView(net, W, scale, shade), rand = randomSource(ids.seed), STEPS_PER_SEC = 16;
    var fromStart = hopDistances(net.adj, net.center), paths = [], target = 0, lastT = 0, began = 0.4;
    var visible = view.nodes.filter(function (v) { return v.x > 12 && v.x < W - 12 && v.y > 12 && v.y < W - 12; });
    function px(i) { var p = net.pts[i], c = net.pts[net.center]; return [view.half + (p[0] - c[0]) * scale, view.half - (p[1] - c[1]) * scale]; }
    // a shortest route from `from` to wherever `dist` is zero, choosing at random among equally short steps
    function descend(dist, from) {
      var path = [from], at = from;
      while (dist[at] > 0) {
        var ok = net.adj[at].filter(function (j) { return dist[j] === dist[at] - 1; });
        at = ok[Math.floor(rand() * ok.length)];
        path.push(at);
      }
      return path;
    }
    // the running total of steps along a route, one entry per node visited
    function tally(path) {
      var sums = [[0, 0, 0, 0]];
      for (var s = 1; s < path.length; s++) {
        var d = STEP[direction(net, path[s - 1], path[s])];
        sums.push(sums[s - 1].map(function (x, j) { return x + d[j]; }));
      }
      return sums;
    }
    function choose(to) {
      target = to;
      var direct = descend(fromStart, to).reverse();
      var via, tries = 0;                                         // a second route through some other node
      do { via = visible[Math.floor(rand() * visible.length)].i; tries++; }
      while (tries < 50 && (via === to || via === net.center || fromStart[via] + 4 < fromStart[to] / 2));
      var fromVia = hopDistances(net.adj, via);
      var detour = descend(fromStart, via).reverse().concat(descend(fromVia, to).reverse().slice(1));
      paths = [direct, detour].map(function (p) { return { path: p, sums: tally(p) }; });
    }
    function nearest(xy) {
      var best = 0, bd = Infinity;
      net.pts.forEach(function (p, i) { var d = Math.hypot(p[0] - xy[0], p[1] - xy[1]); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    function trace(route, done, color, width) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.beginPath();
      var p = px(route.path[0]); ctx.moveTo(p[0], p[1]);
      for (var s = 1; s <= done; s++) { p = px(route.path[s]); ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
      p = px(route.path[done]);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p[0], p[1], dotR * 1.8, 0, TAU); ctx.fill();
    }
    function draw(t) {
      if (t < lastT) { rand = randomSource(ids.seed); choose(nearest(firstTarget)); began = 0.4; }   // replayed
      lastT = t;
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      view.dots(ctx, function () { return true; }, C.mut, dotR * 0.6);
      var p = px(target);
      ctx.strokeStyle = C.blue; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0], p[1], dotR * 3.2, 0, TAU); ctx.stroke();
      var clock = (t - began) * STEPS_PER_SEC, colors = [C.ink, C.orange], widths = [4, 2];
      paths.forEach(function (route, k) {
        var steps = route.path.length - 1;
        var done = Math.max(0, Math.min(steps, Math.floor(clock - (k ? paths[0].path.length + 8 : 0))));
        if (k === 0 || clock >= paths[0].path.length + 8) trace(route, done, colors[k], widths[k]);
        var started = k === 0 ? clock >= 0 : clock >= paths[0].path.length + 8;
        read[k].textContent = !started ? "route " + (k + 1)
          : "route " + (k + 1) + " · " + done + (done === 1 ? " step · " : " steps · ") + show(route.sums[done]);
      });
      p = px(net.center);
      ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(p[0], p[1], dotR * 2, 0, TAU); ctx.fill();
    }
    choose(nearest(firstTarget));
    figure(name, canvas, { loop: true, stillAt: 600, draw: draw, refresh: function () { view.build(); } });
    canvas.addEventListener("click", function (e) {
      var box = canvas.getBoundingClientRect(), x = (e.clientX - box.left) * W / box.width, y = (e.clientY - box.top) * W / box.height;
      var best = null, bd = 18 * 18;
      view.nodes.forEach(function (v) { var d = (v.x - x) * (v.x - x) + (v.y - y) * (v.y - y); if (d < bd) { bd = d; best = v.i; } });
      if (best === null || best === net.center) return;
      choose(best);
      began = F.reduceMotion ? -1000 : lastT;
      if (F.reduceMotion) draw(lastT);
    });
    return { agree: function () { var a = paths[0].sums, b = paths[1].sums; return a[a.length - 1].join() === b[b.length - 1].join(); } };
  }

  // On the grid only the counts at 0 and 90 degrees are ever used.
  function eastNorth(a) {
    return Math.abs(a[0]) + (a[0] < 0 ? " west" : " east") + ", " + Math.abs(a[3]) + (a[3] < 0 ? " south" : " north");
  }
  function four(a) { return "(" + a.map(signed).join(", ") + ")"; }

  var checks = {
    grid: routes("address", { canvas: "fig-address", read1: "fig-address-read1", read2: "fig-address-read2", seed: 11 },
      F.squareGrid(18), 11.6, 2.5, false, [13, 7], eastNorth),
    quasicrystal: routes("four", { canvas: "fig-four", read1: "fig-four-read1", read2: "fig-four-read2", seed: 5 },
      quasicrystal(23), 9.6, 2.1, true, [14, 9], four)
  };

  // =====================================================================
  // 5. A scan through the slice. A node's four numbers give it four
  // coordinates: (x, y) is its place on the drawing, using the directions
  // 0, 30, 60 and 90 degrees; (u, v) uses five times each angle, 0, 150, 300
  // and 90 degrees, and says where the node sits off the sheet. In the corner, every node is placed by its
  // two hidden coordinates (u, v). A ring moves over that small picture, and
  // the nodes inside it are lit up on the drawing, with their links. The
  // drawing is shown close up, so that the directions of the lit links can
  // be read; a button swaps it for the whole patch.
  // =====================================================================
  (function () {
    var W = 440, RADIUS = 40, CLOSE = 12, RING = 0.18, net = quasicrystal(RADIUS), addr = addresses(net);
    var SECOND = [0, 5, 10, 15].map(function (k) { return [Math.cos(k * Math.PI / 6), Math.sin(k * Math.PI / 6)]; });
    var hidden = addr.map(function (a) {
      var u = 0, v = 0;
      for (var k = 0; k < 4; k++) { u += a[k] * SECOND[k][0]; v += a[k] * SECOND[k][1]; }
      return [u, v];
    });
    var canvas = document.getElementById("fig-scan"), ctx = prep(canvas, W, W), c = net.pts[net.center];
    var readout = document.getElementById("fig-scan-read"), where = document.getElementById("fig-scan-where"), zoom = document.getElementById("scan-zoom");
    var manual = null, lastT = 0;
    // The small picture is a box in the top right corner, 3 links across.
    function corner(size) { return { size: size, x: W - size - 8, y: 8, scale: size / 3.0, ox: W - 8 - size / 2, oy: 8 + size / 2 }; }
    // Two views of the same patch. A node can be lit, and has a dot in the
    // small picture, only if it can be seen on the drawing: on the canvas
    // and not under the box. In the wide view a node on the rim of the patch
    // has lost some of its links, so it is left out as well.
    function seen(V, far) {
      var b = V.box, k = V.view.scale;
      return net.pts.map(function (p) {
        var x = W / 2 + (p[0] - c[0]) * k, y = W / 2 - (p[1] - c[1]) * k;
        if (x < 0 || x > W || y < 0 || y > W) return false;
        if (x > b.x - 4 && y < b.y + b.size + 4) return false;
        return Math.hypot(p[0] - c[0], p[1] - c[1]) < far;
      });
    }
    var views = {
      close: { view: F.networkView(net, W, W / (2 * CLOSE), true), box: corner(200), dot: 2, lit: 4, link: 2.6, mark: 3 },
      wide: { view: F.networkView(net, W, W / (2 * RADIUS + 4), false), box: corner(150), dot: 0.9, lit: 2.2, link: 1.4, mark: 1.6 }
    };
    views.close.inside = seen(views.close, RADIUS - 1.01);
    views.wide.inside = seen(views.wide, RADIUS - 1.01);
    var mode = "close";
    // The ring rests at the centre, spirals out, and then goes once round
    // the twelve points of the small picture, a second to each.
    var TIP = 1.1;
    function ringAt(t) {
      var s = t % 27, r, a;
      if (s < 3) return [0, 0];
      if (s < 15) { r = TIP * (s - 3) / 12; a = TAU * (s - 3) / 4; }
      else { r = TIP; a = TAU * (s - 15) / 12; }
      return [r * Math.cos(a), r * Math.sin(a)];
    }
    // which ways a node's links point, as one number: two nodes with the same
    // number have the same star
    var star = net.adj.map(function (nb, i) { var m = 0; nb.forEach(function (j) { m |= 1 << direction(net, i, j); }); return m; });
    function draw(t) {
      if (t < lastT) manual = null;                        // replayed
      lastT = t;
      var V = views[mode], view = V.view, inside = V.inside;
      function px(i) { var p = net.pts[i]; return [view.half + (p[0] - c[0]) * view.scale, view.half - (p[1] - c[1]) * view.scale]; }
      var at = manual || ringAt(t), lit = [], six = 0, kinds = {}, i, p, q;
      for (i = 0; i < hidden.length; i++) if (inside[i] && Math.hypot(hidden[i][0] - at[0], hidden[i][1] - at[1]) <= RING) lit.push(i);
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(view.layer, 0, 0, W, W);
      view.dots(ctx, function () { return true; }, C.mut, V.dot);
      ctx.strokeStyle = C.orange; ctx.lineWidth = V.link; ctx.lineCap = "round";
      ctx.beginPath();
      lit.forEach(function (n) {
        if (net.adj[n].length === 6) six++;
        kinds[star[n]] = true;
        p = px(n);
        net.adj[n].forEach(function (m) { q = px(m); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); });
      });
      ctx.stroke();
      ctx.fillStyle = C.orange; ctx.beginPath();
      lit.forEach(function (n) { p = px(n); ctx.moveTo(p[0] + V.lit, p[1]); ctx.arc(p[0], p[1], V.lit, 0, TAU); });
      ctx.fill();
      // the small picture: one dot for each node that can be seen on the drawing
      var B = V.box, m = V.mark;
      ctx.fillStyle = C.surface; ctx.fillRect(B.x, B.y, B.size, B.size);
      ctx.strokeStyle = C.faint; ctx.lineWidth = 1; ctx.strokeRect(B.x + 0.5, B.y + 0.5, B.size - 1, B.size - 1);
      ctx.fillStyle = C.blue;
      for (i = 0; i < hidden.length; i++) if (inside[i]) ctx.fillRect(B.ox + hidden[i][0] * B.scale - m / 2, B.oy - hidden[i][1] * B.scale - m / 2, m, m);
      ctx.fillStyle = C.orange;
      lit.forEach(function (n) { ctx.fillRect(B.ox + hidden[n][0] * B.scale - m / 2 - 0.5, B.oy - hidden[n][1] * B.scale - m / 2 - 0.5, m + 1, m + 1); });
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(B.ox + at[0] * B.scale, B.oy - at[1] * B.scale, RING * B.scale, 0, TAU); ctx.stroke();
      ctx.fillStyle = C.sub; ctx.font = "11px system-ui, -apple-system, sans-serif"; ctx.fillText("hidden coordinates", B.x + 6, B.y + 14);
      var k = Object.keys(kinds).length;
      readout.textContent = commas(lit.length) + " lit · " + six + " with six links, " + (lit.length - six) + " with five · " +
        k + (k === 1 ? " kind of star" : " kinds of star");
      where.textContent = "ring " + Math.hypot(at[0], at[1]).toFixed(2) + " links from the centre";
    }
    var fig = figure("scan", canvas, {
      loop: true, stillAt: 0, draw: draw,
      refresh: function () { views.close.view.build(); views.wide.view.build(); }
    });
    // the pointer places the ring while it is over the small picture
    function spot(e) {
      var box = canvas.getBoundingClientRect();
      return [(e.clientX - box.left) * W / box.width, (e.clientY - box.top) * W / box.height];
    }
    function place(e) {
      var s = spot(e), B = views[mode].box, on = s[0] >= B.x && s[0] <= B.x + B.size && s[1] >= B.y && s[1] <= B.y + B.size;
      canvas.style.cursor = on ? "crosshair" : "";
      if (!on) return;
      manual = [(s[0] - B.ox) / B.scale, (B.oy - s[1]) / B.scale];
      if (F.reduceMotion) draw(lastT);
    }
    canvas.addEventListener("mousemove", place);
    canvas.addEventListener("click", place);
    zoom.addEventListener("click", function () {
      mode = mode === "close" ? "wide" : "close";
      zoom.textContent = mode === "close" ? "Show the whole patch" : "Show the close-up";
      draw(lastT);
    });
  })();

  window.whereChecks = checks;
  F.wire();
})();
