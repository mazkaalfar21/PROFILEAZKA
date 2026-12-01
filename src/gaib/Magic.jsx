import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import ProjectMedia from "../ProjectMedia";
import { projectHref, rememberScroll } from "../router";
import { gaib } from "./store";
import { glow, rajah } from "./textures";
import { SPELL } from "./DukunGlb";

// The dukun's ilmu, shown off in his room.

// Rapal mantra: a word typed by the visitor becomes thousands of sparks that
// stream out of the dukun's hands and settle into its letters, hold, then
// drift up like smoke. Points + a small GLSL shader; the letter shapes are
// sampled from text drawn on a 2D canvas.
const N = 3200;
const CENTER = new THREE.Vector3(0, 1.42, -10.6);
const WIDTH = 2.1;

function sampleText(text) {
  const w = 512,
    h = 128;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  let size = 96;
  g.font = `800 ${size}px Archivo, Arial, sans-serif`;
  while (g.measureText(text).width > w * 0.94 && size > 20) {
    size -= 4;
    g.font = `800 ${size}px Archivo, Arial, sans-serif`;
  }
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, w / 2, h / 2);
  const data = g.getImageData(0, 0, w, h).data;
  const pts = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4 + 3] > 128) pts.push([x, y]);
  const out = new Float32Array(N * 3);
  const scale = WIDTH / w;
  for (let i = 0; i < N; i++) {
    const [x, y] = pts.length ? pts[Math.floor(Math.random() * pts.length)] : [w / 2, h / 2];
    out[i * 3] = CENTER.x + (x - w / 2) * scale + (Math.random() - 0.5) * scale;
    out[i * 3 + 1] = CENTER.y - (y - h / 2) * scale + (Math.random() - 0.5) * scale;
    out[i * 3 + 2] = CENTER.z + (Math.random() - 0.5) * 0.04;
  }
  return out;
}

