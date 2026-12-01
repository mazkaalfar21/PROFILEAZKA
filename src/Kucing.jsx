import React, { useEffect, useRef, useState } from "react";

// The black cat of the Rumah: the room's guide, then its game, then its prize.
//
// 1. Guide. While objects are still unseen, the cat walks over to the next one,
//    sits beside it and says why it is worth a look (on a click, or by itself
//    when the visitor has been still for a while). Once that object is found
//    it walks home.
// 2. Hide and seek. With the four objects found it asks to play, then hides
//    three times, each time with only a little of it showing.
// 3. Prize. Found three times, it hands over the ilmu pamungkas: lights out (a
//    candle that follows the cursor) and a secret outfit for the dukun.
//
// All the time its eyes follow the cursor, and it can be petted: hold it down,
// or stroke it back and forth with the mouse, and it purrs (with a quiet
// synthesised purr, unless sound is off).

// Positions in % of the room, like OBJECTS in src/Rumah.jsx; `w` is the width
// of the drawn cat (a photo cat is narrower, scaled by --ws to the same
// height). `behind` puts it behind the furniture.
const HOME = { x: 85.5, b: 18, w: 7 };
const GUIDE = {
  lemari: { x: 37.6, b: 13, w: 7 },
  kitab: { x: 60, b: 7.5, w: 7.6 },
  lilin: { x: 80.5, b: 15, w: 7 },
  cermin: { x: 14.5, b: 9, w: 7.6 },
};
export const GUIDE_ORDER = ["lemari", "kitab", "lilin", "cermin"];
const HIDES = [
  { x: 25.4, b: 46.5, w: 5.4, behind: true }, // on top of the wardrobe, behind its crown
  { x: 51, b: 14, w: 3.8, behind: true }, // under the table, between the legs
  { x: 14.2, b: 15.5, w: 5.6, behind: true }, // peeking out from behind the mirror
];
// The photo (public/rumah/kucing.webp, 458x900): where its eyes are, so the
// living eyes drawn over it sit exactly on them.
const PHOTO = { w: 458, h: 900, eyes: [[168, 172], [269, 173]], rx: 21.5, ry: 17.5 };
const IDLE_MS = 11000;
const HOLD_MS = 450;

const SOUND_KEY = "dukun:suara";
export function loadSound() {
  try {
    return localStorage.getItem(SOUND_KEY) !== "0";
  } catch {
    return true;
  }
}
export function saveSound(on) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {}
}

// A purr from noise: low-passed, pulsed about 26 times a second, breathing in
// and out. Built on first use, after a gesture, so the browser allows it.
let audio = null;
let voice = null;
export function purr(on, sound) {
  try {
    if (on && sound) {
      if (voice) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio = audio || new AC();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime;
      const buf = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = audio.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = audio.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 170;
      lp.Q.value = 1.4;
      const pulse = audio.createGain();
      pulse.gain.value = 0.5;
      const rate = audio.createOscillator();
      rate.frequency.value = 26;
      const depth = audio.createGain();
      depth.gain.value = 0.5;
      rate.connect(depth).connect(pulse.gain);
      const breath = audio.createGain();
      breath.gain.value = 0.75;
      const lung = audio.createOscillator();
      lung.frequency.value = 0.7;
      const lungDepth = audio.createGain();
      lungDepth.gain.value = 0.25;
      lung.connect(lungDepth).connect(breath.gain);
      const out = audio.createGain();
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(0.35, t + 0.3);
      src.connect(lp).connect(pulse).connect(breath).connect(out).connect(audio.destination);
      src.start();
      rate.start();
      lung.start();
      voice = { stop: [src, rate, lung], out };
    } else if (!on && voice && audio) {
      const v = voice;
      voice = null;
      v.out.gain.cancelScheduledValues(audio.currentTime);
      v.out.gain.setTargetAtTime(0, audio.currentTime, 0.12);
      setTimeout(() => v.stop.forEach((n) => n.stop()), 700);
    }
  } catch {}
}

