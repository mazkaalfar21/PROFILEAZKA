import * as THREE from "three";

// Textures painted in code, so the house has its materials before any asset
// is downloaded: teak floor planks, woven bamboo (gedek) walls, batik cloth,
// clay roof tiles, earth, and a soft blob for contact shadows.

const cache = {};
function canvasTex(key, size, draw, { repeat = [1, 1], color = true, aniso = 4 } = {}) {
  const id = key + repeat.join("x");
  if (cache[id]) return cache[id];
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return (cache[id] = t);
}

// A tiny seeded random, so every load paints the same grain.
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

export const woodFloor = (repeat = [3, 3]) =>
  canvasTex(
    "floor",
    512,
    (g, n) => {
      const r = rng(7);
      const rows = 8;
      for (let i = 0; i < rows; i++) {
        const y = (i * n) / rows;
        const base = 34 + r() * 14;
        g.fillStyle = `rgb(${base + 22},${base + 4},${base - 8})`;
        g.fillRect(0, y, n, n / rows);
        // grain
        for (let k = 0; k < 40; k++) {
          g.strokeStyle = `rgba(${r() < 0.5 ? "20,8,4" : "90,52,30"},${0.08 + r() * 0.12})`;
          g.lineWidth = 1 + r() * 2;
          g.beginPath();
          const yy = y + r() * (n / rows);
          g.moveTo(0, yy);
          g.bezierCurveTo(n * 0.3, yy + (r() - 0.5) * 6, n * 0.6, yy + (r() - 0.5) * 6, n, yy + (r() - 0.5) * 4);
          g.stroke();
        }
        // seam and a butt joint
        g.fillStyle = "rgba(8,3,1,.85)";
        g.fillRect(0, y, n, 2);
        g.fillRect(((i * 0.37) % 1) * n, y, 2, n / rows);
      }
    },
    { repeat },
  );

// The front room's floor: narrow teak planks laid lengthways, each board its
// own tone between its butt joints, with grain, the odd knot and dark seams,
// sharp enough (and filtered steeply enough) to read as boards right across
// the room rather than a smooth brown sheet.
export const papan = (repeat = [3, 8]) =>
  canvasTex(
    "papan",
    1024,
    (g, n) => {
      const r = rng(11);
      const rows = 8,
        bh = n / rows;
      for (let i = 0; i < rows; i++) {
        const y = i * bh;
        // two or three boards end to end in each row
        const cuts = [0, 0.25 + r() * 0.2, 0.62 + r() * 0.25, 1].map((c) => c * n);
        if (r() < 0.4) cuts.splice(2, 1);
        for (let k = 0; k < cuts.length - 1; k++) {
          const x0 = cuts[k],
            x1 = cuts[k + 1];
          const tone = 0.72 + r() * 0.5;
          g.fillStyle = `rgb(${Math.round(92 * tone)},${Math.round(56 * tone)},${Math.round(34 * tone)})`;
          g.fillRect(x0, y, x1 - x0, bh);
          // a soft lighter band down the board, where feet have worn it
          const wear = g.createLinearGradient(0, y, 0, y + bh);
          wear.addColorStop(0, "rgba(0,0,0,.18)");
          wear.addColorStop(0.5, `rgba(150,96,60,${0.05 + r() * 0.08})`);
          wear.addColorStop(1, "rgba(0,0,0,.22)");
          g.fillStyle = wear;
          g.fillRect(x0, y, x1 - x0, bh);
          // grain running along the board
          for (let j = 0; j < 26; j++) {
            g.strokeStyle = `rgba(${r() < 0.6 ? "28,12,5" : "140,88,52"},${0.12 + r() * 0.18})`;
            g.lineWidth = 0.8 + r() * 1.8;
            const yy = y + 3 + r() * (bh - 6),
              w = (r() - 0.5) * 7;
            g.beginPath();
            g.moveTo(x0, yy);
            g.bezierCurveTo(x0 + (x1 - x0) * 0.33, yy + w, x0 + (x1 - x0) * 0.66, yy - w, x1, yy + (r() - 0.5) * 3);
            g.stroke();
          }
          // a knot, its grain ringed round it
          if (r() < 0.55) {
            const kx = x0 + 20 + r() * (x1 - x0 - 40),
              ky = y + bh * (0.3 + r() * 0.4),
              kr = 4 + r() * 6;
            for (let q = 4; q >= 0; q--) {
              g.strokeStyle = `rgba(30,12,4,${0.15 + (4 - q) * 0.12})`;
              g.lineWidth = 1.2;
              g.beginPath();
              g.ellipse(kx, ky, kr * (1 + q * 0.9), kr * (0.45 + q * 0.3), 0, 0, Math.PI * 2);
              g.stroke();
            }
            g.fillStyle = "rgba(25,10,3,.8)";
            g.beginPath();
            g.ellipse(kx, ky, kr, kr * 0.5, 0, 0, Math.PI * 2);
            g.fill();
          }
          // the joint at its end
          g.fillStyle = "rgba(6,2,1,.9)";
          g.fillRect(x1 - 2, y, 3, bh);
        }
        // the seam between rows, with a faint lit edge under it
        g.fillStyle = "rgba(6,2,1,.95)";
        g.fillRect(0, y, n, 3);
        g.fillStyle = "rgba(160,104,64,.18)";
        g.fillRect(0, y + 3, n, 1);
      }
    },
    { repeat, aniso: 16 },
  );

