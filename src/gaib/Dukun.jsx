import React, { Suspense, useRef, useState } from "react";
import DukunGlb from "./DukunGlb";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gaib } from "./store";
import { batik, glow } from "./textures";

// Mbah Dukun, seated bersila on a cushion on the floor of his room: the real
// model (public/gaib/dukun.glb, see DukunGlb.jsx) or, without it, the
// stand-in below. Three poses, read from
// gaib.dukun.pose: duduk (breathing, hands on knees), bicara (a hand that
// talks, a nodding head), sihir (both arms raised, hands alight). The real
// avatar will map the same poses onto its Sitting Idle / Sitting Talking /
// spell clips.

const damp = THREE.MathUtils.damp;
const cloth = new THREE.MeshStandardMaterial({ color: "#2a2024", roughness: 0.85 });
const skin = new THREE.MeshStandardMaterial({ color: "#8a5a3e", roughness: 0.7 });

function Arm({ side, armRef }) {
  return (
    <group ref={armRef} position={[side * 0.21, 0.72, 0]}>
      <mesh position-y={-0.13} material={cloth}>
        <capsuleGeometry args={[0.055, 0.2, 4, 8]} />
      </mesh>
      <group position-y={-0.27}>
        <mesh position-y={-0.11} material={cloth}>
          <capsuleGeometry args={[0.045, 0.17, 4, 8]} />
        </mesh>
        <mesh position-y={-0.24} material={skin}>
          <sphereGeometry args={[0.045, 10, 8]} />
        </mesh>
        <sprite position-y={-0.25} scale={0.001}>
          <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#ffb347" />
        </sprite>
      </group>
    </group>
  );
}

// His seat on the floor: a thick cushion of dark maroon cloth.
export const HIPS = 0.2; // the hips' height once he sits on it, metres
function Bantal() {
  return (
    <group position={[0, 0, -0.02]}>
      <mesh position-y={0.05} scale={[1, 0.32, 0.86]}>
        <sphereGeometry args={[0.36, 24, 12]} />
        <meshStandardMaterial color="#3a0a0d" roughness={0.9} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={sx + "" + sz} position={[sx * 0.3, 0.05, sz * 0.24]}>
            <sphereGeometry args={[0.025, 8, 6]} />
            <meshStandardMaterial color="#c99a3d" roughness={0.6} />
          </mesh>
        )),
      )}
    </group>
  );
}

// The real model sits on its cushion, its hips brought down to HIPS once it
// has said where the clip puts them (DukunGlb lays the crossed legs over).
// Ilmu melayang lifts him off it, still cross-legged.
const lift = (t) => (gaib.levitate || 0) * (0.38 + Math.sin(t * 1.3) * 0.04);
function DukunModel() {
  const [seat, setSeat] = useState(null);
  const up = useRef();
  useFrame(({ clock }) => up.current && (up.current.position.y = lift(clock.elapsedTime)));
  return (
    <group position={[0, 0, -11.55]}>
      <Bantal />
      <group ref={up}>
        <group position-y={seat ? HIPS - seat.y : 0} visible={!!seat}>
          <DukunGlb onSeat={(y, z) => setSeat({ y, z })} />
        </group>
      </group>
    </group>
  );
}

export default function Dukun({ glb }) {
  if (glb)
    return (
      <Suspense fallback={<DukunFigure />}>
        <DukunModel />
      </Suspense>
    );
  return <DukunFigure />;
}

function DukunFigure() {
  const body = useRef(),
    head = useRef(),
    l = useRef(),
    r = useRef();
  const sarung = batik([1, 1], "#5a2a14");
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const pose = gaib.dukun.pose;
    const cast = (gaib.dukun.cast = damp(gaib.dukun.cast, pose === "sihir" ? 1 : 0, 3, dt));
    const talk = pose === "bicara" ? 1 : 0;
    body.current.position.y = Math.sin(t * 1.6) * 0.006 + lift(t);
    body.current.rotation.x = -cast * 0.08;
    head.current.rotation.x = damp(head.current.rotation.x, talk * Math.sin(t * 5) * 0.08 - cast * 0.2, 6, dt);
    head.current.rotation.y = damp(head.current.rotation.y, talk * Math.sin(t * 1.3) * 0.15, 4, dt);
    [l, r].forEach((a, i) => {
      const side = i ? 1 : -1;
      const g = a.current;
      // Rest: forearms forward onto the knees.
      const restX = -0.35,
        restZ = side * 0.12;
      const gesture = i === 1 ? talk * (Math.sin(t * 3.1) * 0.25 - 0.5) : 0;
      g.rotation.x = damp(g.rotation.x, restX + gesture - cast * 2.2 + Math.sin(t * 7 + i) * 0.04 * cast, 5, dt);
      g.rotation.z = damp(g.rotation.z, restZ + side * cast * 0.45, 5, dt);
      const fore = g.children[1];
      fore.rotation.x = damp(fore.rotation.x, -1.1 - gesture * 0.6 + cast * 0.6, 5, dt);
      const spark = fore.children[2];
      spark.scale.setScalar(0.001 + cast * (0.45 + Math.sin(t * 13 + i) * 0.08));
      spark.material.color.copy(gaib.mood.flame);
    });
  });
  return (
    <group position={[0, 0, -11.55]}>
      <group ref={body}>
        {/* crossed legs in a batik sarong */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.12, 0.1, 0.16]} rotation={[0, s * 0.5, Math.PI / 2]}>
            <capsuleGeometry args={[0.085, 0.42, 4, 10]} />
            <meshStandardMaterial map={sarung} roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[0, 0.2, 0]} scale={[1.1, 0.5, 0.9]}>
          <sphereGeometry args={[0.23, 14, 10]} />
          <meshStandardMaterial map={sarung} roughness={0.9} />
        </mesh>
        {/* torso in black */}
        <mesh position={[0, 0.52, 0]} material={cloth} scale={[1, 1, 0.75]}>
          <capsuleGeometry args={[0.17, 0.3, 6, 12]} />
        </mesh>
        <Arm side={-1} armRef={l} />
        <Arm side={1} armRef={r} />
        <group ref={head} position={[0, 0.9, 0]}>
          <mesh material={skin}>
            <sphereGeometry args={[0.105, 16, 12]} />
          </mesh>
          {/* udeng: the batik head-wrap */}
          <mesh position-y={0.04} rotation-x={Math.PI / 2} scale={[1, 1, 0.8]}>
            <torusGeometry args={[0.1, 0.035, 8, 20]} />
            <meshStandardMaterial map={sarung} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.075, -0.02]} scale={[1, 0.45, 1]}>
            <sphereGeometry args={[0.1, 12, 8]} />
            <meshStandardMaterial map={sarung} roughness={0.9} />
          </mesh>
          {/* beard */}
          <mesh position={[0, -0.09, 0.05]} scale={[0.7, 1, 0.6]}>
            <coneGeometry args={[0.06, 0.12, 8]} />
            <meshStandardMaterial color="#d8d2c8" roughness={1} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.035, 0.01, 0.095]}>
              <sphereGeometry args={[0.011, 8, 6]} />
              <meshBasicMaterial color="#120806" />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}
