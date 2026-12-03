import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { asset } from "../asset";
import { gaib } from "./store";
import { glow } from "./textures";

// Mbah Dukun as a real model (public/gaib/dukun.glb): the site owner's own
// character, made 3D from the owner's character sheet and rigged in code with
// Mixamo bone names (scripts/rig-dukun.mjs). The model has one clip (standing,
// breathing); everything else is laid over it on those bones, so he
// sits bersila on the floor and his hands go where the moment needs (two-bone
// IK, the elbows bending like a person's):
//
// - his legs are crossed on his cushion, the right shin over the left;
// - at rest his hands lie on his knees, he breathes with the clip and now and
//   then looks at the guest;
// - talking (gaib.dukun.pose "bicara"), his right hand opens and moves with
//   the words while his head nods;
// - before a spell he mutters its mantra, komat-kamit (gaib.dukun.komat =
//   { t0, syl }): head bowed, palms together before his chest, rocking, his
//   jaw opening on each syllable of the mutter (suara.js komat() plays the
//   same syllables) and wisps of it leaving his lips;
// - a spell (gaib.dukun.spell = { kind, t0 }) is a gesture of its own for each
//   ilmu (perform() below), its magic let loose at SPELL.charge. The point it
//   gathers at goes to gaib.dukun.orb for the effects (Magic.jsx), the hands'
//   to gaib.dukun.hands.
export const DUKUN_GLB = {
  url: () => asset("/gaib/dukun.glb"),
  height: 1.7, // standing height of the bind pose, metres
  credit: null, // the owner's own character, nothing to credit
};

