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

  var api = {
    squareTriangleQuasicrystal: squareTriangleQuasicrystal,
    squareTriangleTiling: squareTriangleTiling,
    hopDistances: hopDistances
  };
  if (typeof module !== "undefined") module.exports = api;
  root.squareTriangleQuasicrystal = squareTriangleQuasicrystal;
  root.squareTriangleTiling = squareTriangleTiling;
  root.hopDistances = hopDistances;
})(typeof window !== "undefined" ? window : globalThis);
