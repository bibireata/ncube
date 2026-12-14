// The spread-distance measurement on the square-triangle quasicrystal
// (section 5 of the page). It takes about a minute, which is too long to do
// while a page loads, so it is made here and written to public/spread-data.js.
// Everything else on the page is computed in the browser.
//
//   node tools/make-spread-data.js           write public/spread-data.js
//   node tools/make-spread-data.js --slope   also print how fast the circumference
//                                            grows with the diameter (about 5 minutes)
//
// The spread: write 1 on a node; at every tick, along every link, a sixth of
// the difference between its two ends moves from the fuller end to the
// emptier. After TICKS ticks the node has made a pattern. The spread distance
// between two nodes is the root of the summed squared differences between
// their two patterns. Because the rule is symmetric, that sum equals
// K(i,i) + K(j,j) - 2 K(i,j), where K(i,j) is what reaches j from i after
// 2 x TICKS ticks, so one run per node is enough. Distances are in units of
// the average over the links near the centre.
//
// The measurement is ruledCircle from public/tiling.js, the same code the
// page uses on the square grid: a step joins two nodes whose spread distance
// is at most LIMIT.
"use strict";
const fs = require("fs"), path = require("path");
const T = require("../public/tiling.js");

const TICKS = 200, KAPPA = 1 / 6, LIMIT = 3.5, RADIUS = 20, SCALE = 2000;
const SLOPE = process.argv.includes("--slope"), SLOPE_LIMITS = [2.5, 3.5, 5], SLOPE_RADII = [];
for (let r = 15; r <= 45; r += 2.5) SLOPE_RADII.push(r);

const CUT = (SLOPE ? 5 : LIMIT) + 0.3;                       // no pair farther apart than this in the drawing is a step
const REGION = Math.ceil(3.5 * Math.sqrt(0.42 * 2 * TICKS));  // a run from a node is followed this far from it
const SOURCES = (SLOPE ? 45 + 5 : RADIUS + LIMIT) + 0.5 + CUT; // every node this near the centre gets a run
const net = T.squareTriangleQuasicrystal(SOURCES + REGION + 2), pts = net.pts, n = pts.length;

