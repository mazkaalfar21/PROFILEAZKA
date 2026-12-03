import React, { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, MeshReflectorMaterial, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { gaib } from "./store";
import { batik, blob, earth, gedek, glow, papan, tiles, woodFloor } from "./textures";
import { KITAB, KUALI, SAKA } from "./nav";
import Sanggar from "./Sanggar";
import Altar from "./Altar";
import Seram from "./Seram";

// The dukun's house, built from code until real models arrive
// (assets-src/gaib/README.md): a joglo on a night yard, its door, the front
// room with the wardrobe, primbon, cauldron and mirror, and behind a batik
// curtain the dukun's room. Things that can be touched are wrapped in <Hot>.

const W = 10, // house width (x), centred on 0
  D = 13, // depth (z from 0 to -13)
  H = 3.3, // wall height
  T = 0.16; // wall thickness
const damp = THREE.MathUtils.damp;

// A frustum with a rectangular base, for the two tiers of the joglo roof.
function frustum(w, d, tw, td, h) {
  const b = [
    [-w / 2, 0, d / 2],
    [w / 2, 0, d / 2],
    [w / 2, 0, -d / 2],
    [-w / 2, 0, -d / 2],
  ];
  const t = [
    [-tw / 2, h, td / 2],
    [tw / 2, h, td / 2],
    [tw / 2, h, -td / 2],
    [-tw / 2, h, -td / 2],
  ];
  const pos = [],
    uv = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const len = Math.hypot(b[j][0] - b[i][0], b[j][2] - b[i][2]);
    const tl = Math.hypot(t[j][0] - t[i][0], t[j][2] - t[i][2]);
    const off = (len - tl) / 2;
    pos.push(...b[i], ...b[j], ...t[j], ...b[i], ...t[j], ...t[i]);
    uv.push(0, 0, len, 0, off + tl, 1, 0, 0, off + tl, 1, off, 1);
  }
  pos.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[3]);
  uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Something the visitor can touch: pointer cursor, a name tag on hover, and
// the pick goes up to the story. Three.js events pass through walls, so a
// thing in another room is switched off (`active`).
export function Hot({ id, label, onPick, labelY = 1.3, active = true, children, ...rest }) {
  const [hover, setHover] = useState(false);
  if (!active)
    return (
      <group {...rest}>
        {children}
      </group>
    );
  return (
    <group
      {...rest}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
      }}
      onClick={(e) => {
        e.stopPropagation();
        onPick?.(id);
      }}
    >
      {children}
      {hover && label && (
        <Html position={[0, labelY, 0]} center zIndexRange={[30, 0]} className="gaib-tag">
          {label}
        </Html>
      )}
    </group>
  );
}

const Box = ({ args, color = "#3a1c12", map, ...p }) => (
  <mesh {...p}>
    <boxGeometry args={args} />
    <meshStandardMaterial color={color} map={map} roughness={0.85} />
  </mesh>
);

function Shadow({ size = 1, opacity = 1, ...p }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.004} {...p}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={blob()} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

// A flame that flickers, with an optional light.
function Flame({ light = false, power = 16, scale = 1, ...p }) {
  const ref = useRef();
  const lref = useRef();
  const seed = useMemo(() => Math.random() * 10, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed;
    const f = 1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23) * 0.05;
    if (ref.current) {
      ref.current.scale.set(scale * (2 - f), scale * f * 1.2, scale * (2 - f));
      ref.current.material.color.copy(gaib.mood.flame);
    }
    if (lref.current) {
      // Physical units (candela): a lantern's worth of warm light.
      lref.current.intensity = power * f * gaib.mood.level;
      lref.current.color.copy(gaib.mood.light);
    }
  });
  return (
    <group {...p}>
      <mesh ref={ref} position-y={0.03}>
        <coneGeometry args={[0.018, 0.07, 8]} />
        <meshBasicMaterial color="#ffb347" toneMapped={false} />
      </mesh>
      <sprite scale={0.22 * scale} position-y={0.04}>
        <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.7} />
      </sprite>
      {light && <pointLight ref={lref} position-y={0.15} distance={8} decay={2} color="#ff9a4a" />}
    </group>
  );
}

function Candle({ h = 0.18, light = false, ...p }) {
  return (
    <group {...p}>
      <mesh position-y={h / 2}>
        <cylinderGeometry args={[0.03, 0.033, h, 12]} />
        <meshStandardMaterial color="#e7d8b8" roughness={0.6} emissive="#ffb06a" emissiveIntensity={0.08} />
      </mesh>
      <Flame position-y={h} light={light} />
    </group>
  );
}

