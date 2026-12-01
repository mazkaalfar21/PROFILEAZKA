// Turns the object photos in assets-src/rumah/ into the transparent images the
// GAIB Rumah places in its room (src/Rumah.jsx):
//
// - public/rumah/<id>.webp     the object alone, trimmed to its edges.
// - public/rumah/manifest.json the ids that have a photo; the room draws the
//                              rest as SVG.
//
// A source belongs to an object when its name contains the object id, so
// "Lemari pusaka (lemari).png" maps to lemari. Photos are generated on a flat
// grey ground (assets-src/rumah/PROMPTS.md); the ground colour is read from
// the corners and keyed out by colour distance. A PNG that already has a
// transparent background is used as it is.
// Run: node scripts/rumah.mjs
import sharp from "sharp";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const SRC = "assets-src/rumah";
const OUT = "public/rumah";
const IDS = ["lemari", "kitab", "lilin", "cermin", "kucing"];
const MAX = 900; // longest side of the output
// Colour distance (0–441) from the ground: below KEY[0] is ground, above
// KEY[1] is object, between is a soft edge.
const KEY = [22, 48];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

async function cutout(file, out) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = (x, y) => (y * w + x) * 4;
  // Already transparent at the corners: nothing to key.
  const corners = [px(2, 2), px(w - 3, 2), px(2, h - 3), px(w - 3, h - 3)];
  const transparent = corners.every((i) => data[i + 3] < 16);
  if (!transparent) {
    // The ground: the average of four corner patches.
    const bg = [0, 0, 0];
    let n = 0;
    const patch = Math.max(4, Math.round(Math.min(w, h) * 0.03));
    for (const [cx, cy] of [[0, 0], [w - patch, 0], [0, h - patch], [w - patch, h - patch]])
      for (let y = cy; y < cy + patch; y++)
        for (let x = cx; x < cx + patch; x++) {
          const i = px(x, y);
          bg[0] += data[i];
          bg[1] += data[i + 1];
          bg[2] += data[i + 2];
          n++;
        }
    bg.forEach((v, k) => (bg[k] = v / n));
    for (let i = 0; i < data.length; i += 4) {
      const d = Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);
      data[i + 3] = Math.round(smooth(KEY[0], KEY[1], d) * data[i + 3]);
    }
  }
  // Trim the empty margin (sharp trims to the top-left pixel, now clear),
  // then fit the longest side.
  const trimmed = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  return sharp(trimmed)
    .trim({ threshold: 4 })
    .resize(MAX, MAX, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90, effort: 6 })
    .toFile(out);
}

const files = (await readdir(SRC)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
const key = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
await mkdir(OUT, { recursive: true });

const done = [];
for (const id of IDS) {
  const matches = files.filter((f) => key(f).includes(id));
  if (matches.length !== 1) {
    console.log(`${id}: ${matches.length ? "more than one source: " + matches.join(", ") : "no photo yet, the room keeps its drawing"}`);
    continue;
  }
  const res = await cutout(path.join(SRC, matches[0]), path.join(OUT, id + ".webp"));
  console.log(`${id} <- ${matches[0]}  (${res.width}×${res.height}, ${Math.round(res.size / 1024)} KB)`);
  done.push(id);
}
await writeFile(path.join(OUT, "manifest.json"), JSON.stringify(done) + "\n");
console.log(`manifest: ${done.length ? done.join(", ") : "none"}`);
