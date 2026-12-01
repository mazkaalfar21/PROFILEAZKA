import * as THREE from "three";

// The visit, stage by stage. Each stage says where the camera stands and
// looks, where the cat goes (a node in nav.js) and what it faces there, who
// speaks, and which choices the visitor gets. The words live in copy.js
// (gaib.tur[stage]); the choices' labels too.
//
// cam: [position, look-at target], metres. The house front wall is z = 0.
export const STAGES = {
  luar: {
    cam: [[0, 1.7, 10.5], [0, 2.1, 0]],
    room: "luar",
    choices: [["ketuk", "masuk"]],
  },
  masuk: {
    // The door swings and the camera walks in; no talking.
    cam: [[0, 1.55, -0.5], [0.2, 0.7, -3.5]],
    room: "tamu",
    cat: { to: "pintu", face: "camera" },
  },
  sapa: {
    // crouched, at the cat's height
    cam: [[0.05, 0.78, -0.3], [0.42, 0.32, -1.5]],
    room: "tamu",
    speaker: "kucing",
    cat: { to: "pintu", face: "camera" },
    choices: [["antar", "lemari"], ["sendiri", "bebas"]],
  },
  lemari: {
    // square on to the wardrobe, so its heirlooms line up in front of us
    cam: [[-1.25, 1.55, -4.85], [-4.4, 1.4, -5.0]],
    room: "tamu",
    speaker: "kucing",
    cat: { to: "lemari", face: [-4.2, -5.0] },
    choices: [["buka", "@lemari"], ["lanjut", "kitab"]],
  },
  kitab: {
    cam: [[-0.5, 1.45, -1.35], [-1.8, 0.55, -3.2]],
    room: "tamu",
    speaker: "kucing",
    cat: { to: "meja", face: [-1.8, -3.2] },
    choices: [["baca", "@kitab"], ["lanjut", "kuali"]],
  },
  kuali: {
    cam: [[0.5, 1.75, -2.4], [2.3, 0.6, -4.6]],
    room: "tamu",
    speaker: "kucing",
    cat: { to: "kuali", face: [2.2, -4.5] },
    choices: [["racik", "@ramuan"], ["lanjut", "cermin"]],
  },
  cermin: {
    cam: [[1.4, 1.5, -0.9], [4.6, 1.3, -2.0]],
    room: "tamu",
    speaker: "kucing",
    cat: { to: "cermin", face: [4.6, -2.0] },
    choices: [["tembus", "@cermin"], ["lanjut", "tanya"]],
  },
  tanya: {
    cam: [[0, 1.5, -4.4], [0, 1.25, -8]],
    room: "tamu",
    speaker: "kucing",
    cat: { to: "tirai", face: "camera" },
    choices: [["mau", "ruangDukun"], ["nanti", "bebas"]],
  },
  ruangDukun: {
    cam: [[0, 1.15, -9.0], [0, 0.85, -11.55]],
    room: "dukun",
    speaker: "dukun",
    cat: { to: "dukun", face: [0, -11.6] },
    choices: [["mantra", "@mantra"], ["pusaka", "@pusaka"], ["suasana", "@suasana"], ["panggil", "@lilin"], ["keluar", "bebas"]],
  },
  bebas: {
    // Free roaming the front room: everything can be touched.
    cam: [[0.2, 2.35, -0.3], [0, 0.55, -4.8]],
    room: "tamu",
    speaker: "kucing",
    cat: { to: "tengah", face: "camera" },
    choices: [["bola", "@bola"], ["dukun", "ruangDukun"], ["ulang", "sapa"]],
  },
};

// The chapter menu in the corner.
export const CHAPTERS = [
  ["luar", "luar"],
  ["tamu", "bebas"],
  ["dukun", "ruangDukun"],
];

// Which stage an object opens when it is clicked in the room.
export const OBJECT_STAGE = { lemari: "lemari", kitab: "kitab", kuali: "kuali", cermin: "cermin", tirai: "tanya", pintu: "masuk" };

const v = (a) => new THREE.Vector3(...a);
// On a tall screen the lens widens instead (CameraRig); only outside, where
// there is room, does the camera also step back to fit the whole house.
export function camFor(stage, aspect) {
  const [p, t] = STAGES[stage].cam;
  const pos = v(p),
    target = v(t);
  if (aspect < 1 && stage === "luar") pos.sub(target).multiplyScalar(1.3).add(target);
  return { pos, target };
}
