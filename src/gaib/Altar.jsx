import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gaib } from "./store";
import { asap, glow, rajah } from "./textures";

// What lies about the dukun, set out in order: a round black mat with a
// rajah worked into it in red, black candles round him (tallest behind),
// and before his knees a low black altar under a red runner: a goat's skull
// in the middle, a human skull either side with a black candle burning on
// it, two bowls of kembang, and a keris standing at each end. Two brass
// pedupaan smoke at the altar's corners, and two iron stands of fire burn
// behind him. Ilmu melayang lifts the candles, the altar and the burners.

const tulang = new THREE.MeshStandardMaterial({ color: "#c9b994", roughness: 0.75 });
const tulangTua = new THREE.MeshStandardMaterial({ color: "#8a7556", roughness: 0.85 });
const lubang = new THREE.MeshBasicMaterial({ color: "#070303" });
const besi = new THREE.MeshStandardMaterial({ color: "#211b1a", metalness: 0.8, roughness: 0.45 });

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// A horn: a tube along a curve that sweeps back and curls down, tapering to
// its tip and ridged across like a goat's.
function hornGeometry(s) {
  const curve = new THREE.CatmullRomCurve3(
    [
      [0.035, 0.08, 0.0],
      [0.07, 0.15, -0.04],
      [0.13, 0.18, -0.1],
      [0.19, 0.14, -0.14],
      [0.21, 0.07, -0.11],
      [0.18, 0.04, -0.06],
    ].map(([x, y, z]) => new THREE.Vector3(s * x, y, z)),
  );
  const segs = 48,
    radial = 10;
  const g = new THREE.TubeGeometry(curve, segs, 0.03, radial, false);
  const pos = g.attributes.position;
  const c = new THREE.Vector3(),
    p = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    curve.getPointAt(u, c);
    const k = (1 - u * 0.82) * (1 + 0.1 * Math.max(0, Math.sin(u * 70)) * (1 - u));
    for (let j = 0; j <= radial; j++) {
      const n = i * (radial + 1) + j;
      p.fromBufferAttribute(pos, n).sub(c).multiplyScalar(k).add(c);
      pos.setXYZ(n, p.x, p.y, p.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

// The eyes: two embers deep in the sockets that wake while he casts.
export function GoatSkull(props) {
  const horns = useMemo(() => [hornGeometry(1), hornGeometry(-1)], []);
  const eyes = useRef([]);
  useFrame(({ clock }) => {
    const k = gaib.dukun.cast || 0;
    eyes.current.forEach((e, i) => {
      if (!e) return;
      e.scale.setScalar(0.0001 + 0.03 + k * (0.09 + Math.sin(clock.elapsedTime * 11 + i) * 0.015));
      e.material.opacity = 0.35 + k * 0.65;
    });
  });
  return (
    <group {...props}>
      {/* the braincase, and the long face running down to the muzzle */}
      <mesh material={tulang} position={[0, 0.07, -0.02]} scale={[0.085, 0.075, 0.095]}>
        <sphereGeometry args={[1, 20, 14]} />
      </mesh>
      <mesh material={tulang} position={[0, 0.045, 0.12]} rotation-x={Math.PI / 2 + 0.25} scale={[1.3, 1, 0.8]}>
        <cylinderGeometry args={[0.034, 0.06, 0.2, 14]} />
      </mesh>
      <mesh material={tulang} position={[0, 0.02, 0.215]} scale={[0.035, 0.028, 0.03]}>
        <sphereGeometry args={[1, 12, 8]} />
      </mesh>
      {/* sockets, set wide on the sides as a goat's are */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={tulang} position={[s * 0.064, 0.075, 0.035]} rotation-y={s * 0.9} scale={[0.022, 0.026, 0.026]}>
            <torusGeometry args={[1, 0.35, 8, 16]} />
          </mesh>
          <mesh material={lubang} position={[s * 0.067, 0.075, 0.04]} rotation-y={s * 0.9} scale={[0.02, 0.024, 0.012]}>
            <sphereGeometry args={[1, 12, 8]} />
          </mesh>
          <sprite ref={(e) => (eyes.current[s < 0 ? 0 : 1] = e)} position={[s * 0.072, 0.075, 0.05]}>
            <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#ff3a1a" />
          </sprite>
          <mesh geometry={horns[s < 0 ? 1 : 0]} material={tulangTua} />
        </group>
      ))}
      {/* the upper teeth */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={tulangTua} position={[(i < 3 ? -1 : 1) * 0.026, 0.0, 0.07 + (i % 3) * 0.028]}>
          <boxGeometry args={[0.012, 0.018, 0.022]} />
        </mesh>
      ))}
    </group>
  );
}


