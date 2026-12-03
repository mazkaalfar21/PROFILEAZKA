import React, { Suspense, forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import gsap from "gsap";
import * as THREE from "three";
import House from "./House";
import { KITAB, KUALI, SAKA } from "./nav";
import Cat from "./Cat";
import Dukun from "./Dukun";
import { Mantra, SpellFX } from "./Magic";
import { Motes, Petir } from "./Spells";
import { Khodam } from "./Naga";
import Racik from "./Racik";
import { camFor, STAGES } from "./tour";
import { gaib } from "./store";

// The canvas of the dunia gaib: night yard, the house, the cat, the dukun,
// and a camera that travels between the tour's stops on rails.

const damp = THREE.MathUtils.damp;

// The camera walks between stops; when a move crosses the front wall or the
// curtain it goes through the doorway rather than the wall.
function railPoints(from, to) {
  const pts = [];
  const cross = (z) => (from.z - z) * (to.z - z) < 0;
  const via = [];
  if (cross(0.05)) via.push(new THREE.Vector3(0, 1.55, 0.05));
  if (cross(-8)) via.push(new THREE.Vector3(0, 1.4, -8));
  if (to.z < from.z) via.sort((a, b) => b.z - a.z);
  else via.sort((a, b) => a.z - b.z);
  pts.push(...via, to);
  return pts;
}

function CameraRig({ stage, start }) {
  const { camera, size } = useThree();
  const aspect = size.width / size.height;
  const cur = useRef(null);
  if (!cur.current) {
    const { pos, target } = camFor(start, aspect);
    cur.current = { pos, target, look: target.clone() };
  }
  const tl = useRef();
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const settled = useRef(gaib.camSettle || 0);
  useEffect(() => {
    gaib.camera = camera;
    camera.fov = lens(stageRef.current);
    camera.updateProjectionMatrix();
  }, [aspect]);
  // A stage may widen the lens (the dukun's tall room), eased in and out.
  const lens = (s) => (aspect < 1 ? 64 : 50) + (STAGES[s]?.wide || 0);
  // Travel to a stage's stop, through doorways rather than walls.
  const travel = (to) => {
    const c = cur.current;
    const { pos, target } = camFor(to, aspect);
    tl.current?.kill();
    if (gaib.reduced) {
      c.pos.copy(pos);
      c.target.copy(target);
      return;
    }
    const legs = railPoints(c.pos, pos);
    const t = gsap.timeline();
    const total = legs.reduce((d, p, i) => d + p.distanceTo(i ? legs[i - 1] : c.pos), 0);
    let prev = c.pos.clone();
    legs.forEach((p, i) => {
      const d = p.distanceTo(prev);
      const dur = Math.max(0.5, Math.min(3.2, (d / Math.max(total, 0.001)) * Math.min(4.2, 1.2 + total * 0.22)));
      t.to(c.pos, { x: p.x, y: p.y, z: p.z, duration: dur, ease: legs.length === 1 ? "power2.inOut" : i === 0 ? "power2.in" : i === legs.length - 1 ? "power2.out" : "none" });
      prev = p;
    });
    t.to(c.target, { x: target.x, y: target.y, z: target.z, duration: t.duration(), ease: "power2.inOut" }, 0);
    tl.current = t;
  };
  // While the cat leads the way (gaib.follow), the camera walks behind it;
  // when it arrives (gaib.camSettle ticks), the camera goes to the stop.
  useEffect(() => {
    if (!gaib.follow) travel(stage);
    return () => tl.current?.kill();
  }, [stage, aspect]);
  useFrame((_, dt) => {
    const c = cur.current;
    const fov = damp(camera.fov, lens(stageRef.current), 2.5, dt);
    if (Math.abs(fov - camera.fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    // Dev only: a fixed camera for inspecting motion (scripts/.jalan-dekat).
    if (import.meta.env.DEV && gaib._camOverride) {
      tl.current?.kill();
      c.pos.set(...gaib._camOverride.pos);
      c.target.set(...gaib._camOverride.target);
      c.look.copy(c.target);
      camera.position.copy(c.pos);
      camera.lookAt(c.target);
      return;
    }
    if ((gaib.camSettle || 0) !== settled.current) {
      settled.current = gaib.camSettle || 0;
      travel(stageRef.current);
    }
    if (gaib.follow && !gaib.reduced) {
      tl.current?.kill();
      const h = gaib.cat.heading;
      const fx = Math.sin(h),
        fz = Math.cos(h);
      // behind the cat and a little to its right, inside the front room
      const px = THREE.MathUtils.clamp(gaib.cat.x - fx * 1.75 + fz * 0.55, -4.4, 4.4);
      const pz = THREE.MathUtils.clamp(gaib.cat.z - fz * 1.75 - fx * 0.55, -7.5, -0.35);
      c.pos.x = damp(c.pos.x, px, 1.5, dt);
      c.pos.y = damp(c.pos.y, 1.15, 1.5, dt);
      c.pos.z = damp(c.pos.z, pz, 1.5, dt);
      c.target.x = damp(c.target.x, gaib.cat.x + fx * 0.8, 3, dt);
      c.target.y = damp(c.target.y, 0.28, 3, dt);
      c.target.z = damp(c.target.z, gaib.cat.z + fz * 0.8, 3, dt);
    }
    const sway = gaib.reduced ? 0 : 1;
    const sh = (gaib.shake || 0) * 0.025 * sway;
    camera.position.set(
      c.pos.x + gaib.pointer.x * 0.06 * sway + (Math.random() - 0.5) * sh,
      c.pos.y + gaib.pointer.y * 0.03 * sway + (Math.random() - 0.5) * sh,
      c.pos.z + (Math.random() - 0.5) * sh,
    );
    c.look.set(
      damp(c.look.x, c.target.x + gaib.pointer.x * 0.25 * sway, 6, dt),
      damp(c.look.y, c.target.y + gaib.pointer.y * 0.12 * sway, 6, dt),
      damp(c.look.z, c.target.z, 6, dt),
    );
    camera.lookAt(c.look);
  });
  return null;
}

// Fog and sky: thicker outside, the dukun room takes the mood's colour.
function Air({ stage }) {
  const { scene } = useThree();
  const fog = useRef(new THREE.FogExp2("#07060b", 0.03));
  useLayoutEffect(() => {
    scene.fog = fog.current;
    scene.background = new THREE.Color("#05040a");
  }, []);
  const outside = new THREE.Color("#0a0912");
  const amb = useRef();
  useFrame((_, dt) => {
    // Indoors the lamps' warmth fills the room a little; outside it is night.
    if (amb.current) amb.current.intensity = damp(amb.current.intensity, stage === "luar" ? 0.12 : 0.5, 2, dt);
    const f = fog.current;
    const want = stage === "luar" ? 0.035 : stage === "ruangDukun" ? 0.06 : 0.025;
    f.density = damp(f.density, want, 2, dt);
    f.color.lerp(stage === "ruangDukun" ? gaib.mood.fog : outside, 1 - Math.exp(-dt * 2));
    scene.background.copy(f.color);
  });
  return <ambientLight ref={amb} intensity={0.12} color="#ffcf9a" />;
}

// A ball of yarn: thrown from the camera, bounces, rolls, and stops; then the
// cat goes for it. It bounces off the pillars and the cauldron ([x, z, radius]
// with the ball's own radius) and off the kitab's table.
const ROUND = [
  ...[-1, 1].flatMap((s) => [SAKA.front, SAKA.back].map((z) => [s * SAKA.x, z, 0.25])),
  [KUALI[0], KUALI[1], 0.62],
];
const Ball = forwardRef(function Ball({ onRest }, ref) {
  const mesh = useRef();
  useFrame((_, rawDt) => {
    const b = gaib.ball;
    if (!mesh.current) return;
    mesh.current.visible = !!b;
    if (!b) return;
    const dt = Math.min(rawDt, 0.04);
    if (!b.rest) {
      b.vel.y -= 9.8 * dt;
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y < 0.06) {
        b.pos.y = 0.06;
        b.vel.y = Math.abs(b.vel.y) * 0.45;
        b.vel.x *= 0.82;
        b.vel.z *= 0.82;
      }
      // the front room's walls
      if (Math.abs(b.pos.x) > 4.6) (b.pos.x = Math.sign(b.pos.x) * 4.6), (b.vel.x *= -0.5);
      if (b.pos.z > -0.4) (b.pos.z = -0.4), (b.vel.z *= -0.5);
      if (b.pos.z < -7.6) (b.pos.z = -7.6), (b.vel.z *= -0.5);
      // and what stands in the room: the pillars, the cauldron, the table
      for (const [x, z, r] of ROUND) {
        const dx = b.pos.x - x,
          dz = b.pos.z - z,
          d = Math.hypot(dx, dz);
        if (d < r && d > 1e-4) {
          const nx = dx / d,
            nz = dz / d,
            vn = b.vel.x * nx + b.vel.z * nz;
          b.pos.x = x + nx * r;
          b.pos.z = z + nz * r;
          if (vn < 0) (b.vel.x -= 1.5 * vn * nx), (b.vel.z -= 1.5 * vn * nz);
        }
      }
      const tx = b.pos.x - KITAB[0],
        tz = b.pos.z - KITAB[1];
      if (b.pos.y < 0.52 && Math.abs(tx) < 0.71 && Math.abs(tz) < 0.44) {
        if (0.71 - Math.abs(tx) < 0.44 - Math.abs(tz)) (b.pos.x = KITAB[0] + Math.sign(tx) * 0.71), (b.vel.x = Math.abs(b.vel.x) * 0.5 * Math.sign(tx));
        else (b.pos.z = KITAB[1] + Math.sign(tz) * 0.44), (b.vel.z = Math.abs(b.vel.z) * 0.5 * Math.sign(tz));
      }
      mesh.current.rotation.x += b.vel.z * dt * 8;
      mesh.current.rotation.z -= b.vel.x * dt * 8;
      if (b.pos.y <= 0.061 && Math.hypot(b.vel.x, b.vel.z) < 0.08 && Math.abs(b.vel.y) < 0.3) {
        b.rest = true;
        onRest?.(b.pos.x, b.pos.z);
      }
    }
    mesh.current.position.copy(b.pos);
  });
  return (
    <mesh ref={mesh} visible={false}>
      <sphereGeometry args={[0.06, 16, 12]} />
      <meshStandardMaterial color="#c0392b" roughness={0.95} />
    </mesh>
  );
});

function Pointer() {
  useEffect(() => {
    const move = (e) => gaib.pointer.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);
  return null;
}

export default function World({ stage, start, items, labels, onPick, catRef, onPet, onPoke, onBallRest, ramuan, spell, onFail, onReady, models = [] }) {
  const [dpr, setDpr] = useState(Math.min(devicePixelRatio, innerWidth < 700 ? 1.5 : 1.75));
  const mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return (
    <Canvas
      className="gaib-canvas"
      camera={{ fov: 50, near: 0.05, far: 120 }}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl, scene }) => {
        if (import.meta.env.DEV) Object.assign(gaib, { _scene: scene, _gl: gl });
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.15;
        gl.domElement.addEventListener("webglcontextlost", () => mounted.current && onFail?.());
        requestAnimationFrame(() => onReady?.());
      }}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <Pointer />
      <Air stage={stage} />
      <CameraRig stage={stage} start={start} />
      <hemisphereLight args={["#34406a", "#120c08", 0.7]} />
      <directionalLight position={[-8, 12, 8]} intensity={1.1} color="#9fb2ff" />
      <Suspense fallback={null}>
        <House items={items} labels={labels} onPick={onPick} stage={stage} ramuan={ramuan} />
        <Cat ref={catRef} onPet={onPet} onPoke={onPoke} glb={models.includes("kucing")} />
        <Dukun glb={models.includes("dukun")} />
        <SpellFX />
        <Mantra spell={spell} />
        <Petir />
        <Khodam />
        <Motes />
        <Racik />
        <Ball onRest={onBallRest} />
      </Suspense>
    </Canvas>
  );
}
