// The house's sounds, made with Web Audio rather than files. The brew: an
// ingredient plunging in, the pot bubbling, the burst, a run of gamelan-like
// bells as the wujud shows (a wail for the ghost), the fizzle and coughs of a
// mix with no recipe, and the small poof the wujud leaves in. The dukun's
// ilmu: his chant swelling as he charges, then each spell's own sound at the
// release. Everything goes through a little room reverb. Silent while the
// visitor has sound off; the context is made on first use, after a click, so
// the browser allows it.
let ctx = null;
let out = null;
let wet = null;
let noiseBuf = null;
let nyala = true;
let didih = null;
// What is sounding now goes through a bus of its own, so senyap() can fade
// it all out (the visitor walked on) without cutting what comes after.
let bus = null;
function newBus() {
  const dry = ctx.createGain();
  dry.connect(out);
  const rev = ctx.createGain();
  rev.connect(wet);
  bus = { dry, rev };
}

export function setSuara(on) {
  nyala = on;
  if (!on) senyap();
}

export function senyap() {
  gelembung(0);
  if (!bus) return;
  const old = bus;
  const t = ctx.currentTime;
  for (const g of [old.dry, old.rev]) g.gain.setTargetAtTime(0, t, 0.08);
  setTimeout(() => (old.dry.disconnect(), old.rev.disconnect()), 1000);
  newBus();
}

function audio() {
  if (!nyala) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = 0.8;
      // a limiter, so thunder on thunder squeezes instead of crackling
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -10;
      lim.ratio.value = 12;
      lim.attack.value = 0.003;
      lim.release.value = 0.25;
      out.connect(lim).connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 1.8);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      }
      const verb = ctx.createConvolver();
      verb.buffer = ir;
      wet = ctx.createGain();
      wet.gain.value = 0.35;
      wet.connect(verb).connect(out);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      newBus();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// A gain that swells to `peak` and dies away, into the dry and reverb buses.
function env(a, t, peak, attack, decay, send) {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return route(a, g, send);
}
function route(a, g, send) {
  g.connect(bus.dry);
  if (send) {
    const s = a.createGain();
    s.gain.value = send;
    g.connect(s).connect(bus.rev);
  }
  return g;
}
function tone(a, t, type, f0, f1, glide, peak, attack, decay, send = 0.4) {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
  o.connect(env(a, t, peak, attack, decay, send));
  o.start(t);
  o.stop(t + attack + decay + 0.05);
  return o;
}
function noise(a, t, type, f0, f1, glide, q, peak, attack, decay, send = 0.4) {
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = a.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + glide);
  src.connect(f).connect(env(a, t, peak, attack, decay, send));
  src.start(t, Math.random() * 1.5);
  src.stop(t + attack + decay + 0.05);
}

// An ingredient goes in: a falling "plung", a splash, and a bubble after.
export function plung() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  tone(a, t, "sine", 1100, 190, 0.11, 0.5, 0.004, 0.16);
  noise(a, t, "bandpass", 1800, 700, 0.15, 1.2, 0.22, 0.004, 0.2, 0.3);
  tone(a, t + 0.09, "sine", 380, 820, 0.06, 0.2, 0.004, 0.08);
}

// The pot on the boil: a low roar and bubbles popping, more as `level` (0…1)
// rises. 0 stops it.
export function gelembung(level) {
  if (didih) {
    const d = didih;
    didih = null;
    clearInterval(d.timer);
    d.roar.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
    setTimeout(() => {
      try {
        d.src.stop();
      } catch {}
    }, 1000);
  }
  if (!level) return;
  const a = audio();
  if (!a) return;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 150 + level * 130;
  const roar = a.createGain();
  roar.gain.setValueAtTime(0.0001, a.currentTime);
  roar.gain.setTargetAtTime(0.07 * level, a.currentTime, 0.3);
  src.connect(lp).connect(roar).connect(bus.dry);
  src.start();
  const timer = setInterval(() => {
    if (Math.random() > level * 0.75) return;
    const n = Math.random() < level * 0.4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const t = a.currentTime + Math.random() * 0.07;
      const f = 140 + Math.random() * 260;
      tone(a, t, "sine", f, f * (1.8 + Math.random()), 0.05, 0.04 + 0.06 * level * Math.random(), 0.003, 0.06 + Math.random() * 0.05, 0.25);
    }
  }, 70);
  didih = { timer, roar, src };
}

