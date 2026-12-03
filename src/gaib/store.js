import * as THREE from "three";

// What the 3D frame loop and the DOM overlay share without re-rendering React
// on every frame. React state (src/gaib/Gaib.jsx) decides the story; this
// holds the live values the scene animates toward.
export const gaib = {
  reduced: false,
  door: 0, // 0 shut → 1 open; tweened
  curtain: 0, // dukun-room curtain, 0 shut → 1 open
  lemari: 0, // wardrobe doors
  kitab: 0, // primbon cover
  pointer: new THREE.Vector2(), // -1…1, for the camera's gentle sway
  camera: null, // the live camera, for the cat to look at
  // The cauldron: its liquid colour and how lively it boils.
  kuali: { color: new THREE.Color("#3a7a4a"), boil: 0.3 },
  // The dukun room's weather (Sihir suasana).
  mood: { flame: new THREE.Color("#ffb347"), light: new THREE.Color("#ff9a4a"), fog: new THREE.Color("#0b0708"), level: 1 },
  dukun: { pose: "duduk", cast: 0, komat: null }, // duduk | bicara | sihir
  cat: { x: 0.35, z: -1.5, heading: Math.PI, petting: false, sit: 1 },
  ball: null, // { pos: Vector3, vel: Vector3, rest: bool }
  racik: null, // a brew bursting into its wujud: { wujud, t0 } (Racik.jsx)
  levitate: 0, // Ilmu melayang: 0 grounded → 1 everything in the dukun's room afloat
};

if (import.meta.env.DEV) window.__gaib = gaib;
