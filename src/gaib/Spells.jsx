import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gaib } from "./store";
import { glow } from "./textures";
import { SPELL } from "./DukunGlb";

// The dukun's other ilmu, each let loose at the release of his spell
// (gaib.dukun.spell = { kind, t0 }; the release is SPELL.charge seconds in):
// Panggil petir and the motes of Ilmu melayang (the khodam is in Naga.jsx).
// Everything here is drawn in code: ribbons and points, no textures but a
// soft glow.

const FALLBACK = new THREE.Vector3(0, 1.2, -11.2);
// Seconds since the release of a spell of this kind, or -1.
const since = (kind) => {
  const s = gaib.dukun.spell;
  return s?.kind === kind ? performance.now() / 1000 - s.t0 - SPELL.charge : -1;
};

// ───────── Panggil petir ─────────
// Jagged bolts, re-drawn at random every few frames so they crackle: one
// from his raised hand up into the roof, three striking the floor round
// him, then an arc that jumps between his hands. Each bolt is a ribbon turned to
// face the camera, a thin white core inside a wide blue glow.
const SEG = 22;
const STRIKES = [
  { at: 0.12, len: 0.5, from: "handR", to: [0.9, 3.3, -11.2] },
  { at: 0.4, len: 0.45, from: [-1.9, 3.3, -11.3], to: [-1.15, 0, -11.75] },
  { at: 0.7, len: 0.45, from: [2.0, 3.3, -12.3], to: [1.3, 0, -12.0] },
  { at: 1.0, len: 0.4, from: [0.3, 3.3, -12.9], to: [-0.45, 0, -12.6] },
  { at: 1.25, len: 0.8, from: "handL", to: "handR" },
];
const where = (p, out) => {
  if (Array.isArray(p)) return out.set(...p);
  const hands = gaib.dukun.hands || [];
  const h = p === "handL" ? hands[0] : p === "handR" ? hands[1] : null;
  return out.copy(h || gaib.fx?.from || gaib.dukun.orb || FALLBACK);
};

