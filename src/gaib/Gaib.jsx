import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import Lenis from "@studio-freight/lenis";
import * as THREE from "three";
import { COPY } from "../copy";
import { scrollState as state } from "../scrollState";
import { takeScroll } from "../router";
import Rumah, { Kitab, Lemari, Lilin, openRoom, RoomPanel, roomTarget } from "../Rumah";
import { loadSound, purr, saveSound } from "../Kucing";
import { SiteFooter } from "../sections";
import Overlay from "./Overlay";
import { NODES } from "./nav";
import { OBJECT_STAGE, STAGES } from "./tour";
import { gaib } from "./store";
import { BAHAN } from "./House";
import { CAT_GLB } from "./CatGlb";
import { DUKUN_GLB, SPELL } from "./DukunGlb";
import { asset } from "../asset";
import "./gaib.css";

const World = lazy(() => import("./World"));

// The dunia gaib: a visit to the dukun's house in 3D (src/gaib/World.jsx),
// told as a little story the visitor steers. On weak devices, without WebGL2,
// under reduced motion or when asked ("Versi ringan"), it falls back to the
// 2.5D Rumah (src/Rumah.jsx).

const LIGHT_KEY = "dukun:gaib-ringan";
const SAVE_KEY = "dukun:tur";

function wantsLight() {
  try {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    if (localStorage.getItem(LIGHT_KEY) === "1") return true;
    const gl = document.createElement("canvas").getContext("webgl2");
    return !gl;
  } catch {
    return true;
  }
}

export default function Gaib(props) {
  const [light, setLight] = useState(wantsLight);
  const setMode = (on) => {
    try {
      localStorage.setItem(LIGHT_KEY, on ? "1" : "0");
    } catch {}
    setLight(on);
  };
  return light ? <GaibRingan {...props} onFull={() => setMode(false)} /> : <Gaib3D {...props} onLight={() => setMode(true)} onFail={() => setLight(true)} />;
}

// ───────── The light version: the 2.5D room ─────────
function GaibRingan({ items, profile, onCross, onFull }) {
  const lenis = useRef(null);
  const webgl = (() => {
    try {
      return !!document.createElement("canvas").getContext("webgl2") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  })();
  // Smooth scroll, and the scroll lock the room's panels rely on.
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const l = new Lenis({ smoothWheel: !reduced, duration: 1.5 });
    lenis.current = l;
    const tick = (t) => l.raf(t * 1000);
    gsap.ticker.add(tick);
    return () => {
      l.destroy();
      gsap.ticker.remove(tick);
      lenis.current = null;
    };
  }, []);
  useEffect(() => {
    requestAnimationFrame(() => {
      // Just crossed from a NYATA section: open on the room. Back from a
      // case study: the same scroll position.
      const pending = state.pendingAnchor;
      state.pendingAnchor = null;
      const saved = pending ? null : takeScroll();
      if (pending && pending.id !== "home") document.getElementById("rumah")?.scrollIntoView();
      else if (saved !== null) scrollTo(0, saved);
      state.settle?.();
      const room = roomTarget(location.hash) || state.openObject;
      state.openObject = null;
      if (room) setTimeout(() => openRoom(room), 200);
    });
  }, []);
  return (
    <div className="gaib-ringan">
      <main>
        <section id="home" className="gaib-ringan-head">
          <span className="gaib-wordmark">Dukun</span>
          {webgl && (
            <button type="button" className="text-link" onClick={onFull}>
              Masuk versi 3D <span aria-hidden="true">→</span>
            </button>
          )}
        </section>
        <Rumah items={items} profile={profile} no="(01)" t={COPY.gaib} lenisRef={lenis} onCross={onCross} />
      </main>
      <SiteFooter profile={profile} nyata={false} onCross={onCross} />
    </div>
  );
}

// ───────── The 3D visit ─────────
const CHAPTER_OF = (stage) => (stage === "luar" ? "luar" : STAGES[stage]?.room === "dukun" ? "dukun" : "tamu");
const CHAPTER_STAGE = { luar: "luar", tamu: "bebas", dukun: "ruangDukun" };
const PANEL_TO_STAGE = { lemari: "lemari", kitab: "kitab", lilin: "ruangDukun" };

function startStage() {
  const deep = roomTarget(location.hash);
  if (deep) return { stage: PANEL_TO_STAGE[deep], panel: deep };
  if (state.openObject) {
    const p = state.openObject;
    state.openObject = null;
    return { stage: PANEL_TO_STAGE[p] || "bebas", panel: p };
  }
  try {
    const v = sessionStorage.getItem(SAVE_KEY);
    if (v && STAGES[v] && v !== "masuk") return { stage: v, panel: null };
  } catch {}
  return { stage: "luar", panel: null };
}