export const gedek = (repeat = [4, 2]) =>
  canvasTex(
    "gedek",
    256,
    (g, n) => {
      const r = rng(11);
      g.fillStyle = "#4a3320";
      g.fillRect(0, 0, n, n);
      const s = n / 8;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const over = (x + y) % 2 === 0;
          const l = 70 + r() * 30;
          g.fillStyle = over ? `rgb(${l + 40},${l + 18},${l - 10})` : `rgb(${l + 10},${l - 6},${l - 26})`;
          if (over) g.fillRect(x * s + 1, y * s + s * 0.12, s - 2, s * 0.76);
          else g.fillRect(x * s + s * 0.12, y * s + 1, s * 0.76, s - 2);
          g.fillStyle = "rgba(0,0,0,.25)";
          if (over) g.fillRect(x * s, y * s + s * 0.85, s, 2);
          else g.fillRect(x * s + s * 0.85, y * s, 2, s);
        }
    },
    { repeat },
  );

export const batik = (repeat = [1, 1], tone = "#7a1f16") =>
  canvasTex(
    "batik" + tone,
    512,
    (g, n) => {
      g.fillStyle = tone;
      g.fillRect(0, 0, n, n);
      const r = rng(23);
      // kawung: four ellipses around each node
      const step = n / 6;
      g.strokeStyle = "rgba(232,179,60,.75)";
      g.fillStyle = "rgba(20,8,4,.55)";
      g.lineWidth = 3;
      for (let y = 0; y <= 6; y++)
        for (let x = 0; x <= 6; x++) {
          const cx = x * step,
            cy = y * step;
          for (let k = 0; k < 4; k++) {
            g.save();
            g.translate(cx, cy);
            g.rotate((k * Math.PI) / 2 + Math.PI / 4);
            g.beginPath();
            g.ellipse(step * 0.33, 0, step * 0.3, step * 0.16, 0, 0, Math.PI * 2);
            g.fill();
            g.stroke();
            g.restore();
          }
          g.fillStyle = "rgba(232,179,60,.9)";
          g.beginPath();
          g.arc(cx, cy, 3, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "rgba(20,8,4,.55)";
        }
      // wax crackle
      g.strokeStyle = "rgba(0,0,0,.18)";
      g.lineWidth = 1;
      for (let i = 0; i < 60; i++) {
        g.beginPath();
        let x = r() * n,
          y = r() * n;
        g.moveTo(x, y);
        for (let j = 0; j < 4; j++) g.lineTo((x += (r() - 0.5) * 40), (y += (r() - 0.5) * 40));
        g.stroke();
      }
    },
    { repeat },
  );

export const tiles = (repeat = [10, 4]) =>
  canvasTex(
    "tiles",
    256,
    (g, n) => {
      const r = rng(5);
      g.fillStyle = "#3a1a10";
      g.fillRect(0, 0, n, n);
      const rows = 6,
        cols = 6;
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          const off = (y % 2) * (n / cols / 2);
          const l = 60 + r() * 30;
          const grad = g.createLinearGradient(0, (y * n) / rows, 0, ((y + 1) * n) / rows);
          grad.addColorStop(0, `rgb(${l + 40},${l * 0.55},${l * 0.35})`);
          grad.addColorStop(1, `rgb(${l * 0.6},${l * 0.3},${l * 0.2})`);
          g.fillStyle = grad;
          g.fillRect(((x * n) / cols + off) % n, (y * n) / rows + 1, n / cols - 2, n / rows - 2);
        }
    },
    { repeat },
  );

