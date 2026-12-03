import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gaib } from "./store";
import { SPELL } from "./DukunGlb";

// ───────── Panggil khodam ─────────
// His khodam: a long Chinese-style naga, drawn after the owner's ink drawing.
// A scaled serpent body with a belly of plates, a long head with its jaws
// open, fangs, a bulbous snout, antler horns swept back, glowing eyes under a
// heavy brow and two long whiskers; a mane, cheek frills and a beard of fire;
// flame fins down its spine and along both flanks; four legs with spread
// talons; a tuft of fire at the end of its tail.
//
// Every vertex is stored in the frame of the spine at some delay behind the
// head (aLag, in seconds of flight), and the vertex shader puts it on the
// head's own path that many seconds ago, so the body unspools out of his
// hands, follows the head round him in coils and climbs out through the roof.
// The jaw and the four legs swing about their own pivots (aRig, aPivot). Its
// scales, belly plates and burning edges are painted in the fragment shader;
// the fins are flame sheets licking in noise. Nothing moves on the CPU but one
// light at its head.

const KHODAM = 5.8; // seconds it stays
const BODY = 1.6; // seconds of path its body spans, head to tail
const SPEED = 1.8; // metres a second, roughly, along that path
const LEN = BODY * SPEED;
const R0 = 0.11; // body radius at its thickest
const HS = 1.2; // head scale
const C = [0, 0.85, -11.35];
const RX = 1.3,
  RZ = 0.8;
const CLIMB = KHODAM - 2.2;
const FALLBACK = new THREE.Vector3(0, 1.2, -11.2);

const sm = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const lerp = THREE.MathUtils.lerp;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const H = (x, y, z) => new THREE.Vector3(x * HS, y * HS, z * HS);
const ZERO = V(0, 0, 0);
// body radius along it, u = 0 at the neck, 1 at the tail tip
const radius = (u) => R0 * (0.62 + 0.38 * sm(0, 0.2, u)) * (1 - 0.88 * sm(0.3, 1, u));

const since = () => {
  const s = gaib.dukun.spell;
  return s?.kind === "khodam" ? performance.now() / 1000 - s.t0 - SPELL.charge : -1;
};

// ── building ──
function buffer(extra) {
  const b = { vc: 0, idx: [], p: [], lag: [], rig: [], piv: [], uv: [] };
  for (const k of extra) b[k] = [];
  return b;
}
function push(b, p, uv, lag, rig = 0, piv = ZERO) {
  b.p.push(p.x, p.y, p.z);
  b.uv.push(uv[0], uv[1]);
  b.lag.push(lag);
  b.rig.push(rig);
  b.piv.push(piv.x, piv.y, piv.z);
  return b.vc++;
}
function grid(b, base, rows, cols) {
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < cols; c++) {
      const a = base + r * (cols + 1) + c,
        d = a + cols + 1;
      b.idx.push(a, d, a + 1, a + 1, d, d + 1);
    }
}
function geometry(b, attrs) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
  g.setAttribute("aUv", new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute("aLag", new THREE.Float32BufferAttribute(b.lag, 1));
  g.setAttribute("aRig", new THREE.Float32BufferAttribute(b.rig, 1));
  g.setAttribute("aPivot", new THREE.Float32BufferAttribute(b.piv, 3));
  for (const [k, n] of attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(b[k], n));
  g.setIndex(b.idx);
  return g;
}