// ───────── Outside ─────────
function Moon() {
  return (
    <group position={[17, 15, -36]}>
      <mesh>
        <circleGeometry args={[2.2, 40]} />
        <meshBasicMaterial color="#f3ead0" toneMapped={false} fog={false} />
      </mesh>
      <sprite scale={16}>
        <spriteMaterial map={glow()} color="#9fb2ff" transparent opacity={0.35} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

function Yard() {
  const trees = useMemo(
    () => [
      [-9, -4, 1.3],
      [-11, 3, 1.1],
      [9.5, -2, 1.4],
      [12, 4, 1],
      [-7, -12, 1.6],
      [8, -13, 1.5],
      [-14, -8, 1.2],
      [15, -6, 1.3],
    ],
    [],
  );
  const stones = useMemo(() => Array.from({ length: 8 }, (_, i) => [Math.sin(i * 1.7) * 0.25, 0.9 + i * 1.05]), []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.2} receiveShadow>
        <planeGeometry args={[90, 90]} />
        <meshStandardMaterial map={earth()} roughness={1} color="#a99" />
      </mesh>
      {stones.map(([x, z], i) => (
        <mesh key={i} position={[x, -0.17, z]} rotation-y={i}>
          <cylinderGeometry args={[0.34, 0.38, 0.06, 7]} />
          <meshStandardMaterial color="#3d3a36" roughness={0.95} />
        </mesh>
      ))}
      {trees.map(([x, z, s], i) => (
        <group key={i} position={[x, -0.2, z]} scale={s}>
          <mesh position-y={1.3}>
            <cylinderGeometry args={[0.12, 0.2, 2.6, 7]} />
            <meshStandardMaterial color="#1c120c" roughness={1} />
          </mesh>
          {[2.6, 3.4, 4.1].map((y, k) => (
            <mesh key={k} position={[Math.sin(i + k) * 0.3, y, Math.cos(i * 2 + k) * 0.3]} scale={[1.6 - k * 0.35, 1 - k * 0.15, 1.6 - k * 0.35]}>
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color="#0f1a10" roughness={1} flatShading />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Fireflies({ count = 40 }) {
  const ref = useRef();
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, () => [
        (Math.random() - 0.5) * 22,
        0.3 + Math.random() * 2.4,
        2 + Math.random() * 10,
        Math.random() * 10,
      ]),
    [count],
  );
  const positions = useMemo(() => new Float32Array(count * 3), [count]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    seeds.forEach(([x, y, z, s], i) => {
      positions[i * 3] = x + Math.sin(t * 0.3 + s) * 0.8;
      positions[i * 3 + 1] = y + Math.sin(t * 0.7 + s * 2) * 0.3;
      positions[i * 3 + 2] = z + Math.cos(t * 0.25 + s) * 0.8;
    });
    if (ref.current) ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.09} map={glow()} color="#e8f08a" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// ───────── The house shell ─────────
// The front room's layout (SAKA, KITAB, KUALI) lives in nav.js, which the cat
// walks by.
function Walls() {
  const wall = (len) => gedek([len / 1.6, H / 1.6]);
  // The front wall leaves a 1.2 × 2.3 doorway at x = 0.
  const dw = 1.2,
    dh = 2.3;
  const side = (W - dw) / 2;
  // The partition at z = -8 leaves a 1.4 × 2.3 curtained doorway.
  const pw = 1.4;
  const pside = (W - pw) / 2;
  return (
    <group>
      {/* floor and platform */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -D / 2]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={papan([3, 8])} color="#8a7466" roughness={0.68} />
      </mesh>
      {/* its top a little below the boards: level with them, the two fought and the floor came out blotched */}
      <Box args={[W + 0.6, 0.2, D + 0.6]} position={[0, -0.12, -D / 2]} color="#2a1a12" />
      <Box args={[2.6, 0.1, 0.8]} position={[0, -0.15, 0.6]} color="#3a2a20" />
      {/* ceiling over the front room (the dukun's room has its own, Sanggar.jsx) */}
      <mesh rotation-x={Math.PI / 2} position={[0, H, -4]}>
        <planeGeometry args={[W, 8]} />
        <meshStandardMaterial map={woodFloor([2, 3])} color="#4a3428" roughness={0.9} />
      </mesh>
      {/* front wall with doorway */}
      <Box args={[side, H, T]} position={[-(dw / 2 + side / 2), H / 2, 0]} map={wall(side)} color="#c8a888" />
      <Box args={[side, H, T]} position={[dw / 2 + side / 2, H / 2, 0]} map={wall(side)} color="#c8a888" />
      <Box args={[dw, H - dh, T]} position={[0, dh + (H - dh) / 2, 0]} map={wall(dw)} color="#c8a888" />
      {/* door frame */}
      <Box args={[0.12, dh + 0.12, 0.24]} position={[-dw / 2 - 0.06, dh / 2, 0]} color="#2b150c" />
      <Box args={[0.12, dh + 0.12, 0.24]} position={[dw / 2 + 0.06, dh / 2, 0]} color="#2b150c" />
      <Box args={[dw + 0.36, 0.14, 0.26]} position={[0, dh + 0.06, 0]} color="#2b150c" />
      {/* sides and back */}
      <Box args={[T, H, D]} position={[-W / 2, H / 2, -D / 2]} map={wall(D)} color="#9c8270" />
      <Box args={[T, H, D]} position={[W / 2, H / 2, -D / 2]} map={wall(D)} color="#9c8270" />
      <Box args={[W, H, T]} position={[0, H / 2, -D]} map={wall(W)} color="#c8a888" />
      {/* partition with the curtained doorway */}
      <Box args={[pside, H, T]} position={[-(pw / 2 + pside / 2), H / 2, -8]} map={wall(pside)} color="#8a6c5a" />
      <Box args={[pside, H, T]} position={[pw / 2 + pside / 2, H / 2, -8]} map={wall(pside)} color="#8a6c5a" />
      <Box args={[pw, H - 2.3, T]} position={[0, 2.3 + (H - 2.3) / 2, -8]} map={wall(pw)} color="#8a6c5a" />
      {/* saka guru: the four teak pillars stand on the corners of the
          carpet (see SAKA), the primbon's low table between them */}
      {[
        [-SAKA.x, SAKA.front],
        [SAKA.x, SAKA.front],
        [-SAKA.x, SAKA.back],
        [SAKA.x, SAKA.back],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <Box args={[0.22, H, 0.22]} position-y={H / 2} color="#3b1f12" />
          <Box args={[0.36, 0.16, 0.36]} position-y={0.08} color="#4a4038" />
        </group>
      ))}
      {/* front windows, lit from inside */}
      {[-3, 3].map((x) => (
        <group key={x} position={[x, 1.65, 0.09]}>
          <mesh>
            <planeGeometry args={[1.1, 0.95]} />
            <meshBasicMaterial color="#ffb067" toneMapped={false} />
          </mesh>
          {[-0.28, 0, 0.28].map((bx) => (
            <Box key={bx} args={[0.05, 0.95, 0.05]} position={[bx, 0, 0.02]} color="#24120a" />
          ))}
          <Box args={[1.24, 0.1, 0.12]} position={[0, -0.52, 0.03]} color="#2b150c" />
          <Box args={[1.24, 0.1, 0.12]} position={[0, 0.52, 0.03]} color="#2b150c" />
        </group>
      ))}
      {/* joglo roof: the wide lower tier and the steep upper one */}
      <mesh position={[0, H, -D / 2]} geometry={useMemo(() => frustum(W + 2.6, D + 2.6, 5.6, 7, 1.5), [])}>
        <meshStandardMaterial map={tiles([6, 3])} side={THREE.DoubleSide} roughness={0.9} />
      </mesh>
      <mesh position={[0, H + 1.5, -D / 2]} geometry={useMemo(() => frustum(5.6, 7, 0.3, 2.6, 2.7), [])}>
        <meshStandardMaterial map={tiles([4, 3])} side={THREE.DoubleSide} roughness={0.9} />
      </mesh>
      {/* lanterns by the door */}
      {[-1.1, 1.1].map((x) => (
        <group key={x} position={[x, 2.1, 0.2]}>
          <Box args={[0.16, 0.24, 0.16]} color="#2a1810" />
          <Flame position-y={-0.04} scale={1.3} light />
        </group>
      ))}
    </group>
  );
}

function Door({ onPick, label, active }) {
  const leaf = useRef();
  useFrame((_, dt) => {
    if (leaf.current) leaf.current.rotation.y = damp(leaf.current.rotation.y, gaib.door * 1.75, 2.4, dt);
  });
  return (
    <Hot id="pintu" label={label} onPick={onPick} labelY={2.6} active={active}>
      <group ref={leaf} position={[-0.6, 0, 0]}>
        <group position={[0.6, 1.15, 0]}>
          <Box args={[1.2, 2.3, 0.07]} color="#3a1c10" />
          {[-0.62, 0.42].map((y) => (
            <Box key={y} args={[0.9, 0.7, 0.03]} position={[0, y, 0.045]} color="#4a2616" />
          ))}
          <mesh position={[0.45, 0, 0.07]}>
            <sphereGeometry args={[0.035, 12, 8]} />
            <meshStandardMaterial color="#c99a3d" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </Hot>
  );
}

// ───────── Front room furniture ─────────
// The heirlooms leave the wardrobe one by one, each arcing out to its own
// place in a tidy 4 × 2 grid in front of the doors, where they hover. Touching
// one opens its page in the wardrobe panel.
const COLS = 4;
function slot(i) {
  const col = i % COLS,
    row = Math.floor(i / COLS);
  return new THREE.Vector3((col - (COLS - 1) / 2) * 0.4, 1.82 - row * 0.52, 0.78);
}

function PusakaFloat({ item, tex, index, open, onPick, enabled }) {
  const ref = useRef();
  const p = useRef(0);
  const [hover, setHover] = useState(false);
  const to = useMemo(() => slot(index), [index]);
  const from = useMemo(() => new THREE.Vector3(to.x * 0.25, 1.15, 0.05), [to]);
  const seed = index * 1.7;
  useFrame(({ clock }, dt) => {
    const o = open.current;
    const t = clock.elapsedTime;
    if (o.open) p.current = THREE.MathUtils.clamp((t - o.at - 0.55 - index * 0.14) / 0.8, 0, 1);
    else p.current = Math.max(0, p.current - dt * 2.8);
    const e = 1 - Math.pow(1 - p.current, 3);
    const m = ref.current;
    if (!m) return;
    m.position.lerpVectors(from, to, e);
    m.position.y += Math.sin(e * Math.PI) * 0.16 + Math.sin(t * 1.3 + seed) * 0.022 * e;
    const size = 0.34 * (0.5 + 0.5 * e) * (hover ? 1.15 : 1);
    m.scale.setScalar(THREE.MathUtils.damp(m.scale.x, size, 10, dt));
    m.material.opacity = e;
    m.visible = e > 0.01;
  });
  const ready = () => enabled && p.current > 0.9;
  return (
    <sprite
      ref={ref}
      onPointerOver={(e) => {
        if (!ready()) return;
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
      }}
      onClick={(e) => {
        if (!ready()) return;
        e.stopPropagation();
        onPick?.("pusaka:" + item.id);
      }}
    >
      <spriteMaterial map={tex} transparent opacity={0} depthWrite={false} />
      {hover && (
        <Html position={[0, 0.62, 0]} center zIndexRange={[30, 0]} className="gaib-tag">
          {item.pusaka.name} · {item.name}
        </Html>
      )}
    </sprite>
  );
}

function Lemari({ items, onPick, label, active }) {
  const l = useRef(),
    r = useRef(),
    inner = useRef(),
    halo = useRef();
  const kept = useMemo(() => items.filter((i) => i.pusaka?.cutout), [items]);
  const textures = useTexture(kept.map((i) => i.pusaka.cutout));
  // When the doors opened, so each heirloom can wait its turn.
  const open = useRef({ open: false, at: 0 });
  useFrame(({ clock }, dt) => {
    const o = gaib.lemari;
    if (o > 0.5 && !open.current.open) open.current = { open: true, at: clock.elapsedTime };
    if (o < 0.5 && open.current.open) open.current = { open: false, at: clock.elapsedTime };
    if (l.current) l.current.rotation.y = damp(l.current.rotation.y, -o * 1.9, 3, dt);
    if (r.current) r.current.rotation.y = damp(r.current.rotation.y, o * 1.9, 3, dt);
    if (inner.current) inner.current.material.opacity = damp(inner.current.material.opacity, o, 3, dt);
    if (halo.current) halo.current.material.opacity = damp(halo.current.material.opacity, o * 0.32, 2, dt);
  });
  return (
    <group position={[-4.6, 0, -5.0]} rotation-y={Math.PI / 2}>
      <Hot id="lemari" label={label} onPick={onPick} labelY={2.6} active={active}>
        <Shadow size={2.2} position-z={0.2} />
        <Box args={[1.5, 2.2, 0.6]} position-y={1.18} color="#3a1c10" />
        <Box args={[1.7, 0.18, 0.7]} position-y={2.34} color="#2b140b" />
        <Box args={[0.9, 0.22, 0.12]} position={[0, 2.52, 0.2]} color="#4a2616" />
        <mesh ref={inner} position={[0, 1.2, 0.29]}>
          <planeGeometry args={[1.36, 1.9]} />
          <meshBasicMaterial color="#ffc46a" transparent opacity={0} toneMapped={false} />
        </mesh>
        <group ref={l} position={[-0.72, 0, 0.31]}>
          <Box args={[0.71, 1.95, 0.05]} position={[0.36, 1.18, 0]} color="#4a2414" />
          <Box args={[0.5, 0.7, 0.02]} position={[0.36, 1.6, 0.035]} color="#5a2e18" />
          <Box args={[0.5, 0.7, 0.02]} position={[0.36, 0.75, 0.035]} color="#5a2e18" />
        </group>
        <group ref={r} position={[0.72, 0, 0.31]}>
          <Box args={[0.71, 1.95, 0.05]} position={[-0.36, 1.18, 0]} color="#4a2414" />
          <Box args={[0.5, 0.7, 0.02]} position={[-0.36, 1.6, 0.035]} color="#5a2e18" />
          <Box args={[0.5, 0.7, 0.02]} position={[-0.36, 0.75, 0.035]} color="#5a2e18" />
        </group>
      </Hot>
      {kept.map((item, i) => (
        <PusakaFloat key={item.id} item={item} tex={textures[i]} index={i} open={open} onPick={onPick} enabled={active} />
      ))}
      {/* a soft glow behind the grid, so the heirlooms read against the dark wood */}
      <mesh ref={halo} position={[0, 1.56, 0.7]}>
        <planeGeometry args={[2.2, 1.5]} />
        <meshBasicMaterial map={glow()} transparent opacity={0} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

function MejaKitab({ onPick, label, active }) {
  const cover = useRef();
  useFrame((_, dt) => {
    if (cover.current) cover.current.rotation.z = damp(cover.current.rotation.z, gaib.kitab * 2.9, 3, dt);
  });
  return (
    <Hot id="kitab" label={label} onPick={onPick} position={[KITAB[0], 0, KITAB[1]]} labelY={1.0} active={active}>
      <Shadow size={1.6} />
      <Box args={[1.3, 0.08, 0.75]} position-y={0.42} color="#4a2414" />
      {[
        [-0.58, -0.3],
        [0.58, -0.3],
        [-0.58, 0.3],
        [0.58, 0.3],
      ].map(([x, z]) => (
        <Box key={x + "" + z} args={[0.08, 0.4, 0.08]} position={[x, 0.2, z]} color="#2b140b" />
      ))}
      <group position={[0.1, 0.46, 0]} rotation-y={0.15}>
        <Box args={[0.5, 0.07, 0.36]} position-y={0.035} color="#d8c29b" />
        <group ref={cover} position={[-0.25, 0.075, 0]}>
          <Box args={[0.52, 0.02, 0.38]} position={[0.26, 0, 0]} color="#7a2a1e" />
          <mesh position={[0.26, 0.012, 0]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.05, 0.065, 24]} />
            <meshStandardMaterial color="#c99a3d" metalness={0.7} roughness={0.35} />
          </mesh>
        </group>
      </group>
      <Candle position={[-0.45, 0.46, -0.2]} h={0.14} />
    </Hot>
  );
}

// The cauldron over its fire, and the shelf of ingredients.
export const BAHAN = [
  { id: "laravel", color: "#ff5a3c" },
  { id: "filament", color: "#f2b13b" },
  { id: "react", color: "#5ad1ff" },
  { id: "vue", color: "#41d18a" },
  { id: "three", color: "#e8e8f0" },
  { id: "mysql", color: "#3f7bd6" },
];

// The tungku: a clay stove with the fire inside it, its mouth (local +z) open
// in the lower wall, two sticks of firewood poking out; the kuali sits in its
// rim, the whole of it on a flat hearth stone, so no fire touches the floor.
const MOUTH = 1.0; // radians of the lower wall left open
function Tungku({ facing }) {
  const fire = useRef();
  const light = useRef();
  const clay = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5e3422", roughness: 0.95, side: THREE.DoubleSide }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (fire.current) fire.current.children.forEach((f, i) => f.scale.set(1, 1 + Math.sin(t * 9 + i * 2) * 0.25, 1));
    if (light.current) light.current.intensity = 9 * (1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06);
  });
  return (
    <group rotation-y={facing}>
      <mesh position-y={0.015}>
        <cylinderGeometry args={[0.64, 0.66, 0.03, 32]} />
        <meshStandardMaterial color="#3a3430" roughness={0.9} />
      </mesh>
      <mesh position-y={0.17} material={clay}>
        <cylinderGeometry args={[0.5, 0.54, 0.28, 32, 1, true, MOUTH / 2, Math.PI * 2 - MOUTH]} />
      </mesh>
      <mesh position-y={0.4} material={clay}>
        <cylinderGeometry args={[0.46, 0.5, 0.18, 32, 1, true]} />
      </mesh>
      <mesh position-y={0.49} rotation-x={-Math.PI / 2} material={clay}>
        <ringGeometry args={[0.39, 0.46, 32]} />
      </mesh>
      {/* the embers, the flames licking the pot, the firewood */}
      <mesh position-y={0.035} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.42, 24]} />
        <meshBasicMaterial color="#ff5a1a" toneMapped={false} />
      </mesh>
      <group ref={fire} position-y={0.04}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.cos(i * 1.3) * 0.13, 0.13, Math.sin(i * 1.3) * 0.13 + 0.04]}>
            <coneGeometry args={[0.075, 0.27, 7]} />
            <meshBasicMaterial color={i % 2 ? "#ff7a2a" : "#ffc04a"} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {[-0.08, 0.08].map((x, i) => (
        <mesh key={x} position={[x, 0.08, 0.33]} rotation={[Math.PI / 2 - 0.08, 0, i ? -0.12 : 0.12]}>
          <cylinderGeometry args={[0.035, 0.04, 0.75, 8]} />
          <meshStandardMaterial color="#3a2414" roughness={0.9} />
        </mesh>
      ))}
      <sprite position={[0, 0.12, 0.56]} scale={0.45}>
        <spriteMaterial map={glow()} color="#ff8a3a" transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <pointLight ref={light} position={[0, 0.18, 1.0]} color="#ff8a3a" intensity={9} distance={5} decay={2} />
    </group>
  );
}

function Kuali({ onPick, label, labels, ramuan, active }) {
  const liquid = useRef();
  const bubbles = useRef();
  const drops = useRef();
  const lathe = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 0.55;
      pts.push(new THREE.Vector2(Math.sin(a) * 0.42 + 0.02, -Math.cos(a) * 0.36 + 0.36));
    }
    pts.push(new THREE.Vector2(0.4, 0.38));
    return new THREE.LatheGeometry(pts, 28);
  }, []);
  const seeds = useMemo(() => Array.from({ length: 10 }, () => [Math.random() * Math.PI * 2, Math.random() * 0.3, Math.random()]), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (liquid.current) {
      liquid.current.material.color.lerp(gaib.kuali.color, 1 - Math.exp(-dt * 2));
      liquid.current.material.emissive.copy(liquid.current.material.color).multiplyScalar(0.55 + gaib.kuali.boil * 0.5);
      liquid.current.position.y = 0.64 + Math.sin(t * 3) * 0.004;
    }
    if (bubbles.current)
      bubbles.current.children.forEach((b, i) => {
        const [a, r, s] = seeds[i];
        const k = (t * (0.4 + gaib.kuali.boil) + s) % 1;
        b.position.set(Math.cos(a) * r, 0.65 + k * 0.18, Math.sin(a) * r);
        b.scale.setScalar((1 - k) * 0.03 * (0.6 + gaib.kuali.boil));
        b.material.color.copy(liquid.current.material.color);
      });
    // drops in flight from the shelf to the pot
    if (drops.current) {
      drops.current.children.forEach((m, i) => {
        const d = gaib.drops?.[i];
        m.visible = !!d;
        if (!d) return;
        d.t = Math.min(1, d.t + dt * 1.4);
        m.position.lerpVectors(d.from, d.to, d.t);
        m.position.y += Math.sin(d.t * Math.PI) * 0.6;
        m.material.color.set(d.color);
        if (d.t >= 1) gaib.drops.splice(i, 1);
      });
    }
  });
  return (
    <group>
      <Hot id="kuali" label={label} onPick={onPick} position={[KUALI[0], 0, KUALI[1]]} labelY={1.3} active={active && !ramuan}>
        <Shadow size={1.6} />
        {/* its mouth toward the door, so the fire shows from the way in */}
        <Tungku facing={Math.atan2(-KUALI[0], -0.5 - KUALI[1])} />
        <mesh geometry={lathe} position-y={0.3}>
          <meshStandardMaterial color="#1b1715" metalness={0.75} roughness={0.45} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={liquid} rotation-x={-Math.PI / 2} position-y={0.64}>
          <circleGeometry args={[0.39, 28]} />
          <meshStandardMaterial color="#3a7a4a" emissive="#3a7a4a" roughness={0.3} />
        </mesh>
        <group ref={bubbles}>
          {seeds.map((_, i) => (
            <mesh key={i}>
              <sphereGeometry args={[1, 8, 6]} />
              <meshBasicMaterial color="#6f6" transparent opacity={0.8} />
            </mesh>
          ))}
        </group>
      </Hot>
      {/* ingredient shelf on the right wall */}
      <group position={[4.72, 0, KUALI[1]]} rotation-y={-Math.PI / 2}>
        <Box args={[1.6, 0.05, 0.3]} position-y={1.0} color="#3b1f12" />
        <Box args={[1.6, 0.05, 0.3]} position-y={1.5} color="#3b1f12" />
        {BAHAN.map((b, i) => {
          const x = ((i % 3) - 1) * 0.5;
          const y = i < 3 ? 1.03 : 1.53;
          return (
            <Hot key={b.id} id={"bahan:" + b.id} label={ramuan ? labels[b.id] : null} onPick={onPick} position={[x, y, 0]} labelY={0.42} active={active}>
              <mesh position-y={0.11}>
                <cylinderGeometry args={[0.06, 0.07, 0.2, 12]} />
                <meshStandardMaterial color={b.color} emissive={b.color} emissiveIntensity={ramuan ? 0.6 : 0.15} transparent opacity={0.85} roughness={0.15} />
              </mesh>
              <mesh position-y={0.24}>
                <cylinderGeometry args={[0.022, 0.03, 0.07, 8]} />
                <meshStandardMaterial color="#c9b89a" />
              </mesh>
            </Hot>
          );
        })}
      </group>
      <group ref={drops}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} visible={false}>
            <sphereGeometry args={[0.05, 10, 8]} />
            <meshBasicMaterial color="#fff" toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Cermin({ onPick, label, live, active }) {
  return (
    <Hot id="cermin" label={label} onPick={onPick} position={[4.55, 0, -2.0]} rotation-y={-Math.PI / 2} labelY={2.3} active={active}>
      <Shadow size={1.2} />
      <Box args={[0.08, 0.5, 0.08]} position={[-0.32, 0.25, 0]} color="#2b140b" />
      <Box args={[0.08, 0.5, 0.08]} position={[0.32, 0.25, 0]} color="#2b140b" />
      <Box args={[0.8, 0.06, 0.3]} position={[0, 0.03, 0]} color="#2b140b" />
      <group position-y={1.25} scale={[0.55, 0.78, 1]}>
        <mesh>
          <torusGeometry args={[1, 0.07, 10, 48]} />
          <meshStandardMaterial color="#a07a34" metalness={0.85} roughness={0.35} />
        </mesh>
        <mesh position-z={-0.01}>
          <circleGeometry args={[1, 48]} />
          {live ? (
            <MeshReflectorMaterial resolution={512} mirror={1} mixBlur={0} blur={[0, 0]} color="#a09080" metalness={0.4} roughness={0.15} />
          ) : (
            <meshStandardMaterial color="#1d1a1a" metalness={0.9} roughness={0.1} />
          )}
        </mesh>
      </group>
    </Hot>
  );
}