// A human skull: the braincase, cheekbones, a jaw with its teeth, deep
// sockets and the hole of the nose.
export function Tengkorak(props) {
  return (
    <group {...props}>
      <mesh material={tulang} position-y={0.075} scale={[0.058, 0.062, 0.07]}>
        <sphereGeometry args={[1, 18, 12]} />
      </mesh>
      {/* the face: cheekbones and upper jaw */}
      <mesh material={tulang} position={[0, 0.035, 0.035]} scale={[0.046, 0.036, 0.036]}>
        <sphereGeometry args={[1, 14, 10]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={lubang} position={[s * 0.022, 0.058, 0.06]} scale={[0.016, 0.017, 0.012]}>
          <sphereGeometry args={[1, 10, 8]} />
        </mesh>
      ))}
      <mesh material={lubang} position={[0, 0.034, 0.068]} rotation-z={Math.PI / 4} scale={[0.007, 0.007, 0.006]}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
      {/* the jaw, a row of teeth across it */}
      <mesh material={tulang} position={[0, 0.006, 0.03]} scale={[0.036, 0.016, 0.034]}>
        <sphereGeometry args={[1, 12, 8]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={tulangTua} position={[-0.0175 + i * 0.007, 0.017, 0.062 - Math.abs(i - 2.5) * 0.004]}>
          <boxGeometry args={[0.0055, 0.01, 0.005]} />
        </mesh>
      ))}
    </group>
  );
}

// A black candle, wax run down its sides and pooled at its foot; its flame
// takes the room's mood.
const lilin = new THREE.MeshStandardMaterial({ color: "#151012", roughness: 0.45 });
export function LilinHitam({ h = 0.22, r = 0.028, ...p }) {
  const f = useRef();
  const s = useRef();
  const seed = useMemo(() => Math.random() * 9, []);
  // the wax run down its sides, all in one mesh
  const drips = useMemo(() => {
    const rand = rng(Math.floor(h * 1000));
    return mergeGeometries(
      Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2 + rand();
        const len = 0.02 + rand() * h * 0.35;
        const g = new THREE.CapsuleGeometry(0.005, len, 3, 6);
        g.translate(Math.cos(a) * r, h - 0.01 - rand() * h * 0.5 - len / 2, Math.sin(a) * r);
        return g;
      }),
    );
  }, [h, r]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed;
    const k = 1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23) * 0.05;
    if (f.current) {
      f.current.scale.set(2 - k, k * 1.2, 2 - k);
      f.current.material.color.copy(gaib.mood.flame);
    }
    if (s.current) s.current.material.color.copy(gaib.mood.flame);
  });
  return (
    <group {...p}>
      <mesh material={lilin} position-y={h / 2}>
        <cylinderGeometry args={[r, r * 1.08, h, 14]} />
      </mesh>
      <mesh material={lilin} position-y={0.004} scale={[1, 0.25, 1]}>
        <sphereGeometry args={[r * 1.9, 14, 6]} />
      </mesh>
      <mesh material={lilin} geometry={drips} />
      <mesh ref={f} position-y={h + 0.03}>
        <coneGeometry args={[0.012, 0.05, 8]} />
        <meshBasicMaterial color="#ffb347" toneMapped={false} />
      </mesh>
      <sprite ref={s} scale={0.16} position-y={h + 0.035}>
        <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.75} />
      </sprite>
    </group>
  );
}