const cells = new Map();
pts.forEach((p, i) => { const k = Math.floor(p[0]) * 4096 + Math.floor(p[1]); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
function near(i, R) {
  const p = pts[i], out = [];
  for (let gx = Math.floor(p[0] - R); gx <= Math.floor(p[0] + R); gx++) for (let gy = Math.floor(p[1] - R); gy <= Math.floor(p[1] + R); gy++) {
    const l = cells.get(gx * 4096 + gy);
    if (l) for (const j of l) if ((pts[j][0] - p[0]) ** 2 + (pts[j][1] - p[1]) ** 2 <= R * R) out.push(j);
  }
  return out;
}
const len = (i, j) => Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
const fromCentre = i => Math.hypot(pts[i][0], pts[i][1]);
let centre = 0;
for (let i = 1; i < n; i++) if (fromCentre(i) < fromCentre(centre)) centre = i;
if (fromCentre(centre) > 1e-9) throw new Error("the centre is not a node");

// one run of 2 x TICKS ticks from every node within SOURCES of the centre
const loc = new Int32Array(n).fill(-1), Kii = new Float64Array(n), partners = new Array(n), Kij = new Array(n);
let runs = 0;
for (let i = 0; i < n; i++) {
  if (fromCentre(i) > SOURCES) { partners[i] = []; Kij[i] = []; continue; }
  runs++;
  const reg = near(i, REGION), m = reg.length;
  for (let k = 0; k < m; k++) loc[reg[k]] = k;
  const off = new Int32Array(m + 1), list = [], deg = new Float64Array(m);
  for (let k = 0; k < m; k++) { const a = net.adj[reg[k]]; deg[k] = a.length; for (const j of a) if (loc[j] >= 0) list.push(loc[j]); off[k + 1] = list.length; }
  const nb = Int32Array.from(list);
  let u = new Float64Array(m), v = new Float64Array(m); u[loc[i]] = 1;
  for (let t = 0; t < 2 * TICKS; t++) {
    for (let k = 0; k < m; k++) { let s = 0; for (let e = off[k]; e < off[k + 1]; e++) s += u[nb[e]]; v[k] = u[k] + KAPPA * (s - deg[k] * u[k]); }
    const tmp = u; u = v; v = tmp;
  }
  Kii[i] = u[loc[i]];
  partners[i] = near(i, CUT).filter(j => j !== i && fromCentre(j) <= SOURCES);
  Kij[i] = partners[i].map(j => u[loc[j]]);
  for (let k = 0; k < m; k++) loc[reg[k]] = -1;
}
const raw = partners.map((js, i) => js.map((j, t) => Math.sqrt(Math.max(0, Kii[i] + Kii[j] - 2 * Kij[i][t]))));
let linkSum = 0, links = 0;
for (let i = 0; i < n; i++) if (fromCentre(i) <= 23.5) partners[i].forEach((j, t) => {
  if (fromCentre(j) <= 23.5 && Math.abs(len(i, j) - 1) < 1e-6) { linkSum += raw[i][t]; links++; }
});
const unit = linkSum / links;
function stepsUpTo(limit) {
  const st = partners.map((js, i) => { const to = [], w = []; js.forEach((j, t) => { const d = raw[i][t] / unit; if (d <= limit) { to.push(j); w.push(d); } }); return [to, w]; });
  return i => st[i];
}
console.log("wait", TICKS, "ticks | runs", runs, "| average link from", links / 2, "links");

if (SLOPE) {
  for (const limit of SLOPE_LIMITS) {
    const steps = stepsUpTo(limit), xs = [], ys = [];
    for (const R of SLOPE_RADII) { xs.push(2 * R); ys.push(T.ruledCircle(pts, centre, steps, R, limit).length); }
    const N = xs.length, mx = xs.reduce((a, b) => a + b) / N, my = ys.reduce((a, b) => a + b) / N;
    let sxx = 0, sxy = 0, ss = 0;
    for (let k = 0; k < N; k++) { sxx += (xs[k] - mx) ** 2; sxy += (xs[k] - mx) * (ys[k] - my); }
    const b = sxy / sxx; for (let k = 0; k < N; k++) ss += (ys[k] - my - b * (xs[k] - mx)) ** 2;
    console.log("steps up to", limit, "| radii", SLOPE_RADII[0], "to", SLOPE_RADII[N - 1], "| circumference grows by", b.toFixed(4), "+-", Math.sqrt(ss / (N - 2) / sxx).toFixed(4), "per unit of diameter");
  }
}

// the figure: radius RADIUS, steps up to LIMIT
const steps = stepsUpTo(LIMIT), m = T.ruledCircle(pts, centre, steps, RADIUS, LIMIT);
const chosen = []; for (let i = 0; i < n; i++) if (m.dist[i] <= RADIUS + LIMIT) chosen.push(i);
const order = new Map(chosen.map((i, k) => [i, k]));
const xy = new Int16Array(2 * chosen.length), d16 = new Uint16Array(chosen.length);
chosen.forEach((i, k) => {
  xy[2 * k] = Math.round(pts[i][0] * 1000); xy[2 * k + 1] = Math.round(pts[i][1] * 1000);
  d16[k] = Math.floor(m.dist[i] * SCALE);    // rounded down, so "closer than the radius" survives the rounding
});
const lens = [];
for (let k = 1; k < m.loop.length; k++) { const s = steps(m.loop[k - 1]); lens.push(+s[1][s[0].indexOf(m.loop[k])].toFixed(4)); }
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
const data = { ticks: TICKS, limit: LIMIT, radius: RADIUS, scale: SCALE, count: chosen.length, length: +m.length.toFixed(4),
  loop: m.loop.map(i => order.get(i)), steps: lens, nodes: b64(xy), dist: b64(d16) };
const out = "// Written by tools/make-spread-data.js: the circle of radius " + RADIUS + " on the square-triangle\n" +
  "// quasicrystal, measured by spread distance after " + TICKS + " ticks with steps of up to " + LIMIT + ".\n" +
  "// nodes: x and y times 1000 for every node within radius + limit of the centre,\n" +
  "// little-endian 16-bit. dist: each one's distance from the centre times `scale`,\n" +
  "// rounded down, little-endian unsigned 16-bit. loop: the shortest route round the\n" +
  "// circle, as positions in the node list (first = last). steps: the length of each\n" +
  "// of its steps. length: their sum.\n" +
  "window.SPREAD_DATA = " + JSON.stringify(data) + ";\n";
fs.writeFileSync(path.join(__dirname, "..", "public", "spread-data.js"), out);
console.log("figure: radius", RADIUS, "| once round", m.length.toFixed(3), "in", lens.length, "steps | pi", (m.length / 2 / RADIUS).toFixed(4),
  "| nodes in file", chosen.length, "| file", (out.length / 1024).toFixed(1) + " KB");