// The burst: a thump in the chest, the whoosh of the cloud, a hiss.
export function letup() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  tone(a, t, "sine", 120, 36, 0.4, 0.7, 0.006, 0.7, 0.3);
  noise(a, t, "lowpass", 4200, 260, 1.1, 0.7, 0.45, 0.015, 1.5, 0.6);
  noise(a, t, "highpass", 5000, 5000, 0, 0.7, 0.06, 0.01, 0.5, 0.2);
}

// A gamelan-like bell: two voices a few cents apart, so it beats (the
// ombak), and an inharmonic overtone that dies first.
function bonang(a, t, f, peak) {
  tone(a, t, "sine", f, f, 0, peak, 0.003, 1.8, 0.7);
  tone(a, t, "sine", f * 1.006, f * 1.006, 0, peak * 0.7, 0.003, 1.6, 0.7);
  tone(a, t, "sine", f * 2.76, f * 2.76, 0, peak * 0.25, 0.002, 0.5, 0.7);
  tone(a, t, "triangle", f * 4.1, f * 4.1, 0, peak * 0.06, 0.001, 0.18, 0.5);
}
// roughly slendro, an octave up
const SLENDRO = [587, 675, 776, 892, 1026];

// The wujud shows: the bells climb, with a shimmer; the ghost wails instead.
export function muncul(kind) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  if (kind === "hantu") {
    const o = a.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(540, t + 0.8);
    o.frequency.exponentialRampToValueAtTime(300, t + 2.2);
    const lfo = a.createOscillator();
    lfo.frequency.value = 5.5;
    const depth = a.createGain();
    depth.gain.value = 14;
    lfo.connect(depth).connect(o.frequency);
    o.connect(env(a, t, 0.22, 0.35, 2.0, 0.9));
    o.start(t);
    lfo.start(t);
    o.stop(t + 2.5);
    lfo.stop(t + 2.5);
    return;
  }
  [0, 1, 2, 4].forEach((n, i) => bonang(a, t + i * 0.11, SLENDRO[n], 0.11));
  noise(a, t, "highpass", 7000, 7000, 0, 0.7, 0.035, 0.05, 0.9, 0.6);
}

// No recipe: the brew fizzles out with a sinking note, and the pot coughs
// smoke twice more (in time with the coughs in Racik.jsx).
export function gagal() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  noise(a, t + 0.05, "bandpass", 3000, 350, 1.0, 2, 0.2, 0.02, 1.1);
  const o = tone(a, t + 0.25, "triangle", 220, 104, 0.9, 0.09, 0.03, 1.0, 0.5);
  o.detune.value = -20;
  for (const at of [0.75, 1.5]) {
    tone(a, t + at, "sine", 140, 60, 0.15, 0.3, 0.005, 0.25, 0.2);
    noise(a, t + at, "lowpass", 1600, 300, 0.35, 0.8, 0.25, 0.01, 0.45, 0.4);
  }
}

// The wujud goes: a small poof and a tick of light.
export function hilang() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  noise(a, t, "lowpass", 1600, 300, 0.4, 0.8, 0.4, 0.01, 0.5);
  tone(a, t, "sine", 1500, 2200, 0.08, 0.08, 0.002, 0.25, 0.6);
}