// The beats of a spell, in seconds from its start. Before it he mutters its
// mantra for `komat` seconds (gaib.dukun.komat; the spell's t0 is when the
// mutter ends).
export const SPELL = { komat: 2.4, gather: 0.8, charge: 2.2, release: 2.55, end: 4.3 };
// How long each ilmu holds him, from its start: the longer ones keep their
// gesture while their magic plays out.
const SPELL_END = { petir: 4.7, melayang: 7.6, khodam: 8.0 };
export const spellEnd = (kind) => SPELL_END[kind] || SPELL.end;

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
  const wisps = useRef([]);
  const rig = useRef(null);

  useEffect(() => {
    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.frustumCulled = false;
        // the texture came out of the image-to-3D dark: let it glow a little
        // with its own colours, so his face reads in the dim room
        const m = o.material;
        if (m?.map && !m.emissiveMap) {
          m.emissive.set("#ffffff");
          m.emissiveMap = m.map;
          m.emissiveIntensity = 0.28;
          m.needsUpdate = true;
        }
      }
    });
    const mixer = new THREE.AnimationMixer(scene);
    const clip = gltf.animations[0];
    if (clip) mixer.clipAction(clip).play();
    const b = {
      head: bone(scene, /Head_\d|Head$/),
      jaw: bone(scene, /Jaw/),
      neck: bone(scene, /Neck/),
      spine: bone(scene, /Spine2/),
      spine1: bone(scene, /Spine1/),
      arm: [bone(scene, /LeftArm/), bone(scene, /RightArm/)],
      fore: [bone(scene, /LeftForeArm/), bone(scene, /RightForeArm/)],
      hand: [bone(scene, /LeftHand_\d|LeftHand$/), bone(scene, /RightHand_\d|RightHand$/)],
      upLeg: [bone(scene, /LeftUpLeg/), bone(scene, /RightUpLeg/)],
      leg: [bone(scene, /LeftLeg/), bone(scene, /RightLeg/)],
      foot: [bone(scene, /LeftFoot/), bone(scene, /RightFoot/)],
      toe: [bone(scene, /LeftToeBase/), bone(scene, /RightToeBase/)],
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
    // Wisps of his mutter leaving his lips, in room space like the sparks.
    wisps.current = Array.from({ length: 10 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffd9a0", opacity: 0 }));
      s.scale.setScalar(0.0001);
      sparkGroup.current.add(s);
      return { s, age: 9, vel: new THREE.Vector3() };
    });
    rig.current = { mixer, b, w: [0, 0], talk: 0, look: 0, komat: 0, puff: 0 };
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
      wisps.current.forEach((w) => w.s.parent?.remove(w.s));
      rig.current = null;
    };
  }, [scene, gltf]);

  const v = useMemo(
    () => ({
      a: new THREE.Vector3(),
      c: new THREE.Vector3(),
      want: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      s: new THREE.Vector3(),
      e: new THREE.Vector3(),
      w: new THREE.Vector3(),
      d: new THREE.Vector3(),
      pole: new THREE.Vector3(),
      elbow: new THREE.Vector3(),
      chest: new THREE.Vector3(),
      head: new THREE.Vector3(),
      mouth: new THREE.Vector3(),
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

  // Each ilmu has its own gesture. Given the seconds since the spell began,
  // it puts the two hand targets in v.t, the point his magic gathers at in
  // v.orb, and returns how he leans and where his head goes. "s" is +1 for
  // his left hand (on +x), -1 for his right; he faces +z.
  const pose = { lean: 0, pitch: 0, yaw: 0, track: 0, glow: [1, 1] };
  const put = (out, base, x, y, z) => out.copy(base).add(v.a.set(x, y, z));
  const perform = (kind, ph, t) => {
    const R = SPELL.charge;
    const C = v.chest,
      H = v.head;
    pose.lean = pose.pitch = pose.yaw = pose.track = 0;
    pose.glow[0] = pose.glow[1] = 1;
    if (kind === "petir") {
      // The right fist goes up to the sky and shakes as it calls the bolt
      // down; it comes down pointing as the strikes hit the floor, and then
      // both hands hold apart before his chest for the arc between them.
      const raise = sm(0.15, 1.5, ph) * (1 - sm(R + 0.25, R + 0.55, ph));
      const point = sm(R + 0.25, R + 0.55, ph);
      const arc = sm(R + 0.95, R + 1.25, ph);
      const shake = sm(0.6, R, ph) * (1 - point);
      put(v.t[1], C, -0.22, 0.05, 0.32);
      v.t[1].lerp(put(v.g[1], H, -0.34, 0.46, 0.02), raise);
      v.t[1].lerp(put(v.g[1], C, -0.3, -0.02, 0.5), point * (1 - arc));
      v.t[1].x += Math.sin(ph * 41) * 0.014 * shake;
      v.t[1].y += Math.sin(ph * 53) * 0.01 * shake;
      put(v.t[0], C, 0.2, 0.02, 0.36);
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        v.t[i].lerp(put(v.g[i], C, s * 0.3, 0.16 + Math.sin(t * 9 + i) * 0.012, 0.38), arc);
        v.t[i].y += Math.sin(ph * 57 + i * 2) * 0.012 * arc;
      }
      v.orb.copy(v.t[1]);
      pose.glow[0] = 0.4 + arc;
      pose.glow[1] = 1.4;
      pose.lean = -0.12 * raise + 0.06 * arc;
      pose.pitch = -0.55 * raise + 0.2 * point * (1 - arc) + 0.15 * arc;
      pose.yaw = -0.25 * raise;
    } else if (kind === "melayang") {
      // Palms together in a sembah, head bowed; at the release they open,
      // palms up, and rise slowly out to his sides as everything lifts.
      const pray = sm(0.1, 0.9, ph);
      const open = sm(R, R + 1.4, ph);
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        put(v.t[i], C, s * 0.025, 0.05, 0.27);
        v.t[i].lerp(put(v.g[i], C, s * 0.5, 0.06 + 0.14 * open + Math.sin(t * 1.6 + i) * 0.03, 0.2), open);
      }
      v.orb.copy(v.t[0]).lerp(v.t[1], 0.5);
      pose.glow[0] = pose.glow[1] = 0.6;
      pose.lean = 0.1 * pray * (1 - open) - 0.04 * open;
      pose.pitch = 0.35 * pray * (1 - open) - 0.2 * open;
    } else if (kind === "khodam") {
      // Wrists crossed before his belly, rising as he calls it; at the
      // release both hands thrust out and the naga leaves them; then he opens
      // his arms wide and his eyes follow it round.
      const cross = sm(0.1, 0.8, ph);
      const thrust = ph >= R ? clamp01(backOut(clamp01((ph - R) / 0.35))) : 0;
      const open = sm(R + 0.7, R + 1.5, ph);
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        put(v.t[i], C, -s * 0.05, -0.14 + 0.18 * sm(0.5, R, ph), 0.3);
        v.t[i].x += Math.sin(ph * 37 + i) * 0.01 * cross * (1 - thrust);
        v.t[i].lerp(put(v.g[i], C, s * 0.13, 0.16, 0.52), thrust * (1 - open));
        v.t[i].lerp(put(v.g[i], C, s * 0.56, 0.12 + Math.sin(t * 1.3 + i * Math.PI) * 0.06, 0.14), open);
      }
      v.orb.copy(v.t[0]).lerp(v.t[1], 0.5);
      pose.lean = 0.1 * cross * (1 - thrust) - 0.08 * thrust;
      pose.pitch = 0.3 * cross * (1 - thrust) - 0.15 * thrust * (1 - open);
      pose.track = open;
    } else if (kind === "suasana") {
      // Both hands stir a big slow circle in the air before him, then sweep
      // out wide, palms to the room, as its colours turn.
      const grow = sm(0, 0.8, ph);
      const sweep = ph >= R ? clamp01(backOut(clamp01((ph - R) / 0.45))) : 0;
      const a = ph * 2.6;
      put(v.orb, C, 0, 0.1, 0.36);
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        const th = a + (i ? Math.PI : 0);
        put(v.t[i], v.orb, Math.cos(th) * 0.26 * grow, Math.sin(th) * 0.16 * grow, 0);
        v.t[i].lerp(put(v.g[i], C, s * 0.62, 0.2, 0.16), sweep);
      }
      pose.lean = -0.1 * sweep;
      pose.pitch = 0.15 * grow * (1 - sweep) - 0.3 * sweep;
      pose.yaw = Math.sin(a) * 0.15 * grow * (1 - sweep);
    } else {
      // Rapal mantra: hands meet before his chest, circle an orb of light
      // that swells between them, and fling it up.
      const charging = sm(SPELL.gather * 0.8, SPELL.gather * 1.3, ph) * (1 - sm(SPELL.charge, SPELL.release, ph));
      const flung = ph >= R ? backOut(clamp01((ph - R) / (SPELL.release - R))) : 0;
      put(v.orb, C, 0, -0.02, 0.33);
      v.orb.lerp(put(v.g[0], H, 0, 0.62, 0.22), clamp01(flung));
      const theta = (ph - SPELL.gather) * 5.2;
      const rad = 0.11 + 0.02 * Math.sin(ph * 7);
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        const th = theta + (i ? Math.PI : 0);
        put(v.g[i], v.orb, s * 0.1, 0, 0);
        put(v.t[i], v.orb, Math.cos(th) * rad, Math.sin(th) * rad * 0.8, 0.03 * Math.sin(2 * th));
        v.t[i].lerp(v.g[i], 1 - charging);
        v.t[i].lerp(put(v.g[i], H, s * 0.34, 0.4, 0.2), clamp01(flung));
      }
      pose.lean = 0.14 * charging - 0.2 * clamp01(flung);
      pose.pitch = 0.32 * charging - 0.45 * clamp01(flung);
      pose.glow[0] = pose.glow[1] = 1 + charging * 0.8;
    }
    for (let i = 0; i < 2; i++) {
      // the hands never hold perfectly still
      v.t[i].x += Math.sin(t * 3.1 + i * 2) * 0.006;
      v.t[i].y += Math.sin(t * 2.3 + i) * 0.006;
    }
  };

  // Bersila: legs crossed on the floor, the right shin over the left, laid
  // over whatever the clip does with them.
  const sila = (b) => {
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      aim(b.upLeg[i], b.leg[i], v.dir.set(s * 0.64, -0.12, 0.76), 1);
      aim(b.leg[i], b.foot[i], v.dir.set(-s * 0.93, i === 1 ? 0.1 : -0.05, -0.34), 1);
      aim(b.foot[i], b.toe[i], v.dir.set(-s * 0.4, -0.2, 0.9), 1);
    }
  };

  useFrame(({ clock, camera }, rawDt) => {
    const r = rig.current;
    if (!r) return;
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const { b } = r;
    const spell = gaib.dukun.spell;
    const ph = spell ? performance.now() / 1000 - spell.t0 : -1;
    const end = spell ? spellEnd(spell.kind) : 0;
    const on = ph >= 0 && ph < end;
    r.talk = damp(r.talk, gaib.dukun.pose === "bicara" && !on ? 1 : 0, 3, dt);

    r.mixer.update(dt);
    scene.updateMatrixWorld(true);
    sila(b);

    // Landmarks, from the clip's pose this frame.
    b.spine ? b.spine.getWorldPosition(v.chest) : v.chest.set(0, 1, -11.5);
    b.head ? b.head.getWorldPosition(v.head) : v.head.copy(v.chest).y += 0.3;

    // How much the spell holds him, easing in and out so no beat snaps.
    const weight = on ? sm(0, 0.45, ph) * (1 - sm(end - 1.0, end, ph)) : 0;
    // The mutter before it: kt seconds since he began. He rocks, head bowed,
    // palms together before his chest, until the gesture takes his hands.
    const komat = gaib.dukun.komat;
    const kt = komat ? performance.now() / 1000 - komat.t0 : -1;
    const K = SPELL.komat;
    const kw = kt >= 0 && kt < K + 1.2 ? sm(0, 0.5, kt) * (1 - sm(K + 0.2, K + 1.0, kt)) : 0;
    r.komat = kw;
    // how open his mouth is: a bump for each syllable
    let mouth = 0;
    if (komat && kt >= 0 && kt < K) {
      for (const q of komat.syl) {
        const u = (kt - q.at) / q.len;
        if (u > 0 && u < 1) mouth = Math.max(mouth, Math.sin(u * Math.PI) * q.v);
      }
    }
    if (on) perform(spell.kind, ph, t);
    gaib.dukun.orb = on ? v.orb : null;

    // ── body ──
    if (b.spine) {
      v.eu.set(pose.lean * weight + Math.sin(t * 1.1) * 0.015 + (0.05 + Math.sin(kt * 5.4) * 0.06) * kw, 0, 0);
      b.spine.quaternion.multiply(v.qd.setFromEuler(v.eu));
      b.spine.updateWorldMatrix(false, true);
    }
    // Head: wherever the spell puts it (following his khodam round the room),
    // else nodding with talk and glancing at the guest now and then.
    if (b.head) {
      b.head.getWorldPosition(v.head);
      const camYaw = Math.atan2(camera.position.x - v.head.x, camera.position.z - v.head.z);
      const glance = (Math.sin(t * 0.37) > 0.35 ? 1 : 0) * (1 - weight) * (1 - kw);
      r.look = damp(r.look, glance + r.talk * 0.6, 1.5, dt);
      let pitch = pose.pitch * weight + Math.sin(t * 5.2) * 0.06 * r.talk + (0.18 + mouth * 0.05) * kw;
      let yaw = THREE.MathUtils.clamp(camYaw, -0.5, 0.5) * r.look + Math.sin(t * 1.4) * 0.1 * r.talk + pose.yaw * weight;
      const naga = gaib.fx?.naga;
      const track = on && naga ? pose.track * weight : 0;
      if (track > 0.001) {
        v.d.copy(naga).sub(v.head);
        const ty = THREE.MathUtils.clamp(Math.atan2(v.d.x, v.d.z), -0.9, 0.9);
        const tp = THREE.MathUtils.clamp(-Math.atan2(v.d.y, Math.hypot(v.d.x, v.d.z)), -0.6, 0.4);
        r.ty = damp(r.ty ?? ty, ty, 4, dt);
        r.tp = damp(r.tp ?? tp, tp, 4, dt);
        yaw += (r.ty - yaw) * track;
        pitch += (r.tp - pitch) * track;
      }
      v.eu.set(pitch, yaw, 0);
      b.head.quaternion.multiply(v.qd.setFromEuler(v.eu));
      b.head.updateWorldMatrix(false, true);
    }
    // His jaw: muttering, and a little with his words when he talks. Set
    // outright, not laid over the clip: the clip holds the jaw still, and
    // three.js does not write a value that has not changed, so a multiply
    // here would pile up frame on frame.
    if (b.jaw) {
      const open = mouth * 0.09 * kw + Math.max(0, Math.sin(t * 13)) * Math.max(0, Math.sin(t * 3.1)) * 0.05 * r.talk;
      b.jaw.quaternion.setFromEuler(v.eu.set(open, 0, 0));
      b.jaw.updateWorldMatrix(false, true);
    }

    // ── arms ──
    // At rest his hands lie on his knees; talking, the right one opens toward
    // the guest; a spell takes both.
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      if (b.leg[i]) b.leg[i].getWorldPosition(v.h[i]);
      else v.h[i].copy(v.chest).add(v.a.set(s * 0.3, -0.45, 0.3));
      v.h[i].add(v.a.set(-s * 0.04, 0.1, -0.07));
      if (i === 1 && r.talk > 0.001) {
        v.h[1].lerp(put(v.g[1], v.chest, -0.24 + Math.sin(t * 1.9) * 0.05, -0.08 + Math.sin(t * 3.3) * 0.04, 0.3 + Math.sin(t * 2.6) * 0.03), r.talk * 0.75);
      }
      if (kw > 0.001) v.h[i].lerp(put(v.g[i], v.chest, s * 0.028, 0.03 + Math.sin(kt * 5.4) * 0.01, 0.27), kw);
      if (weight > 0.001) v.h[i].lerp(v.t[i], weight);
      reach(b, i, v.h[i], 1);
    }

    // Where the hands are (for the effects), and the sparks in them.
    gaib.dukun.hands = b.hand.map((h, i) => (h ? h.getWorldPosition(v.h[i]) : null));
    gaib.dukun.cast = weight;
    sparks.current.forEach((s, i) => {
      const h = gaib.dukun.hands[i];
      if (!s || !h) return;
      s.position.copy(sparkGroup.current.worldToLocal(v.a.copy(h)));
      s.scale.setScalar(0.0001 + weight * pose.glow[i] * (0.22 + Math.sin(t * 13 + i) * 0.05));
      s.material.color.copy(gaib.mood.flame);
    });

    // Wisps of the mantra: a puff from his lips on each syllable, drifting
    // out and up and fading.
    if (b.head) {
      b.head.localToWorld(v.mouth.set(0, 0.012, 0.15));
      v.mouth.copy(sparkGroup.current.worldToLocal(v.mouth));
    }
    r.puff += mouth * kw * dt * 9;
    for (const w of wisps.current) {
      if (w.age > 1.4 && r.puff >= 1) {
        r.puff -= 1;
        w.age = 0;
        w.s.position.copy(v.mouth);
        w.vel.set((Math.random() - 0.5) * 0.08, 0.05 + Math.random() * 0.06, 0.07 + Math.random() * 0.05);
      }
      w.age += dt;
      const life = w.age / 1.4;
      if (life < 1) {
        w.s.position.addScaledVector(w.vel, dt);
        w.s.scale.setScalar(0.025 + life * 0.07);
        w.s.material.opacity = Math.sin(life * Math.PI) * 0.5;
      } else w.s.material.opacity = 0;
    }
    r.puff = Math.min(r.puff, 2);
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