function Gaib3D({ items, profile, onCross, onLight, onFail }) {
  const t = COPY.gaib;
  const c = t.tur;
  const [start] = useState(() => {
    const s = startStage();
    // Put the house in the state that stage implies before the first frame.
    gaib.door = s.stage === "luar" ? 0 : 1;
    gaib.curtain = s.stage === "ruangDukun" ? 1 : 0;
    gaib.lemari = gaib.kitab = 0;
    gaib.ball = null;
    gaib.drops = [];
    gaib.follow = false;
    gaib.dukun.spell = null;
    gaib.dukun.pose = "duduk";
    const node = s.stage === "luar" ? "kuali" : STAGES[s.stage].cat?.to || "tengah";
    [gaib.cat.x, gaib.cat.z] = NODES[node];
    // Resuming inside: the cat already faces the camera.
    const [cx, , cz] = STAGES[s.stage].cam[0];
    gaib.cat.heading = s.stage === "luar" ? Math.PI : Math.atan2(cx - gaib.cat.x, cz - gaib.cat.z);
    return s;
  });
  const [stage, setStage] = useState(start.stage);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const [line, setLine] = useState(null); // { speaker, text, note }
  const [panel, setPanel] = useState(null);
  const [focus, setFocus] = useState(null); // the heirloom the wardrobe panel opens at
  const [lemariOpen, setLemariOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [ramuan, setRamuan] = useState(null); // ingredients so far, or null
  const [mantra, setMantra] = useState(false);
  const [spell, setSpell] = useState(null);
  const [screen, setScreen] = useState(null);
  const [sound, setSound] = useState(loadSound);
  const [petting, setPetting] = useState(false);
  const [failed, setFailed] = useState(false);
  // Which real models exist (scripts/gaib-assets.mjs); the rest stay stand-ins.
  const [models, setModels] = useState([]);
  useEffect(() => {
    fetch(asset("/gaib/manifest.json"))
      .then((r) => (r.ok ? r.json() : []))
      .then((m) => Array.isArray(m) && setModels(m))
      .catch(() => {});
  }, []);
  const credits = [models.includes("kucing") && CAT_GLB.credit, models.includes("dukun") && DUKUN_GLB.credit].filter(Boolean);
  const cat = useRef();
  const mood = useRef(-1);
  const pusakaTurn = useRef(0);
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  useEffect(() => {
    state.pendingAnchor = null;
    takeScroll();
    document.documentElement.classList.add("is-gaib3d");
    if (import.meta.env.DEV) gaib._walk = (to, face = to) => cat.current?.walkTo(to, face);
    gaib.reduced = false;
    if (start.panel === "lemari") {
      gaib.lemari = 1;
      setLemariOpen(true);
    }
    if (start.panel) later(() => openPanel(start.panel), 900);
    return () => {
      document.documentElement.classList.remove("is-gaib3d");
      timers.current.forEach(clearTimeout);
      purr(false);
      document.body.style.cursor = "";
    };
  }, []);
  // A lost WebGL context drops to the light version for this visit only.
  useEffect(() => {
    if (failed) onFail();
  }, [failed]);
  useEffect(() => {
    try {
      if (stage !== "masuk") sessionStorage.setItem(SAVE_KEY, stage);
    } catch {}
  }, [stage]);

  const say = (speaker, text, note) => setLine({ speaker, text, note });

  const go = (next) => {
    if (!STAGES[next] || next === stageRef.current) return;
    const from = stageRef.current;
    setLine(null);
    setRamuan(null);
    setMantra(false);
    if (next === "masuk") gaib.door = 1;
    if (next === "luar") later(() => stageRef.current === "luar" && (gaib.door = 0), 2600);
    else gaib.door = 1;
    if (next === "ruangDukun") {
      gaib.curtain = 1;
      gaib.dukun.pose = "bicara";
      later(() => stageRef.current === "ruangDukun" && gaib.dukun.pose === "bicara" && (gaib.dukun.pose = "duduk"), 3200);
    } else {
      setScreen(null);
      gaib.dukun.pose = "duduk";
      if (from === "ruangDukun") later(() => stageRef.current !== "ruangDukun" && (gaib.curtain = 0), 2400);
    }
    if (from === "lemari") {
      gaib.lemari = 0;
      setLemariOpen(false);
    }
    if (from === "kitab") gaib.kitab = 0;
    if (next !== "bebas") gaib.ball = null;
    // Across the front room the camera follows the cat as it leads the way.
    const cs = STAGES[next].cat;
    const FOLLOW = ["lemari", "kitab", "kuali", "cermin", "tanya", "bebas"];
    const far = cs && Math.hypot(NODES[cs.to][0] - gaib.cat.x, NODES[cs.to][1] - gaib.cat.z) > 1.3;
    gaib.follow = !!(far && FOLLOW.includes(next) && STAGES[from]?.room === "tamu" && from !== "masuk" && cat.current);
    setStage(next);
    if (cs)
      cat.current?.walkTo(cs.to, cs.face, () => {
        if (gaib.follow) {
          gaib.follow = false;
          gaib.camSettle = (gaib.camSettle || 0) + 1;
        }
        if (next === "masuk" && stageRef.current === "masuk") setStage("sapa");
      });
  };

  const openPanel = (id, at = null) => {
    setClosing(false);
    setFocus(at);
    setPanel(id);
  };
  const closePanel = () => {
    setClosing(true);
    later(() => {
      setPanel(null);
      setClosing(false);
      setFocus(null);
      gaib.kitab = 0;
    }, 380);
  };

  // A spell is a performance (SPELL in DukunGlb.jsx): he gathers and charges
  // while murmuring, and what the spell does happens at the release.
  const busy = useRef(false);
  const castSpell = (kind, onRelease) => {
    if (busy.current) return;
    busy.current = true;
    gaib.dukun.pose = "sihir";
    gaib.dukun.spell = { kind, t0: performance.now() / 1000 };
    say("dukun", c.rapalan[Math.floor(Math.random() * c.rapalan.length)]);
    later(() => stageRef.current === "ruangDukun" && onRelease(), SPELL.charge * 1000);
    later(() => {
      busy.current = false;
      if (stageRef.current === "ruangDukun") gaib.dukun.pose = "duduk";
    }, SPELL.end * 1000);
  };

  const addBahan = (id) => {
    const list = [...(ramuan || []), id];
    const b = BAHAN.find((x) => x.id === id);
    const i = BAHAN.indexOf(b);
    gaib.drops.push({
      from: new THREE.Vector3(4.72, (i < 3 ? 1.03 : 1.53) + 0.2, -4.6 + ((i % 3) - 1) * 0.5),
      to: new THREE.Vector3(2.25, 0.66, -4.55),
      t: 0,
      color: b.color,
    });
    later(() => {
      const col = new THREE.Color(b.color);
      if (list.length === 1) gaib.kuali.color.copy(col);
      else gaib.kuali.color.lerp(col, 0.5);
      gaib.kuali.boil = Math.min(1, 0.3 + list.length * 0.35);
    }, 650);
    if (list.length < 2) {
      setRamuan(list);
      say("kucing", c.ramuan.satu(c.label.bahan[id]));
      return;
    }
    const key = [...list].sort().join("+");
    const text = c.ramuan.resep[key] || c.ramuan.gagal;
    setRamuan([]);
    later(() => say("kucing", text), 700);
    later(() => (gaib.kuali.boil = 0.3), 3500);
  };

  const action = (id) => {
    switch (id) {
      case "lemari":
        // The doors open and the heirlooms come out; the visitor picks one.
        gaib.lemari = 1;
        setLemariOpen(true);
        return setLine(null);
      case "semuaPusaka":
        return openPanel("lemari");
      case "tutupLemari":
        gaib.lemari = 0;
        setLemariOpen(false);
        return setLine(null);
      case "kitab":
        gaib.kitab = 1;
        return later(() => openPanel("kitab"), 700);
      case "lilin":
        return openPanel("lilin");
      case "ramuan":
        setRamuan([]);
        return say("kucing", c.ramuan.intro);
      case "cermin":
        return onCross("nyata");
      case "mantra":
        setMantra(true);
        return say("dukun", c.mantra.tanya);
      case "pusaka": {
        if (busy.current) return;
        const i = pusakaTurn.current++ % items.length;
        setScreen(null);
        return castSpell("pusaka", () => {
          setScreen({ item: items[i], index: i });
          say("dukun", c.pusaka.hasil(items[i].name), c.pusaka.teknik);
        });
      }
      case "suasana": {
        if (busy.current) return;
        mood.current = (mood.current + 1) % c.suasana.length;
        const m = c.suasana[mood.current];
        return castSpell("suasana", () => {
          const tween = (col, hex) => {
            const to = new THREE.Color(hex);
            gsap.to(col, { r: to.r, g: to.g, b: to.b, duration: 1.2, ease: "power2.out" });
          };
          tween(gaib.mood.flame, m.flame);
          tween(gaib.mood.light, m.light);
          tween(gaib.mood.fog, m.fog);
          gsap.fromTo(gaib.mood, { level: 2.2 }, { level: m.level, duration: 1.6, ease: "power2.out" });
          say("dukun", m.teks, c.suasanaTeknik);
        });
      }
      case "bola": {
        const cam = gaib.camera;
        if (!cam) return;
        const dir = cam.getWorldDirection(new THREE.Vector3());
        dir.y = 0;
        dir.normalize();
        gaib.ball = {
          pos: cam.position.clone().addScaledVector(dir, 0.5).setY(1.4),
          vel: dir.multiplyScalar(2.6 + Math.random() * 1.2).add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.4, 0)),
          rest: false,
        };
        return say("kucing", c.bola.kejar);
      }
      case "selesai":
        setRamuan(null);
        return setLine(null);
    }
  };

  const choose = (target) => (target.startsWith("@") ? action(target.slice(1)) : go(target));

  const pick = (id) => {
    if (id.startsWith("pusaka:")) return openPanel("lemari", id.slice(7));
    if (id.startsWith("bahan:")) {
      if (ramuan) return addBahan(id.slice(6));
      if (stageRef.current !== "kuali") return go("kuali");
      return action("ramuan");
    }
    if (stageRef.current === "luar") return id === "pintu" && go("masuk");
    const st = OBJECT_STAGE[id];
    if (!st) return;
    if (st !== stageRef.current) return go(st);
    const main = STAGES[st].choices?.[0]?.[1];
    if (main?.startsWith("@")) action(main.slice(1));
  };

  const onPet = (on) => {
    setPetting(on);
    purr(on, sound);
    if (on) say("kucing", c.elus);
  };
  const onPoke = () => say("kucing", c.colek[Math.floor(Math.random() * c.colek.length)]);
  const onBallRest = (x, z) =>
    cat.current?.walkTo([x, z], [x, z], () => {
      if (gaib.ball) gaib.ball = null;
      say("kucing", c.bola.dapat);
    });

  const opened = stage === "lemari" && lemariOpen;
  const choices = ramuan
    ? [["selesai", "@selesai"]]
    : opened
      ? [["semua", "@semuaPusaka"], ["tutup", "@tutupLemari"], ["lanjut", "kitab"]]
      : STAGES[stage].choices || [];
  const speaker = line?.speaker || STAGES[stage].speaker;
  const text = line?.text ?? (opened ? c.teks.lemariBuka : c.teks[stage]) ?? null;
  const labels = { ...c.label };

  return (
    <div className="gaib">
      <main>
        <section id="home" className="gaib-stage" aria-label={c.judul.join(" ")}>
          <Suspense fallback={null}>
            <World
              stage={stage}
              start={start.stage}
              items={items}
              labels={labels}
              onPick={pick}
              catRef={cat}
              onPet={onPet}
              onPoke={onPoke}
              onBallRest={onBallRest}
              ramuan={!!ramuan}
              spell={spell}
              screen={stage === "ruangDukun" ? screen : null}
              screenCta={c.pusaka.cta}
              onScreenClose={() => setScreen(null)}
              onFail={() => setFailed(true)}
              onReady={() => state.settle?.()}
              models={models}
            />
          </Suspense>
          <Overlay
            c={c}
            stage={stage}
            speaker={speaker}
            text={stage === "masuk" ? null : text}
            note={line?.note}
            choices={choices}
            onChoice={choose}
            chapter={CHAPTER_OF(stage)}
            onChapter={(id) => go(CHAPTER_STAGE[id])}
            sound={sound}
            onSound={() => {
              saveSound(!sound);
              setSound(!sound);
              if (sound) purr(false);
            }}
            onSkip={() => go("bebas")}
            onLight={onLight}
            mantra={mantra}
            onMantra={(w) => {
              setMantra(false);
              castSpell("mantra", () => {
                setSpell({ text: w, key: Date.now() });
                later(() => say("dukun", c.mantra.hasil(w), c.mantra.teknik), 500);
              });
            }}
            onMantraCancel={() => {
              setMantra(false);
              setLine(null);
            }}
            hint={stage === "bebas" && !petting ? c.elusHint : null}
            credits={credits}
            reduced={false}
          />
        </section>
      </main>
      {panel && (
        <RoomPanel id={panel} closing={closing} onClose={closePanel} closeLabel={t.rumah.close}>
          {panel === "lemari" && <Lemari items={items} c={t.rumah.lemari} focus={focus} />}
          {panel === "kitab" && <Kitab items={items} c={t.rumah.kitab} />}
          {panel === "lilin" && <Lilin profile={profile} c={t.rumah.lilin} />}
        </RoomPanel>
      )}
    </div>
  );
}