export function Mantra({ spell }) {
  const mat = useRef();
  const geo = useRef();
  const run = useRef({ t: 0, fade: 0, active: false, start: 0 });
  const { start, delay, target } = useMemo(() => {
    const start = new Float32Array(N * 3),
      delay = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      // out of the hands, in front of the dukun's chest
      const side = Math.random() < 0.5 ? -1 : 1;
      start[i * 3] = side * 0.25 + (Math.random() - 0.5) * 0.08;
      start[i * 3 + 1] = 0.95 + (Math.random() - 0.5) * 0.08;
      start[i * 3 + 2] = -11.3 + (Math.random() - 0.5) * 0.08;
      delay[i] = Math.random() * 0.45;
    }
    return { start, delay, target: new Float32Array(N * 3) };
  }, []);
  useEffect(() => {
    if (!spell?.text) return;
    target.set(sampleText(spell.text));
    // Out of his hands, wherever they are now.
    const hands = (gaib.dukun.hands || []).filter(Boolean);
    if (hands.length) {
      for (let i = 0; i < N; i++) {
        const h = hands[i % hands.length];
        start[i * 3] = h.x + (Math.random() - 0.5) * 0.08;
        start[i * 3 + 1] = h.y + (Math.random() - 0.5) * 0.08;
        start[i * 3 + 2] = h.z + (Math.random() - 0.5) * 0.08;
      }
      if (geo.current) geo.current.attributes.position.needsUpdate = true;
    }
    if (geo.current) geo.current.attributes.aTarget.needsUpdate = true;
    Object.assign(run.current, { t: 0, fade: 0, active: true, start: performance.now() });
  }, [spell]);
  const uniforms = useMemo(() => ({ uT: { value: 0 }, uFade: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color("#ffb347") } }), []);
  useFrame(({ clock }) => {
    const r = run.current;
    // R3F copies the uniforms object onto the material, so write there.
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uTime.value = clock.elapsedTime;
    u.uColor.value.copy(gaib.mood.flame);
    if (!r.active) return;
    const age = (performance.now() - r.start) / 1000;
    u.uT.value = Math.min(1, age / 2.6);
    u.uFade.value = age < 7 ? 0 : Math.min(1, (age - 7) / 2);
    if (age > 9.2) r.active = false;
  });
  return (
    <points frustumCulled={false} visible={!!spell}>
      <bufferGeometry ref={geo}>
        <bufferAttribute attach="attributes-position" args={[start, 3]} />
        <bufferAttribute attach="attributes-aTarget" args={[target, 3]} />
        <bufferAttribute attach="attributes-aDelay" args={[delay, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={`
          attribute vec3 aTarget; attribute float aDelay;
          uniform float uT, uFade, uTime;
          varying float vA;
          void main(){
            float k = smoothstep(aDelay, aDelay + 0.55, uT);
            vec3 p = mix(position, aTarget, k);
            // a swirl in flight
            float swirl = sin(k * 3.14159) * 0.35;
            p.x += sin(aDelay * 40.0 + uTime * 2.0) * swirl;
            p.y += cos(aDelay * 37.0 + uTime * 1.7) * swirl + uFade * (0.8 + aDelay * 2.0);
            p += vec3(sin(uTime*3.0+aDelay*50.0), cos(uTime*2.0+aDelay*30.0), 0.0) * 0.004;
            vA = (0.35 + 0.65 * k) * (1.0 - uFade) * step(0.0001, uT);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (2.0 + 4.0 * (1.0 - k)) * (6.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uColor; varying float vA;
          void main(){
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, d) * vA;
            vec3 c = mix(uColor, vec3(1.0, 0.95, 0.8), smoothstep(0.25, 0.0, d));
            gl_FragColor = vec4(c, a);
          }`}
      />
    </points>
  );
}

// Panggil pusaka: a floating screen materialises above the sesajen and plays
// the project's trailer.
export function PusakaScreen({ item, index, cta, onClose }) {
  const ref = useRef();
  const born = useRef(0);
  useEffect(() => {
    born.current = performance.now();
  }, [item?.id]);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const age = (performance.now() - born.current) / 1000;
    const k = Math.min(1, age / 0.9);
    const e = 1 - Math.pow(1 - k, 3);
    ref.current.scale.setScalar(Math.max(0.001, e));
    ref.current.position.y = 1.15 + Math.sin(clock.elapsedTime * 1.2) * 0.02;
  });
  if (!item) return null;
  return (
    // Beside the dukun, turned toward the guest, so it never hides his face.
    <group ref={ref} position={[0.62, 1.15, -10.25]} rotation-y={-0.3}>
      <Html transform distanceFactor={0.34} zIndexRange={[25, 0]} className="gaib-screen">
        <div className="gaib-screen-card">
          <div className="gaib-screen-media">
            <ProjectMedia item={item} index={index} cta={cta} />
          </div>
          <div className="gaib-screen-meta">
            <span>{item.pusaka ? `Pusaka · ${item.pusaka.name}` : "Pusaka"}</span>
            <strong>{item.name}</strong>
            <a href={projectHref(item.id)} onClick={rememberScroll}>
              {cta} <span aria-hidden="true">→</span>
            </a>
            <button type="button" onClick={onClose}>
              ×
            </button>
          </div>
        </div>
      </Html>
    </group>
  );
}


// ───────── The spell itself ─────────
// Everything the dukun's spell does around him, timed to the beats of his
// performance (SPELL in DukunGlb.jsx): an orb of light swelling between his
// hands, sparks spiralling into it, a rajah circle burning on the floor under
// the amben; then at the release a flash that lights the room, a shockwave,
// sparks flung outward, and a small shake of the camera (gaib.shake).
const FALLBACK_ORB = new THREE.Vector3(0, 0.95, -11.15);
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const orbShader = {
  vertexShader: `
    varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform vec3 uColor; uniform float uTime; uniform float uPower;
    varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      float rim = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
      float swirl = sin(vP.x * 18.0 + uTime * 5.0) * sin(vP.y * 16.0 - uTime * 4.0) * sin(vP.z * 14.0 + uTime * 3.0);
      float core = pow(max(dot(vN, vV), 0.0), 3.0);
      vec3 c = uColor * (0.5 + rim * 2.2 + swirl * 0.35) + vec3(1.0, 0.95, 0.85) * core * 1.4;
      gl_FragColor = vec4(c, (0.35 + rim + core * 0.8) * uPower);
    }`,
};

