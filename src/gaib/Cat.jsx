import React, { forwardRef, Suspense, useImperativeHandle, useMemo, useRef } from "react";
import CatGlb from "./CatGlb";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { curveTo, NODES } from "./nav";
import { gaib } from "./store";
import { blob } from "./textures";

// Si Ireng, the black cat, built in code until a real animated model arrives
// (assets-src/gaib/README.md).
//
// The body is one smooth loft along the spine (deep chest, slim waist, round
// haunches, a slight arch to the back), the tail one skinned tube bent by a
// chain of bones, the legs tapered with heavy thighs behind, and a head with
// cheeks, muzzle, almond eyes with slit pupils, ears and whiskers. The fur is
// a sheen material, so the black reads soft and catches light at its edges.
//
// It moves like a cat, not a token:
// - It walks smooth curves through the room graph (nav.js), easing in,
//   slowing in tight turns and easing out before it stops.
// - The gait is a lateral-sequence walk (left hind, left fore, right hind,
//   right fore, a quarter cycle apart) that advances with the ground actually
//   covered, so the paws never skate.
// - Arriving, it turns on the spot with small steps, then sits: rump down,
//   front legs straight, tail curled round on the floor.
// - Its head follows the camera; held down it purrs (eyes shut, a tremble).
//
// With a real model (public/gaib/kucing.glb listed in public/gaib/manifest.json)
// the same walking brain drives it instead (src/gaib/CatGlb.jsx): `glb` swaps
// the body, everything above stays.

const STRIDE = 0.34; // metres per gait cycle
const VMAX = 0.85; // m/s, an unhurried cat
const ACCEL = 0.7; // gentle starts and stops
const HIP_H = 0.24;
const SIT_PITCH = 0.75;
const OFFSETS = [0, 0.25, 0.5, 0.75]; // LH, LF, RH, RF
const LEGS = [
  // [x, z along the body, front?]
  [0.04, 0, false],
  [0.03, 0.29, true],
  [-0.04, 0, false],
  [-0.03, 0.29, true],
];
const damp = THREE.MathUtils.damp;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const gauss = (t, m, s) => Math.exp(-((t - m) ** 2) / (2 * s * s));

const fur = new THREE.MeshPhysicalMaterial({
  color: "#151113",
  roughness: 0.78,
  sheen: 1,
  sheenRoughness: 0.45,
  sheenColor: new THREE.Color("#8a6656"),
});
const pad = new THREE.MeshStandardMaterial({ color: "#2a1a1c", roughness: 0.6 });
const innerEar = new THREE.MeshStandardMaterial({ color: "#3b2326", roughness: 0.8 });

// The torso: rings along the spine from rump (t = 0) to chest (t = 1).
function bodyGeometry() {
  const SEG = 34,
    RING = 18;
  const pos = [];
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    const z = -0.085 + t * 0.47;
    // rounded ends
    const cap = Math.sqrt(Math.sin(Math.min(1, t / 0.13) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - t) / 0.16) * (Math.PI / 2)));
    const w = (0.056 + 0.016 * gauss(t, 0.2, 0.13) + 0.024 * gauss(t, 0.82, 0.12) - 0.008 * gauss(t, 0.5, 0.12)) * cap;
    const hUp = (0.054 + 0.01 * gauss(t, 0.2, 0.14) + 0.012 * gauss(t, 0.78, 0.14)) * cap;
    const hDown = (0.054 + 0.022 * gauss(t, 0.82, 0.12) - 0.014 * gauss(t, 0.45, 0.14)) * cap;
    const cy = 0.012 * Math.sin(t * Math.PI) + 0.012 * gauss(t, 0.85, 0.12); // a gentle arch
    for (let j = 0; j <= RING; j++) {
      const a = (j / RING) * Math.PI * 2;
      const s = Math.sin(a);
      pos.push(Math.cos(a) * w, cy + s * (s > 0 ? hUp : hDown), z);
    }
  }
  const idx = [];
  for (let i = 0; i < SEG; i++)
    for (let j = 0; j < RING; j++) {
      const a = i * (RING + 1) + j,
        b = a + RING + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The tail: one tapered tube skinned to a chain of bones.
const TAIL_N = 9,
  TAIL_L = 0.042;
function tailRig() {
  const len = TAIL_N * TAIL_L;
  const geo = new THREE.CylinderGeometry(0.0055, 0.0145, len, 10, TAIL_N * 3, false);
  geo.translate(0, len / 2, 0);
  const p = geo.attributes.position;
  const si = [],
    sw = [];
  for (let i = 0; i < p.count; i++) {
    const f = p.getY(i) / TAIL_L;
    const b = Math.min(TAIL_N - 1, Math.floor(f));
    const k = Math.min(1, f - b);
    si.push(b, Math.min(TAIL_N - 1, b + 1), 0, 0);
    sw.push(1 - k * 0.5, k * 0.5, 0, 0);
  }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  const bones = [];
  for (let i = 0; i < TAIL_N; i++) {
    const b = new THREE.Bone();
    b.position.y = i === 0 ? 0 : TAIL_L;
    if (i) bones[i - 1].add(b);
    bones.push(b);
  }
  const mesh = new THREE.SkinnedMesh(geo, fur);
  mesh.add(bones[0]);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 8, 6), fur);
  tip.position.y = TAIL_L;
  bones[TAIL_N - 1].add(tip);
  return { mesh, bones };
}