// A keris standing in its black wooden stand: a blade of seven waves (luk),
// the asymmetric guard, and a carved hilt bent forward.
function kerisGeometry() {
  const L = 0.3,
    waves = 7;
  const right = [],
    left = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const w = 0.022 * (1 - u * 0.85) + (u > 0.94 ? -0.01 * (u - 0.94) * 16 : 0);
    const bend = Math.sin(u * Math.PI * waves) * 0.008 * (1 - u * 0.5);
    right.push([bend + Math.max(0.0015, w), u * L]);
    left.push([bend - Math.max(0.0015, w), u * L]);
  }
  const outline = [...right, [right[40][0] - 0.0015, L + 0.012], ...left.reverse()];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false });
  g.translate(0, 0, -0.0025);
  return g;
}
const baja = new THREE.MeshStandardMaterial({ color: "#8a8790", metalness: 0.9, roughness: 0.28 });
const kayuHitam = new THREE.MeshStandardMaterial({ color: "#1a110c", roughness: 0.55 });
const kuningan = new THREE.MeshStandardMaterial({ color: "#a37a34", metalness: 0.85, roughness: 0.35 });
function Keris(props) {
  const blade = useMemo(kerisGeometry, []);
  return (
    <group {...props}>
      {/* the stand */}
      <mesh material={kayuHitam} position-y={0.012}>
        <boxGeometry args={[0.09, 0.024, 0.07]} />
      </mesh>
      <mesh material={kayuHitam} position-y={0.06}>
        <cylinderGeometry args={[0.012, 0.016, 0.075, 10]} />
      </mesh>
      <group position-y={0.1}>
        {/* hilt, guard, blade pointing up */}
        <mesh material={kayuHitam} position-y={0.03} rotation-z={0.25}>
          <cylinderGeometry args={[0.011, 0.013, 0.07, 10]} />
        </mesh>
        <mesh material={kayuHitam} position={[-0.012, 0.072, 0]}>
          <sphereGeometry args={[0.016, 10, 8]} />
        </mesh>
        <mesh material={kuningan} position-y={-0.004}>
          <cylinderGeometry args={[0.014, 0.014, 0.008, 12]} />
        </mesh>
        <mesh material={baja} position={[0.004, -0.012, 0]}>
          <boxGeometry args={[0.07, 0.012, 0.008]} />
        </mesh>
      </group>
      <mesh geometry={blade} material={baja} position-y={0.075} rotation-z={Math.PI} />
    </group>
  );
}

// A brass bowl of kembang: red and white petals laid in rings.
const kelopak = new THREE.SphereGeometry(1, 8, 6);
const merah = new THREE.MeshStandardMaterial({ color: "#6a0c10", roughness: 0.7 });
const putih = new THREE.MeshStandardMaterial({ color: "#e8dfcf", roughness: 0.7 });
export function Kembang(props) {
  const red = useRef();
  const white = useRef();
  const petals = useMemo(() => {
    const out = [];
    [
      [0, 1],
      [0.025, 6],
      [0.048, 10],
    ].forEach(([r, n], k) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + k;
        out.push([Math.cos(a) * r, 0.045 + (2 - k) * 0.004, Math.sin(a) * r, a, (i + k) % 3 === 0]);
      }
    });
    return out;
  }, []);
  const nWhite = petals.filter((p) => p[4]).length;
  React.useLayoutEffect(() => {
    const o = new THREE.Object3D();
    let r = 0,
      w = 0;
    petals.forEach(([x, y, z, a, isWhite]) => {
      o.position.set(x, y, z);
      o.rotation.set(-Math.PI / 2 + 0.3, 0, a);
      o.scale.set(0.016, 0.011, 0.004);
      o.updateMatrix();
      if (isWhite) white.current.setMatrixAt(w++, o.matrix);
      else red.current.setMatrixAt(r++, o.matrix);
    });
    red.current.instanceMatrix.needsUpdate = true;
    white.current.instanceMatrix.needsUpdate = true;
  }, [petals]);
  return (
    <group {...props}>
      <mesh material={kuningan} position-y={0.022}>
        <cylinderGeometry args={[0.07, 0.045, 0.044, 20, 1, true]} />
      </mesh>
      <mesh material={kuningan} position-y={0.004}>
        <cylinderGeometry args={[0.04, 0.045, 0.008, 16]} />
      </mesh>
      <instancedMesh ref={red} args={[kelopak, merah, petals.length - nWhite]} />
      <instancedMesh ref={white} args={[kelopak, putih, nWhite]} />
    </group>
  );
}

