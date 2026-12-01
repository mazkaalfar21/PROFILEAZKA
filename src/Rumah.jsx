import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { asset } from "./asset";
import { projectHref, rememberScroll } from "./router";
import { scrollState as state } from "./scrollState";
import { ContactLinks, PusakaItem, Title } from "./sections";
import Kucing, { loadSound, saveSound } from "./Kucing";
import "./rumah.css";

// The Rumah: GAIB's answer to the CV. Below the 3D hero the visitor steps into
// the dukun's room and explores it point-and-click. Each object holds one
// thing: the wardrobe the heirlooms (projects), the primbon the craft, the
// candle the contacts, the mirror the way back to NYATA. The black cat
// (src/Kucing.jsx) guides, plays hide and seek, and holds the prize.
//
// The room is plain DOM over the room photo, so it works without WebGL and on
// old Safari. Objects are drawn as SVG until their photos exist: generate them
// from assets-src/rumah/PROMPTS.md and run `node scripts/rumah.mjs`, which
// writes public/rumah/<id>.webp and lists it in public/rumah/manifest.json.

// Position in % of the 3:2 room photo: x from the left, b from the bottom
// (the floor starts about 38% up), w the width; `ar` is the drawing's aspect
// and `d` how far the object moves with the cursor (nearer moves more).
const OBJECTS = [
  { id: "cermin", x: 6, b: 16, w: 10.5, ar: "100 / 230", d: 0.55 },
  { id: "lemari", x: 19.5, b: 15, w: 17.5, ar: "200 / 290", d: 0.65 },
  { id: "kitab", x: 43, b: 15, w: 21, ar: "240 / 150", d: 1 },
  { id: "lilin", x: 68, b: 16, w: 12.5, ar: "160 / 200", d: 0.9 },
];
// The cat counts as the fifth thing to find.
const IDS = [...OBJECTS.map((o) => o.id), "kucing"];
const PANELS = ["lemari", "kitab", "lilin"];