// solid parts: position, normal, uv, lag, material (0 body, 1 head, 2 horn
// and bone, 3 mouth, 4 eye)
function solid(b, p, n, uv, lag, mat, rig, piv) {
  b.n.push(n.x, n.y, n.z);
  b.mat.push(mat);
  return push(b, p, uv, lag, rig, piv);
}
function body(b) {
  const NU = 200,
    SIDES = 22,
    base = b.vc;
  for (let i = 0; i <= NU; i++) {
    const u = i / NU,
      r = radius(u);
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      solid(b, V(c * r, s * r * 0.92, 0), V(c, s, 0), [u * LEN, j / SIDES], u * BODY, 0);
    }
  }
  grid(b, base, NU + 1, SIDES);
}
// a lofted shell along z from cross-sections {z, w, h, y, bot}: the lower half
// is squashed by `bot`, the upper by `top`, so jaws have flat mouths
function loft(b, secs, { top = 1, bot = 1, mat, rig = 0, piv = ZERO, sides = 22 }) {
  const base = b.vc;
  for (const s of secs)
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2,
        c = Math.cos(a),
        sn = Math.sin(a);
      const hh = s.h * (sn >= 0 ? s.top ?? top : s.bot ?? bot);
      const n = V(c / s.w, sn / Math.max(hh, 1e-3), 0).normalize();
      solid(b, V(c * s.w, s.y + sn * hh, s.z), n, [s.z, j / sides], 0, typeof mat === "function" ? mat(sn, s.z) : mat, rig, piv);
    }
  grid(b, base, secs.length, sides);
}
// a tube along a smooth curve through pts, radius r(t)
function tube(b, pts, r, { mat, lag = 0, rig = 0, piv = ZERO, n = 10, sides = 8 }) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const fr = curve.computeFrenetFrames(n, false);
  const base = b.vc;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      P = curve.getPointAt(t),
      rad = typeof r === "function" ? r(t) : r;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const off = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a));
      solid(b, P.clone().addScaledVector(off, rad), off, [t, j / sides], lag, mat, rig, piv);
    }
  }
  grid(b, base, n + 1, sides);
}
function sphere(b, c, r, mat, rig = 0, piv = ZERO) {
  const base = b.vc,
    R = 8,
    S = 10;
  for (let i = 0; i <= R; i++)
    for (let j = 0; j <= S; j++) {
      const ph = (i / R) * Math.PI,
        th = (j / S) * Math.PI * 2;
      const n = V(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
      solid(b, c.clone().addScaledVector(n, r), n, [i / R, j / S], 0, mat, rig, piv);
    }
  grid(b, base, R + 1, S);
}
const taper = (r0, r1, e = 1) => (t) => lerp(r0, r1, Math.pow(t, e));

// the cross-sections of the head (upper skull and snout) and the lower jaw
const sec = (z, w, h, y, bot) => ({ z: z * HS, w: w * HS, h: h * HS, y: y * HS, bot });
const SKULL = [sec(-0.07, 0.07, 0.07, 0, 1), sec(0.0, 0.095, 0.09, 0.015, 1), sec(0.07, 0.105, 0.095, 0.03, 0.55), sec(0.14, 0.095, 0.08, 0.03, 0.35), sec(0.21, 0.07, 0.055, 0.012, 0.35), sec(0.29, 0.052, 0.042, 0.0, 0.35), sec(0.36, 0.058, 0.05, 0.008, 0.35), sec(0.41, 0.05, 0.045, 0.012, 0.35), sec(0.44, 0.03, 0.03, 0.012, 0.35), sec(0.452, 0.004, 0.004, 0.012, 0.35)];
const JAW = [sec(0.0, 0.075, 0.04, -0.03), sec(0.08, 0.075, 0.036, -0.036), sec(0.18, 0.058, 0.03, -0.032), sec(0.28, 0.044, 0.026, -0.026), sec(0.35, 0.036, 0.022, -0.02), sec(0.385, 0.02, 0.014, -0.016), sec(0.395, 0.003, 0.003, -0.016)];
const JAW_PIVOT = H(0, -0.01, 0.02);
const at = (secs, z) => {
  for (let i = 1; i < secs.length; i++)
    if (secs[i].z >= z) {
      const a = secs[i - 1],
        b = secs[i],
        k = (z - a.z) / (b.z - a.z);
      return { w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k), y: lerp(a.y, b.y, k), bot: b.bot ?? 1 };
    }
  return secs[secs.length - 1];
};