function Lantern({ position }) {
  // swaying a little on its cord, as if something brushed past
  const ref = useRef();
  const seed = useMemo(() => Math.random() * 10, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed;
    if (ref.current) {
      ref.current.rotation.z = Math.sin(t * 0.9) * 0.05 + Math.sin(t * 0.37) * 0.03;
      ref.current.rotation.x = Math.sin(t * 0.7 + 1) * 0.04;
    }
  });
  return (
    <group position={[position[0], position[1] + 0.7, position[2]]} ref={ref}>
      <group position-y={-0.7}>
        <mesh position-y={0.35}>
          <cylinderGeometry args={[0.005, 0.005, 0.7, 4]} />
          <meshBasicMaterial color="#111" />
        </mesh>
        <mesh>
          <octahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial color="#5a2e18" emissive="#ff9a4a" emissiveIntensity={0.6} transparent opacity={0.85} />
        </mesh>
        <Flame light power={8} scale={1.2} position-y={-0.04} />
      </group>
    </group>
  );
}

function Tirai({ onPick, label, active }) {
  const l = useRef(),
    r = useRef();
  const map = useMemo(() => batik([1, 2], "#5a1a14"), []);
  useFrame(({ clock }, dt) => {
    const c = gaib.curtain;
    const sway = Math.sin(clock.elapsedTime * 0.8) * 0.02;
    if (l.current) {
      l.current.scale.x = damp(l.current.scale.x, 1 - c * 0.75, 3, dt);
      l.current.rotation.y = sway;
    }
    if (r.current) {
      r.current.scale.x = damp(r.current.scale.x, 1 - c * 0.75, 3, dt);
      r.current.rotation.y = -sway;
    }
  });
  return (
    <Hot id="tirai" label={label} onPick={onPick} position={[0, 0, -8.02]} labelY={2.6} active={active}>
      <group ref={l} position={[-0.7, 1.15, 0]}>
        <mesh position-x={0.35}>
          <planeGeometry args={[0.72, 2.3, 8, 1]} />
          <meshStandardMaterial map={map} side={THREE.DoubleSide} roughness={0.9} />
        </mesh>
      </group>
      <group ref={r} position={[0.7, 1.15, 0]}>
        <mesh position-x={-0.35}>
          <planeGeometry args={[0.72, 2.3, 8, 1]} />
          <meshStandardMaterial map={map} side={THREE.DoubleSide} roughness={0.9} />
        </mesh>
      </group>
    </Hot>
  );
}