// A brass pedupaan on three legs, embers in it, smoke of kemenyan rising.
export function Pedupaan(props) {
  const puffs = useRef([]);
  const N = 14;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    puffs.current.forEach((p, i) => {
      if (!p) return;
      const u = (t * 0.2 + i / N) % 1;
      p.position.set(Math.sin(u * 6 + i) * 0.05 * u, 0.2 + u * 1.0, Math.cos(u * 4 + i) * 0.03 * u);
      p.scale.setScalar(0.06 + u * 0.32);
      p.material.opacity = 0.3 * Math.sin(u * Math.PI);
      p.material.rotation = u * 2 + i;
    });
  });
  return (
    <group {...props}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <mesh key={i} material={kuningan} position={[Math.cos(a) * 0.06, 0.05, Math.sin(a) * 0.06]} rotation={[Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]}>
            <cylinderGeometry args={[0.006, 0.008, 0.1, 6]} />
          </mesh>
        );
      })}
      <mesh material={kuningan} position-y={0.14}>
        <sphereGeometry args={[0.085, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>
      <mesh material={kuningan} position-y={0.14} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.085, 0.006, 6, 24]} />
      </mesh>
      {/* ash, and coals glowing through it */}
      <mesh position-y={0.135} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.078, 20]} />
        <meshStandardMaterial color="#1c1412" roughness={1} />
      </mesh>
      {[
        [0, 0, 0.022],
        [0.035, 0.02, 0.016],
        [-0.032, 0.025, 0.018],
        [0.02, -0.035, 0.015],
        [-0.03, -0.03, 0.014],
        [0.05, -0.01, 0.012],
      ].map(([x, z, r], i) => (
        <mesh key={i} position={[x, 0.137, z]} scale={[1, 0.6, 1]}>
          <sphereGeometry args={[r, 8, 6]} />
          <meshStandardMaterial color="#1a0d08" emissive="#ff4a0e" emissiveIntensity={0.9 + (i % 3) * 0.4} roughness={0.9} />
        </mesh>
      ))}
      {Array.from({ length: N }, (_, i) => (
        <sprite key={i} ref={(p) => (puffs.current[i] = p)}>
          <spriteMaterial map={asap()} transparent depthWrite={false} color="#8a807a" opacity={0} />
        </sprite>
      ))}
    </group>
  );
}

// A tall iron stand with a bowl of fire on it.
function TiangApi(props) {
  const flames = useRef([]);
  const seed = useMemo(() => Math.random() * 9, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed;
    flames.current.forEach((f, i) => {
      if (!f) return;
      const k = 1 + Math.sin(t * (9 + i * 3) + i) * 0.12 + Math.sin(t * 21 + i * 2) * 0.06;
      f.scale.set(1 / k, k, 1 / k);
      f.material.color.copy(gaib.mood.flame);
    });
  });
  return (
    <group {...props}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        return (
          <mesh key={i} material={besi} position={[Math.cos(a) * 0.1, 0.12, Math.sin(a) * 0.1]} rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]}>
            <cylinderGeometry args={[0.008, 0.01, 0.28, 6]} />
          </mesh>
        );
      })}
      <mesh material={besi} position-y={0.7}>
        <cylinderGeometry args={[0.014, 0.018, 1.2, 8]} />
      </mesh>
      <mesh material={besi} position-y={1.36}>
        <sphereGeometry args={[0.12, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>
      <mesh material={besi} position-y={1.36} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.12, 0.008, 6, 28]} />
      </mesh>
      {[
        [0, 0.12, 0, 0.05],
        [0.04, 0.09, 0.02, 0.035],
        [-0.04, 0.09, -0.01, 0.035],
        [0.0, 0.08, -0.045, 0.03],
      ].map(([x, h, z, r], i) => (
        <mesh key={i} ref={(f) => (flames.current[i] = f)} position={[x, 1.36 + h / 2, z]}>
          <coneGeometry args={[r, h * 1.6, 8]} />
          <meshBasicMaterial color="#ffb347" toneMapped={false} transparent opacity={0.9} />
        </mesh>
      ))}
      <sprite scale={0.7} position-y={1.46}>
        <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.8} />
      </sprite>
    </group>
  );
}

// The low black altar before his knees, a red cloth run down its middle.
const kainMerah = new THREE.MeshStandardMaterial({ color: "#4a0a0c", roughness: 0.85 });
function Meja() {
  const W = 1.2,
    Dp = 0.34,
    H = 0.2;
  return (
    <group>
      <mesh material={kayuHitam} position-y={H - 0.02}>
        <boxGeometry args={[W, 0.04, Dp]} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={sx + "" + sz} material={kayuHitam} position={[sx * (W / 2 - 0.05), (H - 0.04) / 2, sz * (Dp / 2 - 0.04)]}>
            <boxGeometry args={[0.05, H - 0.04, 0.05]} />
          </mesh>
        )),
      )}
      <mesh material={kayuHitam} position={[0, H - 0.07, Dp / 2 - 0.03]}>
        <boxGeometry args={[W - 0.1, 0.05, 0.02]} />
      </mesh>
      {/* the runner over the top, hanging down the front */}
      <mesh material={kainMerah} position={[0, H + 0.001, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.42, Dp + 0.002]} />
      </mesh>
      <mesh material={kainMerah} position={[0, H - 0.08, Dp / 2 + 0.002]}>
        <planeGeometry args={[0.42, 0.16]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={kuningan} position={[s * 0.21, H - 0.16, Dp / 2 + 0.004]}>
          <sphereGeometry args={[0.008, 6, 4]} />
        </mesh>
      ))}
    </group>
  );
}

