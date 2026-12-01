import * as THREE from "three";

// Where the cat can walk: a small graph of floor points (x, z in metres, the
// floor is y = 0) laid around the furniture, so a path from any node to any
// other runs between things, never through them. House layout: the front wall
// is z = 0 (door at x = 0), the front room runs to z = -8, a curtained doorway
// at z = -8 leads to the dukun's room, which ends at z = -13.
export const NODES = {
  pintu: [0.35, -1.5], // just inside the door, where guests are met
  tengah: [0.45, -3.0],
  meja: [-1.75, -2.15], // in front of the low table with the primbon
  kiri: [-3.1, -2.35], // left of the table
  lemari: [-3.15, -5.05], // in front of the wardrobe
  belakang: [0.1, -5.6],
  kuali: [1.25, -4.0], // beside the cauldron
  cermin: [3.55, -2.0], // before the mirror
  tirai: [0.1, -7.2], // at the curtain
  ambang: [0, -8.1],
  dalam: [0.55, -9.6],
  dukun: [1.0, -10.9], // beside the dukun's mat
};

const EDGES = [
  ["pintu", "tengah"],
  ["tengah", "meja"],
  ["meja", "kiri"],
  ["kiri", "lemari"],
  ["tengah", "belakang"],
  ["belakang", "lemari"],
  // straight across, passing south of the table and between the pillars
  ["tengah", "lemari"],
  ["tengah", "kuali"],
  ["kuali", "belakang"],
  ["tengah", "cermin"],
  ["cermin", "kuali"],
  ["belakang", "tirai"],
  ["tirai", "ambang"],
  ["ambang", "dalam"],
  ["dalam", "dukun"],
];

const adj = {};
for (const [a, b] of EDGES) {
  (adj[a] ||= []).push(b);
  (adj[b] ||= []).push(a);
}
const dist = (a, b) => Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);

// Shortest node path (Dijkstra; the graph is tiny).
export function route(from, to) {
  if (from === to) return [from];
  const d = { [from]: 0 },
    prev = {},
    open = new Set(Object.keys(NODES));
  while (open.size) {
    let u = null;
    for (const n of open) if (d[n] !== undefined && (u === null || d[n] < d[u])) u = n;
    if (u === null || u === to) break;
    open.delete(u);
    for (const v of adj[u] || []) {
      const alt = d[u] + dist(u, v);
      if (d[v] === undefined || alt < d[v]) {
        d[v] = alt;
        prev[v] = u;
      }
    }
  }
  const path = [to];
  while (path[0] !== from) {
    const p = prev[path[0]];
    if (!p) return [from, to];
    path.unshift(p);
  }
  return path;
}

// The node nearest a floor point.
export function nearest(x, z) {
  let best = null,
    bd = Infinity;
  for (const [n, [nx, nz]] of Object.entries(NODES)) {
    const dd = Math.hypot(nx - x, nz - z);
    if (dd < bd) {
      bd = dd;
      best = n;
    }
  }
  return best;
}

// A smooth curve through the route from a floor point to a node (or to a
// free floor point, e.g. where a thrown ball landed).
export function curveTo(fromX, fromZ, to) {
  const start = nearest(fromX, fromZ);
  const end = typeof to === "string" ? to : nearest(to[0], to[1]);
  const nodes = route(start, end);
  const pts = [new THREE.Vector3(fromX, 0, fromZ)];
  // Skip the first node when we are already past it toward the next one.
  nodes.forEach((n, i) => {
    const [x, z] = NODES[n];
    if (i === 0 && nodes.length > 1) {
      const [nx, nz] = NODES[nodes[1]];
      const toNext = Math.hypot(nx - fromX, nz - fromZ);
      if (toNext < Math.hypot(nx - x, nz - z)) return;
    }
    if (Math.hypot(x - fromX, z - fromZ) < 0.15 && i === 0) return;
    pts.push(new THREE.Vector3(x, 0, z));
  });
  if (typeof to !== "string") pts.push(new THREE.Vector3(to[0], 0, to[1]));
  if (pts.length === 1) pts.push(pts[0].clone().add(new THREE.Vector3(0.001, 0, 0)));
  return new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
}
