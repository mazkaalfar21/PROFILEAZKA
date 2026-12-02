import * as THREE from "three";

// The front room is laid out like a pendopo: four saka guru on the corners of
// a carpet in the middle of the room (x ±SAKA.x, z SAKA.front…SAKA.back), the
// kitab's low table on the carpet between them, the wardrobe on the left wall,
// the cauldron and its shelf at the back right, the mirror at the front right.
// From the door everything shows between the pillars, none behind one.
export const SAKA = { x: 1.6, front: -2.8, back: -5.6 };
export const KITAB = [0, -4.2]; // the low table, 1.3 × 0.75
export const KUALI = [2.7, -6.0];

// Is the straight line between two floor points clear of the pillars, the
// table and the cauldron (with room for the cat)? Only within the front room.
const PILLARS = [-1, 1].flatMap((s) => [SAKA.front, SAKA.back].map((z) => [s * SAKA.x, z]));
export function clear(ax, az, bx, bz) {
  if (az < -7.9 || bz < -7.9) return false;
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05));
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n,
      z = az + ((bz - az) * i) / n;
    for (const [px, pz] of PILLARS) if (Math.hypot(x - px, z - pz) < 0.45) return false;
    if (Math.hypot(x - KUALI[0], z - KUALI[1]) < 0.85) return false;
    if (Math.abs(x - KITAB[0]) < 0.65 + 0.35 && Math.abs(z - KITAB[1]) < 0.375 + 0.35) return false;
  }
  return true;
}

// Where the cat can walk: a small graph of floor points (x, z in metres, the
// floor is y = 0) laid around the furniture, so a path from any node to any
// other runs between things, never through them. House layout: the front wall
// is z = 0 (door at x = 0), the front room runs to z = -8, a curtained doorway
// at z = -8 leads to the dukun's room, which ends at z = -13.
export const NODES = {
  // Round the pillars, the table and the cauldron above: every edge keeps
  // ≥ 0.59 m from a pillar and ≥ 0.35 m from the table.
  pintu: [0.35, -1.5], // just inside the door, where guests are met
  tengah: [0.35, -2.9], // the front edge of the carpet
  meja: [-1.0, -3.45], // at the table's front-left corner, by the primbon
  mejaKanan: [1.0, -3.45],
  sisiKiri: [-1.0, -5.0], // along the table's sides
  sisiKanan: [1.0, -5.0],
  belakang: [0, -5.35], // behind the table
  kiri: [-3.1, -2.35], // the front left corner
  lemari: [-3.15, -5.05], // in front of the wardrobe
  kuali: [2.2, -5.0], // beside the cauldron
  cermin: [3.55, -2.0], // before the mirror
  tirai: [0.1, -7.2], // at the curtain
  ambang: [0, -8.1],
  dalam: [0.55, -9.6],
  dukun: [1.0, -10.9], // beside the dukun's mat
};

const EDGES = [
  ["pintu", "tengah"],
  // round the table
  ["tengah", "meja"],
  ["tengah", "mejaKanan"],
  ["meja", "sisiKiri"],
  ["mejaKanan", "sisiKanan"],
  ["sisiKiri", "belakang"],
  ["sisiKanan", "belakang"],
  // out to the walls
  ["pintu", "kiri"],
  ["kiri", "lemari"],
  ["sisiKiri", "lemari"],
  ["sisiKanan", "kuali"],
  ["kuali", "cermin"],
  ["pintu", "cermin"],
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
  // Pull the path straight: skip any waypoint the cat can walk past in a
  // straight line, so it never zigzags out to a node and back.
  for (let i = 0; i < pts.length - 2; i++)
    while (pts.length > i + 2 && clear(pts[i].x, pts[i].z, pts[i + 2].x, pts[i + 2].z)) pts.splice(i + 1, 1);
  if (pts.length === 1) pts.push(pts[0].clone().add(new THREE.Vector3(0.001, 0, 0)));
  return new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
}