// ───────── the whole set ─────────
const CENTER = [0, -11.5]; // the middle of his circle
const R = 1.18;
// black candles round him, tallest behind, none in front where the guest is
const CANDLES = [
  [80, 0.18],
  [115, 0.24],
  [150, 0.3],
  [180, 0.36],
].flatMap(([deg, h]) => (deg === 180 ? [[deg, h]] : [[deg, h], [-deg, h]]));

export default function Altar() {
  const ring = useMemo(() => {
    const m = rajah();
    return new THREE.MeshStandardMaterial({ color: "#0e0909", roughness: 0.9, emissive: "#8a1a10", emissiveMap: m, emissiveIntensity: 0.55 });
  }, []);
  const floats = useRef([]);
  useFrame(({ clock }) => {
    const lev = gaib.levitate || 0;
    const t = clock.elapsedTime;
    ring.emissiveIntensity = 0.55 + (gaib.dukun.cast || 0) * 0.9;
    ring.emissive.copy(gaib.mood.light).multiplyScalar(0.45);
    floats.current.forEach((g, i) => {
      if (!g) return;
      const heavy = i >= CANDLES.length;
      g.position.y = lev * (heavy ? 0.5 : 0.55 + (i % 3) * 0.24) + Math.sin(t * 1.4 + i * 1.7) * 0.05 * lev;
      g.rotation.z = Math.sin(t * 0.9 + i) * (heavy ? 0.06 : 0.25) * lev;
      g.rotation.x = Math.cos(t * 0.7 + i * 2) * (heavy ? 0.05 : 0.2) * lev;
    });
  });
  let k = CANDLES.length;
  const float = (n) => (g) => (floats.current[n] = g);
  return (
    <group>
      {/* a round black mat, a rajah worked into it in red */}
      <mesh material={ring} rotation-x={-Math.PI / 2} position={[CENTER[0], 0.006, CENTER[1]]}>
        <circleGeometry args={[1.4, 64]} />
      </mesh>
      <mesh material={kuningan} rotation-x={-Math.PI / 2} position={[CENTER[0], 0.008, CENTER[1]]}>
        <ringGeometry args={[1.38, 1.4, 96]} />
      </mesh>
      {CANDLES.map(([deg, h], i) => {
        const a = (deg * Math.PI) / 180;
        return (
          <group key={i} ref={float(i)}>
            <LilinHitam h={h} position={[CENTER[0] + Math.sin(a) * R, 0, CENTER[1] + Math.cos(a) * R]} />
          </group>
        );
      })}
      {/* the altar and what lies on it, every piece in its pair */}
      <group ref={float(k++)}>
        <group position={[0, 0, -10.62]}>
          <Meja />
          <group position-y={0.2}>
            <GoatSkull position={[0, 0.005, -0.07]} scale={0.62} />
            {[-1, 1].map((s) => (
              <group key={s}>
                <group position={[s * 0.37, 0, -0.02]} rotation-y={-s * 0.25}>
                  <Tengkorak scale={1.15} />
                  <LilinHitam h={0.1} r={0.016} position-y={0.135} />
                </group>
                <Kembang position={[s * 0.19, 0, 0.07]} />
                <Keris position={[s * 0.54, 0, -0.04]} rotation-y={s * 0.3} />
              </group>
            ))}
          </group>
        </group>
      </group>
      {[-1, 1].map((s) => (
        <group key={s} ref={float(k++)}>
          <Pedupaan position={[s * 0.82, 0, -10.5]} />
        </group>
      ))}
      {[-1, 1].map((s) => (
        <TiangApi key={s} position={[s * 1.55, 0, -12.15]} />
      ))}
    </group>
  );
}
