// Rigs the dukun made from the character sheet (an image-to-3D mesh with one
// texture, standing in an A-pose, facing +z) with a Mixamo-named skeleton, so
// DukunGlb.jsx can sit him bersila and move his arms as it does any Mixamo
// rig. The rig is built here rather than by Mixamo's auto-rigger, which
// refused the first mesh made from this character:
//
// - the joints are placed from measurements of the mesh (JOINTS, metres,
//   with the model scaled to HEIGHT and standing on y = 0);
// - every vertex is weighted to the bones by its distance to each bone as a
//   capsule, the nearest four kept, then the weights are smoothed across the
//   surface so the robe bends in folds rather than tearing at a line;
// - smooth normals are computed over the welded surface (the source has
//   none), the material is made matte cloth;
// - a short clip, "Duduk", keys every bone (DukunGlb lays its own pose over
//   the clip each frame, so the clip must set every bone) and breathes.
//
// Run: node scripts/rig-dukun.mjs [source.glb] [out.glb]
//   default assets-src/gaib/dukun-baru/dukun-apose.glb -> assets-src/gaib/dukun.glb
// then node scripts/gaib-assets.mjs to compress it into public/gaib/.
import { Document, NodeIO } from "@gltf-transform/core";

const SRC = process.argv[2] || "assets-src/gaib/dukun-baru/dukun-apose.glb";
const OUT = process.argv[3] || "assets-src/gaib/dukun.glb";
const HEIGHT = 1.75;

// The middle of him in x (the mesh is centred on its bounding box, and his
// wide right sleeve pulls that off his spine).
const CX = -0.015;
// name, parent, position (metres, his left is +x, he faces +z), capsule
// radius, and whether it deforms skin. Measured from height slices of the
// mesh (A-pose): the shins part below 0.45 m, the feet point to +z, the neck
// is narrowest at 1.6 m, the sleeves leave the robe below 1.05 m and the
// hands hang free at ±0.33 m between 0.95 and 0.75 m.
const J = [
  ["Hips", null, [CX, 0.95, 0], 0.15, true],
  ["Spine", "Hips", [CX, 1.05, 0], 0.15, true],
  ["Spine1", "Spine", [CX, 1.17, 0.005], 0.15, true],
  ["Spine2", "Spine1", [CX, 1.29, 0.01], 0.15, true],
  ["Neck", "Spine2", [CX, 1.47, 0.01], 0.05, true],
  ["Head", "Neck", [CX, 1.55, 0.01], 0.09, true],
  ["HeadTop_End", "Head", [CX, 1.76, 0.03], 0, false],
  // the jaw hinges below his ears; it takes his chin and lower lip (set in
  // the head's weights below), so he can mutter (komat-kamit)
  ["Jaw", "Head", [CX, 1.585, -0.01], 0, true],
];
for (const [s, side] of [
  [1, "Left"],
  [-1, "Right"],
]) {
  const x = (v) => CX + s * v;
  J.push(
    [side + "Shoulder", "Spine2", [x(0.06), 1.43, 0], 0.06, true],
    [side + "Arm", side + "Shoulder", [x(0.17), 1.4, 0], 0.065, true],
    [side + "ForeArm", side + "Arm", [x(0.23), 1.18, 0], 0.06, true],
    [side + "Hand", side + "ForeArm", [x(0.3), 0.95, 0.02], 0.045, true],
    [side + "HandEnd", side + "Hand", [x(0.34), 0.75, 0.045], 0, false],
    [side + "UpLeg", "Hips", [x(0.1), 0.88, 0], 0.11, true],
    [side + "Leg", side + "UpLeg", [x(0.11), 0.49, 0], 0.075, true],
    [side + "Foot", side + "Leg", [x(0.12), 0.1, -0.03], 0.05, true],
    [side + "ToeBase", side + "Foot", [x(0.125), 0.03, 0.09], 0.035, true],
    [side + "Toe_End", side + "ToeBase", [x(0.125), 0.03, 0.18], 0, false],
  );
}
const byName = new Map(J.map((j, i) => [j[0], i]));
const children = (i) => J.map((j, k) => [j, k]).filter(([j]) => j[1] === J[i][0]).map(([, k]) => k);

