import React, { useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { asset } from "../asset";
import { gaib } from "./store";

// The real cat (public/gaib/kucing.glb, from scripts/gaib-assets.mjs), driven
// by the same walking brain as the stand-in (src/gaib/Cat.jsx). Cat.jsx works
// out where to go and how fast; this body turns that into clips:
//
// - standing: Idle and Walk blended by how much it is walking, with Walk
//   played at the rate that matches the ground speed, so the paws do not skate;
// - sitting: Sit down once, then the Sit loop; getting up: Stand up once.
//
// Clip names differ between models, so they are matched loosely (CLIPS). The
// model is scaled to a real cat's size, stood on the floor, and recoloured
// black with amber eyes.
export const CAT_GLB = {
  url: () => asset("/gaib/kucing.glb"),
  // Overall height in the bind pose, raised tail included: 0.58 m gives this
  // model a real cat's 25 cm at the shoulder.
  height: 0.58,
  yaw: Math.PI, // this model's nose points along -z
  // Ground speed (m/s) the Walk clip covers at 1×, measured from its planted
  // paws at this size (scripts/.clipspeed), and how far it may be sped up.
  walkSpeed: 0.16, // measured from planted paws, stride amplified (STRIDE_GAIN)
  maxRate: 3.0,
  fur: "#17120f",
  eyes: "#f0a83a",
  // which of the model's materials is fur, and which the iris
  // (material_0 is the ground plane Sketchfab's scene came with: dropped)
  materials: { fur: /somali|fur|body/i, iris: /^material$|iris/i, drop: /^material_0$|ground|floor|plane/i },
  credit: { what: "Kucing", name: "Somali Cat Animated", by: "DreamNoms", url: "https://sketchfab.com/3d-models/somali-cat-animated-ver-12-e185c3fd92b64c32b4515a32b29252fc", license: "CC BY 4.0" },
};
// The Walk clip takes short, stiff steps; its leg swings are amplified by
// this much while walking, which lengthens the stride, so the clip needs less
// speeding up and the cadence stays an animal's.
const STRIDE_GAIN = 1.8;
// How much of the clip's side-to-side body swing is taken out while walking.
const STEADY = 0.85;
const CLIPS = {
  idle: /^(?!.*sit).*(idle|breath)/i,
  walk: /walk/i,
  sitDown: /sit.?down|to.?sit/i,
  sit: /^(?!.*(down|up)).*sit/i,
  standUp: /stand.?up|get.?up|sit.?to.?stand/i,
};

export default function CatGlb({ api }) {
  const body = useRef();
  const gltf = useGLTF(CAT_GLB.url(), asset("/draco/"));
  // A skinned model needs a proper clone so it can be remounted safely.
  const { scene, fit } = useMemo(() => {
    const scene = cloneSkinned(gltf.scene);
    // Drop anything that is not the cat (a ground plane), before measuring.
    const drop = [];
    scene.traverse((o) => o.isMesh && [o.material].flat().some((m) => CAT_GLB.materials.drop.test(m.name)) && drop.push(o));
    drop.forEach((o) => o.parent.remove(o));
    scene.rotation.y = CAT_GLB.yaw;
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const k = CAT_GLB.height / Math.max(size.y, 1e-6);
    const centre = box.getCenter(new THREE.Vector3());
    return { scene, fit: { k, offset: new THREE.Vector3(-centre.x * k, -box.min.y * k, -centre.z * k) } };
  }, [gltf]);

  // Recolour by material name (CAT_GLB.materials): the fur goes black with a
  // soft sheen, the irises amber and lit; pupils, cornea and whiskers stay.
  useEffect(() => {
    const rules = CAT_GLB.materials;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const next = mats.map((m) => {
        if (rules.iris.test(m.name)) {
          const e = new THREE.MeshStandardMaterial({ color: CAT_GLB.eyes, emissive: CAT_GLB.eyes, emissiveIntensity: 0.55, roughness: 0.3 });
          e.name = m.name;
          return e;
        }
        if (!rules.fur.test(m.name)) return m;
        const f = new THREE.MeshPhysicalMaterial({
          color: CAT_GLB.fur,
          roughness: 0.7,
          sheen: 0.7,
          sheenRoughness: 0.5,
          sheenColor: new THREE.Color("#4a4448"),
          normalMap: m.normalMap || null,
          // keep the painted shading, but only as light and dark
          map: null,
        });
        f.name = m.name;
        return f;
      });
      o.material = Array.isArray(o.material) ? next : next[0];
    });
  }, [scene]);

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(scene);
    const find = (re) => gltf.animations.find((a) => re.test(a.name));
    const clip = Object.fromEntries(Object.entries(CLIPS).map(([k, re]) => [k, find(re)]));
    if (!clip.idle) clip.idle = gltf.animations[0];
    const act = {};
    for (const [k, c] of Object.entries(clip)) {
      if (!c) continue;
      const a = mixer.clipAction(c);
      if (k === "sitDown" || k === "standUp") {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      act[k] = a;
    }
    ["idle", "walk"].forEach((k) => act[k] && (act[k].play(), act[k].setEffectiveWeight(k === "idle" ? 1 : 0)));
    const head = (() => {
      let h = null;
      scene.traverse((o) => {
        if (!h && o.isBone && /head/i.test(o.name) && !/end|top/i.test(o.name)) h = o;
      });
      return h;
    })();
    let state = "stand";
    let once = null;
    const fadeTo = (name, dur = 0.25) => {
      const a = act[name];
      if (!a) return false;
      a.reset().setEffectiveWeight(1).fadeIn(dur).play();
      return true;
    };
    const fadeOut = (names, dur = 0.25) => names.forEach((n) => act[n]?.isRunning() && act[n].fadeOut(dur));
    const onFinished = (e) => {
      if (e.action === act.sitDown && state === "sittingDown") {
        state = "sit";
        if (act.sit) {
          fadeTo("sit", 0.3);
          act.sitDown.fadeOut(0.3);
        }
      } else if (e.action === act.standUp && state === "standingUp") {
        state = "stand";
        fadeTo("idle", 0.3);
        if (act.walk) act.walk.reset().setEffectiveWeight(0).play();
        act.standUp.fadeOut(0.3);
      }
    };
    mixer.addEventListener("finished", onFinished);
    const va = new THREE.Vector3(),
      vb = new THREE.Vector3();
    const q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      qa = new THREE.Quaternion(),
      qb = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      side = new THREE.Vector3();
    const all = (re) => {
      const r = [];
      scene.traverse((o) => o.isBone && re.test(o.name) && r.push(o));
      return r;
    };
    const one = (re) => all(re)[0] || null;
    const legs = all(/^(Hip|Thigh|Heel|UpperArm|Arm|Paw|Foot)[LR]?[._]?[LR]?_?\d*$/i).filter((b) => !/spine|root/i.test(b.name));
    const spine = { lower: one(/^LowerSpine/i), upper: one(/^UpperSpine/i), neck: one(/^Neck/i), butt: one(/^Butt/i), collar: one(/^Collarbone/i) };
    const tail = all(/^Tail/i);
    // Bones we move on top of the clips: their pose from the clip is restored
    // before each mixer update, so nothing we add piles up frame after frame.
    const layered = [...new Set([...legs, spine.lower, spine.upper, spine.neck, head, ...tail].filter(Boolean))];
    const bind = new Map(layered.map((b) => [b, b.quaternion.clone()]));
    const base = new Map(layered.map((b) => [b, b.quaternion.clone()]));
    // Rotate a bone about a world axis, keeping its children attached.
    const turnWorld = (b, axis, angle) => {
      if (!b || Math.abs(angle) < 1e-4) return;
      b.updateWorldMatrix(true, false);
      b.getWorldQuaternion(qa);
      b.parent.getWorldQuaternion(qb).invert();
      q.setFromAxisAngle(axis, angle);
      b.quaternion.copy(qb.multiply(q.multiply(qa)));
      b.updateWorldMatrix(false, true);
    };
    // Scale only the fore-aft swing of a leg bone (its rotation about the
    // cat's side axis), leaving any sideways roll of the clip as it is: a
    // longer stride without the hips swinging.
    const axis = new THREE.Vector3(),
      twist = new THREE.Quaternion(),
      swing = new THREE.Quaternion();
    const amplify = (b, gain, sideWorld) => {
      const rest = bind.get(b);
      q.copy(rest).invert().multiply(b.quaternion); // rest⁻¹ · now
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      // the side axis in this delta's frame
      b.parent.getWorldQuaternion(qb).multiply(rest).invert();
      axis.copy(sideWorld).applyQuaternion(qb).normalize();
      const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
      twist.set(axis.x * d, axis.y * d, axis.z * d, q.w).normalize();
      swing.copy(q).multiply(qa.copy(twist).invert());
      const angle = 2 * Math.atan2(Math.abs(d), twist.w) * Math.sign(d);
      twist.setFromAxisAngle(axis, angle * gain);
      b.quaternion.copy(rest).multiply(swing).multiply(twist);
    };

    if (import.meta.env.DEV) gaib._cat = { mixer, act, scene, legs: legs.map((b) => b.name), tail: tail.map((b) => b.name), spine: Object.values(spine).map((b) => b?.name) };
    api.current = {
      // top speed the clip can keep up with, paws planted
      vmax: CAT_GLB.walkSpeed * CAT_GLB.maxRate * 0.95,
      // Called every frame by Cat.jsx. Returns how seated the cat is
      // (1 until it has fully stood up, so it does not set off half-sat).
      step(dt, { sitWant, v, walk, pet, lookYaw, lookPitch, turnRate = 0 }) {
        // Dev only: let scripts/.slip measure a clip on its own.
        if (import.meta.env.DEV && gaib._catProbe) return 1;
        if (sitWant && state === "stand" && v < 0.05) {
          state = fadeTo("sitDown", 0.25) ? "sittingDown" : (fadeTo("sit", 0.4), "sit");
          fadeOut(["idle", "walk"], 0.3);
        } else if (!sitWant && (state === "sit" || state === "sittingDown")) {
          if (fadeTo("standUp", 0.25)) state = "standingUp";
          else {
            state = "stand";
            fadeTo("idle", 0.4);
            act.walk?.reset().setEffectiveWeight(0).play();
          }
          fadeOut(["sit", "sitDown"], 0.3);
        }
        if (state === "stand") {
          const w = THREE.MathUtils.clamp(walk, 0, 1);
          act.walk?.setEffectiveWeight(w);
          act.idle?.setEffectiveWeight(1 - w);
          // Turning on the spot still takes steps: count the turn as speed.
          const pace = Math.max(v, Math.abs(turnRate) * 0.12);
          if (act.walk) act.walk.timeScale = THREE.MathUtils.clamp(pace / CAT_GLB.walkSpeed, 0.5, CAT_GLB.maxRate);
        }
        if (act.sit && state === "sit") act.sit.timeScale = 1 - pet * 0.6;
        for (const b of layered) b.quaternion.copy(base.get(b));
        mixer.update(dt);
        for (const b of layered) base.get(b).copy(b.quaternion);
        scene.updateMatrixWorld(true);

        const t = performance.now() / 1000;
        const walking = state === "stand" ? THREE.MathUtils.clamp(walk, 0, 1) : 0;
        const phase = act.walk ? act.walk.time / act.walk.getClip().duration : 0;
        // The cat's side axis in the world, for the legs and the tail.
        body.current?.getWorldDirection(side); // its forward
        const heading = Math.atan2(side.x, side.z);
        side.set(side.z, 0, -side.x).normalize(); // → its side
        // Keep the back in line with the way it walks: this Walk clip swings
        // the rear and the front of the body from side to side (the waddle);
        // measure each half's yaw against the heading and take most of it out.
        if (walking > 0.01) {
          const yawOf = (a, b2) => {
            a.getWorldPosition(va);
            b2.getWorldPosition(vb);
            return Math.atan2(Math.sin(Math.atan2(vb.x - va.x, vb.z - va.z) - heading), Math.cos(Math.atan2(vb.x - va.x, vb.z - va.z) - heading));
          };
          const keep = 1 - STEADY * walking;
          if (spine.butt && spine.lower) turnWorld(spine.lower, up, -yawOf(spine.butt, spine.lower) * (1 - keep));
          if (spine.upper && spine.collar) turnWorld(spine.upper, up, -yawOf(spine.upper, spine.collar) * (1 - keep));
          scene.updateMatrixWorld(true);
        }
        // Longer strides: amplify the legs' fore-aft swing while walking.
        if (walking > 0.01) {
          const gain = import.meta.env.DEV && gaib._strideGain != null ? gaib._strideGain : STRIDE_GAIN;
          for (const b of legs) amplify(b, 1 + (gain - 1) * walking, side);
          scene.updateMatrixWorld(true);
        }
        // The back stays level as it walks; it only bends gently into turns,
        // the neck leading.
        const bend = THREE.MathUtils.clamp(turnRate * 0.12, -0.25, 0.25) * (state === "stand" ? 1 : 0);
        turnWorld(spine.lower, up, bend * 0.25);
        turnWorld(spine.upper, up, bend * 0.3);
        turnWorld(spine.neck, up, bend * 0.45);
        // The tail: a slow, small sweep, a little looser toward the tip.
        if (tail.length)
          tail.forEach((b, i) => {
            const k = (i + 1) / tail.length;
            turnWorld(b, up, Math.sin(t * (1.2 - pet * 0.5) - i * 0.6) * (0.05 + 0.03 * walking) * k);
          });
        // The head follows the camera, or the way ahead, on top of it all.
        if (head) {
          e.set(-lookPitch * 0.6, lookYaw * 0.7, 0);
          head.quaternion.multiply(q.setFromEuler(e));
        }
        // Lean into turns, a little, like an animal shifting its weight.
        if (body.current) {
          const roll = THREE.MathUtils.clamp(-turnRate * Math.max(v, 0.08) * 0.12, -0.04, 0.04);
          body.current.rotation.z = THREE.MathUtils.damp(body.current.rotation.z, state === "stand" ? roll : 0, 5, dt);
        }
        return state === "stand" ? 0 : 1;
      },
    };
    return () => {
      mixer.removeEventListener("finished", onFinished);
      mixer.stopAllAction();
      api.current = null;
    };
  }, [scene, gltf]);

  return (
    <group ref={body}>
      <group position={fit.offset} scale={fit.k}>
        <primitive object={scene} />
      </group>
    </group>
  );
}
