import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gaib } from "./store";
import { glow } from "./textures";
import { SAKA } from "./nav";
import { Kembang, LilinHitam, Pedupaan, Tengkorak } from "./Altar";
import { derit } from "./suara";

// The front room at night, so it does not feel like a showroom: cold
// moonlight falling in shafts through gaps in the roof, mist lying low on the
// floor, strings of jimat papers between the four saka, cobwebs in the
// corners, three topeng on the left wall over a little sesajen, a gunungan
// on each side of the curtained doorway with the red of the dukun's room
// glowing through its carving and through the gap under the curtain, a
// rocking chair that rocks by itself (and creaks, suara.js derit), and now
// and then a pair of red eyes in a dark place that blink and are gone.
// Everything here is drawn in code: canvas textures and plain geometry.

const H = 3.3; // the front room's ceiling
const WALL_L = -4.92; // the left wall's inner face
const PARTITION = -7.92; // the partition's face, toward the front room

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const sm = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ───────── jimat: talismans on red thread ─────────
// Yellowed paper, a red border, made-up marks (not any real script) and a
// seal; each paper is a little different.
function jimatTex(seed) {
  return canvasTex(64, 160, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = "#cdb46a";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(90,60,20,${0.05 + r() * 0.08})`;
      g.beginPath();
      g.arc(r() * w, r() * h, 2 + r() * 10, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = "#9a1810";
    g.lineWidth = 3;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.lineWidth = 2.6;
    g.lineCap = "round";
    let y = 18;
    while (y < h - 40) {
      g.beginPath();
      const x = w / 2 + (r() - 0.5) * 10;
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) g.quadraticCurveTo(x + (r() - 0.5) * 30, y + 4 + r() * 6, x + (r() - 0.5) * 22, (y += 6 + r() * 6));
      g.stroke();
      y += 4;
    }
    g.fillStyle = "#b0160e";
    g.beginPath();
    g.arc(w / 2, h - 22, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#cdb46a";
    g.fillRect(w / 2 - 1.5, h - 29, 3, 14);
  });
}
const benang = new THREE.MeshBasicMaterial({ color: "#5a0a08" });
function Tali({ from, to, sag = 0.3, n = 10, seed = 1 }) {
  const papers = useRef([]);
  const { tube, spots, yaw } = useMemo(() => {
    const a = new THREE.Vector3(...from),
      b = new THREE.Vector3(...to);
    const at = (u) =>
      a
        .clone()
        .lerp(b, u)
        .add(new THREE.Vector3(0, -sag * 4 * u * (1 - u), 0));
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => at(i / 11)));
    return { tube: new THREE.TubeGeometry(curve, 24, 0.004, 4, false), spots: Array.from({ length: n }, (_, i) => at((i + 0.5) / n)), yaw: -Math.atan2(b.z - a.z, b.x - a.x) };
  }, [from, to, sag, n]);
  const mats = useMemo(() => Array.from({ length: 4 }, (_, k) => new THREE.MeshStandardMaterial({ map: jimatTex(seed * 7 + k), side: THREE.DoubleSide, roughness: 0.9 })), [seed]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const gust = Math.max(0, Math.sin(t * 0.23 + seed)) ** 6 * 0.35;
    papers.current.forEach((p, i) => {
      if (!p) return;
      p.rotation.x = Math.sin(t * 1.3 + i * 0.7 + seed) * (0.08 + gust) + gust * 0.5;
      p.rotation.z = Math.sin(t * 0.9 + i * 1.3) * 0.04;
    });
  });
  return (
    <group>
      <mesh geometry={tube} material={benang} />
      {spots.map((p, i) => (
        <group key={i} position={p} rotation-y={yaw}>
          <group ref={(g) => (papers.current[i] = g)}>
            <mesh position-y={-0.085} material={mats[i % mats.length]}>
              <planeGeometry args={[0.065, 0.16]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

// ───────── cobwebs in the ceiling's corners ─────────
// Drawn as lines in the corner's own space: spokes from a hub out to the two
// ceiling edges and down the corner, and a spiral sagging between them.
function Sarang({ corner, sx, sz, L = 0.75, seed = 1 }) {
  const geo = useMemo(() => {
    const r = rng(seed);
    const C = new THREE.Vector3(...corner);
    const A = C.clone().add(new THREE.Vector3(sx * L, 0, 0));
    const B = C.clone().add(new THREE.Vector3(0, 0, sz * L));
    const D = C.clone().add(new THREE.Vector3(0, -L * 0.9, 0));
    const hub = A.clone()
      .add(B)
      .add(D)
      .multiplyScalar(1 / 3)
      .lerp(C, 0.25);
    // the rim: round A→B→D→A
    const rim = [];
    for (const [p, q] of [
      [A, B],
      [B, D],
      [D, A],
    ])
      for (let i = 0; i < 5; i++) rim.push(p.clone().lerp(q, i / 5));
    const pts = [];
    const seg = (p, q) => pts.push(p.x, p.y, p.z, q.x, q.y, q.z);
    rim.forEach((p) => seg(hub, p));
    for (let k = 0; k < rim.length; k++) seg(rim[k], rim[(k + 1) % rim.length]);
    for (let ring = 1; ring <= 7; ring++) {
      const f = ring / 8 + (r() - 0.5) * 0.03;
      for (let k = 0; k < rim.length; k++) {
        const p = hub.clone().lerp(rim[k], f);
        const q = hub.clone().lerp(rim[(k + 1) % rim.length], f);
        // sag toward the hub
        const m = p.clone().lerp(q, 0.5).lerp(hub, 0.06);
        seg(p, m);
        seg(m, q);
      }
    }
    // a couple of strands hanging loose
    for (let i = 0; i < 2; i++) {
      const p = rim[Math.floor(r() * rim.length)];
      seg(p, p.clone().add(new THREE.Vector3((r() - 0.5) * 0.1, -0.25 - r() * 0.3, (r() - 0.5) * 0.1)));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [corner, sx, sz, L, seed]);
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color="#cfc6bc" transparent opacity={0.28} depthWrite={false} />
    </lineSegments>
  );
}

// ───────── moonlight through the roof ─────────
// A soft cone of cold light from a crack in the ceiling to a pale patch on
// the floor, with dust turning slowly in it.
const BEAM_VERT = `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = `
uniform vec3 color; uniform float strength;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  float edge = pow(abs(dot(vN, vV)), 1.6);
  float along = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.75, vUv.y) * (0.45 + 0.55 * vUv.y);
  gl_FragColor = vec4(color * edge * along * strength, 1.0);
}`;
const BEAMS = [
  [
    [-0.9, H, -1.7],
    [-0.35, 0, -1.05],
  ],
  [
    [2.5, H, -3.3],
    [3.05, 0, -2.75],
  ],
  [
    [-2.7, H, -6.5],
    [-2.2, 0, -5.85],
  ],
];
function Sinar() {
  const mats = useRef([]);
  const dust = useRef();
  const { beams, seeds, pos } = useMemo(() => {
    const beams = BEAMS.map(([top, bot]) => {
      const T = new THREE.Vector3(...top),
        B = new THREE.Vector3(...bot);
      const dir = T.clone().sub(B);
      const len = dir.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return { T, B, len, q, mid: T.clone().add(B).multiplyScalar(0.5) };
    });
    const r = rng(5);
    const seeds = Array.from({ length: 90 }, (_, i) => [i % BEAMS.length, r(), r(), r()]);
    return { beams, seeds, pos: new Float32Array(seeds.length * 3) };
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    mats.current.forEach((m, i) => m && (m.uniforms.strength.value = 0.2 + Math.sin(t * 0.3 + i * 2) * 0.04));
    seeds.forEach(([b, u, a, s], i) => {
      const { T, B } = beams[b];
      const k = (u + t * 0.012 * (0.5 + s)) % 1;
      const p = B.clone().lerp(T, 1 - k);
      const rad = 0.05 + 0.25 * k;
      pos[i * 3] = p.x + Math.cos(a * 6.28 + t * 0.2 * s) * rad * 0.8;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z + Math.sin(a * 6.28 + t * 0.2 * s) * rad * 0.8;
    });
    if (dust.current) dust.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <group>
      {beams.map(({ T, B, len, q, mid }, i) => (
        <group key={i}>
          <mesh position={mid} quaternion={q}>
            <cylinderGeometry args={[0.05, 0.34, len, 24, 1, true]} />
            <shaderMaterial
              ref={(m) => (mats.current[i] = m)}
              vertexShader={BEAM_VERT}
              fragmentShader={BEAM_FRAG}
              uniforms={{ color: { value: new THREE.Color("#8eaaff") }, strength: { value: 0.2 } }}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* the pale patch it makes on the floor, and the crack it comes through */}
          <mesh position={[B.x, 0.012, B.z]} rotation-x={-Math.PI / 2} scale={[0.9, 0.75, 1]}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={glow()} color="#7f9cff" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh position={[T.x, H - 0.01, T.z]} rotation-x={Math.PI / 2}>
            <planeGeometry args={[0.36, 0.035]} />
            <meshBasicMaterial color="#c8d6ff" toneMapped={false} />
          </mesh>
        </group>
      ))}
      <points ref={dust}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[pos, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.018} map={glow()} color="#cfdcff" transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}

// ───────── mist on the floor ─────────
// Two even sheets of low mist over the whole front room, one just above the
// boards and a thinner one higher, each moved by slow drifting noise, so it
// creeps and thins without ever lying in separate patches. They fade out at
// the walls, at the door and at the curtain.
const KABUT_VERT = `
varying vec2 vUv; varying vec3 vW;
void main(){
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const KABUT_FRAG = `
uniform float uTime, uAmt, uSeed; uniform vec3 uColor;
varying vec2 vUv; varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
void main(){
  vec2 p = vW.xz + uSeed;
  float m = fbm(p * 0.55 + vec2(uTime * 0.035, uTime * 0.06));
  m = mix(m, fbm(p * 1.3 - vec2(uTime * 0.05, -uTime * 0.03)), 0.35);
  float edge = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x) * smoothstep(0.0, 0.09, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
  gl_FragColor = vec4(uColor, (0.35 + 0.65 * smoothstep(0.3, 0.75, m)) * edge * uAmt);
}`;
function Kabut() {
  const mats = useMemo(
    () =>
      [
        [0.13, 0],
        [0.06, 31.7],
      ].map(([amt, seed]) => new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uAmt: { value: amt }, uSeed: { value: seed }, uColor: { value: new THREE.Color("#7d7590") } }, vertexShader: KABUT_VERT, fragmentShader: KABUT_FRAG, transparent: true, depthWrite: false })),
    [],
  );
  useFrame(({ clock }) => mats.forEach((m) => (m.uniforms.uTime.value = clock.elapsedTime)));
  return mats.map((m, i) => (
    <mesh key={i} material={m} rotation-x={-Math.PI / 2} position={[0, i ? 0.24 : 0.06, (PARTITION - 0.2) / 2]}>
      <planeGeometry args={[9.84, -PARTITION - 0.2]} />
    </mesh>
  ));
}

// ───────── topeng on the left wall ─────────
// Three masks painted on a curved face: Klana red and glaring, a pale one
// with empty eyes and a thin smile, a black one with gold and fangs and a
// long tongue hanging.
function face(g, w, h) {
  g.beginPath();
  g.ellipse(w / 2, h * 0.52, w * 0.42, h * 0.46, 0, 0, Math.PI * 2);
}
const TOPENG = {
  merah: (g, w, h) => {
    face(g, w, h);
    const f = g.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.52, w * 0.5);
    f.addColorStop(0, "#c42a1c");
    f.addColorStop(1, "#4a0806");
    g.fillStyle = f;
    g.fill();
    // diadem
    g.fillStyle = "#c8962e";
    g.fillRect(w * 0.18, h * 0.1, w * 0.64, h * 0.07);
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.arc(w * (0.22 + i * 0.093), h * 0.1, 7, Math.PI, 0);
      g.fill();
    }
    // brows, bulging eyes, the nose, the curled moustache and fangs
    g.strokeStyle = "#0a0505";
    g.lineWidth = 9;
    g.lineCap = "round";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(w / 2 + s * 12, h * 0.33);
      g.quadraticCurveTo(w / 2 + s * 45, h * 0.24, w / 2 + s * 88, h * 0.34);
      g.stroke();
      g.fillStyle = "#f2ead8";
      g.beginPath();
      g.ellipse(w / 2 + s * 42, h * 0.41, 26, 19, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#0a0505";
      g.beginPath();
      g.arc(w / 2 + s * 38, h * 0.41, 9, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(w / 2, h * 0.66);
      g.bezierCurveTo(w / 2 + s * 40, h * 0.6, w / 2 + s * 70, h * 0.7, w / 2 + s * 60, h * 0.58);
      g.stroke();
      g.fillStyle = "#f2ead8";
      g.beginPath();
      g.moveTo(w / 2 + s * 26, h * 0.73);
      g.lineTo(w / 2 + s * 34, h * 0.73);
      g.lineTo(w / 2 + s * 30, h * 0.82);
      g.fill();
    }
    g.fillStyle = "#7a120c";
    g.beginPath();
    g.ellipse(w / 2, h * 0.55, 16, 22, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1a0303";
    g.fillRect(w * 0.33, h * 0.72, w * 0.34, 8);
  },
  putih: (g, w, h) => {
    face(g, w, h);
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, "#e6dfcf");
    f.addColorStop(1, "#9a8f7a");
    g.fillStyle = f;
    g.fill();
    // the empty eyes: holes, slanted
    g.fillStyle = "#050303";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(w / 2 + s * 38, h * 0.42, 24, 9, s * 0.25, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#2a2018";
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(w / 2 + s * 16, h * 0.34);
      g.quadraticCurveTo(w / 2 + s * 40, h * 0.3, w / 2 + s * 62, h * 0.35);
      g.stroke();
    }
    // a tear of red from one eye, a thin smile, cracks
    g.strokeStyle = "#7a0a08";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w / 2 + 40, h * 0.45);
    g.bezierCurveTo(w / 2 + 44, h * 0.55, w / 2 + 38, h * 0.62, w / 2 + 42, h * 0.72);
    g.stroke();
    g.strokeStyle = "#3a0806";
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(w / 2 - 34, h * 0.69);
    g.quadraticCurveTo(w / 2, h * 0.75, w / 2 + 38, h * 0.67);
    g.stroke();
    g.strokeStyle = "rgba(40,30,20,0.7)";
    g.lineWidth = 1.5;
    const r = rng(9);
    for (let k = 0; k < 3; k++) {
      let x = w * (0.3 + r() * 0.4),
        y = h * 0.08;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < 6; i++) g.lineTo((x += (r() - 0.5) * 22), (y += 10 + r() * 14));
      g.stroke();
    }
  },
  hitam: (g, w, h) => {
    face(g, w, h);
    g.fillStyle = "#1c1412";
    g.fill();
    g.strokeStyle = "#c8962e";
    g.lineWidth = 4;
    // gold swirls on the brow
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(w / 2 + s * (20 + k * 22), h * 0.2 + k * 6, 10 + k * 3, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2.6 : Math.PI * 1.6);
        g.stroke();
      }
    for (const s of [-1, 1]) {
      g.fillStyle = "#d8a628";
      g.beginPath();
      g.arc(w / 2 + s * 42, h * 0.42, 27, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#8a0e08";
      g.beginPath();
      g.arc(w / 2 + s * 42, h * 0.42, 19, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#050303";
      g.beginPath();
      g.arc(w / 2 + s * 42, h * 0.42, 10, 0, Math.PI * 2);
      g.fill();
    }
    // the open mouth and its fangs
    g.fillStyle = "#3a0604";
    g.beginPath();
    g.ellipse(w / 2, h * 0.74, 52, 26, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#efe6d0";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(w / 2 + s * 40, h * 0.69);
      g.lineTo(w / 2 + s * 30, h * 0.69);
      g.lineTo(w / 2 + s * 36, h * 0.86);
      g.fill();
      g.beginPath();
      g.moveTo(w / 2 + s * 22, h * 0.8);
      g.lineTo(w / 2 + s * 12, h * 0.8);
      g.lineTo(w / 2 + s * 17, h * 0.68);
      g.fill();
    }
  },
};
const lidah = new THREE.MeshStandardMaterial({ color: "#8a0c0a", roughness: 0.5, side: THREE.DoubleSide });
function Topeng({ kind, tongue = false, ...p }) {
  const tex = useMemo(() => canvasTex(256, 320, TOPENG[kind]), [kind]);
  const geo = useMemo(() => {
    const R = 0.22,
      len = 1.15;
    const g = new THREE.CylinderGeometry(R, R, 0.31, 18, 1, true, -len / 2, len);
    g.translate(0, 0, -R);
    return g;
  }, []);
  const tg = useRef();
  useFrame(({ clock }) => {
    if (tg.current) tg.current.rotation.x = Math.sin(clock.elapsedTime * 0.8) * 0.06;
  });
  return (
    <group {...p}>
      {/* the peg it hangs on */}
      <mesh position={[0, 0.13, -0.03]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.008, 0.008, 0.06, 6]} />
        <meshStandardMaterial color="#2a1810" />
      </mesh>
      <mesh geometry={geo}>
        <meshStandardMaterial map={tex} alphaTest={0.5} roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      {tongue && (
        <group ref={tg} position={[0, -0.09, 0.025]}>
          <mesh material={lidah} position-y={-0.17} rotation-x={0.12}>
            <planeGeometry args={[0.05, 0.34, 1, 6]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ───────── the gunungan ─────────
// The kayon of the wayang: a leaf-shaped leather cut-out, its tree of life in
// gold, a kala face over a gate at its foot, and all of it pierced with small
// holes, so the red light behind shows through the carving.
function gununganTex() {
  return canvasTex(512, 768, (g, w, h) => {
    const r = rng(77);
    const shape = () => {
      g.beginPath();
      g.moveTo(w * 0.1, h * 0.97);
      g.bezierCurveTo(-w * 0.06, h * 0.6, w * 0.22, h * 0.26, w * 0.5, h * 0.015);
      g.bezierCurveTo(w * 0.78, h * 0.26, w * 1.06, h * 0.6, w * 0.9, h * 0.97);
      g.closePath();
    };
    shape();
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, "#5a2a10");
    f.addColorStop(1, "#2a1006");
    g.fillStyle = f;
    g.fill();
    g.save();
    shape();
    g.clip();
    // the tree: a trunk and curling branches
    g.strokeStyle = "#d0a040";
    g.lineCap = "round";
    const branch = (x, y, a, len, wdt, depth) => {
      const x2 = x + Math.cos(a) * len,
        y2 = y + Math.sin(a) * len;
      g.lineWidth = wdt;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a + 0.4) * len * 0.5, y + Math.sin(a + 0.4) * len * 0.5, x2, y2);
      g.stroke();
      if (depth <= 0) {
        g.beginPath();
        g.arc(x2, y2, 4 + r() * 3, 0, Math.PI * 2);
        g.stroke();
        return;
      }
      branch(x2, y2, a - 0.45 - r() * 0.3, len * 0.72, wdt * 0.7, depth - 1);
      branch(x2, y2, a + 0.45 + r() * 0.3, len * 0.72, wdt * 0.7, depth - 1);
    };
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(w / 2, h * 0.72);
    g.lineTo(w / 2, h * 0.1);
    g.stroke();
    for (let k = 0; k < 6; k++) {
      const y = h * (0.62 - k * 0.085);
      branch(w / 2, y, -Math.PI / 2 - 0.9, 70 - k * 6, 5, 3);
      branch(w / 2, y, -Math.PI / 2 + 0.9, 70 - k * 6, 5, 3);
    }
    // the kala face
    g.fillStyle = "#6a1208";
    g.beginPath();
    g.ellipse(w / 2, h * 0.66, 78, 52, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#d0a040";
    g.lineWidth = 4;
    g.stroke();
    for (const s of [-1, 1]) {
      g.fillStyle = "#f0e4c0";
      g.beginPath();
      g.arc(w / 2 + s * 34, h * 0.645, 14, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#1a0303";
      g.beginPath();
      g.arc(w / 2 + s * 34, h * 0.645, 6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f0e4c0";
      g.beginPath();
      g.moveTo(w / 2 + s * 30, h * 0.69);
      g.lineTo(w / 2 + s * 18, h * 0.69);
      g.lineTo(w / 2 + s * 24, h * 0.725);
      g.fill();
    }
    // the gate below it
    g.strokeStyle = "#d0a040";
    g.lineWidth = 5;
    g.strokeRect(w * 0.37, h * 0.76, w * 0.26, h * 0.18);
    g.beginPath();
    g.moveTo(w / 2, h * 0.76);
    g.lineTo(w / 2, h * 0.94);
    g.stroke();
    g.beginPath();
    g.moveTo(w * 0.33, h * 0.76);
    g.lineTo(w / 2, h * 0.715);
    g.lineTo(w * 0.67, h * 0.76);
    g.stroke();
    // pierce it
    g.globalCompositeOperation = "destination-out";
    for (let y = 30; y < h * 0.95; y += 13)
      for (let x = 10 + ((y / 13) % 2) * 6; x < w; x += 13) {
        if (Math.abs(x - w / 2) < 14 && y < h * 0.72) continue; // not through the trunk
        if (Math.hypot((x - w / 2) / 78, (y - h * 0.66) / 52) < 1.05) continue; // nor the face
        if (r() < 0.75) {
          g.beginPath();
          g.arc(x + (r() - 0.5) * 3, y + (r() - 0.5) * 3, 2 + r() * 1.6, 0, Math.PI * 2);
          g.fill();
        }
      }
    g.globalCompositeOperation = "source-over";
    g.restore();
    shape();
    g.strokeStyle = "#d8aa48";
    g.lineWidth = 9;
    g.stroke();
  });
}
function Gunungan({ seed = 0, ...p }) {
  const tex = useMemo(gununganTex, []);
  const back = useRef();
  const eyes = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed;
    const k = 0.75 + Math.sin(t * 0.7) * 0.15 + Math.sin(t * 3.1) * 0.05;
    if (back.current) {
      back.current.material.opacity = 0.55 * k;
      back.current.material.color.copy(gaib.mood.light).lerp(RED, 0.6);
    }
    eyes.current.forEach((e) => e && (e.material.opacity = 0.35 + Math.max(0, Math.sin(t * 0.45)) ** 8 * 0.65));
  });
  const W = 1.0,
    Hh = 1.5;
  return (
    <group {...p}>
      <mesh ref={back} position-z={-0.015} scale={[W * 1.5, Hh * 1.3, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glow()} color="#ff3010" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh>
        <planeGeometry args={[W, Hh]} />
        <meshStandardMaterial map={tex} alphaTest={0.4} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {[-1, 1].map((s, i) => (
        <sprite key={s} ref={(e) => (eyes.current[i] = e)} position={[(s * 34) / 512, Hh * (0.5 - 0.645), 0.01]} scale={0.07}>
          <spriteMaterial map={glow()} color="#ff2a10" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.4} />
        </sprite>
      ))}
    </group>
  );
}
const RED = new THREE.Color("#ff2a10");

// ───────── the rocking chair ─────────
const kayuTua = new THREE.MeshStandardMaterial({ color: "#3a2416", roughness: 0.75 });
// the cloth: folds running down it, deeper toward the hem, which flares and
// hangs a little uneven
const kain = (() => {
  const g = new THREE.PlaneGeometry(0.34, 0.66, 12, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    const down = (0.33 - y) / 0.66;
    p.setZ(i, Math.sin(x * 46 + y * 4) * 0.012 * (0.4 + down) + down * down * 0.05);
    p.setX(i, x * (1 + down * 0.18));
    p.setY(i, y - Math.max(0, Math.sin(x * 9 + 1)) * 0.04 * down);
  }
  g.computeVertexNormals();
  return g;
})();
function KursiGoyang({ aktif, ...p }) {
  const rock = useRef();
  const st = useRef({ amp: 0, target: 0.11, until: 6, phase: 0, prev: 0 });
  const R = 1.0; // the rockers' radius
  useFrame(({ clock }, dt) => {
    const s = st.current;
    const t = clock.elapsedTime;
    // it rocks a while, slows to a stop, waits, and starts again by itself
    if (t > s.until) {
      const rocking = s.target > 0;
      s.target = rocking ? 0 : 0.08 + Math.random() * 0.05;
      s.until = t + (rocking ? 5 + Math.random() * 6 : 8 + Math.random() * 7);
    }
    s.amp += (s.target - s.amp) * (1 - Math.exp(-dt * (s.target > s.amp ? 1.6 : 0.35)));
    s.phase += dt * 2.1;
    const a = Math.sin(s.phase) * s.amp;
    if (rock.current) rock.current.rotation.x = a;
    // a creak at each end of its swing
    const v = Math.cos(s.phase);
    if (aktif && s.amp > 0.035 && Math.sign(v) !== Math.sign(s.prev)) derit(Math.min(1, s.amp / 0.1));
    s.prev = v;
  });
  const rockers = useMemo(() => {
    const arc = 0.78;
    const g = new THREE.TorusGeometry(R, 0.016, 6, 24, arc);
    g.rotateZ(-Math.PI / 2 - arc / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }, []);
  return (
    <group {...p}>
      <group position-y={R} ref={rock}>
        <group position-y={-R}>
          {[-0.23, 0.23].map((x) => (
            <mesh key={x} geometry={rockers} material={kayuTua} position={[x, R, 0]} />
          ))}
          {/* legs */}
          {[
            [-0.23, 0.2],
            [0.23, 0.2],
            [-0.23, -0.2],
            [0.23, -0.2],
          ].map(([x, z], i) => (
            <mesh key={i} material={kayuTua} position={[x, 0.25, z]}>
              <cylinderGeometry args={[0.018, 0.02, 0.42, 6]} />
            </mesh>
          ))}
          {/* seat, arms, the tall back leaning away */}
          <mesh material={kayuTua} position-y={0.46}>
            <boxGeometry args={[0.52, 0.04, 0.48]} />
          </mesh>
          {[-0.25, 0.25].map((x) => (
            <group key={x}>
              <mesh material={kayuTua} position={[x, 0.66, -0.02]}>
                <boxGeometry args={[0.04, 0.03, 0.46]} />
              </mesh>
              <mesh material={kayuTua} position={[x, 0.56, 0.18]}>
                <cylinderGeometry args={[0.013, 0.013, 0.2, 6]} />
              </mesh>
            </group>
          ))}
          <group position={[0, 0.46, -0.22]} rotation-x={-0.22}>
            {[-0.24, 0.24].map((x) => (
              <mesh key={x} material={kayuTua} position={[x, 0.45, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.92, 6]} />
              </mesh>
            ))}
            {[0.32, 0.62, 0.88].map((y) => (
              <mesh key={y} material={kayuTua} position={[0, y, 0]}>
                <boxGeometry args={[0.48, 0.06, 0.02]} />
              </mesh>
            ))}
            {[-0.12, 0, 0.12].map((x) => (
              <mesh key={x} material={kayuTua} position={[x, 0.6, 0]}>
                <boxGeometry args={[0.03, 0.56, 0.015]} />
              </mesh>
            ))}
            {/* a white cloth thrown over its back, hanging in folds */}
            <mesh geometry={kain} position={[0.04, 0.62, 0.035]} rotation-z={0.06}>
              <meshStandardMaterial color="#cfc7b8" roughness={0.95} side={THREE.DoubleSide} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

// ───────── eyes in the dark ─────────
// Places where a pair of red eyes may open: over the wardrobe, under the
// low table, high in the front corner, between the curtains, in the pale
// mask's holes, behind the stove. One at a time, now and then; they blink,
// and close again.
// `half`: half the distance between the two eyes. Those that turn to the
// camera are free in the dark; the pale topeng's sit in its own eye holes
// (on the left wall, facing +x), so they keep still.
const MATA = [
  { p: [-4.72, 2.62, -4.95], half: 0.035, turn: true },
  { p: [0.1, 0.17, -4.35], half: 0.03, turn: true },
  { p: [4.72, 2.95, -0.4], half: 0.035, turn: true },
  { p: [0.0, 1.55, -7.95], half: 0.038, turn: true },
  { p: [WALL_L + 0.07, 1.84, -2.45], half: 0.059, turn: false },
  { p: [3.55, 0.35, -6.85], half: 0.03, turn: true },
];
function Mata({ aktif }) {
  const pairs = useRef([]);
  const st = useRef({ which: -1, t0: 0, next: 5, len: 3, blink: 0 });
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const s = st.current;
    if (t > s.next) {
      s.which = aktif ? Math.floor(Math.random() * MATA.length) : -1;
      s.t0 = t;
      s.len = 2.5 + Math.random() * 2;
      s.next = t + s.len + 7 + Math.random() * 9;
      s.blink = t + 0.8 + Math.random() * 1.2;
    }
    const u = t - s.t0;
    let k = sm(0, 0.9, u) * (1 - sm(s.len - 0.5, s.len, u));
    if (t > s.blink && t < s.blink + 0.13) k = 0;
    if (t > s.blink + 0.13) s.blink = t + 0.9 + Math.random() * 1.5;
    pairs.current.forEach((g, i) => {
      if (!g) return;
      const on = i === s.which ? k : 0;
      g.visible = on > 0.01;
      if (!g.visible) return;
      if (MATA[i].turn) g.lookAt(camera.position);
      g.children.forEach((c) => (c.material.opacity = on * (c.userData.core ? 1 : 0.8)));
    });
  });
  return MATA.map(({ p, half, turn }, i) => (
    <group key={i} ref={(g) => (pairs.current[i] = g)} position={p} rotation-y={turn ? 0 : Math.PI / 2} visible={false}>
      {[-1, 1].flatMap((sd) => [
        <sprite key={sd + "g"} position-x={sd * half} scale={0.075}>
          <spriteMaterial map={glow()} color="#ff2a0a" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0} />
        </sprite>,
        <sprite key={sd + "c"} userData={{ core: true }} position-x={sd * half} scale={0.018}>
          <spriteMaterial map={glow()} color="#ffd0a0" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0} toneMapped={false} />
        </sprite>,
      ])}
    </group>
  ));
}

// ───────── the red under the curtain ─────────
function Bara() {
  const l = useRef();
  const pool = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const k = 0.8 + Math.sin(t * 2.3) * 0.1 + Math.sin(t * 7.1) * 0.06;
    if (l.current) {
      l.current.intensity = 5 * k;
      l.current.color.copy(gaib.mood.light).lerp(RED, 0.5);
    }
    if (pool.current) {
      pool.current.material.opacity = 0.42 * k;
      pool.current.material.color.copy(gaib.mood.light).lerp(RED, 0.5);
    }
  });
  return (
    <group>
      <pointLight ref={l} position={[0, 0.3, -7.6]} distance={3.6} decay={2} color="#ff3a1a" />
      <mesh ref={pool} position={[0, 0.013, -7.55]} rotation-x={-Math.PI / 2} scale={[2.2, 1.1, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glow()} color="#ff3a1a" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

// `aktif`: the visitor is in the front room (eyes open and the chair creaks
// only then).
export default function Seram({ aktif }) {
  const top = H - 0.32;
  const px = SAKA.x - 0.12;
  return (
    <group>
      <Sinar />
      <Kabut />
      <Bara />
      {/* jimat strung round the four saka, under the beams */}
      <Tali from={[-px, top, SAKA.front]} to={[px, top, SAKA.front]} sag={0.34} n={13} seed={1} />
      <Tali from={[-px, top, SAKA.back]} to={[px, top, SAKA.back]} sag={0.3} n={13} seed={2} />
      <Tali from={[-SAKA.x, top, SAKA.front - 0.12]} to={[-SAKA.x, top, SAKA.back + 0.12]} sag={0.28} n={11} seed={3} />
      <Tali from={[SAKA.x, top, SAKA.front - 0.12]} to={[SAKA.x, top, SAKA.back + 0.12]} sag={0.28} n={11} seed={4} />
      {/* cobwebs */}
      <Sarang corner={[-4.9, H - 0.01, -0.1]} sx={1} sz={-1} seed={1} />
      <Sarang corner={[4.9, H - 0.01, -0.1]} sx={-1} sz={-1} seed={2} L={0.9} />
      <Sarang corner={[-4.9, H - 0.01, -7.9]} sx={1} sz={1} seed={3} L={0.85} />
      <Sarang corner={[4.9, H - 0.01, -7.9]} sx={-1} sz={1} seed={4} />
      {/* the masks on the left wall, a sesajen beneath them */}
      <group position={[WALL_L + 0.01, 0, 0]} rotation-y={Math.PI / 2}>
        <Topeng kind="merah" position={[1.7, 1.72, 0.03]} scale={1.6} />
        <Topeng kind="putih" position={[2.45, 1.8, 0.03]} scale={1.6} />
        <Topeng kind="hitam" position={[3.2, 1.72, 0.03]} scale={1.6} tongue />
      </group>
      <group position={[-4.5, 0, -2.45]}>
        <mesh position-y={0.015}>
          <cylinderGeometry args={[0.32, 0.3, 0.03, 28]} />
          <meshStandardMaterial color="#6a4a26" roughness={0.95} />
        </mesh>
        <Kembang position={[0.08, 0.03, 0.06]} />
        <Tengkorak position={[-0.12, 0.03, 0]} rotation-y={Math.PI / 2 - 0.3} scale={0.9} />
        <LilinHitam position={[-0.05, 0.03, -0.2]} h={0.2} />
        <LilinHitam position={[-0.06, 0.03, 0.21]} h={0.13} />
        <Pedupaan position={[0.16, 0.03, -0.12]} scale={0.8} />
      </group>
      {/* on top of the wardrobe */}
      <Tengkorak position={[-4.5, 2.43, -4.65]} rotation-y={Math.PI / 2} />
      <LilinHitam position={[-4.5, 2.43, -5.35]} h={0.16} />
      {/* the gunungan flanking the curtained doorway */}
      <Gunungan position={[-1.5, 1.62, PARTITION + 0.02]} />
      <Gunungan position={[1.5, 1.62, PARTITION + 0.02]} seed={2} />
      <KursiGoyang aktif={aktif} position={[3.7, 0, -4.3]} rotation-y={-0.9} />
      <Mata aktif={aktif} />
    </group>
  );
}