const same = (a, b) => a.x === b.x && a.b === b.b;

export default function Kucing({ c, photo, found, open, lit, reduced, sound, won, dark, onFound, onFlicker, onWin, onDark, onWear }) {
  const [spot, setSpot] = useState(HOME);
  const [flip, setFlip] = useState(false);
  const [moving, setMoving] = useState(null); // "walk" | "hop"
  const [line, setLine] = useState(null); // { text, prize }
  const [hide, setHide] = useState(-1); // -1 not playing, 0–2 hiding at HIDES[n]
  const [purring, setPurring] = useState(false);
  const wrap = useRef();
  const pupils = useRef();
  const guided = useRef(new Set()); // objects the cat already walked to on its own
  const petted = useRef(false);
  const holdTimer = useRef(0);
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => () => purr(false), []);
  useEffect(() => {
    if (!sound) purr(false);
  }, [sound]);

  const allSeen = GUIDE_ORDER.every((id) => found.includes(id));
  const target = GUIDE_ORDER.find((id) => !found.includes(id));
  const phase = won ? "won" : allSeen ? "hide" : "guide";
  const hidden = hide >= 0 && hide < HIDES.length && same(spot, HIDES[hide]) && !moving;

  // Walk (or hop) to a spot; `then` runs on arrival.
  const go = (to, { hop = false, then } = {}) => {
    const dist = Math.hypot(to.x - spot.x, to.b - spot.b);
    const s = reduced() ? 0 : hop ? 0.7 : Math.min(2.4, Math.max(0.6, dist * 0.055));
    if (to.x !== spot.x) setFlip(to.x < spot.x);
    setMoving(s ? (hop ? "hop" : "walk") : null);
    setSpot(to);
    wrap.current?.style.setProperty("--t", s + "s");
    later(() => {
      setMoving(null);
      then?.();
    }, s * 1000 + 30);
  };

  const guide = (id) => {
    if (same(spot, GUIDE[id])) return setLine({ text: c.again[Math.floor(Math.random() * c.again.length)] });
    setLine(null);
    go(GUIDE[id], { then: () => setLine({ text: c.guide[id] }) });
  };

  // On its own: a still visitor gets walked to the next unseen object, once.
  useEffect(() => {
    if (phase !== "guide" || !lit || open || moving || !target || guided.current.has(target)) return;
    const timer = setTimeout(() => {
      guided.current.add(target);
      guide(target);
    }, IDLE_MS);
    return () => clearTimeout(timer);
  }, [phase, lit, open, moving, target, found.length]);

  // The object it sat by has been found: back home once the panel is closed.
  useEffect(() => {
    if (open || moving || hide >= 0) return;
    const by = GUIDE_ORDER.find((id) => same(spot, GUIDE[id]));
    if (by && found.includes(by)) {
      setLine(null);
      go(HOME, { then: () => phase === "hide" && setLine({ text: c.invite }) });
    } else if (!by && phase === "hide" && same(spot, HOME) && !line) setLine({ text: c.invite });
  }, [found.length, open, moving]);

  const click = () => {
    if (petted.current) {
      petted.current = false;
      return;
    }
    onFound();
    if (phase === "guide") return guide(target);
    if (phase === "hide") {
      if (hide < 0) {
        setLine({ text: c.start });
        setHide(0);
        later(() => {
          setLine(null);
          go(HIDES[0], { hop: true });
        }, 2600);
        return;
      }
      if (!hidden) return;
      onFlicker();
      const n = hide;
      setLine({ text: c.caught[n] });
      if (n < HIDES.length - 1) {
        later(() => {
          setLine(null);
          setHide(n + 1);
          go(HIDES[n + 1], { hop: true });
        }, 1700);
      } else {
        later(() => {
          setLine(null);
          setHide(-1);
          go(HOME, {
            hop: true,
            then: () => {
              onWin();
              setLine({ text: c.won, prize: true });
            },
          });
        }, 1700);
      }
      return;
    }
    setLine({ text: c.won, prize: true });
  };

  // Eyes follow the pointer (or the last touch), wherever it is on the page.
  useEffect(() => {
    let raf = 0;
    const move = (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = wrap.current;
        const p = pupils.current;
        if (!el || !p) return;
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        const ex = r.left + r.width * (photo ? 0.476 : 0.51);
        const ey = r.top + r.height * (photo ? 0.19 : 0.38);
        const dx = e.clientX - ex,
          dy = e.clientY - ey;
        const len = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, len / 160);
        const sx = flip ? -1 : 1;
        const [mx, my] = photo ? [7, 5] : [2.2, 1.6];
        p.setAttribute("transform", `translate(${((dx / len) * mx * k * sx).toFixed(2)} ${((dy / len) * my * k).toFixed(2)})`);
      });
    };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
      removeEventListener("pointerdown", move);
    };
  }, [flip, photo]);

  // Petting: hold it, or stroke it back and forth.
  const startPurr = () => {
    setPurring(true);
    purr(true, sound);
  };
  const stopPurr = () => {
    setPurring(false);
    purr(false);
  };
  const down = (e) => {
    if (e.button > 0) return;
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      petted.current = true;
      startPurr();
    }, HOLD_MS);
  };
  const up = () => {
    clearTimeout(holdTimer.current);
    if (petted.current) stopPurr();
  };
  const stroke = useRef({ dir: 0, from: 0, turns: 0, since: 0, timer: 0 });
  const rub = (e) => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    const s = stroke.current;
    const now = performance.now();
    if (now - s.since > 1500) {
      s.turns = 0;
      s.since = now;
    }
    const dir = Math.sign(e.movementX);
    if (!dir) return;
    if (s.dir && dir !== s.dir && Math.abs(e.clientX - s.from) > 6) {
      s.turns += 1;
      s.from = e.clientX;
      if (s.turns >= 3) {
        s.turns = 0;
        s.since = now;
        startPurr();
        clearTimeout(s.timer);
        s.timer = setTimeout(stopPurr, 1800);
      }
    }
    if (!s.dir || dir !== s.dir) s.from = e.clientX;
    s.dir = dir;
  };
  useEffect(() => () => clearTimeout(stroke.current.timer), []);

  const name = c.name;
  return (
    <div
      ref={wrap}
      className={
        "kucing" +
        (spot.behind ? " is-behind" : "") +
        (hidden ? " is-hidden" : "") +
        (moving ? " is-" + moving : "") +
        (flip ? " is-flip" : "") +
        (purring ? " is-purring" : "") +
        (line ? " has-line" : "") +
        (found.includes("kucing") ? " is-met" : "") +
        (dark ? " is-dark" : "") +
        (photo ? " is-photo" : "")
      }
      style={{ "--x": spot.x + "%", "--b": spot.b + "%", "--w": spot.w + "%", "--ws": photo ? (PHOTO.w / PHOTO.h / (100 / 130)).toFixed(3) : 1 }}
    >
      <button
        type="button"
        className="kucing-btn"
        aria-label={`${name.name}. ${hidden ? c.hiddenLabel : name.whisper}`}
        onClick={click}
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
        onPointerMove={rub}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="rumah-shadow" aria-hidden="true" />
        <span className="rumah-glow" aria-hidden="true" />
        {photo ? (
          <span className="kucing-art kucing-figure" aria-hidden="true">
            <img className="kucing-photo" src={photo} alt="" draggable="false" />
            <PhotoEyes pupils={pupils} />
          </span>
        ) : (
        <svg className="rumah-art kucing-art" viewBox="0 0 100 130" aria-hidden="true">
          <g className="kucing-body">
            <path className="rumah-tail" d="M70 122 C92 120 98 100 86 86" fill="none" stroke="#0b0605" strokeWidth="7" strokeLinecap="round" />
            <path d="M26 126 C18 100 24 70 40 60 H62 C78 70 84 100 76 126 Z" fill="#0b0605" />
            <path d="M76 124 C82 100 78 74 62 62" fill="none" stroke="#e05a4e" strokeOpacity=".45" strokeWidth="1.5" />
            <g className="rumah-cat-head">
              <path d="M30 52 L28 22 L42 36 H60 L74 22 L72 52 C72 66 62 72 51 72 C40 72 30 66 30 52 Z" fill="#0b0605" />
              <path d="M74 22 L72 52 C72 60 68 66 62 69" fill="none" stroke="#e05a4e" strokeOpacity=".45" strokeWidth="1.5" />
              <g className="rumah-eyes">
                <g className="kucing-eye-glow" fill="#e8b33c">
                  <ellipse cx="42" cy="50" rx="4.5" ry="3.6" />
                  <ellipse cx="60" cy="50" rx="4.5" ry="3.6" />
                </g>
                <g ref={pupils} fill="#0b0605">
                  <ellipse cx="42" cy="50" rx="1.2" ry="3.2" />
                  <ellipse cx="60" cy="50" rx="1.2" ry="3.2" />
                </g>
              </g>
              <path className="kucing-content" d="M37 49 Q42 53 47 49 M55 49 Q60 53 65 49" fill="none" stroke="#e8b33c" strokeWidth="2" strokeLinecap="round" />
            </g>
          </g>
        </svg>
        )}
        {purring && (
          <span className="kucing-purr" aria-hidden="true">
            <i />
            <i />
            <i />
            <b>{c.purr}</b>
          </span>
        )}
        {hidden && (
          <span className="kucing-meong" aria-hidden="true">
            {c.hint}
          </span>
        )}
        {!hidden && (
          <span className="rumah-whisper" aria-hidden="true">
            <strong>{name.name}</strong>
            {name.whisper}
          </span>
        )}
      </button>
      {line && (
        <div className={"kucing-line" + (spot.x > 55 ? " is-left" : "")} role="status">
          <p>{line.text}</p>
          {line.prize && (
            <div className="kucing-prize">
              <button type="button" className="nh-button" onClick={() => onDark(!dark)}>
                {dark ? c.light : c.dark}
              </button>
              {onWear && (
                <button type="button" className="text-link" onClick={onWear}>
                  {c.wear} <span aria-hidden="true">↑</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Living eyes over the photo: amber irises with slit pupils that follow the
// pointer, lids that blink, and content arcs while it purrs.
function PhotoEyes({ pupils }) {
  const { w, h, eyes, rx, ry } = PHOTO;
  return (
    <svg className="kucing-eyes" viewBox={`0 0 ${w} ${h}`}>
      <defs>
        <radialGradient id="kucing-iris" cx=".45" cy=".4" r=".62">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset=".55" stopColor="#f0a03a" />
          <stop offset=".9" stopColor="#c2661a" />
          <stop offset="1" stopColor="#6e320c" />
        </radialGradient>
        {eyes.map(([x, y], i) => (
          <clipPath key={i} id={"kucing-eye-" + i}>
            <ellipse cx={x} cy={y} rx={rx} ry={ry} />
          </clipPath>
        ))}
      </defs>
      {eyes.map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx={rx + 2} ry={ry + 2} fill="#140906" />
      ))}
      <g className="rumah-eyes">
        <g className="kucing-eye-glow">
          {eyes.map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill="url(#kucing-iris)" />
          ))}
        </g>
        <g ref={pupils}>
          {eyes.map(([x, y], i) => (
            <g key={i} clipPath={`url(#kucing-eye-${i})`}>
              <ellipse cx={x} cy={y} rx={3.4} ry={15} fill="#0a0403" />
            </g>
          ))}
        </g>
        {eyes.map(([x, y], i) => (
          <ellipse key={i} cx={x - 7} cy={y - 7} rx={4} ry={2.6} fill="#fff6e0" opacity=".85" />
        ))}
      </g>
      <path
        className="kucing-content"
        d={eyes.map(([x, y]) => `M${x - rx} ${y} Q${x} ${y + 12} ${x + rx} ${y}`).join(" ")}
        fill="none"
        stroke="#f0a03a"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}