function head(b) {
  loft(b, SKULL, { mat: (sn, z) => (sn < -0.45 && z > 0.06 * HS ? 3 : 1) });
  loft(b, JAW, { top: 0.3, mat: (sn, z) => (sn > 0.45 && z > 0.04 * HS ? 3 : 1), rig: 1, piv: JAW_PIVOT });
  // the throat, so the open mouth is red all the way back
  sphere(b, H(0, -0.015, 0.03), 0.06 * HS, 3);
  // tongue, curling up at the tip
  tube(b, [H(0, -0.03, 0.05), H(0, -0.03, 0.18), H(0, -0.026, 0.3), H(0, -0.005, 0.37), H(0, 0.02, 0.39)], taper(0.022 * HS, 0.004 * HS, 0.7), { mat: 3, rig: 1, piv: JAW_PIVOT, sides: 10, n: 14 });
  for (const s of [-1, 1]) {
    // fangs along both jaws, the front ones long
    for (let k = 0; k < 6; k++) {
      const z = (0.13 + k * 0.05) * HS,
        u = at(SKULL, z),
        long = k >= 4 ? 2 : 1;
      const root = V(s * u.w * 0.82, u.y - u.h * u.bot + 0.006, z);
      tube(b, [root, root.clone().add(V(0, -0.025 * long * HS, -0.004)), root.clone().add(V(s * -0.004, -0.045 * long * HS, -0.014))], taper(0.008 * HS * long ** 0.4, 0.0005), { mat: 2, n: 5, sides: 6 });
      const lz = (0.1 + k * 0.048) * HS,
        l = at(JAW, lz);
      const lr = V(s * l.w * 0.8, l.y + l.h * 0.3 - 0.004, lz);
      tube(b, [lr, lr.clone().add(V(0, 0.02 * long * HS, -0.003)), lr.clone().add(V(s * -0.003, 0.036 * long * HS, -0.012))], taper(0.007 * HS * long ** 0.4, 0.0005), { mat: 2, n: 5, sides: 6, rig: 1, piv: JAW_PIVOT });
    }
    // eyes under a heavy brow
    sphere(b, H(s * 0.074, 0.058, 0.165), 0.02 * HS, 4);
    tube(b, [H(s * 0.035, 0.088, 0.25), H(s * 0.075, 0.092, 0.18), H(s * 0.098, 0.08, 0.11), H(s * 0.1, 0.06, 0.05)], (t) => 0.016 * HS * Math.sin(Math.PI * (0.15 + t * 0.85)), { mat: 1, n: 10 });
    // antler horns swept back, with a tine
    tube(b, [H(s * 0.045, 0.085, 0.1), H(s * 0.07, 0.14, 0.0), H(s * 0.095, 0.2, -0.13), H(s * 0.085, 0.27, -0.29), H(s * 0.07, 0.34, -0.38)], taper(0.026 * HS, 0.003 * HS, 0.8), { mat: 2, n: 16 });
    tube(b, [H(s * 0.08, 0.17, -0.06), H(s * 0.11, 0.23, -0.02), H(s * 0.13, 0.27, -0.03)], taper(0.013 * HS, 0.002 * HS), { mat: 2, n: 8 });
    // nostril bumps
    sphere(b, H(s * 0.03, 0.05, 0.42), 0.014 * HS, 1);
  }
}