const Tapered = ({ r1, r2, h, y = -h / 2, material = fur, ...p }) => (
  <mesh position-y={y} material={material} {...p}>
    <cylinderGeometry args={[r1, r2, h, 10]} />
  </mesh>
);

function Leg({ legRef, front }) {
  // Front: shoulder → elbow → paw. Hind: thigh → hock → paw. The upper
  // segment flares into the body and the joints are no wider than the limb,
  // so nothing reads as a hinge.
  return (
    <group ref={legRef}>
      <mesh position-y={0.012} scale={[1, 1.6, 1.2]} material={fur}>
        <sphereGeometry args={[front ? 0.022 : 0.027, 12, 10]} />
      </mesh>
      {front ? <Tapered r1={0.022} r2={0.0145} h={0.125} /> : <Tapered r1={0.028} r2={0.0145} h={0.125} />}
      <group position-y={-0.125}>
        <mesh material={fur}>
          <sphereGeometry args={[0.0145, 10, 8]} />
        </mesh>
        <Tapered r1={0.014} r2={0.0115} h={0.105} />
        <mesh position={[0, -0.108, 0.01]} scale={[1, 0.55, 1.4]} material={fur}>
          <sphereGeometry args={[0.0165, 12, 8]} />
        </mesh>
        <mesh position={[0, -0.115, 0.012]} scale={[0.9, 0.25, 1.2]} material={pad}>
          <sphereGeometry args={[0.0155, 10, 6]} />
        </mesh>
      </group>
    </group>
  );
}

function Head({ headRef, eyesRef, pupilsRef }) {
  const whiskers = useMemo(() => {
    const pts = [];
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++) {
        pts.push(sx * 0.016, -0.026 + k * 0.004, 0.058);
        pts.push(sx * (0.075 + k * 0.006), -0.034 + k * 0.012, 0.05 - k * 0.004);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  return (
    <group ref={headRef} position={[0, 0.108, 0.385]}>
      {/* cranium, cheeks, muzzle, chin */}
      <mesh scale={[1.1, 0.92, 1]} material={fur}>
        <sphereGeometry args={[0.05, 24, 18]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * 0.024, -0.02, 0.014]} scale={[1, 0.85, 0.95]} material={fur}>
          <sphereGeometry args={[0.031, 16, 12]} />
        </mesh>
      ))}
      <mesh position={[0, -0.027, 0.045]} scale={[1.35, 0.85, 1]} material={fur}>
        <sphereGeometry args={[0.02, 14, 10]} />
      </mesh>
      <mesh position={[0, -0.04, 0.035]} material={fur}>
        <sphereGeometry args={[0.014, 10, 8]} />
      </mesh>
      <mesh position={[0, -0.013, 0.062]} scale={[1.3, 0.7, 0.8]} material={pad}>
        <sphereGeometry args={[0.008, 10, 8]} />
      </mesh>
      {/* ears */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 0.031, 0.046, -0.006]} rotation={[-0.12, sx * 0.2, -sx * 0.32]}>
          <mesh position-y={0.02} scale={[1, 1, 0.45]} material={fur}>
            <coneGeometry args={[0.024, 0.05, 4]} />
          </mesh>
          <mesh position={[0, 0.017, 0.006]} scale={[1, 1, 0.3]} material={innerEar}>
            <coneGeometry args={[0.015, 0.034, 4]} />
          </mesh>
        </group>
      ))}
      {/* almond eyes with slit pupils */}
      <group ref={eyesRef} position={[0, 0.004, 0.042]}>
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * 0.0215, 0, 0]} rotation-z={sx * 0.18}>
            <mesh scale={[1.25, 0.82, 0.55]}>
              <sphereGeometry args={[0.0115, 16, 12]} />
              <meshBasicMaterial color="#e4a23a" toneMapped={false} />
            </mesh>
            <mesh position={[0.003 * sx, 0.003, 0.006]} scale={[0.4, 0.3, 0.2]}>
              <sphereGeometry args={[0.006, 8, 6]} />
              <meshBasicMaterial color="#fff6e0" toneMapped={false} />
            </mesh>
          </group>
        ))}
        <group ref={pupilsRef}>
          {[-1, 1].map((sx) => (
            <mesh key={sx} position={[sx * 0.0215, 0, 0.0035]} scale={[0.26, 0.82, 0.5]}>
              <sphereGeometry args={[0.0115, 10, 8]} />
              <meshBasicMaterial color="#090405" />
            </mesh>
          ))}
        </group>
      </group>
      <lineSegments geometry={whiskers}>
        <lineBasicMaterial color="#d8cfc2" transparent opacity={0.5} />
      </lineSegments>
    </group>
  );
}