// The nav in GAIB walks the room: [hash, object it opens].
export const ROOM_LINKS = [
  ["rumah", null],
  ["pusaka", "lemari"],
  ["kitab", "kitab"],
  ["cermin", "cermin"],
  ["panggil", "lilin"],
];
// Deep links, including the NYATA anchors a case study links back to.
const HASH_TO = { pusaka: "lemari", projects: "lemari", kitab: "kitab", panggil: "lilin", contact: "lilin" };
export const roomTarget = (hash = "") => HASH_TO[hash.replace(/^#/, "")] || null;
// Anyone (the nav, the Home anchor logic) can ask the room to open an object.
export const openRoom = (id) => dispatchEvent(new CustomEvent("rumah:open", { detail: id }));

const FOUND_KEY = "dukun:rumah";
function loadFound() {
  try {
    const v = JSON.parse(sessionStorage.getItem(FOUND_KEY) || "[]");
    return Array.isArray(v) ? v.filter((id) => IDS.includes(id)) : [];
  } catch {
    return [];
  }
}
function saveFound(list) {
  try {
    sessionStorage.setItem(FOUND_KEY, JSON.stringify(list));
  } catch {}
}

// Winning the cat's game unlocks the prize for good: lights out here, and a
// secret outfit in the hero's switcher (src/main.jsx listens for the event).
export const SECRET_KEY = "dukun:rahasia";
export function secretUnlocked() {
  try {
    return localStorage.getItem(SECRET_KEY) === "1";
  } catch {
    return false;
  }
}
function unlockSecret() {
  try {
    localStorage.setItem(SECRET_KEY, "1");
  } catch {}
  dispatchEvent(new Event("dukun:rahasia"));
}

const media = (q) => typeof matchMedia === "function" && matchMedia(q).matches;

export default function Rumah({ items, profile, no, t, lenisRef, onCross, onWearSecret }) {
  const c = t.rumah;
  const root = useRef();
  const world = useRef();
  const scroller = useRef();
  const buttons = useRef({});
  const [art, setArt] = useState({});
  const [lit, setLit] = useState(false);
  const [open, setOpen] = useState(null);
  const [closing, setClosing] = useState(false);
  const [found, setFound] = useState(loadFound);
  const [flicker, setFlicker] = useState(false);
  const [won, setWon] = useState(secretUnlocked);
  const [dark, setDark] = useState(false);
  const [sound, setSound] = useState(loadSound);
  const [touch] = useState(() => media("(hover: none)"));
  const reduced = () => media("(prefers-reduced-motion: reduce)");
  const desktop = () => media("(min-width: 701px)");

  // Photos for the objects that have one; the rest keep their SVG drawing.
  useEffect(() => {
    let alive = true;
    fetch(asset("/rumah/manifest.json"))
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (!alive || !Array.isArray(list)) return;
        setArt(Object.fromEntries(list.filter((id) => IDS.includes(id)).map((id) => [id, asset(`/rumah/${id}.webp`)])));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // The room lights up, candle by candle, the first time it scrolls in.
  useEffect(() => {
    const el = root.current;
    if (reduced() || !("IntersectionObserver" in window)) return setLit(true);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setLit(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Phones see a slice of the room and swipe through it; start on the
  // wardrobe so the first thing in view is something to touch.
  useEffect(() => {
    const s = scroller.current;
    const lemari = buttons.current.lemari;
    if (!s || !lemari || desktop()) return;
    requestAnimationFrame(() => {
      s.scrollLeft = lemari.offsetLeft + lemari.offsetWidth / 2 - s.clientWidth / 2;
    });
  }, []);

  // Cursor parallax: nearer objects drift further than the room behind them.
  useEffect(() => {
    if (reduced() || touch) return;
    const el = root.current;
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    let raf = 0;
    const step = () => {
      cur.x += (target.x - cur.x) * 0.08;
      cur.y += (target.y - cur.y) * 0.08;
      el.style.setProperty("--px", cur.x.toFixed(4));
      el.style.setProperty("--py", cur.y.toFixed(4));
      raf = Math.abs(target.x - cur.x) + Math.abs(target.y - cur.y) > 0.001 ? requestAnimationFrame(step) : 0;
    };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      target.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(step);
    };
    const leave = () => {
      target.x = target.y = 0;
      if (!raf) raf = requestAnimationFrame(step);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [touch]);

  const markFound = (id) =>
    setFound((list) => {
      if (list.includes(id)) return list;
      const next = [...list, id];
      saveFound(next);
      return next;
    });

  // The "camera": scale the room toward the object and slide it into the
  // part of the screen the panel leaves free.
  const zoomTo = (id, scale = 1.55, duration = 0.95) => {
    const btn = buttons.current[id];
    if (!btn || !world.current || reduced() || !desktop()) return null;
    gsap.killTweensOf(world.current);
    gsap.set(world.current, { x: 0, y: 0, scale: 1, transformOrigin: "0 0" });
    const w = world.current.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    const px = b.left + b.width / 2 - w.left;
    const py = b.top + b.height / 2 - w.top;
    const panelW = Math.min(620, innerWidth * 0.46);
    const tx = id === "cermin" ? innerWidth / 2 : (innerWidth - panelW) / 2;
    const ty = innerHeight * 0.55;
    return gsap.to(world.current, { x: tx - w.left - px * scale, y: ty - w.top - py * scale, scale, duration, ease: "power3.inOut" });
  };
  const zoomOut = () => {
    if (!world.current) return;
    gsap.killTweensOf(world.current);
    gsap.to(world.current, { x: 0, y: 0, scale: 1, duration: reduced() ? 0 : 0.8, ease: "power3.inOut" });
  };

  const flick = () => {
    if (reduced()) return;
    setFlicker(true);
    setTimeout(() => setFlicker(false), 1200);
  };

  // Lights out: the room goes black and a candle's light follows the cursor
  // (or the last touch), starting where the cat sits.
  useEffect(() => {
    if (!dark) return;
    const el = root.current;
    const r0 = el.getBoundingClientRect();
    el.style.setProperty("--lx", r0.width * 0.8 + "px");
    el.style.setProperty("--ly", r0.height * 0.7 + "px");
    const move = (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--lx", e.clientX - r.left + "px");
      el.style.setProperty("--ly", e.clientY - r.top + "px");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
    };
  }, [dark]);

  const activate = (id) => {
    markFound(id);
    if (id === "cermin") {
      const tween = zoomTo("cermin", 3.2, 0.7);
      return tween ? tween.then(() => onCross("nyata")) : onCross("nyata");
    }
    lenisRef.current?.stop();
    setClosing(false);
    setOpen(id);
    zoomTo(id);
  };

  const close = () => {
    if (!open || closing) return;
    setClosing(true);
    zoomOut();
    setTimeout(
      () => {
        const id = open;
        setOpen(null);
        setClosing(false);
        lenisRef.current?.start();
        buttons.current[id]?.focus({ preventScroll: true });
      },
      reduced() ? 0 : 380,
    );
  };

  // Requests from outside (nav links, deep links, coming back from a case
  // study): bring the room into view first, then open.
  const activateRef = useRef(activate);
  activateRef.current = activate;
  useEffect(() => {
    const onOpen = (e) => {
      const id = e.detail;
      if (!IDS.includes(id)) return;
      const el = root.current;
      const r = el.getBoundingClientRect();
      const inView = Math.abs(r.top) < 40;
      if (inView) return activateRef.current(id);
      const lenis = lenisRef.current;
      if (lenis) lenis.scrollTo(el, { duration: reduced() ? 0 : 1.4, immediate: reduced(), force: true, onComplete: () => activateRef.current(id) });
      else {
        el.scrollIntoView();
        activateRef.current(id);
      }
    };
    addEventListener("rumah:open", onOpen);
    return () => removeEventListener("rumah:open", onOpen);
  }, []);

  // Leaving Home with a panel open (a heirloom's case study) must not leave
  // the next page without scrolling.
  useEffect(() => () => lenisRef.current?.start(), []);

  const allFound = found.length === IDS.length;
  return (
    <section
      id="rumah"
      ref={root}
      className={"portfolio-section rumah" + (lit ? " is-lit" : "") + (open ? " is-open" : "") + (flicker ? " is-flicker" : "") + (dark ? " is-dark" : "")}
      aria-labelledby="rumah-title"
    >
      <header className="rumah-head">
        <p className="section-kicker">
          {no} {c.kicker}
        </p>
        <Title id="rumah-title" words={c.title} />
        <p className="section-lead">{touch ? c.leadTouch : c.lead}</p>
        <p className="rumah-count" aria-live="polite">
          <span className="rumah-pips" aria-hidden="true">
            {IDS.map((id) => (
              <i key={id} className={found.includes(id) ? "is-on" : ""} />
            ))}
          </span>
          {won ? c.countWon : allFound ? c.countDone : c.count(found.length, IDS.length)}
        </p>
        <p className="rumah-toggles">
          <button type="button" aria-pressed={sound} onClick={() => (saveSound(!sound), setSound(!sound))}>
            {c.kucing.sound(sound)}
          </button>
          {won && (
            <button type="button" aria-pressed={dark} onClick={() => setDark(!dark)}>
              {dark ? c.kucing.light : c.kucing.dark}
            </button>
          )}
        </p>
      </header>
      {dark && <div className="rumah-dark" aria-hidden="true" />}
      <div className="rumah-scroller" ref={scroller}>
        {/* The world is placed by CSS; the camera inside it is GSAP's alone. */}
        <div className="rumah-world">
          <div className="rumah-cam" ref={world}>
          <div className="rumah-bg" style={{ backgroundImage: `url(${asset("/textures/scene.jpg")})` }} aria-hidden="true" />
          <div className="rumah-fog" aria-hidden="true" />
          {OBJECTS.map((o, i) => {
            const name = c.objects[o.id];
            const Art = DRAWINGS[o.id];
            return (
              <button
                key={o.id}
                ref={(el) => (buttons.current[o.id] = el)}
                type="button"
                className={"rumah-obj is-" + o.id + (found.includes(o.id) ? " is-found" : "")}
                style={{ "--x": o.x + "%", "--b": o.b + "%", "--w": o.w + "%", "--ar": o.ar, "--d": o.d, "--i": i }}
                aria-label={`${name.name}. ${name.whisper}`}
                aria-haspopup={PANELS.includes(o.id) ? "dialog" : undefined}
                aria-expanded={PANELS.includes(o.id) ? open === o.id : undefined}
                onClick={() => activate(o.id)}
              >
                <span className="rumah-shadow" aria-hidden="true" />
                <span className="rumah-glow" aria-hidden="true" />
                {art[o.id] ? <img className="rumah-photo" src={art[o.id]} alt="" draggable="false" /> : <Art about={asset("/about.jpg")} />}
                <span className="rumah-whisper" aria-hidden="true">
                  <strong>{name.name}</strong>
                  {name.whisper}
                </span>
              </button>
            );
          })}
          <Kucing
            c={{ ...c.kucing, name: c.objects.kucing }}
            photo={art.kucing}
            found={found}
            open={open}
            lit={lit}
            reduced={reduced}
            sound={sound}
            won={won}
            dark={dark}
            onFound={() => markFound("kucing")}
            onFlicker={flick}
            onWin={() => {
              unlockSecret();
              setWon(true);
            }}
            onDark={setDark}
            onWear={onWearSecret}
          />
          </div>
        </div>
        {touch && (
          <p className="rumah-swipe" aria-hidden="true">
            ← geser ruangannya →
          </p>
        )}
      </div>
      {open && (
        <RoomPanel id={open} closing={closing} onClose={close} closeLabel={c.close}>
          {open === "lemari" && <Lemari items={items} c={c.lemari} />}
          {open === "kitab" && <Kitab items={items} c={c.kitab} />}
          {open === "lilin" && <Lilin profile={profile} c={c.lilin} />}
        </RoomPanel>
      )}
    </section>
  );
}

// A side sheet on a desktop (the zoomed room stays in view beside it), a
// bottom sheet on a phone. Modal: focus stays inside, Escape closes.
export function RoomPanel({ id, closing, onClose, closeLabel, children }) {
  const ref = useRef();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const el = ref.current;
    const focusables = () =>
      [...el.querySelectorAll('a[href]:not([tabindex="-1"]),button:not([disabled]),[tabindex="0"]')].filter((n) => n.getClientRects().length);
    el.querySelector("[data-autofocus]")?.focus({ preventScroll: true });
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return;
        const first = f[0],
          last = f[f.length - 1];
        if (!el.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <div className={"rumah-backdrop" + (closing ? " is-closing" : "")} onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        className={"rumah-panel is-" + id + (closing ? " is-closing" : "")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={"rumah-panel-" + id}
        data-lenis-prevent
      >
        <button type="button" className="rumah-close" onClick={onClose} data-autofocus>
          {closeLabel} <span aria-hidden="true">×</span>
        </button>
        {children}
      </div>
    </>
  );
}

function PanelHead({ id, kicker, title, lead }) {
  return (
    <header className="rumah-panel-head">
      <p className="section-kicker">{kicker}</p>
      <h2 id={"rumah-panel-" + id}>
        {title[0]} <span className="hollow">{title[1]}</span>
      </h2>
      {lead && <p className="section-lead">{lead}</p>}
    </header>
  );
}

// The wardrobe: every project kept as an heirloom, seen through the lens.
export function Lemari({ items, c, focus }) {
  // Opened by touching one heirloom: start on its page.
  useEffect(() => {
    if (!focus) return;
    requestAnimationFrame(() => {
      const el = document.getElementById("pusaka-" + focus);
      const panel = el?.closest(".rumah-panel");
      if (el && panel) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - 84;
    });
  }, [focus]);
  return (
    <>
      <PanelHead id="lemari" kicker={c.kicker(String(items.length).padStart(2, "0"))} title={c.title} lead={c.lead} />
      <ol className="pusaka-shelf">
        {items.map((item, i) => (
          <PusakaItem key={item.id} item={item} index={i} link={c.link} hint={c.hint} onOpen={() => (state.openObject = "lemari")} />
        ))}
      </ol>
    </>
  );
}

// The primbon: one page per craft, turned like a book. Each spell lists the
// projects whose stack really uses it.
export function Kitab({ items, c }) {
  const pages = [{ cover: true }, ...c.ilmu, { end: true }];
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState(1);
  const go = (d) => {
    const next = Math.min(pages.length - 1, Math.max(0, page + d));
    if (next === page) return;
    setDir(d);
    setPage(next);
  };
  const p = pages[page];
  const used = p.match ? items.filter((i) => (i.stack || "").toLowerCase().includes(p.match)) : [];
  return (
    <div
      className="kitab"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <h2 id="rumah-panel-kitab" className="visually-hidden">
        {c.cover.join(" ")}
      </h2>
      <div className="kitab-book">
        <article key={page} className={"kitab-page" + (dir > 0 ? " is-forward" : " is-back")} aria-live="polite">
          {p.cover ? (
            <div className="kitab-cover">
              <p className="section-kicker">{c.kicker}</p>
              <p className="kitab-title">
                {c.cover[0]} <span className="hollow">{c.cover[1]}</span>
              </p>
              <p className="kitab-persona">{c.persona}</p>
              <button type="button" className="text-link" onClick={() => go(1)}>
                {c.open} <span aria-hidden="true">→</span>
              </button>
            </div>
          ) : p.end ? (
            <div className="kitab-spell">
              <p className="kitab-no">∞</p>
              <p className="kitab-name is-small">{c.end[0]}</p>
              <p className="kitab-tafsir">{c.end[1]}</p>
            </div>
          ) : (
            <div className="kitab-spell">
              <p className="kitab-no">Mantra ke-{page}</p>
              <p className="kitab-name">{p.name}</p>
              <p className="kitab-tafsir">{p.tafsir}</p>
              {used.length > 0 && (
                <p className="kitab-used">
                  <span>{c.usedIn}</span>
                  {used.map((i) => (
                    <a key={i.id} href={projectHref(i.id)} onClick={rememberScroll}>
                      {i.name}
                    </a>
                  ))}
                </p>
              )}
            </div>
          )}
        </article>
      </div>
      <div className="kitab-nav">
        <button type="button" onClick={() => go(-1)} disabled={page === 0} aria-label={c.prev}>
          ←
        </button>
        <span>{c.page(page + 1, pages.length)}</span>
        <button type="button" onClick={() => go(1)} disabled={page === pages.length - 1} aria-label={c.next}>
          →
        </button>
      </div>
    </div>
  );
}

// The candle: light it and the ways to reach the dukun rise with its smoke.
export function Lilin({ profile, c }) {
  const [lit, setLit] = useState(false);
  return (
    <div className={"lilin" + (lit ? " is-lit" : "")}>
      <PanelHead id="lilin" kicker={c.kicker} title={c.title} lead={c.lead} />
      <div className="lilin-stage">
        <svg className="lilin-candle" viewBox="0 0 120 220" aria-hidden="true">
          <defs>
            <radialGradient id="lilin-halo">
              <stop offset="0" stopColor="#e8b33c" stopOpacity=".55" />
              <stop offset="1" stopColor="#e05a4e" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="lilin-wax" x1="0" x2="1">
              <stop offset="0" stopColor="#a8957c" />
              <stop offset=".45" stopColor="#efe3cc" />
              <stop offset="1" stopColor="#8d7a63" />
            </linearGradient>
          </defs>
          <circle className="lilin-halo" cx="60" cy="58" r="58" fill="url(#lilin-halo)" />
          <g className="lilin-smoke" fill="none" stroke="#cdb9b0" strokeWidth="1.4" strokeLinecap="round">
            <path d="M60 40 C50 28 70 20 58 6" />
            <path d="M62 38 C72 26 54 16 66 2" />
          </g>
          <path className="lilin-flame" d="M60 34 C49 50 52 66 60 70 C68 66 71 50 60 34 Z" fill="#e8b33c" />
          <path className="lilin-core" d="M60 50 C55 58 56 66 60 68 C64 66 65 58 60 50 Z" fill="#fff4d6" />
          <line x1="60" y1="68" x2="60" y2="78" stroke="#2b1512" strokeWidth="2" />
          <path d="M42 78 H78 V188 H42 Z" fill="url(#lilin-wax)" />
          <path d="M42 78 C48 84 52 80 56 86 C58 92 62 82 66 84 C70 86 74 80 78 78" fill="#f7efe0" />
          <ellipse cx="60" cy="192" rx="44" ry="10" fill="#5a3a22" />
          <path d="M16 192 C24 206 96 206 104 192" fill="#3b2416" />
        </svg>
        {!lit ? (
          <button type="button" className="nh-button lilin-light" onClick={() => setLit(true)}>
            {c.light}
          </button>
        ) : (
          <p className="lilin-lit">{c.lit}</p>
        )}
      </div>
      {lit && <ContactLinks profile={profile} className="contact-links lilin-links" />}
    </div>
  );
}

/* The objects, drawn until their photos exist. Warm wood and brass caught by
   one candle from the left and a thin coral rim from behind, like the room. */
const Wood = ({ id }) => (
  <linearGradient id={id} x1="0" x2="1">
    <stop offset="0" stopColor="#5a2c1c" />
    <stop offset=".35" stopColor="#3a1c12" />
    <stop offset="1" stopColor="#180a06" />
  </linearGradient>
);

function DrawLemari() {
  return (
    <svg className="rumah-art" viewBox="0 0 200 290" aria-hidden="true">
      <defs>
        <Wood id="rw-lemari" />
        <radialGradient id="rl-leak" cx=".72" cy=".5" r=".6">
          <stop offset="0" stopColor="#f3c562" />
          <stop offset=".5" stopColor="#e05a4e" stopOpacity=".6" />
          <stop offset="1" stopColor="#e05a4e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M6 34 H194 L186 20 Q100 2 14 20 Z" fill="url(#rw-lemari)" />
      <path d="M70 16 Q100 4 130 16" fill="none" stroke="#8a5a2e" strokeWidth="2" />
      <rect x="12" y="34" width="176" height="230" rx="3" fill="url(#rw-lemari)" />
      <rect className="rumah-leak" x="24" y="44" width="152" height="204" fill="url(#rl-leak)" />
      <g className="rumah-door-l">
        <rect x="24" y="44" width="75" height="204" fill="#2f170e" stroke="#120604" />
        <rect x="34" y="56" width="55" height="80" rx="26" fill="none" stroke="#6b3d22" strokeWidth="2" />
        <rect x="34" y="148" width="55" height="88" fill="none" stroke="#6b3d22" strokeWidth="2" />
        <circle cx="92" cy="146" r="3.5" fill="#c99a3d" />
      </g>
      <g className="rumah-door-r">
        <rect x="101" y="44" width="75" height="204" fill="#26120b" stroke="#120604" />
        <rect x="111" y="56" width="55" height="80" rx="26" fill="none" stroke="#5a321c" strokeWidth="2" />
        <rect x="111" y="148" width="55" height="88" fill="none" stroke="#5a321c" strokeWidth="2" />
        <circle cx="108" cy="146" r="3.5" fill="#c99a3d" />
      </g>
      <rect x="18" y="264" width="18" height="22" fill="#1d0d07" />
      <rect x="164" y="264" width="18" height="22" fill="#1d0d07" />
      <path d="M188 36 V264" stroke="#e05a4e" strokeOpacity=".55" strokeWidth="2" />
      <path d="M12 36 V264" stroke="#e8b33c" strokeOpacity=".25" strokeWidth="2" />
    </svg>
  );
}

function DrawKitab() {
  return (
    <svg className="rumah-art" viewBox="0 0 240 150" aria-hidden="true">
      <defs>
        <Wood id="rw-meja" />
        <linearGradient id="rk-cover" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#7a2a1e" />
          <stop offset="1" stopColor="#3a120c" />
        </linearGradient>
        <radialGradient id="rk-glow" cx=".5" cy=".6" r=".5">
          <stop offset="0" stopColor="#f3c562" stopOpacity=".9" />
          <stop offset="1" stopColor="#f3c562" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M8 86 H232 L222 100 H18 Z" fill="url(#rw-meja)" />
      <path d="M8 86 H232" stroke="#e05a4e" strokeOpacity=".5" strokeWidth="1.5" />
      <rect x="30" y="100" width="12" height="46" fill="#1d0d07" />
      <rect x="198" y="100" width="12" height="46" fill="#1d0d07" />
      <rect x="110" y="100" width="20" height="8" fill="#1d0d07" />
      <ellipse className="rumah-pages-glow" cx="120" cy="56" rx="78" ry="34" fill="url(#rk-glow)" />
      <path d="M56 66 L178 58 L190 76 L68 86 Z" fill="#d8c29b" />
      <path d="M56 66 L68 86 L68 90 L56 70 Z" fill="#9c855f" />
      <path d="M68 86 L190 76 L190 80 L68 90 Z" fill="#b9a27a" />
      <g className="rumah-cover">
        <path d="M52 60 L176 52 L190 72 L66 82 Z" fill="url(#rk-cover)" stroke="#1a0604" />
        <ellipse cx="121" cy="67" rx="20" ry="7" fill="none" stroke="#c99a3d" strokeWidth="2" />
        <circle cx="121" cy="67" r="2.5" fill="#e8b33c" />
        <path d="M52 60 L66 82" stroke="#c99a3d" strokeWidth="3" />
      </g>
    </svg>
  );
}

function DrawLilin() {
  return (
    <svg className="rumah-art" viewBox="0 0 160 200" aria-hidden="true">
      <defs>
        <radialGradient id="rli-jug" cx=".35" cy=".4" r=".7">
          <stop offset="0" stopColor="#8a4a2c" />
          <stop offset=".55" stopColor="#4a2216" />
          <stop offset="1" stopColor="#1a0a06" />
        </radialGradient>
        <radialGradient id="rli-halo">
          <stop offset="0" stopColor="#f3c562" stopOpacity=".7" />
          <stop offset="1" stopColor="#e05a4e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M30 196 C4 186 0 140 22 118 C30 110 34 104 34 92 H62 C62 104 66 110 74 118 C96 140 92 186 66 196 Z" fill="url(#rli-jug)" />
      <path d="M30 92 H66 V84 H30 Z" fill="#3a1a10" />
      <path d="M82 128 C96 120 104 110 108 98 L112 100 C108 116 98 130 84 138 Z" fill="#3a1a10" />
      <path d="M14 150 C24 168 72 168 82 150" fill="none" stroke="#c99a3d" strokeOpacity=".5" strokeWidth="2" />
      <path d="M90 196 C88 174 94 166 96 150" fill="none" stroke="#e05a4e" strokeOpacity=".0" />
      <circle className="rumah-halo" cx="128" cy="96" r="36" fill="url(#rli-halo)" />
      <path className="rumah-flame" d="M128 82 C121 92 122 102 128 105 C134 102 135 92 128 82 Z" fill="#f3c562" />
      <line x1="128" y1="105" x2="128" y2="110" stroke="#2b1512" strokeWidth="1.5" />
      <rect x="120" y="110" width="16" height="72" fill="#e3d4b8" />
      <rect x="120" y="110" width="5" height="72" fill="#f7efe0" opacity=".6" />
      <ellipse cx="128" cy="186" rx="22" ry="6" fill="#6b4a2a" />
      <path d="M106 186 C110 196 146 196 150 186" fill="#3b2416" />
    </svg>
  );
}

function DrawCermin({ about }) {
  return (
    <svg className="rumah-art" viewBox="0 0 100 230" aria-hidden="true">
      <defs>
        <clipPath id="rc-glass">
          <ellipse cx="50" cy="82" rx="36" ry="62" />
        </clipPath>
        <linearGradient id="rc-dark" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#2a1a16" />
          <stop offset="1" stopColor="#0a0504" />
        </linearGradient>
      </defs>
      <path d="M30 150 L18 226 M70 150 L82 226 M50 150 V222" stroke="#2a140c" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="50" cy="82" rx="42" ry="68" fill="#2a140c" />
      <ellipse cx="50" cy="82" rx="42" ry="68" fill="none" stroke="#a07a34" strokeWidth="4" />
      <ellipse cx="50" cy="82" rx="36" ry="62" fill="url(#rc-dark)" />
      <g clipPath="url(#rc-glass)">
        <image className="rumah-reflection" href={about} x="14" y="20" width="72" height="124" preserveAspectRatio="xMidYMin slice" />
        <path className="rumah-sheen" d="M20 40 L44 18 L52 18 L22 60 Z" fill="#f7f2ec" opacity=".12" />
      </g>
      <path d="M50 14 C44 6 56 6 50 0" fill="none" stroke="#a07a34" strokeWidth="2" />
      <path d="M92 82 C92 50 80 24 60 16" fill="none" stroke="#e05a4e" strokeOpacity=".5" strokeWidth="2" />
    </svg>
  );
}

const DRAWINGS = { lemari: DrawLemari, kitab: DrawKitab, lilin: DrawLilin, cermin: DrawCermin };
