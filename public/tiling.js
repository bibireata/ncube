// Square-triangle tilings with twelve-fold order, grown by inflation.
// Every edge has length 1.
//
// The construction is the one in Imperor-Clerc, Jagannathan, Kalugin and
// Sadoc, Soft Matter 17, 9560 (2021), section 5.4, Fig. 13 and supplement
// D.2; the inflation rule goes back to P. Stampfli, Helv. Phys. Acta 59,
// 1260 (1986).
//
// One "wheel" is a regular dodecagon cut into a hexagon of 6 triangles
// ringed by 6 squares and 6 triangles (19 points). To inflate a tiling,
// scale it by 2 + sqrt(3) and put a wheel on every point; neighbouring
// wheels share an edge and the gaps between them are exactly one triangle
// or one square with four triangles, so no other points are needed.
// Each wheel's inner hexagon can sit in one of two orientations, "B" (its
// spokes at 0, 60, 120 degrees) or "R" (its spokes at 30, 90, 150 degrees).
//
//   squareTriangleQuasicrystal(radius)  the perfect dodecagonal quasicrystal
//   squareTriangleTiling(levels, seed)  a random choice of B or R per wheel
//
// Also here: hop distances, the walk round a hop circle, and the same
// measurement made with a ruler laid along short steps (ruledCircle).
//
// Both return { pts: [[x, y], ...], edges: [[i, j], ...], adj: [[...], ...] }.
(function (root) {
  "use strict";
  var LAMBDA = 2 + Math.sqrt(3);
  var R = 1 / (2 * Math.sin(Math.PI / 12));
  var DEG = Math.PI / 180;

  function key(x, y) { return Math.round(x * 1000) + "," + Math.round(y * 1000); }

  // Adds the 19 points of a wheel centred at (cx, cy) to the map. `flip`
  // false gives a B wheel, true an R wheel. Points farther than `limit`
  // from the origin are left out.
  function addWheel(map, cx, cy, flip, limit) {
    function put(x, y) { if (!(x * x + y * y > limit * limit)) map.set(key(x, y), [x, y]); }
    var k, a;
    put(cx, cy);
    for (k = 0; k < 6; k++) {
      a = ((flip ? 30 : 0) + 60 * k) * DEG;
      put(cx + Math.cos(a), cy + Math.sin(a));
    }
    for (k = 0; k < 12; k++) {
      a = (15 + 30 * k) * DEG;
      put(cx + R * Math.cos(a), cy + R * Math.sin(a));
    }
  }

  // Edges are exactly the pairs at distance 1. Bucket the points on a grid
  // of cell size 1.5 so each point is compared only with its neighbours.
  // (With cell size 1, two points exactly 1 apart that sit on cell borders
  // can round into cells two apart, and the edge is missed.)
  function network(pts) {
    var CELL = 1.5, grid = new Map();
    pts.forEach(function (p, i) {
      var g = Math.floor(p[0] / CELL) + "," + Math.floor(p[1] / CELL);
      if (!grid.has(g)) grid.set(g, []);
      grid.get(g).push(i);
    });
    var edges = [], adj = pts.map(function () { return []; });
    pts.forEach(function (p, i) {
      var gx = Math.floor(p[0] / CELL), gy = Math.floor(p[1] / CELL);
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
        var cell = grid.get((gx + dx) + "," + (gy + dy));
        if (!cell) continue;
        for (var c = 0; c < cell.length; c++) {
          var j = cell[c];
          if (j <= i) continue;
          var ex = pts[j][0] - p[0], ey = pts[j][1] - p[1];
          var d2 = ex * ex + ey * ey;
          if (d2 > 0.98 && d2 < 1.02) { edges.push([i, j]); adj[i].push(j); adj[j].push(i); }
        }
      }
    });
    return { pts: pts, edges: edges, adj: adj };
  }

  // The perfect dodecagonal quasicrystal, out to the given radius.
  //
  // Rule (the paper's supplement D.2): colour each link by its direction,
  // blue at 0, 60, 120 degrees and red at 30, 90, 150. A node with more
  // blue links than red gets a B wheel when the tiling is inflated, and
  // otherwise an R wheel. A node on the rim of a finite patch does not have
  // all its links yet, so the tiling is found as a fixed point: start from
  // one B wheel, inflate, and repeat with the links of the previous result
  // until nothing changes. The centre is right from the start and each
  // round fixes a region 2 + sqrt(3) times larger.
  function squareTriangleQuasicrystal(radius) {
    var seed = new Map();
    addWheel(seed, 0, 0, false, Infinity);
    var pts = Array.from(seed.values());
    var parentLimit = (radius + R) / LAMBDA, previous = "";
    for (var round = 0; round < 16; round++) {
      var net = network(pts), next = new Map();
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (p[0] * p[0] + p[1] * p[1] > parentLimit * parentLimit) continue;
        var blue = 0, red = 0, nb = net.adj[i];
        for (var k = 0; k < nb.length; k++) {
          var q = pts[nb[k]];
          var a = Math.atan2(q[1] - p[1], q[0] - p[0]) / DEG;
          var m = ((a % 60) + 60) % 60;
          if (m < 15 || m > 45) blue++; else red++;
        }
        addWheel(next, LAMBDA * p[0], LAMBDA * p[1], red > blue, radius);
      }
      var signature = Array.from(next.keys()).sort().join(";");
      pts = Array.from(next.values());
      if (signature === previous) break;
      previous = signature;
    }
    return network(pts);
  }

  // A random choice of B or R for every wheel: a random tiling whose
  // twelve-fold symmetry holds only on average.
  function squareTriangleTiling(levels, seed) {
    var s = seed >>> 0;
    function rand() {            // mulberry32
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    var map = new Map();
    addWheel(map, 0, 0, false, Infinity);
    for (var level = 0; level < levels; level++) {
      var next = new Map();
      map.forEach(function (p) {
        addWheel(next, LAMBDA * p[0], LAMBDA * p[1], rand() < 0.5, Infinity);
      });
      map = next;
    }
    return network(Array.from(map.values()));
  }

  // Hop counts from a start point: the number of edges on a shortest path.
  function hopDistances(adj, start) {
    var dist = new Int32Array(adj.length).fill(-1);
    var queue = [start];
    dist[start] = 0;
    for (var q = 0; q < queue.length; q++) {
      var v = queue[q];
      for (var k = 0; k < adj[v].length; k++) {
        var u = adj[v][k];
        if (dist[u] < 0) { dist[u] = dist[v] + 1; queue.push(u); }
      }
    }
    return dist;
  }

  // The circumference of a hop circle. Returns the shortest closed walk
  // around `center` that never comes closer to it than r hops, as a list of
  // node indices whose first and last entries are the same node. Its length
  // in hops is list.length - 1.
  //
  // The search is confined to the nodes at r and r + 1 hops: on the graphs
  // used here that loses nothing (checked against a search that may go
  // farther out). Among equally short walks it returns the one that visits
  // the most nodes of the circle itself, and it starts from the circle node
  // nearest the positive x axis and goes round anticlockwise.
  function circleWalk(net, center, r) {
    var pts = net.pts, adj = net.adj, dist = hopDistances(adj, center);
    function ok(i) { return dist[i] === r || dist[i] === r + 1; }
    function phi(i) { return Math.atan2(pts[i][1] - pts[center][1], pts[i][0] - pts[center][0]); }
    // +1 when a step crosses the negative x axis anticlockwise, -1 clockwise
    function cross(a, b) { var d = phi(b) - phi(a); return d > Math.PI ? -1 : d < -Math.PI ? 1 : 0; }

    var best = null, bestScore = -1;
    for (var s = 0; s < pts.length; s++) {
      if (!ok(s)) continue;
      var crosses = false;
      for (var k = 0; k < adj[s].length; k++) if (ok(adj[s][k]) && cross(s, adj[s][k]) === 1) crosses = true;
      if (!crosses) continue;
      // Breadth-first over (node, number of times round), encoded as
      // node * 4 + turns + 1 with turns from -1 to 2. Start on turn 0 and
      // stop on reaching the same node on turn 1.
      var level = new Map(), score = new Map(), prev = new Map();
      var start = s * 4 + 1, goal = s * 4 + 2, frontier = [start], depth = 0;
      level.set(start, 0); score.set(start, 0); prev.set(start, -1);
      while (frontier.length && !level.has(goal)) {
        var next = [];
        for (var f = 0; f < frontier.length; f++) {
          var st = frontier[f], i = st >> 2, w = (st & 3) - 1;
          for (k = 0; k < adj[i].length; k++) {
            var j = adj[i][k];
            if (!ok(j)) continue;
            var w2 = w + cross(i, j);
            if (w2 < -1 || w2 > 2) continue;
            var id = j * 4 + w2 + 1, sc = score.get(st) + (dist[j] === r ? 1 : 0);
            if (!level.has(id)) { level.set(id, depth + 1); score.set(id, sc); prev.set(id, st); next.push(id); }
            else if (level.get(id) === depth + 1 && sc > score.get(id)) { score.set(id, sc); prev.set(id, st); }
          }
        }
        frontier = next; depth++;
      }
      if (!level.has(goal)) continue;
      var len = level.get(goal);
      if (best && (len > best.length - 1 || (len === best.length - 1 && score.get(goal) <= bestScore))) continue;
      var path = [];
      for (var at = goal; at !== -1; at = prev.get(at)) path.push(at >> 2);
      best = path.reverse(); bestScore = score.get(goal);
    }
    if (!best) return null;
    var m = 0, small = Infinity;
    for (k = 0; k < best.length - 1; k++) {
      if (dist[best[k]] === r && Math.abs(phi(best[k])) < small) { small = Math.abs(phi(best[k])); m = k; }
    }
    return best.slice(m, best.length - 1).concat(best.slice(0, m + 1));
  }

  // A binary heap of (key, value) pairs, smallest key first.
  function Heap() { this.keys = []; this.vals = []; }
  Heap.prototype.push = function (key, val) {
    var k = this.keys, v = this.vals, i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  };
  // Removes the smallest entry; returns its value and leaves its key in `key`.
  Heap.prototype.pop = function () {
    var k = this.keys, v = this.vals, top = v[0], lk = k.pop(), lv = v.pop(), n = k.length, i = 0;
    this.key = n ? k[0] : lk;
    if (n) {
      for (;;) {
        var c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  };

  // A circle measured with a ruler that is laid along short steps.
  //
  // `steps(i)` returns [nodes, lengths]: the nodes one step from node i and
  // the length of each step. The length of a route is the sum of its steps,
  // and the distance between two nodes is the length of the shortest route.
  // With steps along the links, each of length 1, this is hop counting.
  //
  // Returns { dist, loop, length }: `dist` is every node's distance from
  // `center`; `loop` is the shortest closed route once round the centre
  // through nodes that are never closer to it than R, as a list of node
  // indices whose first and last entries are the same node, anticlockwise;
  // `length` is its length. The search is confined to nodes whose distance
  // is at least R and at most R + band (band: the longest step), and to
  // routes through one of the ten such nodes nearest to R in a narrow wedge
  // above the positive x axis. The drawing is used for one thing only: to
  // tell which way is round.
  function ruledCircle(pts, center, steps, R, band) {
    var n = pts.length, dist = new Float64Array(n).fill(Infinity), heap = new Heap();
    var i, k, s, d, nd;
    dist[center] = 0; heap.push(0, center);
    while (heap.keys.length) {
      d = heap.keys[0]; i = heap.pop();
      if (d > dist[i]) continue;
      s = steps(i);
      for (k = 0; k < s[0].length; k++) {
        nd = d + s[1][k];
        if (nd < dist[s[0][k]] - 1e-12) { dist[s[0][k]] = nd; heap.push(nd, s[0][k]); }
      }
    }

    var ids = [], loc = new Int32Array(n).fill(-1);
    for (i = 0; i < n; i++) if (dist[i] >= R - 1e-9 && dist[i] <= R + band + 1e-9) { loc[i] = ids.length; ids.push(i); }
    var m = ids.length, ang = new Float64Array(m), nb = [], wt = [], rmin = Infinity, longest = 0;
    var cx = pts[center][0], cy = pts[center][1];
    for (k = 0; k < m; k++) {
      var p = pts[ids[k]];
      ang[k] = Math.atan2(p[1] - cy, p[0] - cx);
      rmin = Math.min(rmin, Math.hypot(p[0] - cx, p[1] - cy));
      s = steps(ids[k]);
      var to = [], len = [];
      for (i = 0; i < s[0].length; i++) {
        var j = loc[s[0][i]];
        if (j < 0) continue;
        to.push(j); len.push(s[1][i]);
        var q = pts[s[0][i]];
        longest = Math.max(longest, Math.hypot(q[0] - p[0], q[1] - p[1]));
      }
      nb.push(to); wt.push(len);
    }
    var starts = [];
    for (k = 0; k < m; k++) if (ang[k] >= 0 && ang[k] <= 1.2 * longest / rmin) starts.push(k);
    starts.sort(function (a, b) { return dist[ids[a]] - dist[ids[b]]; });

    // Shortest route over (node, times round), encoded as node * 3 + turns + 1
    // with turns from -1 to 1: start on turn 0, stop on coming back to the
    // start node having gone once round either way.
    var best = Infinity, bestLoop = null;
    var D = new Float64Array(3 * m), prev = new Int32Array(3 * m);
    starts.slice(0, 10).forEach(function (s0) {
      D.fill(Infinity); prev.fill(-1);
      var h = new Heap(), last = -1, turn = 0, found = Infinity;
      D[s0 * 3 + 1] = 0; h.push(0, s0 * 3 + 1);
      while (h.keys.length) {
        var dd = h.keys[0], st = h.pop();
        if (dd >= Math.min(best, found)) break;
        if (dd > D[st]) continue;
        var a = (st / 3) | 0, w = st % 3 - 1, to = nb[a], len = wt[a];
        for (var t = 0; t < to.length; t++) {
          var b = to[t], da = ang[b] - ang[a];
          var w2 = w + (da > Math.PI ? -1 : da < -Math.PI ? 1 : 0), x = dd + len[t];
          if (w2 < -1 || w2 > 1) continue;
          if (b === s0 && w2 !== 0) { if (x < found) { found = x; last = st; turn = w2; } continue; }
          var s2 = b * 3 + w2 + 1;
          if (x < D[s2] - 1e-12) { D[s2] = x; prev[s2] = st; h.push(x, s2); }
        }
      }
      if (found >= best) return;
      best = found;
      var path = [ids[s0]];
      for (var at = last; at !== -1; at = prev[at]) path.push(ids[(at / 3) | 0]);
      bestLoop = turn === 1 ? path.reverse() : path;
    });
    return { dist: dist, loop: bestLoop, length: best };
  }

  var api = {
    squareTriangleQuasicrystal: squareTriangleQuasicrystal,
    squareTriangleTiling: squareTriangleTiling,
    hopDistances: hopDistances,
    circleWalk: circleWalk,
    ruledCircle: ruledCircle
  };
  if (typeof module !== "undefined") module.exports = api;
  root.squareTriangleQuasicrystal = squareTriangleQuasicrystal;
  root.squareTriangleTiling = squareTriangleTiling;
  root.hopDistances = hopDistances;
  root.circleWalk = circleWalk;
  root.ruledCircle = ruledCircle;
})(typeof window !== "undefined" ? window : globalThis);
