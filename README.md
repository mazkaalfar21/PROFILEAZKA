# Dukun — portofolio

A personal web-developer portfolio in two worlds. **NYATA** is the plain portfolio for someone hiring: projects, about, experience, certificates, contact. **GAIB** is the Dukun Gen Z persona: a 3D visit to a dukun's house at night, where a black cat greets you at the door, walks you round the room and, if you like, takes you to meet the dukun himself. Each project has its own case-study page.

Built with Vite, React, React Three Fiber, Three.js, Drei, GSAP and Lenis.

## Run

```sh
npm install
npm run dev
```

Open http://localhost:5173. `npm run build` produces the static site in `dist/`; `npm run preview` previews it. All booking and newsletter actions are local demonstrations. No data is stored or transmitted.

The hero uses a cinematic candlelit room with coral backlighting, dark foreground falloff, and a matching dark booking widget. It reuses the generated room artwork; the scroll-driven bubble transition remains intact.

## Editing

- `public/profile.json` holds everything personal: name, role, city, bio, contacts (email, WhatsApp, LinkedIn, GitHub; `linkedinName` and `githubName` set the name shown on the contact card instead of the URL), the CV path (put the PDF at `public/cv.pdf` and set `"cv": "/cv.pdf"`) and the experience list. Empty contacts are hidden. Also put your name in `og:title` in `index.html`.
- `profile.certificates` lists certificates (title, issuer, date, `validUntil`, `credentialId`, verification `url`, and an `image` in `public/certificates/`). The section and its nav link appear only when the list is not empty.
- `public/props/props.json` drives the projects: list copy (`summary`, `year`, `stack`), the case study (`role`, `problem`, `solution`, `features`, `gallery`, `links.live` / `links.repo`, or `links.repos: [{ label, href }]`), the images in `public/projects/` (`image`, `thumb`, `<id>-2.jpg`…), the logo (`logo`, `logoText`, `logoBg`) and the heirloom it is kept as in GAIB (`pusaka: { name, meaning, image, cutout }`). The heirloom photos come from the prompts in `assets-src/pusaka/PROMPTS.md`; `node scripts/pusaka.mjs` turns the sources there into `public/pusaka/<id>.webp` and `<id>-cut.webp`.
- `src/copy.js` holds each world's words: NYATA plain, GAIB in the persona, including every line of the 3D visit (`gaib.tur`).
- `src/main.jsx` loads both JSON files and routes: `#/project/<id>` renders `src/ProjectPage.jsx`; anything else renders NYATA (`Home`) or GAIB (`src/gaib/Gaib.jsx`, loaded only when someone crosses into it).
- `src/sections.jsx` holds the NYATA sections and the pieces GAIB reuses (`PusakaItem`, `ContactLinks`); `src/style.css` the brand tokens and layouts; `src/router.js` the hash router, which also remembers the scroll position so Back from a case study returns to the same spot.
- `src/Intro.jsx` is the opening loader, split down the middle between NYATA and GAIB; its counter follows the real loading, 3D assets included.

## Two worlds

A pill at the bottom centre switches between NYATA and GAIB (`src/dunia.jsx`). The choice is written to `<html data-dunia>` before first paint and remembered in `localStorage` (`dukun:dunia`); a first visit opens in NYATA. Switching covers the page with a smoke veil, swaps the world underneath and lifts it again; a reader deep in a NYATA section lands in GAIB's room, and the room leads back to NYATA's project list.

- **Project trailers.** Every project plays a 15-second motion-graphic trailer built from its own content (`src/Trailer.jsx`), one at a time, nearest the middle of the window (`src/autoplay.js`). A project with `video` plays that file instead (`src/ProjectMedia.jsx`).
- **The crystal ball** (`src/Orb.jsx`, NYATA) flies to whichever heading's full stop is in view; holding it crosses to GAIB.

## Dunia gaib: the 3D visit (`src/gaib/`)

The visit is a short story the visitor steers, told in a dialogue box over a full-screen canvas:

1. **Outside** (`luar`): the house at night under the moon, fireflies, lit windows. *Ketuk pintu*, or click the door.
2. **The door opens** and the camera walks in; the cat walks over from the cauldron, sits, and **greets the guest** (`sapa`).
3. **The tour**: the cat leads to the **wardrobe** (heirlooms float out; the shelf panel lists every project with its lens and case study), the **primbon** (the craft, page by page), the **cauldron** (*racik ramuan*: two ingredients from the shelf, a recipe in `gaib.tur.ramuan.resep`), the **mirror** (crosses to NYATA), and the **curtain**: "Mau ketemu dukunnya?"
4. **The dukun's room** (`ruangDukun`): the dukun sits cross-legged and **shows off his ilmu**: *rapal mantra* (a typed word becomes 3,200 sparks from his hands, Three.js Points and a small GLSL shader), *panggil pusaka* (a floating screen plays a project's trailer), *sihir suasana* (the fire, light and fog change colour), and a contact panel.
5. **Free roaming** (`bebas`): touch anything; hold the cat to pet it (it purrs, with sound unless *Suara: mati*); throw a ball of yarn and it fetches.

The corner menu jumps between *Luar · Ruang tamu · Ruang dukun*; *Lewati tur* skips to free roaming. The stage is kept in `sessionStorage`, so Back from a case study returns inside the house (with the wardrobe open if that is where it was left), and `#pusaka`, `#kitab`, `#panggil` and the case study's `#projects` deep-link into it.

