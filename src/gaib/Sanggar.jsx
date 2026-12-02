import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gaib } from "./store";
import { asap, batu, glow } from "./textures";
import { LilinHitam, Tengkorak } from "./Altar";

// The dukun's room, dressed as a tall dark sanggar: a tray ceiling with its
// cove lit, a chandelier of iron rings, and the whole back wall one carved
// relief: ridges of mountains one behind another, light leaking red from
// behind each, cliffs closing in from both sides, a dead tree reaching across
// with charms hanging from it, an eclipsed moon with bats about it, mist in
// the valley, and at its foot black water falling into a stone basin. Pillars
// of niches stand either side, both set alike: skull, black candle, jar,
// black candle, skull; the rest of the walls are dark slats with strips of light.
// All of it is built in code. The glows follow the room's mood, so Sihir
// suasana recolours the relief too.

const BACK = -12.92; // the back wall's inner face
const TOP = 4.2; // the tray ceiling
const REL = 2.45; // the relief's half width
const OPEN = 2.7; // the tray opening's half width

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// ───────── shapes ─────────
// A mountain ridge across x0…x1 between heights lo…hi, by midpoint
// displacement, low in the middle so the ranges open into a valley.
function ridge(x0, x1, lo, hi, r, valley = 0.45) {
  const ctrl = 7;
  let pts = Array.from({ length: ctrl + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / ctrl, lo + r() * (hi - lo)]);
  let amp = (hi - lo) * 0.22;
  for (let l = 0; l < 5; l++) {
    const next = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i],
        [bx, by] = pts[i + 1];
      next.push(pts[i], [(ax + bx) / 2 + (r() - 0.5) * (bx - ax) * 0.2, (ay + by) / 2 + (r() - 0.5) * 2 * amp]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
    amp *= 0.5;
  }
  const mid = (x0 + x1) / 2,
    half = (x1 - x0) / 2;
  return pts.map(([x, y]) => [x, lo * 0.6 + (y - lo * 0.6) * (1 - valley * (1 - Math.abs(x - mid) / half))]);
}