function Vortex({ count = 520 }) {
  const mat = useRef();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) seed.set([Math.random() * Math.PI * 2, 0.25 + Math.random() * 0.55, 0.35 + Math.random() * 0.6, Math.random()], i * 4);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    return g;
  }, [count]);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uOrb: { value: new THREE.Vector3() }, uCharge: { value: 0 }, uColor: { value: new THREE.Color() } }), []);
  useFrame(({ clock }) => {
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uTime.value = clock.elapsedTime;
    u.uOrb.value.copy(gaib.dukun.orb || FALLBACK_ORB);
    u.uCharge.value = gaib.fx?.charge || 0;
    u.uColor.value.copy(gaib.mood.flame);
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={`
          attribute vec4 aSeed; uniform float uTime; uniform vec3 uOrb; uniform float uCharge;
          varying float vA;
          void main(){
            float p = fract(uTime * aSeed.z + aSeed.w);          // 0 far → 1 in the orb
            float rad = aSeed.y * (1.0 - p);
            float ang = aSeed.x + p * 7.0;
            vec3 pos = uOrb + vec3(cos(ang) * rad, (aSeed.w - 0.5) * rad * 0.9, sin(ang) * rad);
            vA = uCharge * smoothstep(0.0, 0.2, p) * (1.0 - smoothstep(0.92, 1.0, p));
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = (3.0 + 4.0 * p) * (4.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uColor; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.35), smoothstep(0.5, 0.0, d) * vA); }`}
      />
    </points>
  );
}

function Burst({ count = 420 }) {
  const mat = useRef();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const dir = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3().randomDirection();
      v.y = Math.abs(v.y) * 0.8 + 0.1;
      v.normalize();
      dir.set([v.x, v.y, v.z, 0.6 + Math.random() * 1.6], i * 4);
    }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aDir", new THREE.BufferAttribute(dir, 4));
    return g;
  }, [count]);
  const uniforms = useMemo(() => ({ uT: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() } }), []);
  useFrame(() => {
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uT.value = gaib.fx?.burst ?? 0;
    u.uFrom.value.copy(gaib.fx?.from || FALLBACK_ORB);
    u.uColor.value.copy(gaib.mood.flame);
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={`
          attribute vec4 aDir; uniform float uT; uniform vec3 uFrom; varying float vA;
          void main(){
            float t = uT;
            float k = 1.0 - pow(1.0 - t, 3.0);                 // fast out, slowing
            vec3 pos = uFrom + aDir.xyz * aDir.w * k * 1.6 - vec3(0.0, 0.9 * t * t, 0.0);
            vA = step(0.001, t) * (1.0 - t);
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = (2.0 + 5.0 * (1.0 - t)) * (5.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uColor; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.95, 0.8), 0.5), smoothstep(0.5, 0.0, d) * vA); }`}
      />
    </points>
  );
}

