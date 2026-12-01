import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { asset } from "../asset";
import { gaib } from "./store";
import { glow } from "./textures";

// Mbah Dukun as a real model (public/gaib/dukun.glb): the Parameswara
// Chronicles sorcerer, rigged in Mixamo, sitting on his amben. The model has
// one clip (sitting idle); everything else is laid over it on the Mixamo bones
// with two-bone IK, so his elbows bend and his hands go where the moment needs:
//
// - at rest he breathes with the clip and now and then looks at the guest;
// - talking (gaib.dukun.pose "bicara"), his right hand opens and moves with
//   the words while his head nods;
// - a spell (gaib.dukun.spell = { kind, t0 }) is a four-beat performance, see
//   SPELL: gather (hands meet before his chest), charge (they circle an orb of
//   light that swells between them), release (both arms fling up), fall (they
//   settle back into the clip). The orb's position goes to gaib.dukun.orb for
//   the effects (Magic.jsx), the hands' to gaib.dukun.hands.
export const DUKUN_GLB = {
  url: () => asset("/gaib/dukun.glb"),
  height: 1.66, // standing height of the bind pose, metres
  credit: {
    what: "Mbah Dukun",
    name: "Parameswara Chronicles: Sorcerer Sitting",
    by: "Dr Helmi Norman",
    url: "https://sketchfab.com/3d-models/parameswara-chronicles-sorcerer-sitting-d8526aab1e8644199c8fe426fed92ecd",
    license: "CC BY 4.0",
  },
};

// The beats of a spell, in seconds from its start.
export const SPELL = { gather: 0.8, charge: 2.2, release: 2.55, end: 4.3 };

const damp = THREE.MathUtils.damp;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const sm = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const backOut = (t) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
const bone = (scene, re) => {
  let b = null;
  scene.traverse((o) => {
    if (!b && o.isBone && re.test(o.name)) b = o;
  });
  return b;
};