function ribbon(count) {
  const g = new THREE.BufferGeometry();
  const n = count * (SEG + 1) * 2;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const idx = [];
  for (let b = 0; b < count; b++)
    for (let i = 0; i < SEG; i++) {
      const a = (b * (SEG + 1) + i) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  g.setIndex(idx);
  return g;
}

export function Petir() {
  const core = useRef();
  const halo = useRef();
  const light = useRef();
  const spark = useRef();
  const geo = useMemo(() => [ribbon(STRIKES.length), ribbon(STRIKES.length)], []);
  const run = useMemo(
    () => ({
      next: 0,
      struck: new Set(),
      pts: STRIKES.map(() => Array.from({ length: SEG + 1 }, () => new THREE.Vector3())),
      live: STRIKES.map(() => false),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      d: new THREE.Vector3(),
      p1: new THREE.Vector3(),
      p2: new THREE.Vector3(),
      side: new THREE.Vector3(),
      view: new THREE.Vector3(),
    }),
    [],
  );
  useFrame(({ camera }) => {
    const age = since("petir");
    const on = age >= 0 && age < 2.2;
    for (const m of [core, halo]) if (m.current) m.current.visible = on;
    if (!on) {
      run.struck.clear();
      if (light.current) light.current.intensity = 0;
      if (spark.current) spark.current.visible = false;
      return;
    }
    const now = performance.now() / 1000;
    let lit = null;
    STRIKES.forEach((s, b) => {
      const alive = age >= s.at && age < s.at + s.len;
      // each bolt flickers: on most frames, not all
      run.live[b] = alive && Math.random() > 0.18;
      if (alive && !run.struck.has(b)) {
        run.struck.add(b);
        gaib.shake = Math.max(gaib.shake || 0, b === 4 ? 0.3 : 0.75);
      }
      if (run.live[b]) lit = b;
    });
    // New jags every ~60 ms.
    if (now > run.next) {
      run.next = now + 0.06;
      STRIKES.forEach((s, b) => {
        if (!run.live[b]) return;
        const { a, b: e, d, p1, p2 } = run;
        where(s.from, a);
        where(s.to, e);
        d.subVectors(e, a);
        const len = d.length();
        p1.set(d.z, 0, -d.x).normalize();
        if (p1.lengthSq() < 0.5) p1.set(1, 0, 0);
        p2.crossVectors(d, p1).normalize();
        let o1 = 0,
          o2 = 0;
        const amp = len * (b === 4 ? 0.14 : 0.1);
        run.pts[b].forEach((p, i) => {
          const t = i / SEG;
          o1 = o1 * 0.35 + (Math.random() - 0.5) * amp;
          o2 = o2 * 0.35 + (Math.random() - 0.5) * amp;
          const pin = Math.sin(Math.PI * t);
          p.lerpVectors(a, e, t).addScaledVector(p1, o1 * pin).addScaledVector(p2, o2 * pin);
        });
      });
    }
    // Turn the ribbons to the camera.
    [
      [geo[0], 0.02],
      [geo[1], 0.13],
    ].forEach(([g, w]) => {
      const arr = g.attributes.position.array;
      STRIKES.forEach((_, b) => {
        const pts = run.pts[b];
        for (let i = 0; i <= SEG; i++) {
          const k = (b * (SEG + 1) + i) * 6;
          const p = pts[i];
          if (!run.live[b]) {
            arr.fill(0, k, k + 6);
            continue;
          }
          run.d.subVectors(pts[Math.min(SEG, i + 1)], pts[Math.max(0, i - 1)]);
          run.view.subVectors(camera.position, p);
          run.side.crossVectors(run.d, run.view).normalize().multiplyScalar(w * (1 - (i / SEG) * 0.5));
          arr[k] = p.x + run.side.x;
          arr[k + 1] = p.y + run.side.y;
          arr[k + 2] = p.z + run.side.z;
          arr[k + 3] = p.x - run.side.x;
          arr[k + 4] = p.y - run.side.y;
          arr[k + 5] = p.z - run.side.z;
        }
      });
      g.attributes.position.needsUpdate = true;
    });
    if (light.current) {
      // a strike lights the room; the arc in his hands, only a little
      light.current.intensity = lit === null ? 0 : (lit === 4 ? 6 : 24) * (0.6 + Math.random() * 0.8);
      if (lit !== null) light.current.position.copy(run.pts[lit][Math.round(SEG * 0.7)]).add(run.view.set(0, 0, 0.5));
    }
    if (spark.current) {
      // the glare where a bolt meets the floor
      const b = [1, 2, 3].find((i) => run.live[i]) ?? -1;
      spark.current.visible = b > 0;
      if (b > 0) {
        spark.current.position.copy(run.pts[b][SEG]).setY(0.08);
        spark.current.scale.setScalar(0.9 + Math.random() * 0.5);
      }
    }
  });
  return (
    <group>
      <mesh ref={halo} geometry={geo[1]} frustumCulled={false} visible={false}>
        <meshBasicMaterial color="#5a86ff" transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={core} geometry={geo[0]} frustumCulled={false} visible={false}>
        <meshBasicMaterial color="#f2f6ff" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <sprite ref={spark} visible={false}>
        <spriteMaterial map={glow()} color="#9ab8ff" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <pointLight ref={light} intensity={0} distance={10} decay={2} color="#b8ccff" />
    </group>
  );
}

// ───────── Ilmu melayang ─────────
// While everything floats (gaib.levitate), motes of light rise slowly
// through the dukun's room.
export function Motes({ count = 380 }) {
  const mat = useRef();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3),
      seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      p.set([(Math.random() - 0.5) * 6, 0, -8.6 - Math.random() * 4.2], i * 3);
      seed[i] = Math.random();
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uLev: { value: 0 }, uColor: { value: new THREE.Color() } }), []);
  const pts = useRef();
  useFrame(({ clock }) => {
    const lev = gaib.levitate || 0;
    if (pts.current) pts.current.visible = lev > 0.01;
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uTime.value = clock.elapsedTime;
    u.uLev.value = lev;
    u.uColor.value.copy(gaib.mood.flame);
  });
  return (
    <points ref={pts} geometry={geo} frustumCulled={false} visible={false}>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={`
          attribute float aSeed; uniform float uTime, uLev; varying float vA;
          void main(){
            float k = fract(uTime * (0.08 + aSeed * 0.1) + aSeed * 7.0);
            vec3 p = position + vec3(sin(uTime * 0.7 + aSeed * 30.0) * 0.12, k * 3.1, cos(uTime * 0.6 + aSeed * 20.0) * 0.12);
            vA = uLev * sin(k * 3.14159) * (0.4 + aSeed * 0.6);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (2.0 + aSeed * 3.0) * (4.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uColor; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.4), smoothstep(0.5, 0.0, d) * vA); }`}
      />
    </points>
  );
}