// ───────── The dukun's room ─────────
function RuangDukun() {
  return (
    <group>
      <Sanggar />
      <Altar />
      {/* a key light on the dukun, and a coral rim from behind him */}
      <spotLight position={[0.7, 2.7, -9.4]} target-position={[0, 0.7, -11.55]} angle={0.6} penumbra={0.8} intensity={34} distance={8} decay={2} color="#ffc48a" />
      <pointLight position={[0, 1.4, -12.5]} intensity={7} distance={3.5} decay={2} color="#e05a4e" />
    </group>
  );
}

export default function House({ items, labels, onPick, stage, ramuan }) {
  const inside = stage !== "luar";
  const tamu = inside && stage !== "ruangDukun" && stage !== "masuk";
  return (
    <group>
      <Moon />
      <Yard />
      <Fireflies />
      <Walls />
      <Door onPick={onPick} label={labels.pintu} active={!inside} />
      <Lemari items={items} onPick={onPick} label={labels.lemari} active={tamu} />
      <MejaKitab onPick={onPick} label={labels.kitab} active={tamu} />
      <Kuali onPick={onPick} label={labels.kuali} labels={labels.bahan} ramuan={ramuan} active={tamu} />
      <Cermin onPick={onPick} label={labels.cermin} live={inside && stage !== "ruangDukun"} active={tamu} />
      <Tirai onPick={onPick} label={labels.tirai} active={tamu} />
      {/* the carpet, its corners under the four pillars */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, (SAKA.front + SAKA.back) / 2]}>
        <planeGeometry args={[SAKA.x * 2, SAKA.front - SAKA.back]} />
        <meshStandardMaterial map={batik([1.5, 1.3], "#4a1a12")} roughness={0.95} />
      </mesh>
      <Lantern position={[KITAB[0], 2.55, KITAB[1]]} />
      <Lantern position={[KUALI[0] - 0.4, 2.6, KUALI[1] + 0.6]} />
      <Lantern position={[-2.6, 2.6, -5.0]} />
      {/* warm fill just inside the door, where guests are met, kept low so the
          room stays dark between its lanterns */}
      <pointLight position={[0.3, 2.3, -1.2]} intensity={4.5} distance={6} decay={2} color="#ff9a5a" />
      <Seram aktif={inside && stage !== "ruangDukun"} />
      <RuangDukun />
    </group>
  );
}