// ───────── the dukun's ilmu ─────────
// A gain that swells, holds, and lets go: for the sounds that last.
function hold(a, t, peak, attack, sustain, release, send = 0.5) {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + sustain);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + sustain + release);
  return route(a, g, send);
}
function osc(a, type, f, t, end) {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.start(t);
  o.stop(end);
  return o;
}
function hiss(a, type, f, q, t, end) {
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const fl = a.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f, t);
  fl.Q.value = q;
  src.connect(fl);
  src.start(t, Math.random() * 1.5);
  src.stop(end);
  return fl;
}

// His chant while he gathers and charges (`dur` s): a low drone through a
// resonant filter that opens like a mouth, swelling, with a breath of whisper.
export function rapal(dur) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const end = t + dur + 0.5;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.07, t + dur * 0.85);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  route(a, g, 0.7);
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 7;
  lp.frequency.setValueAtTime(320, t);
  lp.frequency.exponentialRampToValueAtTime(1500, t + dur);
  // the "a-u-m": the vowel wanders as he murmurs
  const lfo = osc(a, "sine", 2.3, t, end);
  const depth = a.createGain();
  depth.gain.value = 160;
  lfo.connect(depth).connect(lp.frequency);
  lp.connect(g);
  for (const [f, k] of [
    [98, 1],
    [98.7, 0.8],
    [147, 0.5],
  ]) {
    const o = osc(a, "sawtooth", f, t, end);
    o.frequency.exponentialRampToValueAtTime(f * 1.06, t + dur);
    const m = a.createGain();
    m.gain.value = k;
    o.connect(m).connect(lp);
  }
  hiss(a, "bandpass", 2600, 1.5, t, end).connect(hold(a, t, 0.025, dur * 0.8, 0.1, 0.4, 0.6));
}

// Rapal mantra: the word forms out of sparks to a shower of little bells.
function mantra(a, t) {
  noise(a, t, "bandpass", 400, 3200, 0.8, 1.2, 0.2, 0.05, 0.9, 0.6);
  for (let i = 0; i < 16; i++) {
    const f = SLENDRO[Math.floor(Math.random() * SLENDRO.length)] * (Math.random() < 0.5 ? 1 : 2);
    bonang(a, t + 0.15 + Math.random() * 1.4, f, 0.055 + Math.random() * 0.04);
  }
}

// Panggil petir: a crack and a long roll of thunder for each strike, in time
// with the bolts (STRIKES in Spells.jsx), then the arc buzzing between his hands.
function guntur(a, t, k) {
  noise(a, t, "highpass", 3000, 900, 0.08, 0.7, 0.5 * k, 0.002, 0.14, 0.3);
  noise(a, t + 0.02, "lowpass", 1000, 80, 1.4, 0.8, 0.55 * k, 0.03, 2.4, 0.8);
  tone(a, t, "sine", 75, 32, 0.9, 0.45 * k, 0.01, 1.6, 0.3);
}
function petir(a, t) {
  guntur(a, t + 0.12, 0.8);
  guntur(a, t + 0.4, 1);
  guntur(a, t + 0.7, 0.9);
  guntur(a, t + 1.0, 1);
  // the arc: a buzz, and crackles on it
  const s = t + 1.25,
    end = s + 0.85;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1100;
  bp.Q.value = 1.5;
  bp.connect(hold(a, s, 0.09, 0.02, 0.6, 0.2, 0.4));
  for (const f of [58, 117.3]) osc(a, "sawtooth", f, s, end).connect(bp);
  for (let i = 0; i < 14; i++) noise(a, s + Math.random() * 0.8, "highpass", 4000, 4000, 0, 0.7, 0.12, 0.001, 0.03, 0.2);
}