// ── read and normalise the mesh ──
const io = new NodeIO();
const src = await io.read(SRC);
const srcNode = src.getRoot().listNodes().find((n) => n.getMesh());
const prim = srcNode.getMesh().listPrimitives()[0];
const M = srcNode.getWorldMatrix();
const posA = prim.getAttribute("POSITION");
const uvA = prim.getAttribute("TEXCOORD_0");
const idxA = prim.getIndices();
const n = posA.getCount();
const P = new Float32Array(n * 3);
let lo = [Infinity, Infinity, Infinity],
  hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < n; i++) {
  const [x, y, z] = posA.getElement(i, []);
  const q = [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];
  for (let k = 0; k < 3; k++) {
    P[i * 3 + k] = q[k];
    lo[k] = Math.min(lo[k], q[k]);
    hi[k] = Math.max(hi[k], q[k]);
  }
}
const sc = HEIGHT / (hi[1] - lo[1]);
for (let i = 0; i < n; i++) {
  P[i * 3] = (P[i * 3] - (lo[0] + hi[0]) / 2) * sc;
  P[i * 3 + 1] = (P[i * 3 + 1] - lo[1]) * sc;
  P[i * 3 + 2] = (P[i * 3 + 2] - (lo[2] + hi[2]) / 2) * sc;
}
let tri = Array.from({ length: idxA.getCount() }, (_, i) => idxA.getScalar(i));

// Below the armpit the sleeves and hands hang apart from the robe. armSide()
// says which arm a vertex there belongs to (0 for the robe): it is outside a
// line running from the robe's edge at the armpit (±0.185 m at 1.0 m) out to
// its hem's edge at the hands' tips. Any triangle the mesh still has joining
// an arm to the robe there is cut, so a raised hand never drags a streak of
// robe with it. (The material is two-sided, so a cut never shows through.)
const ARMPIT_Y = 1.06;
const armSide = (i) => {
  const x = P[i * 3] - CX,
    y = P[i * 3 + 1];
  if (y < 0.72 || y > ARMPIT_Y) return 0;
  return Math.abs(x) > 0.185 + (1.0 - y) * 0.26 ? Math.sign(x) : 0;
};
{
  const kept = [];
  let cut = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]];
    const h = v.map(armSide);
    const bridge = h.some((s) => s) && v.some((i, k) => !h[k] && P[i * 3 + 1] < 1.0);
    if (bridge) cut++;
    else kept.push(...v);
  }
  tri = kept;
  console.log(`cut ${cut} triangles joining the arms to the robe`);
}

