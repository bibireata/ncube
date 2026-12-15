// Figures for Part 2, "A few bits per node". Every figure runs the rule it
// describes, in the browser, using the helpers in figures.js.
(function () {
  "use strict";

  var F = window.Fig, C = F.C, TAU = F.TAU, prep = F.prep, figure = F.figure, figures = F.figures;
  var QUASI_DENSITY = 1.0774;       // nodes per unit area of the square-triangle quasicrystal

  function quasicrystal(radius) {
    var net = squareTriangleQuasicrystal(radius), c = 0, best = Infinity;
    net.pts.forEach(function (p, i) { var d = p[0] * p[0] + p[1] * p[1]; if (d < best) { best = d; c = i; } });
    net.center = c;
    return net;
  }
  function fromCentre(net, i) {
    var p = net.pts[i], c = net.pts[net.center];
    return Math.hypot(p[0] - c[0], p[1] - c[1]);
  }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  // =====================================================================
  // 1. One bit. A node holds 0 or 1. At every tick, a node holding 0 that
  // has a neighbour holding 1 writes 1. Returns the tick at which each
  // node's bit flipped (-1 if it never did).
  // =====================================================================
  function flood(net, ticks) {
    var n = net.pts.length, bit = new Uint8Array(n), when = new Int32Array(n).fill(-1);
    bit[net.center] = 1; when[net.center] = 0;
    for (var t = 1; t <= ticks; t++) {
      var next = bit.slice();
      for (var i = 0; i < n; i++) {
        if (bit[i]) continue;
        var nb = net.adj[i];
        for (var k = 0; k < nb.length; k++) if (bit[nb[k]]) { next[i] = 1; when[i] = t; break; }
      }
      bit = next;
    }
    return when;
  }

  (function () {
    var W = 300, TICKS = 14, PER_SEC = 3.5;
    function panel(canvas, label, net, scale, dotR, shade) {
      var ctx = prep(canvas, W, W), view = F.networkView(net, W, scale, shade), when = flood(net, TICKS);
      var counts = [];
      for (var t = 0; t <= TICKS; t++) counts.push(0);
      for (var i = 0; i < when.length; i++) if (when[i] >= 0) for (t = when[i]; t <= TICKS; t++) counts[t]++;
      return {
        view: view,
        draw: function (r) {
          ctx.clearRect(0, 0, W, W);
          ctx.drawImage(view.layer, 0, 0, W, W);
          view.dots(ctx, function (i) { return when[i] < 0 || when[i] > r; }, C.mut, dotR * 0.65);
          view.dots(ctx, function (i) { return when[i] >= 0 && when[i] < r; }, C.blue, dotR);
          view.dots(ctx, function (i) { return when[i] === r; }, C.orange, dotR * 1.35);
          label.textContent = commas(counts[r]) + (counts[r] === 1 ? " node holds a 1" : " nodes hold a 1");
        }
      };
    }
    var a = panel(document.getElementById("fig-flood-a"), document.getElementById("fig-flood-a-read"), F.squareGrid(16), 9, 2, false);
    var b = panel(document.getElementById("fig-flood-b"), document.getElementById("fig-flood-b-read"), quasicrystal(24), 9, 1.9, true);
    var readout = document.getElementById("fig-flood-read");
    figure("flood", document.getElementById("fig-flood"), {
      duration: TICKS / PER_SEC + 0.05,
      draw: function (t) {
        var r = Math.min(TICKS, Math.floor(t * PER_SEC));
        a.draw(r); b.draw(r);
        readout.textContent = "tick " + r;
      },
      refresh: function () { a.view.build(); b.view.build(); }
    });
  })();

  // =====================================================================
  // 2. Two bits. A node is blank or holds a mark 0, 1 or 2. The start node
  // holds 0. At every tick, a blank node that has a marked neighbour writes
  // the mark after its neighbour's in the cycle 0, 1, 2, 0, ...
  // An agent with no memory then walks home: from a node marked m it steps
  // to any neighbour marked m - 1 in the cycle.
  // =====================================================================
  function markWave(net) {
    var n = net.pts.length, mark = new Int8Array(n).fill(-1), when = new Int32Array(n).fill(-1);
    mark[net.center] = 0; when[net.center] = 0;
    for (var t = 1, changed = true; changed; t++) {
      changed = false;
      var next = mark.slice();
      for (var i = 0; i < n; i++) {
        if (mark[i] >= 0) continue;
        var nb = net.adj[i];
        for (var k = 0; k < nb.length; k++) if (mark[nb[k]] >= 0) {
          next[i] = (mark[nb[k]] + 1) % 3; when[i] = t; changed = true; break;
        }
      }
      mark = next;
    }
    return { mark: mark, when: when, ticks: t - 2 };
  }
  // The agent reads marks only. Where several neighbours hold the right
  // mark it takes any one of them.
  function walkHome(net, mark, from) {
    var path = [from], at = from;
    while (at !== net.center && path.length < 1000) {
      var want = (mark[at] + 2) % 3, ok = net.adj[at].filter(function (j) { return mark[j] === want; });
      if (!ok.length) break;
      at = ok[Math.floor(Math.random() * ok.length)];
      path.push(at);
    }
    return path;
  }

  (function () {
    var canvas = document.getElementById("fig-home"), readout = document.getElementById("fig-home-read");
    var W = 440, ctx = prep(canvas, W, W), WAVE_PER_SEC = 7, STEPS_PER_SEC = 12;
    function scene(net, scale, dotR, shade, starts) {
      var s = { net: net, view: F.networkView(net, W, scale, shade), dotR: dotR, wave: markWave(net) };
      s.starts = starts.map(function (xy) {       // the nodes nearest to three places chosen on the drawing
        var best = 0, bd = Infinity;
        net.pts.forEach(function (p, i) { var d = Math.hypot(p[0] - xy[0], p[1] - xy[1]); if (d < bd) { bd = d; best = i; } });
        return best;
      });
      return s;
    }
    var scenes = {
      grid: scene(F.squareGrid(18), 11.6, 2.5, false, [[16, 11], [-13, -17], [-17, 8]]),
      tiling: scene(quasicrystal(33), 9.6, 2.1, true, [[19, 10], [-12, -18], [-20, 6]])
    };
    var S = scenes.grid, agents = [], lastT = 0, seeded = false;
    function markColor(m) { return m === 0 ? C.blue : m === 1 ? C.orange : C.sub; }
    function px(i) { var p = S.net.pts[i], c = S.net.pts[S.net.center]; return [S.view.half + (p[0] - c[0]) * S.view.scale, S.view.half - (p[1] - c[1]) * S.view.scale]; }
    function waveEnd() { return S.wave.ticks / WAVE_PER_SEC + 0.5; }
    function draw(t) {
      if (t < lastT) { agents = []; seeded = false; }          // replayed
      lastT = t;
      var r = Math.min(S.wave.ticks, Math.floor(t * WAVE_PER_SEC)), when = S.wave.when, mark = S.wave.mark, m;
      if (!seeded && t >= waveEnd()) {
        seeded = true;
        S.starts.forEach(function (from, k) { agents.push({ path: walkHome(S.net, mark, from), t0: waveEnd() + 0.5 * k }); });
      }
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(S.view.layer, 0, 0, W, W);
      S.view.dots(ctx, function (i) { return when[i] > r; }, C.mut, S.dotR * 0.55);
      for (m = 0; m < 3; m++) (function (m) {
        S.view.dots(ctx, function (i) { return when[i] <= r && mark[i] === m; }, markColor(m), S.dotR);
      })(m);
      var latest = null;
      agents.forEach(function (a) {
        var done = Math.max(0, Math.min(a.path.length - 1, Math.floor((t - a.t0) * STEPS_PER_SEC)));
        if (t < a.t0) return;
        latest = { agent: a, done: done };
        ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineJoin = "round";
        ctx.beginPath();
        var p = px(a.path[0]); ctx.moveTo(p[0], p[1]);
        for (var k = 1; k <= done; k++) { p = px(a.path[k]); ctx.lineTo(p[0], p[1]); }
        ctx.stroke();
        p = px(a.path[done]);
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(p[0], p[1], S.dotR * 2, 0, TAU); ctx.fill();
        ctx.fillStyle = C.surface; ctx.beginPath(); ctx.arc(p[0], p[1], S.dotR * 0.9, 0, TAU); ctx.fill();
      });
      if (!latest) { readout.textContent = r < S.wave.ticks ? "tick " + r : "every node is marked"; return; }
      var hops = latest.agent.path.length - 1;
      readout.textContent = latest.done < hops
        ? "an agent sets off, " + hops + " hops from the start · " + latest.done + " steps"
        : "set off " + hops + " hops from the start · home in " + hops + " steps";
    }
    var fig = figure("home", canvas, { loop: true, stillAt: 60, draw: draw, refresh: function () { S.view.build(); } });
    canvas.addEventListener("click", function (e) {
      if (lastT < waveEnd()) return;
      var box = canvas.getBoundingClientRect(), x = (e.clientX - box.left) * W / box.width, y = (e.clientY - box.top) * W / box.height;
      var best = null, bd = 18 * 18;
      S.view.nodes.forEach(function (v) { var d = (v.x - x) * (v.x - x) + (v.y - y) * (v.y - y); if (d < bd) { bd = d; best = v.i; } });
      if (best === null || best === S.net.center) return;
      agents.push({ path: walkHome(S.net, S.wave.mark, best), t0: F.reduceMotion ? -100 : lastT });
      if (F.reduceMotion) draw(lastT);
    });
    var buttons = document.querySelectorAll("[data-home]");
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        S = scenes[btn.getAttribute("data-home")];
        S.view.build();
        buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        lastT = Infinity;                                        // so that the next frame starts afresh
        if (F.reduceMotion) fig.still(); else fig.play();
      });
    });
  })();

  // =====================================================================
  // 3. A share needs more bits. The spread of Part 1: write 1 on one node; at
  // every tick, along every link, a fixed fraction of the difference
  // between its two ends moves from the fuller end to the emptier (an
  // eighth on the grid, a sixth on the quasicrystal). A node that reads b
  // binary digits notices the spread at the first tick its share is 2^-b
  // or more. Returns, for each b, that tick for every node (-1 if never).
  // =====================================================================
  var BITS_MIN = 4, BITS_MAX = 12;
  function firstNotice(net, share, ticks) {
    var n = net.pts.length, u = new Float64Array(n), v = new Float64Array(n), tmp;
    var first = [], level = new Int8Array(n).fill(BITS_MAX), thr = [], b, i, k;
    for (b = 0; b <= BITS_MAX; b++) { thr.push(Math.pow(2, -b)); first.push(b >= BITS_MIN ? new Int32Array(n).fill(-1) : null); }
    u[net.center] = 1;
    for (b = BITS_MIN; b <= BITS_MAX; b++) first[b][net.center] = 0;
    level[net.center] = BITS_MIN - 1;
    for (var t = 1; t <= ticks; t++) {
      for (i = 0; i < n; i++) {
        var nb = net.adj[i], sum = 0;
        for (k = 0; k < nb.length; k++) sum += u[nb[k]];
        v[i] = u[i] + share * (sum - nb.length * u[i]);
      }
      tmp = u; u = v; v = tmp;
      for (i = 0; i < n; i++) while (level[i] >= BITS_MIN && u[i] >= thr[level[i]]) { first[level[i]][i] = t; level[i]--; }
    }
    return first;
  }

  (function () {
    var W = 300, DUR = 5, slider = document.getElementById("share-bits"), readout = document.getElementById("fig-share-read");
    function panel(canvas, label, net, scale, dotR, shade, share, ticks, density) {
      var ctx = prep(canvas, W, W), view = F.networkView(net, W, scale, shade), first = null, stats = [];
      function ensure() {
        if (first) return;
        first = firstNotice(net, share, ticks);
        for (var b = BITS_MIN; b <= BITS_MAX; b++) {
          var count = 0, last = 0;
          for (var i = 0; i < first[b].length; i++) if (first[b][i] >= 0) { count++; if (first[b][i] > last) last = first[b][i]; }
          stats[b] = { count: count, last: last };
        }
      }
      return {
        view: view,
        draw: function (b, f) {                   // f from 0 (nothing has happened) to 1 (everything has)
          ctx.clearRect(0, 0, W, W);
          ctx.drawImage(view.layer, 0, 0, W, W);
          if (f <= 0 && !first) {
            view.dots(ctx, function () { return true; }, C.mut, dotR * 0.65);
            view.dots(ctx, function (i) { return i === net.center; }, C.orange, dotR * 1.8);
            label.textContent = "1 node";
            return 0;
          }
          ensure();
          var tick = f >= 1 ? stats[b].last : Math.round(stats[b].last * f * f), fb = first[b], seen = 0;
          for (var i = 0; i < fb.length; i++) if (fb[i] >= 0 && fb[i] <= tick) seen++;
          view.dots(ctx, function (i) { return fb[i] < 0 || fb[i] > tick; }, C.mut, dotR * 0.65);
          view.dots(ctx, function (i) { return fb[i] >= 0 && fb[i] <= tick; }, C.blue, dotR);
          view.dots(ctx, function (i) { return i === net.center; }, C.orange, dotR * 1.8);
          if (f >= 1) view.circle(ctx, Math.sqrt(Math.pow(2, b) / Math.E / Math.PI / density));
          label.textContent = f >= 1 ? commas(seen) + " nodes notice" : commas(seen) + (seen === 1 ? " node has noticed" : " nodes have noticed");
          return tick;
        }
      };
    }
    // The graphs are larger than the part shown, so that their edges are too far away to matter.
    var a = panel(document.getElementById("fig-share-a"), document.getElementById("fig-share-a-read"),
      F.squareGrid(60), 6, 1.6, false, 1 / 8, 1100, 1);
    var q = panel(document.getElementById("fig-share-b"), document.getElementById("fig-share-b-read"),
      quasicrystal(60), 6, 1.5, true, 1 / 6, 650, QUASI_DENSITY);
    var SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
    function sup(n) { return String(n).split("").map(function (d) { return SUP[+d]; }).join(""); }
    function draw(t) {
      var b = +slider.value, f = t / DUR, tick = a.draw(b, f);
      q.draw(b, f);
      readout.textContent = f >= 1
        ? b + " bits · 2" + sup(b) + " ÷ e = " + commas(Math.round(Math.pow(2, b) / Math.E)) + " nodes"
        : b + " bits · tick " + commas(tick);
    }
    var fig = figure("share", document.getElementById("fig-share"), {
      duration: DUR, draw: draw, refresh: function () { a.view.build(); q.view.build(); }
    });
    slider.addEventListener("input", function () { fig.stop(); fig.seen = true; draw(DUR); });
  })();

  // =====================================================================
  // 5. Round without numbers. A node holds one bit (taken or free) and a
  // pointer to one of its links. Agents with no memory set off from the
  // start node one at a time. On a free node an agent stops and the node
  // becomes taken. On a taken node it leaves by the link the pointer shows,
  // and the pointer moves on to the node's next link. Returns, for each
  // node, which agent took it (-1 if none did).
  // =====================================================================
  function pointerMachine(net, agents) {
    var n = net.pts.length, takenBy = new Int32Array(n).fill(-1), pointer = new Uint8Array(n);
    for (var a = 0; a < agents; a++) {
      var at = net.center;
      while (takenBy[at] >= 0) {
        var nb = net.adj[at], to = nb[pointer[at]];
        pointer[at] = (pointer[at] + 1) % nb.length;
        at = to;
      }
      takenBy[at] = a;
    }
    return takenBy;
  }

  (function () {
    var W = 300, AGENTS = 1500, DUR = 6, readout = document.getElementById("fig-pointer-read");
    function panel(canvas, label, net, scale, dotR, shade, density) {
      var ctx = prep(canvas, W, W), view = F.networkView(net, W, scale, shade), takenBy = pointerMachine(net, AGENTS);
      var inner = Infinity, outer = 0;            // measured on the drawing, as a check from outside
      for (var i = 0; i < takenBy.length; i++) {
        var r = fromCentre(net, i);
        if (takenBy[i] >= 0) outer = Math.max(outer, r); else inner = Math.min(inner, r);
      }
      return {
        view: view,
        draw: function (released) {
          ctx.clearRect(0, 0, W, W);
          ctx.drawImage(view.layer, 0, 0, W, W);
          view.dots(ctx, function (i) { return takenBy[i] < 0 || takenBy[i] >= released; }, C.mut, dotR * 0.65);
          view.dots(ctx, function (i) { return takenBy[i] >= 0 && takenBy[i] < released - 30; }, C.blue, dotR);
          view.dots(ctx, function (i) { return takenBy[i] >= released - 30 && takenBy[i] < released; }, C.orange, dotR * 1.3);
          if (released >= AGENTS) view.circle(ctx, Math.sqrt(AGENTS / Math.PI / density));
          label.textContent = released < AGENTS ? commas(released) + " nodes taken"
            : "all within " + (Math.floor(inner * 10) / 10).toFixed(1) + " links taken · none beyond " + (Math.ceil(outer * 10) / 10).toFixed(1);
        }
      };
    }
    var a = panel(document.getElementById("fig-pointer-a"), document.getElementById("fig-pointer-a-read"), F.squareGrid(28), 5.7, 1.6, false, 1);
    var q = panel(document.getElementById("fig-pointer-b"), document.getElementById("fig-pointer-b-read"), quasicrystal(38), 5.7, 1.5, true, QUASI_DENSITY);
    figure("pointer", document.getElementById("fig-pointer"), {
      duration: DUR,
      draw: function (t) {
        var released = t >= DUR ? AGENTS : Math.floor(AGENTS * t / DUR);
        a.draw(released); q.draw(released);
        readout.textContent = commas(released) + " agents released";
      },
      refresh: function () { a.view.build(); q.view.build(); }
    });
  })();

  F.wire();
})();