export const earth = (repeat = [20, 20]) =>
  canvasTex(
    "earth",
    256,
    (g, n) => {
      const r = rng(3);
      g.fillStyle = "#17110c";
      g.fillRect(0, 0, n, n);
      for (let i = 0; i < 1800; i++) {
        const l = r();
        g.fillStyle = l < 0.5 ? `rgba(40,34,20,${r() * 0.6})` : `rgba(8,6,4,${r() * 0.6})`;
        g.fillRect(r() * n, r() * n, 1 + r() * 3, 1 + r() * 3);
      }
      for (let i = 0; i < 160; i++) {
        g.strokeStyle = `rgba(36,52,24,${0.3 + r() * 0.4})`;
        g.beginPath();
        const x = r() * n,
          y = r() * n;
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 6);
        g.stroke();
      }
    },
    { repeat },
  );

export const blob = () =>
  canvasTex(
    "blob",
    128,
    (g, n) => {
      const grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      grad.addColorStop(0, "rgba(0,0,0,.7)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
    },
    { color: false },
  );

export const glow = () =>
  canvasTex(
    "glow",
    128,
    (g, n) => {
      const grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      grad.addColorStop(0, "rgba(255,230,170,1)");
      grad.addColorStop(0.25, "rgba(243,180,80,.55)");
      grad.addColorStop(1, "rgba(224,90,78,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
    },
    { color: false },
  );

// Carved stone for the relief in the dukun's room: grain, and wavy strata
// running across it like the lines on a carved mountain. Tiles sideways.
export const batu = () =>
  canvasTex("batu", 512, (g, n) => {
    const r = rng(31);
    g.fillStyle = "#8a8480";
    g.fillRect(0, 0, n, n);
    const img = g.getImageData(0, 0, n, n);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (r() - 0.5) * 34;
      img.data[i] += v;
      img.data[i + 1] += v;
      img.data[i + 2] += v;
    }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 80; i++) {
      const y0 = r() * n,
        amp = 3 + r() * 12,
        f = ((1 + Math.floor(r() * 3)) * Math.PI * 2) / n,
        ph = r() * 6.28;
      g.strokeStyle = r() < 0.6 ? `rgba(30,22,20,${0.25 + r() * 0.4})` : `rgba(235,225,215,${0.12 + r() * 0.22})`;
      g.lineWidth = 0.6 + r() * 1.8;
      g.beginPath();
      for (let x = 0; x <= n; x += 4) {
        const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3 + ph * 2) * amp * 0.3;
        if (x) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
  });

// A puff of smoke: billowy value noise (four octaves) inside a soft round
// edge, white on clear, so its alpha is the smoke's density.
export const asap = () =>
  canvasTex(
    "asap",
    128,
    (g, n) => {
      const r = rng(7);
      const octaves = [4, 8, 16, 32].map((f) => ({ f, v: Array.from({ length: f * f }, r) }));
      const at = ({ f, v }, x, y) => {
        const fx = x * f,
          fy = y * f;
        const i = Math.floor(fx),
          j = Math.floor(fy);
        const u = fx - i,
          w = fy - j;
        const su = u * u * (3 - 2 * u),
          sw = w * w * (3 - 2 * w);
        const p = (a, b) => v[(((b % f) + f) % f) * f + (((a % f) + f) % f)];
        return (p(i, j) * (1 - su) + p(i + 1, j) * su) * (1 - sw) + (p(i, j + 1) * (1 - su) + p(i + 1, j + 1) * su) * sw;
      };
      const img = g.createImageData(n, n);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const ux = x / n,
            uy = y / n;
          let fbm = 0,
            amp = 0.5;
          for (const o of octaves) ((fbm += at(o, ux, uy) * amp), (amp *= 0.5));
          const d = Math.hypot(ux - 0.5, uy - 0.5) * 2;
          const edge = Math.max(0, 1 - d * d);
          const a = Math.min(1, Math.max(0, (fbm - 0.22) * 1.9) * edge * edge * 1.15);
          const k = (y * n + x) * 4;
          img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
          img.data[k + 3] = a * 255;
        }
      g.putImageData(img, 0, 0);
    },
    { color: false },
  );