// Weld by position: texture seams split vertices, and the weights and normals
// must agree across a seam.
const weldId = new Int32Array(n);
const reps = [];
{
  const map = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)}`;
    if (!map.has(k)) {
      map.set(k, reps.length);
      reps.push(i);
    }
    weldId[i] = map.get(k);
  }
}
const W = reps.length;
const nbr = Array.from({ length: W }, () => new Set());
for (let t = 0; t < tri.length; t += 3) {
  const a = weldId[tri[t]],
    b = weldId[tri[t + 1]],
    c = weldId[tri[t + 2]];
  nbr[a].add(b).add(c);
  nbr[b].add(a).add(c);
  nbr[c].add(a).add(b);
}

// ── weights ──
const deform = J.map((j, i) => i).filter((i) => J[i][4]);
const seg = (i) => {
  const a = J[i][2];
  const kids = children(i);
  // a bone runs to its child; the hips and spine2 to the next bone up the
  // spine, so their capsules lie along the body
  const toward = J[i][0] === "Hips" ? byName.get("Spine") : J[i][0] === "Spine2" ? byName.get("Neck") : kids[0];
  const b = toward != null ? J[toward][2] : a;
  return [a, b];
};
const segs = deform.map(seg);
const distSeg = (p, [a, b]) => {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9;
  const t = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
};
const side = (name) => (name.startsWith("Left") ? 1 : name.startsWith("Right") ? -1 : 0);
const isLeg = (name) => /UpLeg|Leg$|Foot|ToeBase/.test(name);
const isArm = (name) => /Arm|Hand|Shoulder/.test(name);
const wts = Array.from({ length: W }, () => new Float32Array(deform.length));
for (let w = 0; w < W; w++) {
  const i = reps[w];
  const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const arm = armSide(i);
  for (let k = 0; k < deform.length; k++) {
    const name = J[deform[k]][0];
    const s = side(name);
    // a leg never takes the other side, nor anything above the waist; an arm
    // never takes the far side, nor the robe below the armpit; a hanging
    // sleeve or hand is only ever its own arm's
    if (name === "Jaw") continue;
    if (s && (p[0] - CX) * s < -0.03) continue;
    if (isLeg(name) && p[1] > 0.98) continue;
    if (isArm(name) && p[1] < ARMPIT_Y && arm !== s) continue;
    if (arm && !(isArm(name) && s === arm)) continue;
    const d = Math.max(distSeg(p, segs[k]) - J[deform[k]][3], 0.004);
    wts[w][k] = 1 / Math.pow(d, 4);
  }
}
const normalise = (a) => {
  let s = 0;
  for (const x of a) s += x;
  if (s > 0) for (let k = 0; k < a.length; k++) a[k] /= s;
};
wts.forEach(normalise);
// smooth across the surface
for (let it = 0; it < 6; it++) {
  const next = wts.map((a) => Float32Array.from(a));
  for (let w = 0; w < W; w++) {
    if (!nbr[w].size) continue;
    const acc = new Float32Array(deform.length);
    for (const u of nbr[w]) for (let k = 0; k < deform.length; k++) acc[k] += wts[u][k];
    for (let k = 0; k < deform.length; k++) next[w][k] = wts[w][k] * 0.5 + (acc[k] / nbr[w].size) * 0.5;
  }
  for (let w = 0; w < W; w++) wts[w] = next[w];
}
// The head is one rigid piece: by distance alone his chin and jaw fell to the
// wide chest capsule, so when he turned or nodded his chin stayed put and his
// face bent. Everything above the chin (1.525 m at the front) goes wholly to
// the head, and the neck below it blends into that over 5 cm. The robe's
// stand collar, which reaches up behind his head and beside his jaw, stays
// with the body. Of the head's share, the chin and lower lip below his mouth
// (1.563 m, read off the texture) go to the jaw, fading out over 2 cm up to
// the lips and toward his cheeks, so it opens without tearing.
{
  const head = deform.indexOf(byName.get("Head"));
  const jaw = deform.indexOf(byName.get("Jaw"));
  const sm = (a, b, x) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  let rigid = 0,
    chin = 0;
  for (let w = 0; w < W; w++) {
    const i = reps[w];
    const x = P[i * 3] - CX,
      y = P[i * 3 + 1],
      z = P[i * 3 + 2];
    if (y < 1.47) continue;
    if (y < 1.57 && (z < -0.085 || Math.abs(x) > 0.075)) continue;
    const t = y >= 1.525 ? 1 : ((y - 1.47) / 0.055) ** 2 * (3 - 2 * ((y - 1.47) / 0.055));
    const jw = (1 - sm(1.552, 1.572, y)) * sm(0.03, 0.08, z) * (1 - sm(0.055, 0.078, Math.abs(x)));
    for (let k = 0; k < deform.length; k++) wts[w][k] *= 1 - t;
    wts[w][head] += t * (1 - jw);
    wts[w][jaw] += t * jw;
    if (t === 1) rigid++;
    if (t * jw > 0.5) chin++;
  }
  console.log(`${rigid} vertices rigid with the head, ${chin} of them led by the jaw`);
}
// keep the four strongest
const JOINTS = new Uint16Array(n * 4);
const WEIGHTS = new Float32Array(n * 4);
const top = new Array(W);
for (let w = 0; w < W; w++) {
  const order = [...wts[w].keys()].sort((a, b) => wts[w][b] - wts[w][a]).slice(0, 4);
  let s = order.reduce((acc, k) => acc + wts[w][k], 0) || 1;
  top[w] = order.map((k) => [deform[k], wts[w][k] / s]);
}
for (let i = 0; i < n; i++) {
  top[weldId[i]].forEach(([j, v], k) => {
    JOINTS[i * 4 + k] = j;
    WEIGHTS[i * 4 + k] = v;
  });
}

// ── smooth normals over the welded surface ──
const NW = new Float32Array(W * 3);
for (let t = 0; t < tri.length; t += 3) {
  const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]];
  const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
  const e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
  const nx = e1[1] * e2[2] - e1[2] * e2[1],
    ny = e1[2] * e2[0] - e1[0] * e2[2],
    nz = e1[0] * e2[1] - e1[1] * e2[0];
  for (const v of [a, b, c]) {
    const w = weldId[v];
    NW[w * 3] += nx;
    NW[w * 3 + 1] += ny;
    NW[w * 3 + 2] += nz;
  }
}
const NORM = new Float32Array(n * 3);
for (let i = 0; i < n; i++) {
  const w = weldId[i];
  const l = Math.hypot(NW[w * 3], NW[w * 3 + 1], NW[w * 3 + 2]) || 1;
  for (let k = 0; k < 3; k++) NORM[i * 3 + k] = NW[w * 3 + k] / l;
}

// ── build the rigged document ──
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene("Dukun");
const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buf);
const nodes = J.map(([name, parent, p]) => {
  const pp = parent ? J[byName.get(parent)][2] : [0, 0, 0];
  return doc.createNode("mixamorig:" + name).setTranslation([p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]]);
});
J.forEach(([, parent], i) => parent && nodes[byName.get(parent)].addChild(nodes[i]));
scene.addChild(nodes[0]);

const tex = src.getRoot().listTextures()[0];
const texture = doc.createTexture("kulit").setImage(tex.getImage()).setMimeType(tex.getMimeType());
const material = doc.createMaterial("Dukun").setBaseColorTexture(texture).setMetallicFactor(0).setRoughnessFactor(0.85).setDoubleSided(true);
const uv = new Float32Array(n * 2);
for (let i = 0; i < n; i++) uv.set(uvA.getElement(i, []), i * 2);
const prim2 = doc
  .createPrimitive()
  .setMaterial(material)
  .setIndices(acc("SCALAR", Uint32Array.from(tri)))
  .setAttribute("POSITION", acc("VEC3", P))
  .setAttribute("NORMAL", acc("VEC3", NORM))
  .setAttribute("TEXCOORD_0", acc("VEC2", uv))
  .setAttribute("JOINTS_0", acc("VEC4", JOINTS))
  .setAttribute("WEIGHTS_0", acc("VEC4", WEIGHTS));
const mesh = doc.createMesh("Dukun").addPrimitive(prim2);
// inverse bind matrices: the bones carry no rotation, so each is a translation
const ibm = new Float32Array(J.length * 16);
J.forEach(([, , p], i) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], i * 16));
const skin = doc.createSkin("Dukun").setSkeleton(nodes[0]).setInverseBindMatrices(acc("MAT4", ibm));
nodes.forEach((nd) => skin.addJoint(nd));
scene.addChild(doc.createNode("Dukun").setMesh(mesh).setSkin(skin));

// "Duduk": every bone keyed; the chest rises and falls, the head with it.
const T = [0, 1.6, 3.2, 4.8];
const anim = doc.createAnimation("Duduk");
const qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const breath = { Spine: 0.012, Spine1: 0.018, Spine2: 0.012, Neck: -0.02, Head: -0.012, LeftShoulder: 0.0, RightShoulder: 0.0 };
J.forEach(([name], i) => {
  const a = breath[name] || 0;
  const keys = T.flatMap((_, k) => qx(k % 2 ? a : 0));
  const sampler = doc.createAnimationSampler().setInput(acc("SCALAR", Float32Array.from(T))).setOutput(acc("VEC4", Float32Array.from(keys))).setInterpolation("LINEAR");
  anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodes[i]).setTargetPath("rotation").setSampler(sampler));
});
{
  const t0 = nodes[0].getTranslation();
  const keys = T.flatMap(() => t0);
  const sampler = doc.createAnimationSampler().setInput(acc("SCALAR", Float32Array.from(T))).setOutput(acc("VEC3", Float32Array.from(keys))).setInterpolation("LINEAR");
  anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodes[0]).setTargetPath("translation").setSampler(sampler));
}

await io.write(OUT, doc);
const share = new Map();
top.forEach((t) => share.set(J[t[0][0]][0], (share.get(J[t[0][0]][0]) || 0) + 1));
console.log(`${OUT}: ${n} vertices (${W} welded), ${tri.length / 3} faces, ${J.length} joints`);
console.log("vertices led by each bone:", Object.fromEntries([...share].sort((a, b) => b[1] - a[1])));
