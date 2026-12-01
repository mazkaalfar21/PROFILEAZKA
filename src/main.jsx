import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import Lenis from "@studio-freight/lenis";
import Intro from "./Intro";
import { scrollState as state } from "./scrollState";
import { takeScroll, useRoute } from "./router";
import { About, Certificates, Contact, Experience, ProjectList, SECTIONS, SiteFooter, useReveal } from "./sections";
import ProjectPage from "./ProjectPage";
import Orb from "./Orb";
import { COPY } from "./copy";
import { asset, withAssets } from "./asset";
import { DuniaSwitch, DuniaVeil, NyataHero, applyDunia, captureAnchor, coverVeil, savedDunia, storeDunia, uncoverVeil } from "./dunia";
import "./style.css";
gsap.registerPlugin(ScrollTrigger, useGSAP);
// Set the world before the first paint so a NYATA visitor never sees a dark flash.
applyDunia(savedDunia());

// GAIB is its own app (a 3D visit to the dukun's house), loaded only when
// someone crosses into it.
const Gaib = lazy(() => import("./gaib/Gaib"));

// Loads the two content files and picks the page.
function App() {
  const route = useRoute();
  const [data, setData] = useState(null);
  useEffect(() => {
    Promise.all([
      fetch(asset("/props/props.json")).then((r) => r.json()),
      fetch(asset("/profile.json")).then((r) => r.json()),
    ]).then(([items, profile]) => setData(withAssets(items, profile)));
  }, []);
  // The intro plays once per page load, over whichever page is underneath;
  // moving between home and a case study afterwards does not replay it.
  const [introDone, setIntroDone] = useState(false);
  // Which world the page shows. Switching runs the smoke veil: cover, swap the
  // page underneath, uncover.
  const [dunia, setDunia] = useState(savedDunia);
  const veil = useRef();
  const switching = useRef(false);
  const switchDunia = async (next) => {
    if (switching.current || next === dunia) return;
    switching.current = true;
    try {
      await coverVeil(veil.current, next);
      const onHome = route.page !== "project";
      state.pendingAnchor = onHome ? captureAnchor() : null;
      const settled = new Promise((resolve) => {
        state.settle = resolve;
        setTimeout(resolve, onHome ? 2400 : 120);
      });
      applyDunia(next);
      storeDunia(next);
      setDunia(next);
      await settled;
      state.settle = null;
      // Give the 3D house a moment to draw its first frame before the reveal.
      if (onHome && next === "gaib") await new Promise((r) => setTimeout(r, 350));
      await uncoverVeil(veil.current);
    } finally {
      switching.current = false;
    }
  };
  useEffect(() => {
    if (data) document.title = `${data.profile.name} — ${data.profile.role}`;
  }, [data]);
  return (
    <>
      {data &&
        (route.page === "project" ? (
          <ProjectPage items={data.items} profile={data.profile} id={route.id} />
        ) : dunia === "nyata" ? (
          <Home items={data.items} profile={data.profile} onCross={switchDunia} />
        ) : (
          <Suspense fallback={null}>
            <Gaib items={data.items} profile={data.profile} onCross={switchDunia} />
          </Suspense>
        ))}
      {data && <DuniaSwitch value={dunia} onChange={switchDunia} />}
      <DuniaVeil veilRef={veil} />
      {!introDone && (
        <Intro
          ready={!!data}
          name={data?.profile.name}
          role={data?.profile.role}
          onDone={() => setIntroDone(true)}
        />
      )}
    </>
  );
}