const Cat = forwardRef(function Cat({ onPet, onPoke, glb }, ref) {
  const model = useRef(null); // the real cat's clip driver, once loaded
  const root = useRef();
  const pivot = useRef();
  const head = useRef();
  const eyes = useRef();
  const pupils = useRef();
  const shadow = useRef();
  const legs = [useRef(), useRef(), useRef(), useRef()];
  const body = useMemo(bodyGeometry, []);
  const tail = useMemo(tailRig, []);
  const s = useRef({
    curve: null,
    s: 0,
    L: 0,
    v: 0,
    face: "camera",
    phase: 0,
    walk: 0,
    sit: 1,
    sitWant: 1,
    yaw: gaib.cat.heading,
    still: 0,
    cb: null,
    pet: 0,
    petTimer: 0,
    petted: false,
  }).current;
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), t: new THREE.Vector3(), m: new THREE.Matrix4() }), []);

  useImperativeHandle(ref, () => ({
    // Walk to a node name or a floor point [x, z]; then face `face`
    // ("camera" or [x, z]) and sit. `cb` runs on arrival.
    walkTo(to, face = "camera", cb) {
      s.curve = curveTo(gaib.cat.x, gaib.cat.z, to);
      s.L = s.curve.getLength();
      s.s = 0;
      s.face = face;
      s.cb = cb || null;
      s.still = 0;
      s.sitWant = 0;
      // Already there: get up, turn round to face, sit again (then cb).
      if (s.L < 0.05) s.curve = null;
    },
    place(to, yaw = Math.PI) {
      const [x, z] = typeof to === "string" ? NODES[to] : to;
      gaib.cat.x = x;
      gaib.cat.z = z;
      s.curve = null;
      s.yaw = yaw;
      s.sit = s.sitWant = 1;
    },
    get walking() {
      return !!s.curve;
    },
  }));

  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const c = gaib.cat;
    let turning = 0;
    if (s.curve) {
      // Stand up before setting off.
      if (s.sit > 0.12) {
        s.sitWant = 0;
      } else {
        const remaining = s.L - s.s;
        const u = Math.min(1, s.s / s.L);
        const t1 = s.curve.getTangentAt(u, tmp.v);
        const t2 = s.curve.getTangentAt(Math.min(1, u + 0.06), tmp.t);
        const bend = t1.angleTo(t2);
        // A real model's walk clip sets how fast the cat may go.
        const vmax = model.current?.vmax ?? VMAX;
        let want = Math.min(vmax, Math.sqrt(2 * ACCEL * Math.max(0, remaining)) + 0.04);
        want *= THREE.MathUtils.clamp(1 - bend * 1.6, 0.35, 1);
        s.v = damp(s.v, want, 2, dt);
        s.s = Math.min(s.L, s.s + s.v * dt);
        const p = s.curve.getPointAt(s.s / s.L);
        c.x = p.x;
        c.z = p.z;
        // Steer toward the path a little ahead, so turns start before the
        // corner, and look further ahead still.
        const ahead = Math.min(0.999, (s.s + 0.12) / s.L);
        const tan = s.curve.getTangentAt(ahead, tmp.v);
        const dy = wrap(Math.atan2(tan.x, tan.z) - s.yaw);
        s.yaw += dy * (1 - Math.exp(-dt * 3.5));
        const far = s.curve.getPointAt(Math.min(1, (s.s + 0.6) / s.L), tmp.t);
        s.aheadYaw = wrap(Math.atan2(far.x - c.x, far.z - c.z) - s.yaw);
        if (remaining < 0.01) {
          s.curve = null;
          s.v = 0;
          s.still = 0;
        }
      }
    } else {
      s.v = damp(s.v, 0, 6, dt);
      // Face what we were asked to face, with little steps.
      const fx = s.face === "camera" ? camera.position.x : s.face?.[0];
      const fz = s.face === "camera" ? camera.position.z : s.face?.[1];
      let off = 0;
      if (fx !== undefined && s.sit < 0.5) {
        const dy = wrap(Math.atan2(fx - c.x, fz - c.z) - s.yaw);
        const step = dy * (1 - Math.exp(-dt * 2.2));
        s.yaw += step;
        turning = Math.abs(step) / dt;
        off = Math.abs(dy);
      }
      s.still += dt;
      // Sit only once fully up and turned round.
      if (s.still > 0.6 && s.sit < 0.3 && off < 0.12 && turning < 0.3 && !s.sitWant) {
        s.sitWant = 1;
        if (s.cb) {
          const cb = s.cb;
          s.cb = null;
          cb();
        }
      }
    }
    if (!model.current) s.sit = damp(s.sit, s.sitWant, 3.2, dt);
    // How fast it is turning, smoothed, for the lean and the stepping.
    s.yawRate = damp(s.yawRate || 0, wrap(s.yaw - (s.lastYaw ?? s.yaw)) / Math.max(dt, 1e-4), 6, dt);
    s.lastYaw = s.yaw;
    if (!s.curve) s.aheadYaw = damp(s.aheadYaw || 0, 0, 3, dt);
    c.heading = s.yaw;
    c.sit = s.sit;

    // Gait: the cycle advances with ground covered (or small turning steps).
    s.phase += (s.v * dt) / STRIDE + turning * dt * 0.18;
    const moving = THREE.MathUtils.clamp(s.v / 0.35 + turning * 0.4, 0, 1);
    s.walk = damp(s.walk, moving, 6, dt);
    const w = s.walk * (1 - s.sit);
    const t = clock.elapsedTime;
    s.pet = damp(s.pet, c.petting ? 1 : 0, 6, dt);

    // Afloat too when Ilmu melayang catches it in the dukun's room.
    root.current.position.set(c.x, c.z < -8.3 ? (gaib.levitate || 0) * (0.5 + Math.sin(performance.now() / 700) * 0.04) : 0, c.z);
    root.current.rotation.y = s.yaw;
    if (shadow.current) shadow.current.position.set(c.x, 0.005, c.z);

    // The real cat: hand speed, sitting and gaze to its clips, and stop.
    if (model.current) {
      tmp.m.copy(root.current.matrixWorld).invert();
      const local = tmp.t.copy(camera.position).applyMatrix4(tmp.m);
      // Walking it looks where it is going; standing, at the guest.
      const look = (1 - s.walk) * 0.8;
      const way = THREE.MathUtils.clamp(s.aheadYaw || 0, -0.7, 0.7) * 0.85 * s.walk;
      s.sit = model.current.step(dt, {
        sitWant: s.sitWant,
        v: s.v,
        walk: s.walk,
        pet: s.pet,
        turnRate: s.yawRate,
        lookYaw: THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.9, 0.9) * look + way,
        lookPitch: THREE.MathUtils.clamp(Math.atan2(local.y - 0.3, Math.hypot(local.x, local.z)), -0.4, 0.5) * look,
      });
      return;
    }

    // Body: a dip at each footfall, a little roll, breathing when still.
    const bob = Math.abs(Math.sin(s.phase * Math.PI * 2)) * 0.01 * w;
    const breath = Math.sin(t * 2.2) * 0.003 * (1 - w);
    const tremble = s.pet * Math.sin(t * 160) * 0.002;
    pivot.current.position.set(tremble, HIP_H - s.sit * 0.13 + bob + breath, 0);
    pivot.current.rotation.x = -SIT_PITCH * s.sit;
    pivot.current.rotation.z = Math.sin(s.phase * Math.PI * 2) * 0.025 * w;

    legs.forEach((lr, i) => {
      const leg = lr.current;
      if (!leg) return;
      const front = LEGS[i][2];
      const ph = (s.phase + OFFSETS[i]) * Math.PI * 2;
      const swing = Math.sin(ph) * 0.48 * w;
      const lift = Math.max(0, Math.cos(ph)) * w;
      const knee = leg.children[1];
      if (front) {
        // Straight down while sitting (undo the body's pitch).
        leg.rotation.x = swing + SIT_PITCH * s.sit;
        knee.rotation.x = -lift * 0.95;
        leg.scale.y = 1 + s.sit * 0.22;
      } else {
        // Thigh forward and hock flat under the rump to sit.
        leg.rotation.x = swing - s.sit * 1.05;
        knee.rotation.x = lift * 0.85 + s.sit * 2.15;
      }
    });

    // Head: counter the body's pitch, look at the camera.
    tmp.m.copy(root.current.matrixWorld).invert();
    const local = tmp.t.copy(camera.position).applyMatrix4(tmp.m);
    const look = 1 - w * 0.7;
    const yawL = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -1, 1) * look;
    const pitchL = THREE.MathUtils.clamp(Math.atan2(local.y - 0.4, Math.hypot(local.x, local.z)), -0.5, 0.6) * look;
    head.current.rotation.y = damp(head.current.rotation.y, yawL, 4, dt);
    head.current.rotation.x = damp(head.current.rotation.x, SIT_PITCH * s.sit - pitchL + Math.sin(s.phase * Math.PI * 4) * 0.03 * w, 4, dt);
    head.current.rotation.z = damp(head.current.rotation.z, s.pet * 0.25, 3, dt);
    const blink = t % 4.3 < 0.12 ? 0.12 : 1;
    eyes.current.scale.y = damp(eyes.current.scale.y, Math.min(blink, 1 - s.pet * 0.88), 18, dt);
    // Pupils narrow slits in light, wider when the cat is curious (still).
    for (const p of pupils.current.children) p.scale.x = damp(p.scale.x, 0.26 * (1 + (1 - w) * 0.5), 2, dt);

    // Tail: high with a hooked tip when walking, round on the floor when
    // sitting, slow and loose when petted.
    tail.bones.forEach((b, i) => {
      const k = i / (TAIL_N - 1);
      const sway = Math.sin(t * (1.7 - s.pet * 0.9) - i * 0.55) * (0.06 + 0.05 * w + 0.03 * s.pet);
      const standX = i === 0 ? 1.05 : k > 0.7 ? -0.28 : 0.04;
      const sitX = i === 0 ? -0.55 : i < 3 ? -0.08 : 0.02;
      b.rotation.x = standX * (1 - s.sit) + sitX * s.sit;
      b.rotation.z = sway * (1 - s.sit * 0.6) + s.sit * (i === 0 ? 0.2 : 0.3) + (s.sit && k > 0.8 ? Math.sin(t * 2.3) * 0.15 : 0);
    });
  });

  // Petting is a long press; a short click is a poke (it talks).
  const down = (e) => {
    e.stopPropagation();
    clearTimeout(s.petTimer);
    s.petted = false;
    s.petTimer = setTimeout(() => {
      s.petted = true;
      gaib.cat.petting = true;
      onPet?.(true);
    }, 420);
  };
  const up = (e) => {
    e?.stopPropagation?.();
    clearTimeout(s.petTimer);
    if (gaib.cat.petting) {
      gaib.cat.petting = false;
      onPet?.(false);
    }
  };

  return (
    <group>
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.45, 0.7]} />
        <meshBasicMaterial map={blob()} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <group ref={root}>
        {glb && (
          <Suspense fallback={null}>
            <CatGlb api={model} />
          </Suspense>
        )}
        <group ref={pivot} visible={!glb}>
          <mesh geometry={body} material={fur} />
          {/* thighs, sunk into the body so the hindquarters read round, not lumpy */}
          {[-1, 1].map((sx) => (
            <mesh key={sx} position={[sx * 0.028, -0.006, 0.012]} scale={[0.6, 0.95, 1.12]} material={fur}>
              <sphereGeometry args={[0.048, 16, 12]} />
            </mesh>
          ))}
          {/* neck */}
          <mesh position={[0, 0.07, 0.345]} rotation-x={0.95} material={fur}>
            <cylinderGeometry args={[0.04, 0.052, 0.085, 16]} />
          </mesh>
          {LEGS.map(([x, z, front], i) => (
            <group key={i} position={[x, front ? -0.005 : -0.01, z]}>
              <Leg legRef={legs[i]} front={front} />
            </group>
          ))}
          <Head headRef={head} eyesRef={eyes} pupilsRef={pupils} />
          {/* tail from the rump, pointing back */}
          <group position={[0, 0.03, -0.075]} rotation-x={-Math.PI / 2}>
            <primitive object={tail.mesh} />
          </group>
        </group>
        {/* touch target */}
        <mesh
          position={[0, 0.22, 0.12]}
          visible={false}
          onPointerDown={down}
          onPointerUp={up}
          onPointerOut={(e) => {
            up(e);
            document.body.style.cursor = "";
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "grab";
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (!s.petted) onPoke?.();
            s.petted = false;
          }}
        >
          <boxGeometry args={[0.3, 0.46, 0.7]} />
        </mesh>
      </group>
    </group>
  );
});

export default Cat;
