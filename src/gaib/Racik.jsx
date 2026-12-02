import React, { useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { gaib } from "./store";
import { asap, glow } from "./textures";
import { KUALI } from "./nav";

// What a brew becomes. Once the second ingredient is in (gaib.racik =
// { wujud, t0 }), the kuali boils hard, then bursts: a column of smoke rolls
// up out of it into a cloud, and out of the cloud comes the brew's wujud: a
// key, a chest, coins, a crystal, a pair of terompah, a glitching cube, or a
// ghost for the forbidden mix. It hangs there a while, then goes in a small
// puff of its own. A mix with no recipe makes nothing: only dirty smoke, and
// the pot coughs twice more.
export const RACIK = { pop: 1.35, show: 1.95, gone: 7.6, end: 8.8 }; // s from the second drop
const WUJUD = {
  "filament+laravel": "kunci",
  "laravel+mysql": "peti",
  "laravel+vue": "koin",
  "react+three": "kristal",
  "mysql+react": "terompah",
  "filament+three": "kubus",
  "react+vue": "hantu",
};
export const wujudFor = (key) => WUJUD[key] || "asap";
const WARNA = {
  kunci: "#ffcf6a",
  peti: "#ffcf6a",
  koin: "#ffd35a",
  kristal: "#6fe3ff",
  terompah: "#ffb36a",
  kubus: "#f2b13b",
  hantu: "#cfe0ff",
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const sm = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const backOut = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

const WHITE = new THREE.Color("#ffffff");
const MOUTH = new THREE.Vector3(KUALI[0], 0.68, KUALI[1]);
const ATAS = new THREE.Vector3(KUALI[0], 1.5, KUALI[1]);
// Where the wujud is, s seconds in.
function wujudAt(kind, s, out) {
  if (kind === "hantu") {
    out.copy(MOUTH);
    out.y += 0.75 * sm(RACIK.show, RACIK.show + 1.4, s);
    out.x += Math.sin(s * 2.2) * 0.12;
    out.z += Math.cos(s * 1.7) * 0.06;
    const up = Math.max(0, s - (RACIK.gone - 1.2));
    out.y += up * up * 2.2;
    return out;
  }
  return out.copy(ATAS).add(new THREE.Vector3(0, Math.sin(s * 1.6) * 0.05, 0));
}

// ───────── the smoke ─────────
// One draw of soft puffs, each a point the vertex shader moves on its own
// clock: steam curling up while the pot boils, the burst rolling up into a
// cloud with a ring of smoke spilling over the rim, the coughs of a failed
// mix, and the small puff the wujud leaves in. Each puff is shaded as a ball:
// lit from above, and from below by the brew, brightest in the flash.
const KIND = { steam: 0, burst: 1, skirt: 2, leave: 3, cough: 4 };
function puffs() {
  const r = Math.random;
  const a = { aDir: [], aT0: [], aLife: [], aSpeed: [], aDrag: [], aRise: [], aSize: [], aGrow: [], aAlpha: [], aSeed: [], aKind: [] };
  const add = (kind, dir, p) => {
    a.aDir.push(dir.x, dir.y, dir.z);
    a.aKind.push(KIND[kind]);
    a.aSeed.push(r());
    for (const k of ["aT0", "aLife", "aSpeed", "aDrag", "aRise", "aSize", "aGrow", "aAlpha"]) a[k].push(p[k]);
  };
  const around = (out, up) => {
    const ang = r() * Math.PI * 2;
    return new THREE.Vector3(Math.cos(ang) * out, up, Math.sin(ang) * out);
  };
  for (let i = 0; i < 14; i++) add("steam", around(r() * 0.08, 1), { aT0: 0.25 + i * 0.075, aLife: 1.6, aSpeed: 0.45, aDrag: 1.2, aRise: 0.18, aSize: 0.07, aGrow: 0.2, aAlpha: 0.3 });
  for (let i = 0; i < 80; i++)
    add("burst", around(0.12 + r() * 0.42, 0.45 + r() * 0.6), {
      aT0: RACIK.pop + r() * 0.15,
      aLife: 2.4 + r() * 1.3,
      aSpeed: 2.3 + r() * 0.7,
      aDrag: 2.7,
      aRise: 0.1,
      aSize: 0.13 + r() * 0.08,
      aGrow: 0.32 + r() * 0.28,
      aAlpha: 0.5,
    });
  for (let i = 0; i < 20; i++)
    add("skirt", around(1, 0.06 + r() * 0.08), { aT0: RACIK.pop + r() * 0.06, aLife: 1.3 + r() * 0.6, aSpeed: 1.5 + r() * 0.4, aDrag: 3.2, aRise: 0.16, aSize: 0.1, aGrow: 0.24, aAlpha: 0.42 });
  for (let i = 0; i < 22; i++) {
    const d = new THREE.Vector3().randomDirection().multiplyScalar(0.6 + r() * 0.4);
    add("leave", d, { aT0: RACIK.gone + r() * 0.06, aLife: 1 + r() * 0.5, aSpeed: 1.1, aDrag: 3, aRise: 0.15, aSize: 0.08, aGrow: 0.2, aAlpha: 0.5 });
  }
  for (let i = 0; i < 40; i++)
    add("cough", around(0.08 + r() * 0.25, 0.6 + r() * 0.5), {
      aT0: RACIK.pop + (i < 20 ? 0.75 : 1.5) + r() * 0.08,
      aLife: 1.7 + r() * 0.8,
      aSpeed: 1.5 + r() * 0.6,
      aDrag: 2.6,
      aRise: 0.2,
      aSize: 0.1,
      aGrow: 0.3,
      aAlpha: 0.5,
    });
  const g = new THREE.BufferGeometry();
  const n = a.aKind.length;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("aDir", new THREE.BufferAttribute(new Float32Array(a.aDir), 3));
  for (const k of Object.keys(a)) if (k !== "aDir") g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a[k]), 1));
  return g;
}