// A rajah circle for the dukun's spells: rings, ticks and abstract glyphs
// (made-up marks, not any real script), white on clear, tinted by the fire.
export const rajah = () =>
  canvasTex(
    "rajah",
    1024,
    (g, n) => {
      const r = rng(41);
      const c = n / 2;
      g.translate(c, c);
      g.strokeStyle = "#fff";
      g.fillStyle = "#fff";
      const ring = (rad, w, a = 1) => {
        g.globalAlpha = a;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, rad, 0, Math.PI * 2);
        g.stroke();
      };
      ring(c * 0.96, 6);
      ring(c * 0.9, 2, 0.8);
      ring(c * 0.66, 4);
      ring(c * 0.6, 1.5, 0.7);
      ring(c * 0.22, 3);
      // ticks between the outer rings
      for (let i = 0; i < 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const l = i % 8 === 0 ? 0.05 : 0.02;
        g.globalAlpha = 0.9;
        g.lineWidth = i % 8 === 0 ? 3 : 1.5;
        g.beginPath();
        g.moveTo(Math.cos(a) * c * 0.9, Math.sin(a) * c * 0.9);
        g.lineTo(Math.cos(a) * c * (0.9 - l), Math.sin(a) * c * (0.9 - l));
        g.stroke();
      }
      // glyphs in the band between 0.66 and 0.86
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        g.save();
        g.rotate(a);
        g.translate(0, -c * 0.76);
        g.globalAlpha = 1;
        g.lineWidth = 3.5;
        g.lineCap = "round";
        g.beginPath();
        const k = c * 0.07;
        for (let s = 0; s < 3 + Math.floor(r() * 3); s++) {
          const x0 = (r() - 0.5) * k * 2,
            y0 = (r() - 0.5) * k * 2;
          g.moveTo(x0, y0);
          if (r() < 0.5) g.lineTo((r() - 0.5) * k * 2, (r() - 0.5) * k * 2);
          else g.quadraticCurveTo((r() - 0.5) * k * 3, (r() - 0.5) * k * 3, (r() - 0.5) * k * 2, (r() - 0.5) * k * 2);
        }
        g.stroke();
        g.beginPath();
        g.arc(0, k * 1.3, 4, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      // an eight-pointed star inside
      g.globalAlpha = 0.85;
      g.lineWidth = 2.5;
      for (const off of [0, Math.PI / 8]) {
        g.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a = off + (i * 3 * Math.PI) / 8;
          const p = [Math.cos(a) * c * 0.6, Math.sin(a) * c * 0.6];
          i ? g.lineTo(...p) : g.moveTo(...p);
        }
        g.stroke();
      }
    },
    { color: false },
  );