// NYATA: the plain portfolio for someone hiring.
function Home({ items, profile, onCross }) {
  const root = useRef(),
    lenis = useRef();
  const [reduced, setReduced] = useState(matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(q.matches);
    q.addEventListener("change", change);
    return () => q.removeEventListener("change", change);
  }, []);
  const t = COPY.nyata;
  useReveal([]);
  const goTo = (e, id) => {
    e.preventDefault();
    lenis.current?.scrollTo("#" + id, { duration: 1.8 });
  };
  // The sections actually on the page, numbered in order: (01) Project…
  const shown = SECTIONS.nyata.filter((id) =>
    id === "experience" ? profile.experience?.length :
    id === "certificates" ? profile.certificates?.length : true,
  );
  const no = (id) => "(" + String(shown.indexOf(id) + 1).padStart(2, "0") + ")";
  useGSAP(
    () => {
      state.reduced = reduced;
      const smooth = new Lenis({ smoothWheel: !reduced, duration: 1.5 });
      lenis.current = smooth;
      smooth.on("scroll", ScrollTrigger.update);
      const tick = (t) => smooth.raf(t * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      if (!reduced) gsap.from(".nh-in", { opacity: 0, y: 30, duration: 1.2, stagger: 0.07, ease: "power3.out", delay: 0.15 });
      // A thin line along the top of the window tracks how far down you are.
      gsap.to(".scroll-progress i", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { start: 0, end: "max", scrub: reduced ? true : 0.4 },
      });
      if (!reduced) {
        // Scroll-linked depth: images drift a little slower than the page,
        // the outlined heading words slide sideways and the experience rail
        // draws itself down. All scrubbed, so they follow Lenis exactly.
        const ride = (trigger) => ({ trigger, start: "top bottom", end: "bottom top", scrub: true });
        gsap.utils.toArray(".project-parallax").forEach((el) =>
          gsap.fromTo(el, { yPercent: -5, scale: 1.12 }, { yPercent: 5, scale: 1.12, ease: "none", scrollTrigger: ride(el.parentElement) }),
        );
        const portrait = root.current.querySelector(".about-figure img");
        if (portrait)
          gsap.fromTo(portrait, { yPercent: -6, scale: 1.14 }, { yPercent: 6, scale: 1.14, ease: "none", scrollTrigger: ride(portrait.parentElement) });
        gsap.utils.toArray(".portfolio-section h2 .hollow").forEach((el) =>
          gsap.fromTo(el, { x: 48 }, { x: -24, ease: "none", scrollTrigger: ride(el.closest("h2")) }),
        );
        const rail = root.current.querySelector(".timeline");
        if (rail)
          gsap.fromTo(rail, { "--line": 0 }, {
            "--line": 1,
            ease: "none",
            scrollTrigger: { trigger: rail, start: "top 75%", end: "bottom 65%", scrub: true },
          });
      }
      // Arriving with a section anchor (#projects, #contact…), coming back
      // from a case study, or just switched worlds: put the reader where they
      // meant to be. Wait for the web fonts first; the big headings re-wrap
      // when they swap in and push every later section down.
      const fontsReady = document.fonts?.ready ?? Promise.resolve();
      fontsReady.then(() => requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        smooth.resize();
        const hash = location.hash;
        const target = hash.length > 1 && !hash.startsWith("#/") ? document.querySelector(hash) : null;
        const pending = state.pendingAnchor;
        state.pendingAnchor = null;
        const saved = pending ? null : takeScroll();
        if (pending) {
          // GAIB shares no section with NYATA: anything below its opening
          // (the light version's room) lands on the project list.
          const same = pending.id === "home" ? null : document.getElementById(pending.id);
          const el = same || (pending.id === "home" ? null : document.getElementById("projects"));
          smooth.scrollTo(el ? el.getBoundingClientRect().top + scrollY - (same ? pending.offset : 0) : 0, { immediate: true, force: true });
        }
        // The browser may already have jumped to the anchor before Lenis
        // existed, so pass an absolute position rather than the element.
        else if (target && hash !== "#home")
          smooth.scrollTo(target.getBoundingClientRect().top + scrollY, { immediate: true, force: true });
        else if (saved !== null) smooth.scrollTo(saved, { immediate: true, force: true });
        state.settle?.();
      }));
      return () => {
        smooth.destroy();
        gsap.ticker.remove(tick);
      };
    },
    { scope: root, dependencies: [reduced], revertOnUpdate: true },
  );
  return (
    <div ref={root}>
      <div className="ambient-base" />
      <div className="scroll-progress" aria-hidden="true">
        <i />
      </div>
      <nav className="site-nav" aria-label="Navigasi utama">
        {shown.map((id) => (
          <a key={id} href={"#" + id} className={"site-nav-link nav-" + id} onClick={(e) => goTo(e, id)}>
            {t.nav[id]}
          </a>
        ))}
      </nav>
      <main>
        <section className="hero hero-nyata" id="home">
          <NyataHero items={items} profile={profile} goTo={goTo} />
        </section>
        <ProjectList items={items} no={no("projects")} t={t} />
        <About profile={profile} no={no("about")} t={t} />
        <Experience experience={profile.experience} no={no("experience")} t={t} />
        <Certificates certificates={profile.certificates} no={no("certificates")} t={t} />
        <Contact profile={profile} no={no("contact")} t={t} />
      </main>
      <SiteFooter profile={profile} nyata onCross={onCross} />
      <Orb nyata onCross={onCross} />
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