const SMOKE_VERT = `
attribute vec3 aDir;
attribute float aT0, aLife, aSpeed, aDrag, aRise, aSize, aGrow, aAlpha, aSeed, aKind;
uniform float uS, uTime, uPx, uLeave, uCough;
uniform vec3 uMouth, uLeaveAt;
varying float vA, vRot, vLow, vShade;
void main(){
  float a = uS - aT0;
  float on = step(0.0, a) * step(a, aLife);
  if (aKind > 3.5) on *= uCough; else if (aKind > 2.5) on *= uLeave;
  vec3 o = (aKind > 2.5 && aKind < 3.5) ? uLeaveAt : uMouth;
  float t = max(a, 0.0);
  vec3 p = o + aDir * aSpeed * (1.0 - exp(-t * aDrag)) / aDrag;
  p.y += aRise * t;
  // the cloud turns slowly about its column, and every puff drifts
  float sw = t * (aSeed - 0.5) * 1.1;
  float c = cos(sw), s = sin(sw);
  p.xz = o.xz + mat2(c, -s, s, c) * (p.xz - o.xz);
  p += vec3(sin(uTime * 1.3 + aSeed * 40.0), 0.5 * sin(uTime * 0.9 + aSeed * 17.0), cos(uTime * 1.1 + aSeed * 31.0)) * 0.05 * min(t, 1.5);
  float size = aSize + aGrow * (1.0 - exp(-t * 1.6));
  vA = on * aAlpha * smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(aLife * 0.3, aLife, t));
  vRot = aSeed * 6.283 + t * (fract(aSeed * 7.0) - 0.5) * 1.4;
  vLow = 1.0 - smoothstep(0.0, 0.7, p.y - uMouth.y);
  vShade = 0.8 + 0.3 * fract(aSeed * 13.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = on * size * uPx * projectionMatrix[1][1] / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const SMOKE_FRAG = `