export function SpellFX() {
  const orb = useRef();
  const orbMat = useRef();
  const light = useRef();
  const ring = useRef();
  const ring2 = useRef();
  const halo = useRef();
  const wave = useRef();
  const flash = useRef();
  const fired = useRef(null);
  const rune = useMemo(() => rajah(), []);
  const orbUniforms = useMemo(() => ({ uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uPower: { value: 0 } }), []);
  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const spell = gaib.dukun.spell;
    const ph = spell ? performance.now() / 1000 - spell.t0 : -1;
    const on = ph >= 0 && ph < SPELL.end + 0.6;
    const charge = on ? sm(0.15, SPELL.charge - 0.2, ph) * (1 - sm(SPELL.charge, SPELL.release + 0.15, ph)) : 0;
    const burst = on && ph >= SPELL.charge ? Math.min(1, (ph - SPELL.charge) / 1.5) : 0;
    const glowRune = on ? sm(0.2, 1.2, ph) * (1 - sm(SPELL.release + 0.6, SPELL.end + 0.5, ph)) : 0;
    const fx = (gaib.fx ||= { from: new THREE.Vector3() });
    fx.charge = charge;
    fx.burst = burst > 0 && burst < 1 ? burst : 0;
    // Remember where the release happened, once.
    if (spell && ph >= SPELL.charge && fired.current !== spell.t0) {
      fired.current = spell.t0;
      fx.from.copy(gaib.dukun.orb || FALLBACK_ORB);
      gaib.shake = 1;
    }
    gaib.shake = Math.max(0, (gaib.shake || 0) - dt * 2.4);
    const flashK = burst > 0 ? Math.pow(1 - Math.min(1, burst * 3), 2) : 0;
    const col = gaib.mood.flame;

    const at = gaib.dukun.orb || FALLBACK_ORB;
    if (orb.current) {
      orb.current.position.copy(at);
      const pulse = 1 + Math.sin(t * 9) * 0.08 * charge;
      orb.current.scale.setScalar(Math.max(0.0001, (0.025 + charge * 0.075) * pulse + flashK * 0.1));
      orb.current.visible = charge > 0.01 || flashK > 0.01;
    }
    const u = orbMat.current?.uniforms;
    if (u) {
      u.uColor.value.copy(col);
      u.uTime.value = t;
      u.uPower.value = Math.max(charge, flashK);
    }
    if (light.current) {
      light.current.position.copy(at);
      light.current.color.copy(col);
      light.current.intensity = charge * 6 + flashK * 60;
    }
    if (flash.current) {
      flash.current.position.copy(fx.from);
      flash.current.scale.setScalar(0.5 + flashK * 6);
      flash.current.material.opacity = flashK * 0.9;
      flash.current.material.color.copy(col);
      flash.current.visible = flashK > 0.01;
    }
    if (wave.current) {
      // a shockwave ring, always facing the guest
      wave.current.position.copy(fx.from);
      wave.current.quaternion.copy(camera.quaternion);
      const k = burst > 0 ? 1 - Math.pow(1 - Math.min(1, burst * 1.4), 2) : 0;
      wave.current.scale.setScalar(0.1 + k * 1.7);
      wave.current.material.opacity = burst > 0 ? (1 - Math.min(1, burst * 1.4)) * 0.8 : 0;
      wave.current.material.color.copy(col);
      wave.current.visible = wave.current.material.opacity > 0.01;
    }
    for (const [ref, dir] of [
      [ring, 1],
      [ring2, -1.6],
      [halo, 0.6],
    ]) {
      if (!ref.current) continue;
      ref.current.rotation.z = t * 0.35 * dir + glowRune * dir * 1.5;
      ref.current.material.opacity = glowRune * (dir > 0 ? 0.85 : 0.5) + flashK * 0.3;
      ref.current.material.color.copy(col);
      ref.current.visible = ref.current.material.opacity > 0.01;
    }
  });
  return (
    <group>
      <mesh ref={orb} visible={false}>
        <sphereGeometry args={[1, 32, 24]} />
        <shaderMaterial ref={orbMat} transparent depthWrite={false} blending={THREE.AdditiveBlending} uniforms={orbUniforms} {...orbShader} />
      </mesh>
      <pointLight ref={light} intensity={0} distance={6} decay={2} />
      <sprite ref={flash} visible={false}>
        <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <mesh ref={wave} visible={false}>
        <ringGeometry args={[0.92, 1, 64]} />
        <meshBasicMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {/* the rajah under the amben */}
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.012, -11.45]} visible={false}>
        <planeGeometry args={[2.6, 2.6]} />
        <meshBasicMaterial map={rune} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={ring2} rotation-x={-Math.PI / 2} position={[0, 0.014, -11.45]} scale={0.55} visible={false}>
        <planeGeometry args={[2.6, 2.6]} />
        <meshBasicMaterial map={rune} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {/* and standing behind him, a halo of the same rajah */}
      <mesh ref={halo} position={[0, 1.25, -12.8]} scale={0.95} visible={false}>
        <planeGeometry args={[2.6, 2.6]} />
        <meshBasicMaterial map={rune} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <Vortex />
      <Burst />
    </group>
  );
}