// Ilmu melayang: wind lifting, and a soft chord that rises while everything
// floats and sinks again as it comes down (the levitate tween in Gaib.jsx).
function melayang(a, t) {
  const up = 1.4,
    stay = 2.6,
    down = 1.3,
    end = t + up + stay + down + 0.6;
  for (const f of [293.7, 388.1, 446.2, 587.3]) {
    const o = osc(a, "sine", f * 0.97, t, end);
    o.frequency.exponentialRampToValueAtTime(f, t + up);
    o.frequency.setValueAtTime(f, t + up + stay);
    o.frequency.exponentialRampToValueAtTime(f * 0.97, t + up + stay + down);
    const v = osc(a, "sine", 4 + Math.random(), t, end);
    const d = a.createGain();
    d.gain.value = f * 0.004;
    v.connect(d).connect(o.frequency);
    o.connect(hold(a, t, 0.055, up, stay, down + 0.4, 0.9));
  }
  const w = hiss(a, "bandpass", 300, 1.8, t, end);
  w.frequency.exponentialRampToValueAtTime(1400, t + up);
  w.frequency.setValueAtTime(1400, t + up + stay);
  w.frequency.exponentialRampToValueAtTime(260, t + up + stay + down);
  w.connect(hold(a, t, 0.2, up * 0.6, stay + up * 0.4, down + 0.4, 0.5));
}

// Panggil khodam: a growl as the naga comes out of his hands, the roar of its
// fire while it coils round him, a whoosh each time it sweeps past, embers
// crackling, and a last rush as it climbs out through the roof.
function khodam(a, t) {
  const dur = 5.8;
  const g = osc(a, "sawtooth", 70, t, t + 1.6);
  g.frequency.exponentialRampToValueAtTime(120, t + 0.5);
  g.frequency.exponentialRampToValueAtTime(55, t + 1.4);
  const rough = osc(a, "square", 31, t, t + 1.6);
  const rd = a.createGain();
  rd.gain.value = 0.5;
  const amp = a.createGain();
  amp.gain.value = 0.6;
  rough.connect(rd).connect(amp.gain);
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 700;
  g.connect(amp)
    .connect(lp)
    .connect(hold(a, t, 0.45, 0.08, 0.8, 0.6, 0.5));
  hiss(a, "lowpass", 480, 0.6, t, t + dur + 1).connect(hold(a, t, 0.5, 0.5, dur - 1.2, 0.9, 0.4));
  for (const at of [1.2, 2.5, 3.8]) {
    const s = t + at;
    const w = hiss(a, "bandpass", 300, 2, s, s + 1);
    w.frequency.exponentialRampToValueAtTime(1800, s + 0.4);
    w.frequency.exponentialRampToValueAtTime(320, s + 0.9);
    w.connect(hold(a, s, 0.35, 0.35, 0.05, 0.5, 0.4));
  }
  for (let i = 0; i < 40; i++) noise(a, t + 0.3 + Math.random() * (dur - 0.6), "highpass", 3500, 3500, 0, 0.8, 0.1 + Math.random() * 0.1, 0.001, 0.02, 0.2);
  noise(a, t + dur - 0.7, "bandpass", 400, 3500, 0.8, 1.5, 0.4, 0.3, 0.8, 0.6);
}

// Sihir suasana: one stroke of a great gong, and the air moving as the room
// changes its weather.
function suasana(a, t) {
  for (const [f, k, d] of [
    [66, 1, 4.5],
    [66.6, 0.7, 4.2],
    [132.5, 0.35, 2.6],
    [181, 0.2, 1.8],
    [263, 0.08, 1],
  ])
    tone(a, t, "sine", f * 1.02, f, 0.4, 0.32 * k, 0.012, d, 0.8);
  noise(a, t, "lowpass", 300, 300, 0, 0.7, 0.2, 0.004, 0.15, 0.3);
  noise(a, t + 0.1, "bandpass", 250, 900, 1.2, 1, 0.08, 0.6, 1.4, 0.6);
}

const ILMU = { mantra, petir, melayang, khodam, suasana };
// The release of a spell: its own sound, and a shimmer of power let go.
export function ilmu(kind) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  noise(a, t, "lowpass", 2500, 300, 0.5, 0.7, 0.18, 0.01, 0.7, 0.6);
  ILMU[kind]?.(a, t);
}