// a leg with four talons, attached to the spine at `lag`, swinging (rig) about
// its shoulder
function leg(b, s, lag, rig, front) {
  const r = radius(lag / BODY);
  const sh = V(s * r * 0.55, -r * 0.45, 0);
  const el = V(s * (r + 0.1), -r * 0.5, front ? 0.07 : -0.05);
  const wr = V(s * (r + 0.13), -r - 0.12, front ? 0.15 : 0.05);
  const o = { lag, rig, piv: sh, mat: 0 };
  tube(b, [sh, sh.clone().lerp(el, 0.5).add(V(0, 0.02, 0)), el], taper(0.045, 0.03), { ...o, n: 8, sides: 10 });
  tube(b, [el, el.clone().lerp(wr, 0.5).add(V(s * 0.01, 0, 0)), wr], taper(0.03, 0.02), { ...o, n: 8, sides: 10 });
  for (let k = 0; k < 4; k++) {
    const thumb = k === 3;
    const ang = thumb ? Math.PI * 0.85 : (k - 1) * 0.55;
    const d = V(s * (0.35 + Math.sin(ang) * 0.6), -0.25, Math.cos(ang)).normalize();
    const p1 = wr.clone().addScaledVector(d, 0.04).add(V(0, 0.008, 0));
    const p2 = p1.clone().addScaledVector(d, thumb ? 0.018 : 0.032).add(V(0, -0.01, 0));
    tube(b, [wr, p1, p2], taper(0.013, 0.009), { ...o, n: 6, sides: 6 });
    // the talon, hooked down
    tube(b, [p2, p2.clone().addScaledVector(d, 0.022).add(V(0, -0.006, 0)), p2.clone().addScaledVector(d, 0.032).add(V(0, -0.034, 0))], taper(0.009, 0.0006, 0.8), { ...o, mat: 2, n: 6, sides: 6 });
  }
}

// flame sheets: t runs across a sheet (its tongues), h out from the root
function flame(b, fn, nt, nh, tongues, seed = Math.random(), rig = 0, piv = ZERO) {
  const base = b.vc;
  for (let i = 0; i <= nh; i++)
    for (let j = 0; j <= nt; j++) {
      const t = j / nt,
        h = i / nh,
        { lag, p } = fn(t, h);
      b.tongue.push(tongues);
      b.seed.push(seed);
      push(b, p, [t, h], lag, rig, piv);
    }
  grid(b, base, nh + 1, nt);
}
function flames(b) {
  const rand = Math.random;
  // the crest down its spine, tallest mid-body, its tongues swept back
  flame(b, (t, h) => {
    const u = 0.04 + t * 0.9,
      r = radius(u);
    return { lag: u * BODY + h * 0.08, p: V(0, r * 0.85 + h * (0.04 + r * 1.6), 0) };
  }, 240, 5, 30);
  // a fringe along each flank, low on its sides
  for (const s of [-1, 1])
    flame(b, (t, h) => {
      const u = 0.08 + t * 0.84,
        r = radius(u),
        dx = s * Math.cos(0.35),
        dy = -Math.sin(0.35);
      return { lag: u * BODY + h * 0.06, p: V(dx * (r * 0.95 + h * (0.02 + r * 0.9)), dy * (r * 0.95 + h * (0.02 + r * 0.9)), 0) };
    }, 200, 4, 24);
  // the mane: strands of fire off the back of the skull lying back along the neck
  for (let k = 0; k < 28; k++) {
    const th = lerp(0.1, Math.PI - 0.1, k / 27) + (rand() - 0.5) * 0.15;
    const len = 0.26 + rand() * 0.22,
      out = 0.1 + rand() * 0.14,
      z0 = (0.05 + rand() * 0.04) * HS;
    flame(b, (t, h) => {
      const c = Math.cos(th),
        s = Math.sin(th),
        rr = 0.1 * HS + h * out;
      return { lag: h * len, p: V(c * rr, 0.02 * HS + s * rr * 0.95, z0 - t * 0.07 * HS) };
    }, 6, 8, 1);
  }
  // cheek frills, and a beard under the jaw that moves with it
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const z0 = (0.02 + k * 0.045) * HS,
        dy = -0.3 + k * 0.25;
      flame(b, (t, h) => ({ lag: h * 0.16, p: V(s * (0.095 * HS + h * 0.12), dy * 0.05 + h * dy * 0.1, z0 + (t - 0.5) * 0.05) }), 5, 6, 1);
    }
  for (let k = 0; k < 7; k++) {
    const x = (k / 6 - 0.5) * 0.09 * HS,
      z0 = (0.06 + rand() * 0.1) * HS;
    flame(b, (t, h) => ({ lag: h * 0.18, p: V(x + (t - 0.5) * 0.03, -0.05 * HS - h * 0.12, z0) }), 5, 6, 1, rand(), 1, JAW_PIVOT);
  }
  // whiskers: two long thin ribbons from the snout, trailing back
  for (const s of [-1, 1])
    flame(b, (t, h) => ({ lag: h * 0.5, p: V(s * (0.05 * HS + h * 0.22 + 0.04 * Math.sin(h * 6)), 0.0 - h * 0.1 + (t - 0.5) * 0.03, 0.4 * HS) }), 2, 30, 0);
  // the tuft of fire at its tail
  for (let k = 0; k < 12; k++) {
    const th = (k / 12) * Math.PI * 2,
      u0 = 0.9 + rand() * 0.08;
    flame(b, (t, h) => ({ lag: (u0 + t * 0.03) * BODY + h * 0.2, p: V(Math.cos(th) * (0.01 + h * 0.16), Math.sin(th) * (0.01 + h * 0.16), 0) }), 5, 7, 1);
  }
  // tufts at the back of each elbow
  for (const [lag, front] of [
    [0.24, true],
    [0.92, false],
  ])
    for (const s of [-1, 1]) {
      const r = radius(lag / BODY);
      flame(b, (t, h) => ({ lag: lag + 0.02 + h * 0.08, p: V(s * (r + 0.08 + h * 0.05), -r * 0.45 - h * 0.03, (front ? 0.03 : -0.08) + (t - 0.5) * 0.05) }), 4, 5, 1);
    }
}

