import React, { useEffect, useRef, useState } from "react";

// The DOM layer over the 3D house: who is speaking and what they say (typed
// out), the visitor's choices, the chapter menu and the sound / skip /
// light-version controls. Every action in the scene is reachable from here,
// so the visit works by keyboard and screen reader too.

function Typed({ text, reduced }) {
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) return setN(text.length);
    setN(0);
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setN(Math.min(text.length, i));
      if (i >= text.length) clearInterval(id);
    }, 28);
    return () => clearInterval(id);
  }, [text, reduced]);
  return (
    <>
      <span aria-hidden="true">{text.slice(0, n)}</span>
      <span className="visually-hidden">{text}</span>
    </>
  );
}

export default function Overlay({ c, stage, speaker, text, note, choices, onChoice, chapter, onChapter, sound, onSound, onSkip, onLight, mantra, onMantra, onMantraCancel, hint, reduced, credits = [] }) {
  const input = useRef();
  useEffect(() => {
    if (mantra) input.current?.focus({ preventScroll: true });
  }, [mantra]);
  return (
    <div className="gaib-ui">
      <header className="gaib-top">
        <span className="gaib-wordmark">Dukun</span>
        <nav className="gaib-bab" aria-label="Bagian rumah">
          {Object.entries(c.bab).map(([id, label]) => (
            <button key={id} type="button" aria-current={chapter === id ? "true" : undefined} onClick={() => onChapter(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="gaib-tools">
          <button type="button" aria-pressed={sound} onClick={onSound}>
            {c.suara(sound)}
          </button>
          {stage !== "bebas" && stage !== "ruangDukun" && (
            <button type="button" onClick={onSkip}>
              {c.lewati}
            </button>
          )}
          <button type="button" onClick={onLight}>
            {c.ringan}
          </button>
        </div>
      </header>

      {stage === "luar" && (
        <div className="gaib-title">
          <h1>
            {c.judul[0]} <span className="hollow">{c.judul[1]}</span>
          </h1>
          <p>{c.sub}</p>
          <button type="button" className="gaib-knock" onClick={() => onChoice("masuk")}>
            {c.pilihan.ketuk}
          </button>
        </div>
      )}

      {text && stage !== "luar" && (
        <section className={"gaib-dialog is-" + (speaker || "kucing")} aria-live="polite" aria-label={c.nama[speaker] || ""}>
          <p className="gaib-speaker">{c.nama[speaker]}</p>
          <p className="gaib-text">
            <Typed key={text} text={text} reduced={reduced} />
          </p>
          {note && <p className="gaib-note">{note}</p>}
          {mantra ? (
            <form
              className="gaib-mantra"
              onSubmit={(e) => {
                e.preventDefault();
                const w = input.current.value.trim().slice(0, 18);
                if (w) onMantra(w);
              }}
            >
              <input ref={input} maxLength={18} placeholder={c.mantra.placeholder} aria-label={c.mantra.tanya} />
              <button type="submit">{c.pilihan.rapal}</button>
              <button type="button" className="is-ghost" onClick={onMantraCancel}>
                ×
              </button>
            </form>
          ) : (
            choices.length > 0 && (
              <div className="gaib-choices">
                {choices.map(([key, target, label], i) => (
                  <button key={key} type="button" className={i === 0 ? "is-main" : ""} onClick={() => onChoice(target)}>
                    {label ?? c.pilihan[key]}
                  </button>
                ))}
              </div>
            )
          )}
        </section>
      )}
      {hint && <p className="gaib-hint">{hint}</p>}
      {credits.length > 0 && (
        <p className="gaib-kredit">
          {credits.map((k) => (
            <a key={k.url} href={k.url} target="_blank" rel="noopener noreferrer">
              {k.what}: {k.name} oleh {k.by} ({k.license})
            </a>
          ))}
        </p>
      )}
    </div>
  );
}