- `tour.js`: every stage's camera stop, where the cat goes and faces, who speaks and the choices.
- `World.jsx`: the canvas, the camera on rails (it goes through the doorway or the curtain rather than a wall), night air and fog, the yarn ball.
- `House.jsx`: the joglo, its door, furniture, cauldron, mirror (a live reflection), curtain and the dukun's room; textures are painted in code (`textures.js`).
- `Cat.jsx` and `nav.js`: the cat walks smooth curves through a small graph of floor points laid round the furniture, easing in and out and slowing in turns; its lateral-sequence gait advances with the ground actually covered, so the paws do not skate; it turns on the spot with small steps, sits, and follows the camera with its head.
- `Dukun.jsx`: the dukun, with *duduk*, *bicara* and *sihir* poses. `Magic.jsx`: the mantra sparks and the floating screen.
- `Overlay.jsx` and `Gaib.jsx`: the dialogue, choices, menu and panels (the wardrobe, primbon and candle panels are shared with the light version), and the story's state.

**Models.** The cat is a real rigged model: *Somali Cat Animated* by DreamNoms (CC BY 4.0, credited in the corner of the scene), recoloured black with amber eyes (`src/gaib/CatGlb.jsx`). Its clips (Idle, WalkClean, SitDown, SittingIdle, StandUp) are driven by the same walking brain as the code-built stand-in in `Cat.jsx`, which still takes over if the model is missing. The clip's short, stiff steps get a layer of motion on top: the legs' fore-aft swing is amplified (`STRIDE_GAIN`, the swing about the cat's side axis only, so the hips do not swing with it), a stabiliser takes most of the clip's side-to-side body swing out (`STEADY`; measured from 20° to under 4°), the back bends gently into turns with the neck leading, and the tail sweeps slowly; every layered bone is reset to the clip's pose before each mixer update, so nothing accumulates. It eases in and out of a walk, steers toward the path a little ahead so it turns before corners, leans into turns, steps while turning on the spot and looks where it is going; across the front room the camera follows behind it (`gaib.follow`) and only goes to the stop once the cat has arrived. The Walk clip plays at the rate that matches the ground speed (`walkSpeed`, measured from the clip's planted paws at this size), so the paws stay put. Put sources in `assets-src/gaib/` and run `node scripts/gaib-assets.mjs` (add `--info` to list clips, materials and bones); it compresses them into `public/gaib/` and lists them in `public/gaib/manifest.json`. Mbah Dukun is *Parameswara Chronicles: Sorcerer Sitting* by Dr Helmi Norman (CC BY 4.0), rigged in Mixamo, seated on an amben whose height comes from his hips in the sitting clip (`src/gaib/DukunGlb.jsx`). His one clip is sitting; the rest is laid over it on the Mixamo bones with two-bone IK, so elbows bend and hands reach where the moment needs: at rest he glances at the guest, talking his right hand moves with the words, and every ilmu is a four-beat spell (`SPELL`: gather, charge, release, fall). While he charges, an orb swells between his circling hands, sparks spiral into it and a rajah circle burns behind and beneath him; at the release his arms fling up, a flash lights the room, a shockwave and sparks burst out, the camera shakes, and the ilmu's result (the mantra's letters, the heirloom's screen, the new weather) appears (`SpellFX` in `src/gaib/Magic.jsx`). The asset script converts old spec/gloss materials to metal/rough, which three.js reads. The house is still built in code; `assets-src/gaib/README.md` lists what to download for it.

**The light version.** Without WebGL2, under reduced motion, on a lost WebGL context, or when the visitor picks *Versi ringan*, GAIB shows the 2.5D room instead (`src/Rumah.jsx`, `src/Kucing.jsx`, `src/rumah.css`): the same objects over the room photo, a cat that guides, plays hide and seek and unlocks lights-out. Its objects are photos from `assets-src/rumah/PROMPTS.md` (`node scripts/rumah.mjs`).

The earlier GAIB hero (the standing character, bubble, zoom into the hand, carousel, outfit switcher) and its scripts are kept in `_arsip-hero-gaib/`, outside the build.

## Artwork

Project screenshots were captured from each project running locally. The heirloom photos and the light version's room objects were generated from the prompts in `assets-src/`. The room photo behind the light version was generated earlier (`public/textures/scene-source.png`).

## Validation

With the dev server running:

- `npm test` (`scripts/smoke.mjs`): first visit in NYATA, the 3D house, skipping the tour, case studies, back into the wardrobe, the world switch, context-loss and no-WebGL fallbacks, reduced motion and mobile overflow.
- `node scripts/gaib-check.mjs`: the whole 3D visit, from knocking to the dukun's ilmu and the yarn, on desktop and a phone, with frame rate.
- `node scripts/rumah-check.mjs`: the light version.

All take `TEST_URL` for another port and save screenshots in the ignored `artifacts/` folder. They run Chrome with the GPU on; frame rate on physical phones still needs checking by hand.

## Deploy

The site is published to GitHub Pages at https://mazkaalfar21.github.io/PROFILEAZKA/ by `.github/workflows/deploy.yml` on every push to `main`. Pages serves it under `/PROFILEAZKA/`, so the workflow builds with `BASE_PATH=/PROFILEAZKA/` (read by `vite.config.js`). Every public file path in the code and in the JSON content goes through `asset()` in `src/asset.js` to pick up that base. Locally the base stays `/`. Routing is hash-based (`#/project/<id>`), so Pages needs no 404 fallback.

To try the Pages build locally from Git Bash (stop Git Bash rewriting the path):

    MSYS2_ENV_CONV_EXCL='*' BASE_PATH=/PROFILEAZKA/ npm run build
    MSYS2_ENV_CONV_EXCL='*' BASE_PATH=/PROFILEAZKA/ npx vite preview

The `_arsip-*` folders are local backups of earlier artwork and are not committed.