function build() {
  const s = buffer(["n", "mat"]);
  body(s);
  head(s);
  leg(s, 1, 0.24, 2, true);
  leg(s, -1, 0.24, 3, true);
  leg(s, 1, 0.92, 4, false);
  leg(s, -1, 0.92, 5, false);
  const solidGeo = geometry(s, [
    ["n", 3],
    ["mat", 1],
  ]);
  solidGeo.setAttribute("normal", solidGeo.getAttribute("n"));
  solidGeo.deleteAttribute("n");
  solidGeo.setAttribute("aMat", solidGeo.getAttribute("mat"));
  solidGeo.deleteAttribute("mat");

  const f = buffer(["tongue", "seed"]);
  flames(f);
  const flameGeo = geometry(f, [
    ["tongue", 1],
    ["seed", 1],
  ]);

  // embers shed along its body
  const e = buffer([]);
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2,
      d = 0.05 + Math.random() * 0.18;
    push(e, V(Math.cos(a) * d, Math.sin(a) * d, 0), [Math.random(), 0], 0.15 + Math.random() * (BODY + 0.3));
  }
  const emberGeo = geometry(e, []);
  emberGeo.setIndex(null);
  return { solidGeo, flameGeo, emberGeo };
}

// ── the shaders ──
const NOISE = `
  float nHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float nNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(nHash(i), nHash(i + vec2(1.0, 0.0)), f.x), mix(nHash(i + vec2(0.0, 1.0)), nHash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const f2 = (v) => v.toFixed(3);
// The flight round him, and where a vertex stored at (local, lag) is now.
const PLACE = `
  uniform float uAge, uTime, uJaw; uniform vec3 uFrom; uniform vec4 uLeg;
  attribute float aLag; attribute float aRig; attribute vec3 aPivot;
  float nGrow;
  vec3 nagaBase(float s){
    float k = smoothstep(0.0, 1.0, s);
    float a = s * 1.7 - 1.0;
    vec3 p = vec3(${C.map(f2).join(", ")}) + vec3(sin(a) * ${f2(RX)}, 0.32 * sin(a * 1.7), cos(a) * ${f2(RZ)});
    return mix(uFrom, p, k);
  }
  vec3 nagaPath(float s){
    vec3 p = nagaBase(s);
    float up = max(s - ${f2(CLIMB)}, 0.0);
    p.y += up * up * 1.4;
    return p;
  }
  mat3 nRotX(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  vec3 nagaPlace(vec3 l, inout vec3 n){
    if (aRig > 0.5) {
      float ang = aRig < 1.5 ? uJaw : dot(uLeg, vec4(step(abs(aRig - 2.0), 0.5), step(abs(aRig - 3.0), 0.5), step(abs(aRig - 4.0), 0.5), step(abs(aRig - 5.0), 0.5)));
      mat3 R = nRotX(ang);
      l = R * (l - aPivot) + aPivot;
      n = R * n;
    }
    float s = uAge - aLag;
    nGrow = smoothstep(0.0, 0.25, s);
    s = max(s, 0.0);
    vec3 P = nagaPath(s);
    vec3 F = normalize(nagaPath(s + 0.03) - nagaPath(max(s - 0.03, 0.0)) + vec3(0.0, 0.0, 1e-4));
    vec3 Fb = nagaBase(s + 0.03) - nagaBase(max(s - 0.03, 0.0));
    vec3 S = normalize(cross(vec3(0.0, 1.0, 0.0), Fb) + vec3(1e-4, 0.0, 0.0));
    vec3 U = normalize(cross(F, S));
    S = cross(U, F);
    // a slow serpentine wave travelling down its body
    float tail = min(1.0, aLag * 2.5);
    P += S * sin(aLag * 6.5 - uTime * 2.6) * 0.09 * tail + U * cos(aLag * 5.0 - uTime * 2.0) * 0.05 * tail;
    n = normalize(S * n.x + U * n.y + F * n.z);
    return P + (S * l.x + U * l.y + F * l.z) * nGrow;
  }`;

function useSolidMaterial(uniforms) {
  return useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${PLACE}\nattribute vec2 aUv; attribute float aMat; varying vec2 vNUv; varying float vMat; varying float vS;`)
        .replace("#include <beginnormal_vertex>", `vec3 nN = normal; vec3 nW = nagaPlace(position, nN); vNUv = aUv; vMat = aMat; vS = uAge - aLag; vec3 objectNormal = nN;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif`)
        .replace("#include <begin_vertex>", "vec3 transformed = nW;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${NOISE}\nuniform vec3 uColor; uniform float uDis; varying vec2 vNUv; varying float vMat; varying float vS;`)
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
          // it burns away at the end, from noise, with glowing edges
          float nDn = nNoise(vNUv * vec2(14.0, 9.0) + vec2(vMat * 3.1, 0.0));
          float nBurn = 0.0;
          if (uDis > 0.0) { if (nDn < uDis) discard; nBurn = smoothstep(uDis + 0.12, uDis, nDn); }`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec3 nCol = vec3(0.1, 0.055, 0.04);
          float nLine = 0.0;
          if (vMat < 1.5) {
            // overlapping scales, their round edges toward the tail
            float fine = vMat < 0.5 ? 1.0 : 1.7;
            vec2 g = vec2(vNUv.x * 28.0 * fine, vNUv.y * (vMat < 0.5 ? 22.0 : 30.0));
            float row = floor(g.x);
            g.y += mod(row, 2.0) * 0.5;
            vec2 f = fract(g);
            float d = length(vec2(f.x * 1.15, f.y - 0.5));
            nLine = smoothstep(0.08, 0.0, abs(d - 0.62));
            nCol *= mix(0.5, 1.15, smoothstep(0.1, 0.62, d));
            if (vMat < 0.5) {
              // the belly: a band of plates underneath
              float dv = abs(vNUv.y - 0.75);
              float bel = 1.0 - smoothstep(0.12, 0.15, dv);
              float e = fract(vNUv.x / 0.055);
              float seam = max(smoothstep(0.1, 0.0, min(e, 1.0 - e)), smoothstep(0.012, 0.0, abs(dv - 0.135)));
              nCol = mix(nCol, vec3(0.34, 0.2, 0.1) * mix(0.65, 1.0, smoothstep(0.0, 0.6, e)), bel);
              nLine = mix(nLine, seam, bel);
            }
          } else if (vMat < 2.5) nCol = vec3(0.78, 0.7, 0.56);
          else if (vMat < 3.5) nCol = vec3(0.32, 0.03, 0.02);
          else nCol = vec3(0.04, 0.0, 0.0);
          diffuseColor.rgb = nCol;`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          float nRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
          float nBirth = 1.0 - smoothstep(0.0, 0.35, vS);
          vec3 nE = uColor * (nLine * (vMat < 0.5 ? 1.5 : 0.9) + nRim * 0.35 + nBirth * 2.5);
          if (vMat > 1.5 && vMat < 2.5) nE = uColor * (0.15 + nRim * 0.5);
          else if (vMat > 2.5 && vMat < 3.5) nE = uColor * 1.1;
          else if (vMat > 3.5) nE = vec3(1.0, 0.08, 0.02) * 2.2 * (0.75 + 0.25 * sin(vNUv.y * 6.283 * 2.0));
          totalEmissiveRadiance += nE + uColor * 3.0 * nBurn;`,
        );
    };
    m.customProgramCacheKey = () => "naga-khodam";
    return m;
  }, [uniforms]);
}

const FLAME_VERT = `
  ${PLACE}
  attribute vec2 aUv; attribute float tongue, seed;
  uniform float uFade;
  varying vec2 vUv; varying float vA, vTongue, vSeed;
  void main(){
    vec3 n = vec3(0.0, 0.0, 1.0);
    vec3 w = nagaPlace(position, n);
    vUv = aUv; vTongue = tongue; vSeed = seed;
    vA = uFade * nGrow;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
  }`;
const FLAME_FRAG = `
  uniform vec3 uColor; uniform float uTime;
  varying vec2 vUv; varying float vA, vTongue, vSeed;
  ${NOISE}
  void main(){
    float t = vUv.x, h = vUv.y;
    float m = max(vTongue, 1.0);
    float n = nNoise(vec2(t * m * 2.0 + vSeed * 17.0, h * 3.0 - uTime * 2.6));
    float a;
    if (vTongue > 0.5) {
      // tongues of fire, each to a point, licking in noise
      float prof = pow(sin(3.14159 * fract(t * vTongue)), 0.6);
      float edge = prof * (0.6 + 0.45 * n);
      a = 1.0 - smoothstep(edge - 0.2, edge, h);
    } else a = (1.0 - h) * (1.0 - smoothstep(0.15, 0.5, abs(t - 0.5))) * (0.7 + 0.3 * n);
    float streak = 0.7 + 0.3 * sin((t * m + n * 0.35) * 18.0);
    vec3 c = mix(vec3(1.0, 0.92, 0.7), uColor * 1.3, smoothstep(0.05, 0.5, h));
    c = mix(c, uColor * 0.55, smoothstep(0.5, 1.0, h));
    gl_FragColor = vec4(c, a * vA * streak);
  }`;
const EMBER_VERT = `
  ${PLACE}
  attribute vec2 aUv; uniform float uFade; varying float vA;
  void main(){
    vec3 n = vec3(0.0);
    // embers drift down and out as they cool
    vec3 w = nagaPlace(position * (0.6 + aLag * 1.5), n) - vec3(0.0, 0.3 * aLag * aLag, 0.0);
    vA = uFade * nGrow * 0.6 * (1.0 - aLag / ${f2(BODY + 0.6)});
    vec4 mv = modelViewMatrix * vec4(w, 1.0);
    gl_PointSize = (2.0 + aUv.x * 2.5) * (4.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const EMBER_FRAG = `
  uniform vec3 uColor; varying float vA;
  void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.9, 0.7), 0.3), (1.0 - smoothstep(0.0, 0.5, d)) * vA); }`;

export function Khodam() {
  const { solidGeo, flameGeo, emberGeo } = useMemo(build, []);
  // one set of uniforms shared by all three materials (made here, not as JSX
  // props, which would copy them)
  const uniforms = useMemo(
    () => ({ uAge: { value: -1 }, uTime: { value: 0 }, uJaw: { value: 0.3 }, uLeg: { value: new THREE.Vector4() }, uFrom: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() }, uDis: { value: 0 }, uFade: { value: 0 } }),
    [],
  );
  const solidMat = useSolidMaterial(uniforms);
  const [flameMat, emberMat] = useMemo(() => {
    const o = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    return [new THREE.ShaderMaterial({ ...o, side: THREE.DoubleSide, vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG }), new THREE.ShaderMaterial({ ...o, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG })];
  }, [uniforms]);
  const group = useRef();
  const light = useRef();
  const head = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const age = since();
    const on = age >= 0 && age < KHODAM;
    if (group.current) group.current.visible = on;
    const t = clock.elapsedTime;
    uniforms.uAge.value = age;
    uniforms.uTime.value = t;
    uniforms.uFrom.value.copy(gaib.fx?.from || FALLBACK);
    uniforms.uColor.value.copy(gaib.mood.flame);
    // it roars as it comes out, and again as it rounds him
    const roar = (a, b) => sm(a, a + 0.25, age) * (1 - sm(b - 0.35, b, age));
    uniforms.uJaw.value = 0.16 + 0.08 * Math.sin(t * 1.7) + 0.42 * Math.max(roar(0.25, 1.4), roar(2.8, 3.9));
    // its legs paddle as it swims through the air, the pairs out of step
    uniforms.uLeg.value.set(Math.sin(t * 2.4) * 0.45, Math.sin(t * 2.4 + Math.PI) * 0.45, Math.sin(t * 2.4 + Math.PI) * 0.45, Math.sin(t * 2.4) * 0.45);
    uniforms.uDis.value = on ? sm(KHODAM - 1.1, KHODAM - 0.1, age) * 1.05 : 0;
    uniforms.uFade.value = on ? sm(0, 0.3, age) * (1 - sm(KHODAM - 1.0, KHODAM - 0.1, age)) : 0;
    if (light.current) {
      // the light its head throws, from the same flight on the CPU
      // (above its head, not inside it, so the head is not burnt white)
      light.current.intensity = on ? 6 * Math.min(1, age * 3) * (1 - sm(KHODAM - 0.8, KHODAM, age)) : 0;
      if (on) light.current.position.copy(flight(age, gaib.fx?.from || FALLBACK, head)).y += 0.45;
      // where its head is, for his eyes to follow
      if (gaib.fx) gaib.fx.naga = on ? head : null;
      light.current.color.copy(gaib.mood.flame);
    }
  });
  return (
    <group>
      <group ref={group} visible={false}>
        <mesh geometry={solidGeo} material={solidMat} frustumCulled={false} />
        <mesh geometry={flameGeo} material={flameMat} frustumCulled={false} renderOrder={2} />
        <points geometry={emberGeo} material={emberMat} frustumCulled={false} />
      </group>
      <pointLight ref={light} intensity={0} distance={6} decay={2} />
    </group>
  );
}

// The same flight in JS, for the light at its head.
function flight(s, from, out) {
  const k = sm(0, 1, s);
  const a = s * 1.7 - 1.0;
  out.set(C[0] + Math.sin(a) * RX, C[1] + 0.32 * Math.sin(a * 1.7), C[2] + Math.cos(a) * RZ);
  out.lerpVectors(from, out, k);
  const up = Math.max(s - CLIMB, 0);
  out.y += up * up * 1.4;
  return out;
}