uniform sampler2D uMap;
uniform vec3 uSmoke, uFire;
uniform float uFlash;
varying float vA, vRot, vLow, vShade;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0 || vA < 0.002) discard;
  vec3 n = vec3(q.x, -q.y, sqrt(1.0 - r2));
  float c = cos(vRot), s = sin(vRot);
  float dens = texture2D(uMap, mat2(c, -s, s, c) * (gl_PointCoord - 0.5) + 0.5).a;
  float lit = 0.5 + 0.5 * dot(n, normalize(vec3(-0.3, 0.75, 0.55)));
  vec3 col = uSmoke * vShade * (0.35 + 0.75 * lit);
  float under = clamp(0.5 - 0.5 * n.y, 0.0, 1.0);
  col += uFire * under * (0.45 * vLow + 1.6 * uFlash);
  gl_FragColor = vec4(col, dens * vA);
  #include <colorspace_fragment>
}`;

const SMOKE = new THREE.Color("#c9c0b6");
const SOOT = new THREE.Color("#4b4540");
const FIRE = new THREE.Color("#ff8a3a");
function Asap() {
  const { size: view, gl } = useThree();
  const geo = useMemo(puffs, []);
  const mat = useRef();
  const pts = useRef();
  const flash = useRef();
  const light = useRef();
  const uniforms = useMemo(
    () => ({
      uMap: { value: asap() },
      uS: { value: -10 },
      uTime: { value: 0 },
      uPx: { value: 400 },
      uLeave: { value: 0 },
      uCough: { value: 0 },
      uFlash: { value: 0 },
      uMouth: { value: MOUTH.clone() },
      uLeaveAt: { value: new THREE.Vector3() },
      uSmoke: { value: new THREE.Color() },
      uFire: { value: new THREE.Color() },
    }),
    [],
  );
  useFrame(({ clock }) => {
    const r = gaib.racik;
    const s = r ? performance.now() / 1000 - r.t0 : -1;
    const on = s >= 0 && s < RACIK.end + 2;
    pts.current.visible = on;
    // the burst itself: a flash in the brew's colour
    const b = on ? s - RACIK.pop : -1;
    const f = b >= 0 ? Math.exp(-b * 5) : 0;
    flash.current.visible = f > 0.01;
    flash.current.scale.setScalar(0.4 + (1 - f) * 1.6);
    flash.current.material.opacity = f;
    flash.current.material.color.copy(gaib.kuali.color).lerp(WHITE, 0.4);
    light.current.intensity = f * 16;
    light.current.color.copy(gaib.kuali.color);
    if (!on) return;
    if (b >= 0 && b < 0.05 && !r.shook) {
      r.shook = true;
      gaib.shake = Math.max(gaib.shake || 0, 0.3);
    }
    const u = mat.current?.uniforms;
    if (!u) return;
    const gagal = r.wujud === "asap";
    u.uS.value = s;
    u.uTime.value = clock.elapsedTime;
    u.uPx.value = view.height * gl.getPixelRatio() * 0.5;
    u.uFlash.value = f;
    u.uCough.value = gagal ? 1 : 0;
    u.uLeave.value = gagal || r.wujud === "hantu" ? 0 : 1;
    if (!gagal) wujudAt(r.wujud, RACIK.gone, u.uLeaveAt.value);
    // pale smoke with a little of the brew in it; soot when the mix was wrong
    u.uSmoke.value.copy(gagal ? SOOT : SMOKE).lerp(gaib.kuali.color, gagal ? 0.15 : 0.22);
    u.uFire.value.copy(FIRE).lerp(gaib.kuali.color, 0.6);
  });
  return (
    <group>
      <points ref={pts} geometry={geo} frustumCulled={false} visible={false} renderOrder={1}>
        <shaderMaterial ref={mat} transparent depthWrite={false} uniforms={uniforms} vertexShader={SMOKE_VERT} fragmentShader={SMOKE_FRAG} />
      </points>
      <sprite ref={flash} position={MOUTH} visible={false}>
        <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {/* always in the scene: a light appearing would recompile every lit material */}
      <pointLight ref={light} position={[MOUTH.x, MOUTH.y + 0.3, MOUTH.z]} intensity={0} distance={5} decay={2} />
    </group>
  );
}

// ───────── the wujud ─────────
const emas = new THREE.MeshStandardMaterial({
  color: "#e8b64a",
  metalness: 0.85,
  roughness: 0.28,
  emissive: "#5a3a08",
});
const kayu = new THREE.MeshStandardMaterial({
  color: "#6b3f22",
  roughness: 0.8,
  side: THREE.DoubleSide,
});
const hitam = new THREE.MeshBasicMaterial({ color: "#0d0705" });

function Kunci() {
  return (
    <group rotation-z={0.5}>
      <mesh material={emas} position={[-0.14, 0, 0]}>
        <torusGeometry args={[0.065, 0.02, 10, 24]} />
      </mesh>
      <mesh material={emas} position={[0.03, 0, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.016, 0.016, 0.28, 10]} />
      </mesh>
      <mesh material={emas} position={[-0.065, 0, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.026, 0.026, 0.03, 12]} />
      </mesh>
      <mesh material={emas} position={[0.13, -0.04, 0]}>
        <boxGeometry args={[0.025, 0.06, 0.02]} />
      </mesh>
      <mesh material={emas} position={[0.08, -0.035, 0]}>
        <boxGeometry args={[0.022, 0.05, 0.02]} />
      </mesh>
    </group>
  );
}

function Peti() {
  return (
    <group position-y={-0.05}>
      <mesh material={kayu}>
        <boxGeometry args={[0.34, 0.18, 0.22]} />
      </mesh>
      {[-0.12, 0.12].map((x) => (
        <mesh key={x} material={emas} position={[x, 0, 0]}>
          <boxGeometry args={[0.03, 0.185, 0.225]} />
        </mesh>
      ))}
      {/* the lid, open on its back hinge, light spilling out */}
      <group position={[0, 0.09, -0.11]} rotation-x={-0.75}>
        <mesh material={kayu} position={[0, 0, 0.11]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.11, 0.11, 0.34, 16, 1, false, 0, Math.PI]} />
        </mesh>
      </group>
      <sprite position={[0, 0.15, 0.02]} scale={0.55}>
        <spriteMaterial map={glow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#ffd27a" />
      </sprite>
    </group>
  );
}

function Koin() {
  const ring = useRef();
  useFrame(({ clock }) => ring.current?.children.forEach((c, i) => (c.rotation.y = clock.elapsedTime * 3 + i)));
  return (
    <group ref={ring}>
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 0.2, Math.sin(i * 2.1) * 0.06, Math.sin(a) * 0.2]}>
            <mesh material={emas} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.05, 0.05, 0.012, 20]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Kristal() {
  const wire = useRef();
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.24, 0)), []);
  useFrame((_, dt) => {
    if (!wire.current) return;
    wire.current.rotation.y -= dt * 1.6;
    wire.current.rotation.x += dt * 0.7;
  });
  return (
    <group>
      <mesh scale={[1, 1.5, 1]}>
        <octahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial color="#6fe3ff" emissive="#1f7a9a" roughness={0.1} flatShading transparent opacity={0.9} />
      </mesh>
      <lineSegments ref={wire} geometry={edges}>
        <lineBasicMaterial color="#aef3ff" transparent opacity={0.8} />
      </lineSegments>
    </group>
  );
}

function Kubus() {
  const box = useRef();
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(0.22, 0.22, 0.22)), []);
  useFrame(() => {
    // it glitches: now and then it jumps and stretches for a frame
    const g = box.current;
    if (!g) return;
    const glitch = Math.random() < 0.08;
    g.position.set(glitch ? (Math.random() - 0.5) * 0.08 : 0, glitch ? (Math.random() - 0.5) * 0.05 : 0, 0);
    g.scale.set(glitch ? 1.4 : 1, glitch ? 0.7 : 1, 1);
  });
  return (
    <group ref={box} rotation={[0.5, 0.6, 0]}>
      <mesh>
        <boxGeometry args={[0.22, 0.22, 0.22]} />
        <meshStandardMaterial color="#3a2a10" emissive="#6a4a10" roughness={0.4} transparent opacity={0.85} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#ffd36a" />
      </lineSegments>
    </group>
  );
}

function Terompah() {
  return (
    <group rotation-x={0.45}>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.075, 0, 0]} rotation-y={s * 0.1}>
          <mesh material={kayu}>
            <boxGeometry args={[0.09, 0.03, 0.26]} />
          </mesh>
          {[0.07, -0.08].map((z) => (
            <mesh key={z} material={kayu} position={[0, -0.03, z]}>
              <boxGeometry args={[0.08, 0.03, 0.03]} />
            </mesh>
          ))}
          <mesh position={[0, 0.015, 0.05]}>
            <torusGeometry args={[0.042, 0.011, 6, 14, Math.PI]} />
            <meshStandardMaterial color="#8a1f16" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function hantuGeometry() {
  const pts = [
    [0.001, 0.24],
    [0.05, 0.23],
    [0.09, 0.19],
    [0.11, 0.12],
    [0.115, 0.03],
    [0.13, -0.08],
    [0.16, -0.18],
    [0.17, -0.22],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 32);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -0.1) p.setY(i, y + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 7) * 0.03 * ((-0.1 - y) / 0.12));
  }
  g.computeVertexNormals();
  return g;
}
function Hantu({ matRef }) {
  const geo = useMemo(hantuGeometry, []);
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial ref={matRef} color="#e8eeff" emissive="#7f8fb8" roughness={0.6} transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={hitam} position={[s * 0.04, 0.13, 0.1]} scale={[0.018, 0.03, 0.01]}>
          <sphereGeometry args={[1, 10, 8]} />
        </mesh>
      ))}
      {/* its mouth, open in a long wail */}
      <mesh material={hitam} position={[0, 0.045, 0.112]} scale={[0.02, 0.04, 0.01]}>
        <sphereGeometry args={[1, 10, 8]} />
      </mesh>
    </group>
  );
}

function Wujud() {
  const [kind, setKind] = useState(null);
  const holder = useRef();
  const spin = useRef();
  const halo = useRef();
  const light = useRef();
  const ghost = useRef();
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, camera }) => {
    const r = gaib.racik;
    const s = r ? performance.now() / 1000 - r.t0 : -1;
    const want = s >= 0 && s < RACIK.end && r.wujud !== "asap" ? r.wujud : null;
    if (want !== kind) setKind(want);
    const g = holder.current;
    if (!want || !g) {
      if (g) g.visible = false;
      if (light.current) light.current.intensity = 0;
      return;
    }
    const t = clock.elapsedTime;
    wujudAt(want, s, at);
    g.position.copy(at);
    const come = clamp01(backOut(clamp01((s - RACIK.show) / 0.6)));
    const go = want === "hantu" ? 1 : 1 - sm(RACIK.gone - 0.1, RACIK.gone + 0.2, s);
    const k = come * go;
    g.visible = k > 0.001;
    g.scale.setScalar(Math.max(0.0001, k) * (want === "hantu" ? 1 : 1.3));
    // the floating things turn; the ghost faces the guest
    const face = Math.atan2(camera.position.x - at.x, camera.position.z - at.z);
    if (spin.current) spin.current.rotation.y = want === "hantu" ? face : t * 1.1;
    if (ghost.current) ghost.current.opacity = 0.85 * (1 - sm(RACIK.gone - 0.4, RACIK.gone + 0.6, s));
    const hum = k * (1 - (want === "hantu" ? sm(RACIK.gone - 0.4, RACIK.gone + 0.6, s) : 0));
    halo.current.visible = hum > 0.01;
    halo.current.scale.setScalar(0.9 * hum + Math.sin(t * 4) * 0.03);
    halo.current.material.color.set(WARNA[want]);
    light.current.position.copy(at);
    light.current.intensity = 4 * k;
    light.current.color.set(WARNA[want]);
  });
  return (
    <group>
      <group ref={holder} visible={false}>
        <sprite ref={halo} scale={0.001}>
          <spriteMaterial map={glow()} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <group ref={spin}>
          {kind === "kunci" && <Kunci />}
          {kind === "peti" && <Peti />}
          {kind === "koin" && <Koin />}
          {kind === "kristal" && <Kristal />}
          {kind === "kubus" && <Kubus />}
          {kind === "terompah" && <Terompah />}
          {kind === "hantu" && <Hantu matRef={ghost} />}
        </group>
      </group>
      <pointLight ref={light} intensity={0} distance={3} decay={2} />
    </group>
  );
}

export default function Racik() {
  return (
    <>
      <Asap />
      <Wujud />
    </>
  );
}
