// Prepares the dunia gaib's 3D models (assets-src/gaib/README.md) for the web:
// reads each source (a .glb, or a folder holding a .gltf with its files),
// drops what is unused, merges duplicates, resamples the animations, turns
// textures into WebP (at most 1024 px; the dukun's 2048, as the camera comes
// close to his face) and compresses the geometry with
// DRACO. Writes public/gaib/<id>.glb and lists them in public/gaib/manifest.json,
// which the scene reads to swap its stand-ins for the real thing.
//
//   node scripts/gaib-assets.mjs            all models found
//   node scripts/gaib-assets.mjs --info     also print each model's clips,
//                                           size and node names
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, draco, metalRough, prune, resample, textureCompress, weld } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";
import sharp from "sharp";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const SRC = "assets-src/gaib";
const OUT = "public/gaib";
const MODELS = ["kucing", "dukun", "rumah"];
const TEXTURE = { dukun: 2048 };
const info = process.argv.includes("--info");

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "draco3d.decoder": await draco3d.createDecoderModule(),
    "draco3d.encoder": await draco3d.createEncoderModule(),
  });

// kucing.glb, or kucing/ holding scene.gltf (Sketchfab's glTF zip, extracted).
async function findSource(id) {
  const files = await readdir(SRC);
  const glb = files.find((f) => f.toLowerCase() === id + ".glb");
  if (glb) return path.join(SRC, glb);
  if (files.includes(id)) {
    const dir = path.join(SRC, id);
    if ((await stat(dir)).isDirectory()) {
      const inner = (await readdir(dir)).find((f) => /\.(gltf|glb)$/i.test(f));
      if (inner) return path.join(dir, inner);
    }
  }
  return null;
}

await mkdir(OUT, { recursive: true });
const done = [];
for (const id of MODELS) {
  const src = await findSource(id);
  if (!src) {
    console.log(`${id}: no source yet (${SRC}/${id}.glb or ${SRC}/${id}/scene.gltf)`);
    continue;
  }
  const doc = await io.read(src);
  if (info) {
    const root = doc.getRoot();
    console.log(`\n${id} <- ${src}`);
    console.log("  clips:", root.listAnimations().map((a) => `${a.getName()} (${a.listChannels().length} ch)`).join(", ") || "none");
    console.log("  meshes:", root.listMeshes().map((m) => m.getName()).join(", "));
    console.log("  materials:", root.listMaterials().map((m) => m.getName()).join(", "));
    console.log("  skins:", root.listSkins().length, "· joints:", root.listSkins()[0]?.listJoints().map((j) => j.getName()).join(", "));
  }
  await doc.transform(
    // Old spec/gloss materials (three.js no longer reads them) → metal/rough.
    metalRough(),
    dedup(),
    prune(),
    weld(),
    resample(),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [TEXTURE[id] || 1024, TEXTURE[id] || 1024], quality: 82 }),
    draco({ quantizePosition: 14 }),
  );
  const out = path.join(OUT, id + ".glb");
  await io.write(out, doc);
  const kb = Math.round((await stat(out)).size / 1024);
  console.log(`${id} -> ${out} (${kb} KB)`);
  done.push(id);
}
await writeFile(path.join(OUT, "manifest.json"), JSON.stringify(done) + "\n");
console.log(`manifest: ${done.length ? done.join(", ") : "none"}`);