// A jagged line through control points (a cliff's face).
function jag(ctrl, r, amp = 0.16) {
  let pts = ctrl.map((p) => [...p]);
  for (let l = 0; l < 5; l++) {
    const next = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i],
        [bx, by] = pts[i + 1];
      const dx = bx - ax,
        dy = by - ay,
        len = Math.hypot(dx, dy) || 1;
      const d = (r() - 0.5) * 2 * amp * len;
      next.push(pts[i], [(ax + bx) / 2 - (dy / len) * d, (ay + by) / 2 + (dx / len) * d]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

// A slab of carved stone with the outline given.
function slab(outline, depth = 0.05) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
}

// Light leaking from behind an edge: a ribbon along it, brightest at the
// edge and fading out over h in one direction (up for a ridge, sideways
// for a cliff), so it never folds over itself at a sharp peak. k is how
// bright it is at the edge.
function leak(pts, h, dir = [0, 1], k = 1) {
  const pos = [],
    col = [],
    idx = [];
  const rows = [
    [0, k],
    [0.25, 0.4 * k],
    [1, 0],
  ];
  const R = rows.length;
  pts.forEach((p, i) => {
    for (const [f, c] of rows) {
      pos.push(p[0] + dir[0] * h * f, p[1] + dir[1] * h * f, 0);
      col.push(c, c, c);
    }
    if (i) {
      const o = (i - 1) * R;
      for (let j = 0; j < R - 1; j++) idx.push(o + j, o + j + 1, o + j + R, o + j + 1, o + j + R + 1, o + j + R);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// Round off a line's corners (Chaikin), for the light along an edge.
function smooth(pts, n = 3) {
  for (let k = 0; k < n; k++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i],
        [bx, by] = pts[i + 1];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

// Scale a tube's rings so it tapers from 1 to `end` along its length.
function taper(g, curve, segs, radial, end) {
  const pos = g.attributes.position;
  const c = new THREE.Vector3(),
    p = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    curve.getPointAt(u, c);
    const k = 1 - (1 - end) * u;
    for (let j = 0; j <= radial; j++) {
      const n = i * (radial + 1) + j;
      p.fromBufferAttribute(pos, n).sub(c).multiplyScalar(k).add(c);
      pos.setXYZ(n, p.x, p.y, p.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

// The dead tree: a leaning trunk that forks and forks again into bent,
// bare branches. Returns its geometry and the tips of the thinnest twigs.
function pohon(r) {
  const parts = [],
    tips = [];
  const grow = (start, dir, len, rad, depth) => {
    const pts = [start.clone()];
    const p = start.clone(),
      d = dir.clone();
    for (let i = 0; i < 4; i++) {
      d.x += (r() - 0.5) * 0.6;
      d.y += (r() - 0.5) * 0.35;
      d.z = (r() - 0.5) * 0.25;
      d.normalize();
      p.addScaledVector(d, len / 4);
      pts.push(p.clone());
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = 8 + depth * 3,
      radial = depth > 2 ? 8 : 5;
    parts.push(taper(new THREE.TubeGeometry(curve, segs, rad, radial, false), curve, segs, radial, depth ? 0.62 : 0.15));
    if (!depth) return tips.push(p.clone());
    const n = depth >= 3 ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const u = Math.min(0.97, 0.4 + ((k + r()) / n) * 0.58);
      const at = curve.getPointAt(u),
        tan = curve.getTangentAt(u);
      const ang = (k % 2 ? 1 : -1) * (0.4 + r() * 0.55);
      const nd = new THREE.Vector3(tan.x * Math.cos(ang) - tan.y * Math.sin(ang), tan.x * Math.sin(ang) + tan.y * Math.cos(ang), 0);
      nd.y = Math.max(nd.y, 0.2);
      grow(at, nd.normalize(), len * (0.58 + r() * 0.2), rad * (1 - u * 0.38) * 0.66, depth - 1);
    }
  };
  grow(new THREE.Vector3(), new THREE.Vector3(0.42, 1, 0).normalize(), 1.7, 0.13, 4);
  const geo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  parts.forEach((g) => g.dispose());
  return { geo, tips };
}

function batShape() {
  const right = [
    [0, 0.035],
    [0.012, 0.065],
    [0.022, 0.045],
    [0.035, 0.05],
    [0.07, 0.04],
    [0.11, 0.065],
    [0.17, 0.05],
    [0.15, 0.022],
    [0.125, 0.03],
    [0.11, 0.002],
    [0.085, 0.016],
    [0.06, -0.006],
    [0.035, 0.006],
    [0.014, -0.03],
    [0, -0.045],
  ];
  const all = [
    ...right,
    ...right
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
  return new THREE.ShapeGeometry(new THREE.Shape(all.map(([x, y]) => new THREE.Vector2(x, y))));
}

function canvasTex(size, draw, h = size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = h;
  draw(c.getContext("2d"), size, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The sky behind the ranges: near black above, a glow of embers rising out
// of the valley, and a bloody haze round the moon.
function skyTex() {
  return canvasTex(256, (g, w, h) => {
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, "#040102");
    v.addColorStop(0.45, "#12040a");
    v.addColorStop(0.72, "#3a0c08");
    v.addColorStop(1, "#160504");
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    const glowAt = (x, y, r, c) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, c);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    };
    glowAt(w * 0.5, h * 0.66, w * 0.45, "rgba(150,34,14,0.75)");
    glowAt(w * 0.245, h * 0.18, w * 0.32, "rgba(120,16,10,0.7)");
  });
}

// A thin bright ring with a soft halo: the corona round the eclipsed moon.
function coronaTex() {
  return canvasTex(256, (g, n) => {
    const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(0.27, "rgba(255,255,255,0)");
    gr.addColorStop(0.3, "rgba(255,255,255,1)");
    gr.addColorStop(0.36, "rgba(255,255,255,0.45)");
    gr.addColorStop(0.6, "rgba(255,255,255,0.1)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  });
}

// ───────── materials ─────────
const kayuGelap = new THREE.MeshStandardMaterial({ color: "#1d130e", roughness: 0.8 });
const besi = new THREE.MeshStandardMaterial({ color: "#2a2220", metalness: 0.8, roughness: 0.45 });
const tulang = new THREE.MeshStandardMaterial({ color: "#cbbd9c", roughness: 0.8 });
const lubang = new THREE.MeshBasicMaterial({ color: "#070303" });
const kulit = new THREE.MeshStandardMaterial({ color: "#3a2a24", roughness: 0.9 });
// the glows share two materials, coloured from the room's mood each frame
const sinar = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
const led = new THREE.MeshBasicMaterial({ toneMapped: false });
const MERAH = new THREE.Color("#ff2a12");
const WHITE = new THREE.Color("#ffffff");
const EMBER = new THREE.Color("#ff9a6a");
const BARA = new THREE.Color("#ff6a2a");

// ───────── the relief ─────────
const LAYERS = [
  { lo: 2.3, hi: 3.15, z: -12.86, color: "#9a7e76", fog: 0.5, seed: 3 },
  { lo: 1.85, hi: 2.65, z: -12.8, color: "#7a625c", fog: 0.34, seed: 8 },
  { lo: 1.35, hi: 2.1, z: -12.74, color: "#5e4a45", fog: 0.2, seed: 13 },
  { lo: 0.8, hi: 1.5, z: -12.68, color: "#463734", fog: 0.1, seed: 21 },
];

function Relief() {
  const built = useMemo(() => {
    const map = batu();
    map.repeat.set(0.75, 0.75);
    const layers = LAYERS.map((L) => {
      const top = ridge(-REL, REL, L.lo, L.hi, rng(L.seed));
      return {
        ...L,
        geo: slab([[-REL, 0], ...top, [REL, 0]]),
        leak: leak(smooth(top), 0.26, [0, 1], 0.55),
        mat: new THREE.MeshStandardMaterial({ map, color: L.color, roughness: 0.95, emissive: "#3a120c", emissiveMap: map, emissiveIntensity: L.fog }),
      };
    });
    const r = rng(41);
    const leftFace = jag(
      [
        [-0.5, 0],
        [-0.8, 0.6],
        [-1.05, 1.3],
        [-0.98, 1.9],
        [-1.35, 2.5],
        [-1.75, 3.0],
        [-2.1, 3.35],
        [-REL, 3.45],
      ],
      r,
    );
    const rightFace = jag(
      [
        [0.55, 0],
        [0.92, 0.7],
        [1.08, 1.4],
        [1.45, 2.1],
        [1.5, 2.7],
        [1.85, 3.3],
        [2.12, 3.75],
        [REL, 3.9],
      ],
      r,
    );
    const cliffMat = new THREE.MeshStandardMaterial({ map, color: "#6a5450", roughness: 0.95, emissive: "#4a1810", emissiveMap: map, emissiveIntensity: 0.42 });
    const cliffs = [
      { geo: slab([[-REL, 0], ...leftFace], 0.09), leak: leak(smooth(leftFace), 0.2, [1, 0], 0.5) },
      { geo: slab([[REL, 0], ...rightFace], 0.09), leak: leak(smooth(rightFace), 0.2, [-1, 0], 0.5) },
    ];
    const tree = pohon(rng(197));
    return { layers, cliffs, cliffMat, tree, sky: skyTex(), corona: coronaTex(), bat: batShape() };
  }, []);

  const corona = useRef();
  const bats = useRef([]);
  const charms = useRef([]);
  const mists = useRef([]);
  const sky = useRef();
  const col = useMemo(() => new THREE.Color(), []);
  // Three charms hang from twigs over the valley.
  const TREE = [-1.7, 0.02, -12.5];
  const hangs = useMemo(() => {
    const tips = built.tree.tips
      .map((p) => [TREE[0] + p.x, TREE[1] + p.y, TREE[2] + p.z * 0.35])
      .filter(([x, y]) => x > -1.2 && x < 1.3 && y > 2.0 && y < 3.4)
      .sort((a, b) => a[1] - b[1]);
    return [tips[0], tips[Math.floor(tips.length / 2)], tips[tips.length - 1]].filter(Boolean);
  }, [built]);
  const batSeeds = useMemo(() => Array.from({ length: 4 }, (_, i) => [rng(90 + i)(), i]), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    col.copy(MERAH).lerp(gaib.mood.light, 0.3);
    sinar.color
      .copy(col)
      .lerp(EMBER, 0.45)
      .multiplyScalar(0.9 * Math.min(1.4, gaib.mood.level));
    led.color.copy(BARA).lerp(gaib.mood.light, 0.4).multiplyScalar(1.1);
    if (corona.current) {
      corona.current.material.color.copy(col).lerp(WHITE, 0.35).multiplyScalar(1.8);
      corona.current.scale.setScalar(2.95 + Math.sin(t * 0.8) * 0.05);
    }
    if (sky.current) sky.current.color.setRGB(1, 1, 1).lerp(col, 0.25);
    // bats loop about the moon, wings beating
    bats.current.forEach((b, i) => {
      if (!b) return;
      const [s] = batSeeds[i];
      const a = t * (0.35 + s * 0.25) + i * 1.9;
      b.position.set(-1.0 + Math.sin(a) * (0.7 + s * 0.6), 3.25 + Math.sin(a * 2) * 0.28 + s * 0.3, -12.25 + Math.cos(a) * 0.15);
      const flap = Math.sin(t * (9 + s * 4) + i);
      b.scale.set(0.45 + 0.3 * Math.abs(flap), 0.65 + 0.1 * flap, 1);
      b.rotation.z = Math.cos(a) * 0.3;
    });
    charms.current.forEach((c, i) => c && (c.rotation.z = Math.sin(t * 0.9 + i * 2.1) * 0.12));
    mists.current.forEach((m, i) => {
      if (!m) return;
      const u = (t * 0.02 + i / mists.current.length) % 1;
      m.position.x = -2.2 + u * 4.4;
      m.material.opacity = 0.16 * Math.sin(u * Math.PI);
    });
  });

  return (
    <group>
      {/* the sky, and the eclipsed moon in it */}
      <mesh position={[0, TOP / 2, BACK + 0.01]}>
        <planeGeometry args={[REL * 2 + 0.02, TOP + 0.02]} />
        <meshBasicMaterial ref={sky} map={built.sky} toneMapped={false} />
      </mesh>
      <mesh ref={corona} position={[-1.25, 3.5, BACK + 0.015]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={built.corona} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh position={[-1.25, 3.5, -12.89]}>
        <circleGeometry args={[0.43, 48]} />
        <meshBasicMaterial color="#090202" />
      </mesh>
      {/* the ranges, far to near, each with light leaking over its ridge */}
      {built.layers.map((L, i) => (
        <group key={i} position-z={L.z}>
          <mesh geometry={L.geo} material={L.mat} />
          <mesh geometry={L.leak} material={sinar} position-z={0.02} />
        </group>
      ))}
      {/* mist drifting through the valley */}
      {Array.from({ length: 7 }, (_, i) => (
        <sprite key={i} ref={(m) => (mists.current[i] = m)} position={[0, 0.9 + (i % 3) * 0.45, -12.6 + (i % 2) * 0.1]} scale={[1.6, 0.55, 1]}>
          <spriteMaterial map={asap()} color="#7a5a56" transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
      {/* the cliffs closing in */}
      {built.cliffs.map((c, i) => (
        <group key={i} position-z={-12.64}>
          <mesh geometry={c.geo} material={built.cliffMat} />
          <mesh geometry={c.leak} material={sinar} position-z={0.03} />
        </group>
      ))}
      {/* the dead tree, carved flat into the wall */}
      <mesh geometry={built.tree.geo} material={kulit} position={TREE} scale={[1, 1, 0.35]} />
      {hangs.map(([x, y, z], i) => (
        <group key={i} position={[x, y, z + 0.04]} ref={(g) => (charms.current[i] = g)}>
          <mesh position-y={-0.16}>
            <cylinderGeometry args={[0.003, 0.003, 0.32, 4]} />
            <meshBasicMaterial color="#1a1210" />
          </mesh>
          {i === 1 ? (
            <group position-y={-0.36}>
              <mesh material={tulang} scale={[0.045, 0.05, 0.045]}>
                <sphereGeometry args={[1, 12, 10]} />
              </mesh>
              {[-1, 1].map((s) => (
                <mesh key={s} material={lubang} position={[s * 0.016, 0.004, 0.036]} scale={0.012}>
                  <sphereGeometry args={[1, 8, 6]} />
                </mesh>
              ))}
              <mesh material={tulang} position={[0, -0.04, 0.012]} scale={[0.03, 0.016, 0.03]}>
                <boxGeometry />
              </mesh>
            </group>
          ) : (
            // a little bundle wrapped in white cloth, tied at the neck
            <group position-y={-0.36}>
              <mesh scale={[0.04, 0.075, 0.04]}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial color="#cfc6b4" roughness={1} />
              </mesh>
              <mesh position-y={0.062}>
                <torusGeometry args={[0.016, 0.005, 5, 12]} />
                <meshBasicMaterial color="#1a1210" />
              </mesh>
            </group>
          )}
        </group>
      ))}
      {batSeeds.map((_, i) => (
        <mesh key={i} ref={(b) => (bats.current[i] = b)} geometry={built.bat}>
          <meshBasicMaterial color="#050202" side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// ───────── the black water at its foot ─────────
const AIR_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const AIR_FRAG = `
uniform float uTime; uniform vec3 uGlow; varying vec2 vUv;
float h(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float col = floor(vUv.x * 110.0);
  float sp = 0.7 + h(col) * 0.9;
  float s = fract(vUv.y * 1.6 + uTime * sp + h(col + 7.0) * 9.0);
  float streak = pow(1.0 - s, 7.0) * (0.35 + h(col + 3.0));
  float foam = smoothstep(0.18, 0.0, vUv.y);
  vec3 c = vec3(0.012, 0.006, 0.008) + uGlow * (streak * 0.55 + foam * 0.35);
  gl_FragColor = vec4(c, 0.92);
  #include <colorspace_fragment>
}`;

function Pancuran() {
  const mat = useRef();
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uGlow: { value: new THREE.Color() } }), []);
  useFrame(({ clock }) => {
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uTime.value = clock.elapsedTime;
    u.uGlow.value.copy(sinar.color).multiplyScalar(0.45);
  });
  const batuGelap = useMemo(() => {
    const map = batu();
    return new THREE.MeshStandardMaterial({ map, color: "#2a2222", roughness: 0.6 });
  }, []);
  const under = useMemo(
    () =>
      leak(
        [
          [-1.2, 0],
          [1.2, 0],
        ],
        0.25,
        [0, -1],
        0.25,
      ),
    [],
  );
  return (
    <group position-z={-12.67}>
      {/* the lip it pours from */}
      <mesh material={batuGelap} position={[0, 0.94, 0.06]}>
        <boxGeometry args={[1.95, 0.08, 0.2]} />
      </mesh>
      <mesh position={[0, 0.66, 0.1]}>
        <planeGeometry args={[1.8, 0.56]} />
        <shaderMaterial ref={mat} transparent uniforms={uniforms} vertexShader={AIR_VERT} fragmentShader={AIR_FRAG} />
      </mesh>
      {/* the basin and its still black water */}
      <mesh material={batuGelap} position={[0, 0.19, 0.2]}>
        <boxGeometry args={[2.4, 0.38, 0.5]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.385, 0.2]}>
        <planeGeometry args={[2.25, 0.4]} />
        <meshStandardMaterial color="#030202" roughness={0.05} metalness={0.6} />
      </mesh>
      {/* a row of small lights along its face */}
      {Array.from({ length: 11 }, (_, i) => (
        <mesh key={i} material={led} position={[-1.0 + i * 0.2, 0.3, 0.452]}>
          <circleGeometry args={[0.012, 10]} />
        </mesh>
      ))}
      <mesh material={sinar} position={[0, 0.36, 0.455]} geometry={under} />
    </group>
  );
}

// ───────── pillars of niches either side ─────────
function Guci(props) {
  const geo = useMemo(
    () =>
      new THREE.LatheGeometry(
        [
          [0.001, 0],
          [0.04, 0.005],
          [0.055, 0.05],
          [0.045, 0.1],
          [0.025, 0.12],
          [0.03, 0.14],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        16,
      ),
    [],
  );
  return (
    <mesh geometry={geo} {...props}>
      <meshStandardMaterial color="#4a2618" roughness={0.85} />
    </mesh>
  );
}

const SHELVES = [0.55, 1.25, 1.95, 2.65, 3.35, 4.05];
function Pilar({ side }) {
  const x = side * 2.65;
  // the same row on both pillars, read the same from the bottom or the top
  const things = [
    (k) => <Tengkorak key={k} rotation-y={-side * 0.2} />,
    (k) => <LilinHitam key={k} h={0.2} r={0.024} />,
    (k) => <Guci key={k} />,
    (k) => <LilinHitam key={k} h={0.2} r={0.024} />,
    (k) => <Tengkorak key={k} rotation-y={-side * 0.2} />,
  ];
  return (
    <group position={[x, 0, BACK + 0.17]}>
      <mesh material={kayuGelap} position={[0, TOP / 2, -0.14]}>
        <boxGeometry args={[0.38, TOP, 0.06]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={kayuGelap} position={[s * 0.17, TOP / 2, 0]}>
            <boxGeometry args={[0.04, TOP, 0.3]} />
          </mesh>
          {/* a thin strip of light down each edge */}
          <mesh material={led} position={[s * 0.195, TOP / 2, 0.1]}>
            <boxGeometry args={[0.008, TOP, 0.008]} />
          </mesh>
        </group>
      ))}
      {SHELVES.map((y, i) => (
        <group key={i} position-y={y}>
          <mesh material={kayuGelap}>
            <boxGeometry args={[0.32, 0.03, 0.28]} />
          </mesh>
          {/* each niche glows faintly from within */}
          {i < SHELVES.length - 1 && (
            <>
              <mesh position={[0, 0.3, -0.105]}>
                <planeGeometry args={[0.32, 0.6]} />
                <meshBasicMaterial map={glow()} color="#7a1a0e" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
              </mesh>
              <group position={[0, 0.015, 0.0]}>{things[i % things.length](i)}</group>
            </>
          )}
        </group>
      ))}
    </group>
  );
}

// ───────── walls, ceiling, floor ─────────
function Bilah() {
  // dark slats across the back wall either side of the pillars
  const n = 19,
    gap = 0.11;
  const ref = useRef();
  const wash = useMemo(
    () =>
      leak(
        [
          [-1.05, 0],
          [1.05, 0],
        ],
        0.6,
        [0, 1],
        0.22,
      ),
    [],
  );
  React.useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    let k = 0;
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        m.makeTranslation(s * (2.9 + i * gap), 3.3 / 2, BACK + 0.06);
        ref.current.setMatrixAt(k++, m);
      }
    ref.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <group>
      <instancedMesh ref={ref} args={[null, kayuGelap, n * 2]}>
        <boxGeometry args={[0.04, 3.3, 0.05]} />
      </instancedMesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 3.9, 3.3 / 2, BACK + 0.012]}>
            <planeGeometry args={[2.1, 3.3]} />
            <meshStandardMaterial color="#0d0807" roughness={1} />
          </mesh>
          {/* a wash of light along the floor */}
          <mesh material={led} position={[s * 3.9, 0.04, BACK + 0.1]}>
            <boxGeometry args={[2.1, 0.008, 0.008]} />
          </mesh>
          <mesh material={sinar} position={[s * 3.9, 0.04, BACK + 0.09]} geometry={wash} />
          {/* and the side wall: dark panels, strips of light between */}
          <mesh position={[s * 4.91, 3.3 / 2, -10.5]} rotation-y={-s * (Math.PI / 2)}>
            <planeGeometry args={[4.84, 3.3]} />
            <meshStandardMaterial color="#120b09" roughness={0.85} />
          </mesh>
          {[-9.0, -10.5, -12.0].map((z) => (
            <mesh key={z} material={led} position={[s * 4.9, 3.3 / 2, z]}>
              <boxGeometry args={[0.008, 3.3, 0.01]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Plafon() {
  const D0 = -8,
    D1 = BACK;
  const len = D0 - D1;
  const zc = (D0 + D1) / 2;
  const cove = useMemo(
    () =>
      leak(
        [
          [-(len - 0.3) / 2, 0],
          [(len - 0.3) / 2, 0],
        ],
        0.75,
        [0, 1],
        0.35,
      ),
    [len],
  );
  const coveFront = useMemo(
    () =>
      leak(
        [
          [-OPEN, 0],
          [OPEN, 0],
        ],
        0.75,
        [0, 1],
        0.35,
      ),
    [],
  );
  const plaster = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1a1214", roughness: 0.95, side: THREE.DoubleSide }), []);
  return (
    <group>
      {/* the low frame round the opening */}
      {[-1, 1].map((s) => (
        <mesh key={s} material={plaster} rotation-x={Math.PI / 2} position={[s * (OPEN + (5 - OPEN) / 2), 3.3, zc]}>
          <planeGeometry args={[5 - OPEN, len]} />
        </mesh>
      ))}
      <mesh material={plaster} rotation-x={Math.PI / 2} position={[0, 3.3, D0 - 0.15]}>
        <planeGeometry args={[OPEN * 2, 0.3]} />
      </mesh>
      {/* the tray: its sides, washed with light from the cove, and its top */}
      {[-1, 1].map((s) => (
        <mesh key={s} material={plaster} position={[s * OPEN, (3.3 + TOP) / 2, zc - 0.15]} rotation-y={(s * Math.PI) / 2}>
          <planeGeometry args={[len - 0.3, TOP - 3.3]} />
        </mesh>
      ))}
      <mesh material={plaster} position={[0, (3.3 + TOP) / 2, D0 - 0.3]}>
        <planeGeometry args={[OPEN * 2, TOP - 3.3]} />
      </mesh>
      <mesh material={plaster} rotation-x={Math.PI / 2} position={[0, TOP, zc - 0.15]}>
        <planeGeometry args={[OPEN * 2, len - 0.3]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={sinar} position={[s * (OPEN - 0.005), 3.32, zc - 0.15]} rotation-y={(s * Math.PI) / 2} geometry={cove} />
          <mesh material={led} position={[s * (OPEN - 0.02), 3.31, zc - 0.15]}>
            <boxGeometry args={[0.01, 0.01, len - 0.3]} />
          </mesh>
          {/* a black track of small downlights on the low frame */}
          <mesh position={[s * 3.7, 3.295, zc]}>
            <boxGeometry args={[0.1, 0.01, len]} />
            <meshBasicMaterial color="#050303" />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} material={led} position={[s * 3.7, 3.288, D0 - 0.4 - i * 0.68]} rotation-x={Math.PI / 2}>
              <circleGeometry args={[0.018, 10]} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh material={sinar} position={[0, 3.32, D0 - 0.3 + 0.005]} geometry={coveFront} />
    </group>
  );
}

// Rings of black iron hung on wires from a plate in the tray, one under
// another, each with a thin line of fire round it; it turns, slowly.
const RINGS = [
  [0.6, 3.45],
  [0.54, 3.25],
  [0.48, 3.05],
  [0.43, 2.85],
  [0.38, 2.65],
];
function Gantungan({ at = [0, -11.3] }) {
  const g = useRef();
  const light = useRef();
  const wires = useMemo(() => {
    const pos = [];
    RINGS.forEach(([r, y], i) => {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + i * 0.3;
        pos.push(Math.cos(a) * 0.25, TOP - 0.03, Math.sin(a) * 0.25, Math.cos(a) * r, y, Math.sin(a) * r);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return geo;
  }, []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (g.current) {
      g.current.rotation.y += dt * 0.06;
      g.current.children.forEach((c, i) => c.userData.ring && (c.rotation.x = Math.PI / 2 + Math.sin(t * 0.5 + i) * 0.03));
    }
    if (light.current) {
      light.current.intensity = 10 * gaib.mood.level * (1 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.04);
      light.current.color.copy(gaib.mood.light);
    }
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <group ref={g}>
        <mesh material={besi} position-y={TOP - 0.02}>
          <cylinderGeometry args={[0.3, 0.3, 0.03, 32]} />
        </mesh>
        <lineSegments geometry={wires}>
          <lineBasicMaterial color="#3a2a22" transparent opacity={0.6} />
        </lineSegments>
        {RINGS.map(([r, y], i) => (
          <group key={i} position-y={y} rotation-x={Math.PI / 2} userData={{ ring: true }}>
            <mesh material={besi}>
              <torusGeometry args={[r, 0.014, 8, 64]} />
            </mesh>
            <mesh material={led} position-z={0.012}>
              <torusGeometry args={[r - 0.012, 0.004, 6, 64]} />
            </mesh>
          </group>
        ))}
      </group>
      <pointLight ref={light} position-y={2.6} distance={7} decay={2} />
    </group>
  );
}

export default function Sanggar() {
  return (
    <group>
      {/* black stone underfoot, polished */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.003, (-8.08 + BACK) / 2]}>
        <planeGeometry args={[9.84, -8.08 - BACK]} />
        <meshStandardMaterial color="#141012" roughness={0.28} metalness={0.15} />
      </mesh>
      <Relief />
      <Pancuran />
      <Pilar side={-1} />
      <Pilar side={1} />
      <Bilah />
      <Plafon />
      <Gantungan />
      {/* light thrown up the relief from low in front, to show its carving,
          and a low glow off the black water onto the cliffs and the tree */}
      <spotLight position={[0, 0.25, -10.2]} target-position={[0, 2.4, BACK]} angle={0.85} penumbra={0.9} intensity={55} distance={9} decay={2} color="#ff8a62" />
      <pointLight position={[0, 0.7, -12.2]} intensity={5} distance={3} decay={2} color="#ff6a3a" />
    </group>
  );
}