export default function DukunGlb({ onSeat }) {
  const gltf = useGLTF(DUKUN_GLB.url(), asset("/draco/"));
  const { scene, fit } = useMemo(() => {
    const scene = cloneSkinned(gltf.scene);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const k = DUKUN_GLB.height / Math.max(size.y, 1e-6);
    return { scene, fit: { k, offset: new THREE.Vector3(0, -box.min.y * k, 0) } };
  }, [gltf]);
  const holder = useRef();
  const sparkGroup = useRef();
  const sparks = useRef([]);
  const rig = useRef(null);

  useEffect(() => {
    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.frustumCulled = false;
      }
    });
    const mixer = new THREE.AnimationMixer(scene);
    const clip = gltf.animations[0];
    if (clip) mixer.clipAction(clip).play();
    const b = {
      head: bone(scene, /Head_\d|Head$/),
      neck: bone(scene, /Neck/),
      spine: bone(scene, /Spine2/),
      spine1: bone(scene, /Spine1/),
      arm: [bone(scene, /LeftArm/), bone(scene, /RightArm/)],
      fore: [bone(scene, /LeftForeArm/), bone(scene, /RightForeArm/)],
      hand: [bone(scene, /LeftHand_\d|LeftHand$/), bone(scene, /RightHand_\d|RightHand$/)],
    };
    // Sparks in the palms (in room space, moved to the hands each frame: the
    // rig's bone space is not in metres).
    b.hand.forEach((h, i) => {
      if (!h) return;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffb347" }));
      s.scale.setScalar(0.0001);
      sparkGroup.current.add(s);
      sparks.current[i] = s;
    });
    rig.current = { mixer, b, w: [0, 0], talk: 0, look: 0 };
    if (import.meta.env.DEV) gaib._dukunRig = rig.current;
    // His seat: the hips' height once seated, in the dukun's own frame.
    mixer.update(0.01);
    scene.updateMatrixWorld(true);
    const hips = bone(scene, /Hips/);
    if (hips && onSeat) {
      const p = scene.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
      onSeat(p.y * fit.k + fit.offset.y, p.z * fit.k + fit.offset.z);
    }
    return () => {
      mixer.stopAllAction();
      sparks.current.forEach((s) => s?.parent?.remove(s));
      rig.current = null;
    };
  }, [scene, gltf]);

  const v = useMemo(
    () => ({
      a: new THREE.Vector3(),
      c: new THREE.Vector3(),
      want: new THREE.Vector3(),
      s: new THREE.Vector3(),
      e: new THREE.Vector3(),
      w: new THREE.Vector3(),
      d: new THREE.Vector3(),
      pole: new THREE.Vector3(),
      elbow: new THREE.Vector3(),
      chest: new THREE.Vector3(),
      head: new THREE.Vector3(),
      orb: new THREE.Vector3(),
      t: [new THREE.Vector3(), new THREE.Vector3()],
      g: [new THREE.Vector3(), new THREE.Vector3()],
      h: [new THREE.Vector3(), new THREE.Vector3()],
      qd: new THREE.Quaternion(),
      qw: new THREE.Quaternion(),
      qp: new THREE.Quaternion(),
      rest: new THREE.Quaternion(),
      eu: new THREE.Euler(),
    }),
    [],
  );

  // Turn bone `b` so the segment to `child` points along world `dir`,
  // blended by k from the clip's pose.
  const aim = (b, child, dir, k) => {
    if (!b || !child || k < 0.001) return;
    b.updateWorldMatrix(true, false);
    const from = b.getWorldPosition(v.a);
    const to = child.getWorldPosition(v.c).sub(from).normalize();
    v.qd.setFromUnitVectors(to, v.want.copy(dir).normalize());
    b.getWorldQuaternion(v.qw);
    b.parent.getWorldQuaternion(v.qp).invert();
    v.rest.copy(b.quaternion);
    const aimed = v.qp.multiply(v.qd.multiply(v.qw));
    b.quaternion.copy(v.rest).slerp(aimed, k);
    b.updateWorldMatrix(false, true);
  };

  // Two-bone IK: put arm i's hand at world point T, the elbow bending out and
  // down like a person's, blended by k.
  const reach = (b, i, T, k) => {
    const A = b.arm[i],
      F = b.fore[i],
      H = b.hand[i];
    if (!A || !F || !H || k < 0.001) return;
    A.getWorldPosition(v.s);
    F.getWorldPosition(v.e);
    H.getWorldPosition(v.w);
    const la = v.s.distanceTo(v.e),
      lb = v.e.distanceTo(v.w);
    v.d.copy(T).sub(v.s);
    const dist = THREE.MathUtils.clamp(v.d.length(), Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
    v.d.normalize();
    const cosA = THREE.MathUtils.clamp((la * la + dist * dist - lb * lb) / (2 * la * dist), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    const side = i === 0 ? 1 : -1; // the model's left arm is on +x
    v.pole.set(side, -0.75, -0.45);
    v.pole.addScaledVector(v.d, -v.pole.dot(v.d)).normalize();
    v.elbow.copy(v.s).addScaledVector(v.d, la * cosA).addScaledVector(v.pole, la * sinA);
    aim(A, F, v.want.copy(v.elbow).sub(v.s), k);
    F.getWorldPosition(v.e);
    aim(F, H, v.c.copy(T).sub(v.e), k);
  };

  useFrame(({ clock, camera }, rawDt) => {
    const r = rig.current;
    if (!r) return;
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const { b } = r;
    const spell = gaib.dukun.spell;
    const ph = spell ? performance.now() / 1000 - spell.t0 : -1;
    const on = ph >= 0 && ph < SPELL.end;
    r.talk = damp(r.talk, gaib.dukun.pose === "bicara" && !on ? 1 : 0, 3, dt);

    r.mixer.update(dt);
    scene.updateMatrixWorld(true);

    // Landmarks, from the clip's pose this frame.
    b.spine ? b.spine.getWorldPosition(v.chest) : v.chest.set(0, 1, -11.5);
    b.head ? b.head.getWorldPosition(v.head) : v.head.copy(v.chest).y += 0.3;

    // ── the spell's envelopes ──
    const gather = on ? sm(0, SPELL.gather * 0.75, ph) : 0;
    const charging = on ? sm(SPELL.gather * 0.8, SPELL.gather * 1.3, ph) * (1 - sm(SPELL.charge, SPELL.release, ph)) : 0;
    const flung = on ? backOut(clamp01((ph - SPELL.charge) / (SPELL.release - SPELL.charge))) * (ph >= SPELL.charge ? 1 : 0) : 0;
    const fall = on ? sm(SPELL.release + 0.3, SPELL.end, ph) : 0;
    const weight = on ? sm(0, 0.55, ph) * (1 - fall) : 0;
    // The orb: before his chest, then up with his hands.
    v.orb.copy(v.chest).add(v.a.set(0, -0.02, 0.33));
    v.orb.lerp(v.a.copy(v.head).add(v.want.set(0, 0.62, 0.22)), clamp01(flung));
    gaib.dukun.orb = on ? v.orb : null;

    // Hand targets for each beat, blended.
    if (on) {
      const theta = (ph - SPELL.gather) * 5.2;
      const rad = 0.11 + 0.02 * Math.sin(ph * 7);
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1; // left hand on +x
        // gather: either side of the orb
        v.g[i].copy(v.orb).add(v.a.set(s * 0.1, 0, 0));
        // charge: circling the orb, the hands opposite each other
        const th = theta + (i ? Math.PI : 0);
        v.t[i].copy(v.orb).add(v.a.set(Math.cos(th) * rad, Math.sin(th) * rad * 0.8, 0.03 * Math.sin(2 * th)));
        v.t[i].lerp(v.g[i], 1 - charging);
        // release: flung up and out above the head, overshooting
        v.a.copy(v.head).add(v.want.set(s * 0.34, 0.4, 0.2));
        v.t[i].lerp(v.a, clamp01(flung));
        v.t[i].y -= 0.16 * fall; // and sinking as he lets go
        // a little life: the hands never hold perfectly still
        v.t[i].x += Math.sin(t * 3.1 + i * 2) * 0.008;
        v.t[i].y += Math.sin(t * 2.3 + i) * 0.008;
      }
    }

    // ── body ──
    if (b.spine) {
      const lean = 0.14 * charging * gather - 0.2 * clamp01(flung) * (1 - fall) + Math.sin(t * 1.1) * 0.015;
      const tremble = charging * Math.sin(ph * 46) * 0.012;
      v.eu.set(lean + tremble, 0, 0);
      b.spine.quaternion.multiply(v.qd.setFromEuler(v.eu));
      b.spine.updateWorldMatrix(false, true);
    }
    // Head: on the orb while charging, up at the release, else nodding with
    // talk and glancing at the guest now and then.
    if (b.head) {
      b.head.getWorldPosition(v.head);
      const camYaw = Math.atan2(camera.position.x - v.head.x, camera.position.z - v.head.z);
      const glance = (Math.sin(t * 0.37) > 0.35 ? 1 : 0) * (1 - weight);
      r.look = damp(r.look, glance + r.talk * 0.6, 1.5, dt);
      const pitch = 0.32 * charging - 0.45 * clamp01(flung) * (1 - fall) + Math.sin(t * 5.2) * 0.06 * r.talk;
      const yaw = THREE.MathUtils.clamp(camYaw, -0.5, 0.5) * r.look + Math.sin(t * 1.4) * 0.1 * r.talk;
      v.eu.set(pitch, yaw, 0);
      b.head.quaternion.multiply(v.qd.setFromEuler(v.eu));
      b.head.updateWorldMatrix(false, true);
    }

    // ── arms ──
    for (let i = 0; i < 2; i++) {
      // weights ease in and out so no beat snaps
      const want = on ? weight : i === 1 ? r.talk * 0.75 : 0;
      r.w[i] = damp(r.w[i], want, on ? 9 : 4, dt);
      if (!on && i === 1 && r.w[1] > 0.001) {
        // talking: the right hand opens toward the guest and moves with the words
        v.t[1].copy(v.chest).add(v.a.set(-0.24 + Math.sin(t * 1.9) * 0.05, -0.08 + Math.sin(t * 3.3) * 0.04, 0.3 + Math.sin(t * 2.6) * 0.03));
      }
      if (r.w[i] > 0.001 && (on || i === 1)) reach(b, i, v.t[i], r.w[i]);
    }

    // Where the hands are (for the mantra), and the sparks in them.
    gaib.dukun.hands = b.hand.map((h, i) => (h ? h.getWorldPosition(v.h[i]) : null));
    gaib.dukun.cast = weight;
    sparks.current.forEach((s, i) => {
      const h = gaib.dukun.hands[i];
      if (!s || !h) return;
      s.position.copy(sparkGroup.current.worldToLocal(v.a.copy(h)));
      s.scale.setScalar(0.0001 + weight * (0.22 + charging * 0.18 + Math.sin(t * 13 + i) * 0.05));
      s.material.color.copy(gaib.mood.flame);
    });
  });

  return (
    <group>
      <group ref={holder} position={fit.offset} scale={fit.k}>
        <primitive object={scene} />
      </group>
      <group ref={sparkGroup} />
    </group>
  );
}
