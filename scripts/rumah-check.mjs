// Checks the light version of GAIB, the 2.5D Rumah (src/Rumah.jsx), in a
// real browser (the 3D visit has its own check, scripts/gaib-check.mjs): the room replaces
// the fact sections, every object opens and closes, focus comes back, the
// mirror crosses to NYATA, anchors map between the worlds, the cat guides,
// hides and hands out its prize, and the phone layout swipes without
// overflowing. Needs the dev server running.
// Run: node scripts/rumah-check.mjs   (TEST_URL=http://localhost:5180 to point elsewhere)
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";

const base = process.env.TEST_URL || "http://localhost:5173";
const PROJECTS = JSON.parse(await readFile("public/props/props.json", "utf8")).length;
await mkdir("artifacts", { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
const gaib = () => {
  if (!sessionStorage.getItem("rumah-check")) {
    localStorage.clear();
    localStorage.setItem("dukun:dunia", "gaib");
    localStorage.setItem("dukun:suara", "0");
    localStorage.setItem("dukun:gaib-ringan", "1");
    sessionStorage.setItem("rumah-check", "1");
  }
};
const toRoom = (page) =>
  page.evaluate(async () => {
    scrollTo(0, document.getElementById("rumah").getBoundingClientRect().top + scrollY);
    await new Promise((r) => setTimeout(r, 2500));
  });
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(gaib);
  await page.goto(base);
  await page.waitForTimeout(6500);

  // GAIB: the room, no CV sections, nav walks the room.
  assert.equal(await page.locator("#rumah").count(), 1, "the Rumah is there");
  for (const id of ["projects", "about", "experience", "certificates", "contact"])
    assert.equal(await page.locator("#" + id).count(), 0, `no #${id} in GAIB`);
  assert.equal(await page.locator(".rumah-obj").count(), 4, "four objects");
  assert.equal(await page.locator(".kucing-btn").count(), 1, "and the cat");
  await toRoom(page);
  assert(await page.locator(".rumah.is-lit").count(), "the room lights up");
  await page.screenshot({ path: "artifacts/rumah.png" });

  // Wardrobe: every heirloom on the shelf; Escape closes, focus returns.
  await page.locator(".rumah-obj.is-lemari").click();
  await page.waitForTimeout(1300);
  assert(await page.getByRole("dialog").isVisible(), "wardrobe panel");
  assert.equal(await page.locator(".pusaka-item .pusaka-object").count(), PROJECTS, "every heirloom");
  assert(await page.locator(".trailer.is-playing").count() <= 1, "at most one trailer plays");
  assert(await page.evaluate(() => document.documentElement.classList.contains("lenis-stopped")), "page scroll held");
  await page.screenshot({ path: "artifacts/rumah-lemari.png" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  assert.equal(await page.getByRole("dialog").count(), 0, "Escape closes");
  assert(await page.evaluate(() => document.activeElement.classList.contains("is-lemari")), "focus back on the wardrobe");

  // Primbon: pages turn, a spell lists the projects that use it.
  await page.locator(".rumah-obj.is-kitab").click();
  await page.waitForTimeout(1300);
  await page.getByRole("button", { name: "Halaman berikutnya" }).click();
  await page.waitForTimeout(900);
  assert.equal(await page.locator(".kitab-name").innerText(), "Laravel");
  assert((await page.locator(".kitab-used a").count()) > 0, "Laravel lists its projects");
  await page.screenshot({ path: "artifacts/rumah-kitab.png" });
  await page.getByRole("button", { name: /Tutup/ }).click();
  await page.waitForTimeout(900);

  // Candle: lighting it reveals the contacts.
  await page.locator(".rumah-obj.is-lilin").click();
  await page.waitForTimeout(1300);
  assert.equal(await page.locator(".lilin-links .contact-link").count(), 0, "contacts wait for the flame");
  await page.getByRole("button", { name: "Nyalakan lilin" }).click();
  await page.waitForTimeout(1600);
  assert((await page.locator(".lilin-links .contact-link").count()) >= 1, "contacts rise");
  await page.screenshot({ path: "artifacts/rumah-lilin.png" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  assert(!(await page.evaluate(() => document.documentElement.classList.contains("lenis-stopped"))), "scroll released");

  // Cat: guides to the one object left unseen (the mirror); the counter moves.
  await page.locator(".kucing-btn").click();
  await page.waitForTimeout(3200);
  assert.match(await page.locator(".kucing-line").innerText(), /Cermin/, "the cat points at the mirror");
  assert.match(await page.locator(".rumah-count").innerText(), /4\/5/);
  // Petting: hold it and it purrs.
  const box = await page.locator(".kucing-btn").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  assert(await page.locator(".kucing.is-purring").count(), "purrs while held");
  await page.mouse.up();
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".kucing.is-purring").count(), 0, "stops when let go");

  // Mirror: crosses to NYATA and lands on the project list.
  await page.locator(".rumah-obj.is-cermin").click();
  await page.waitForTimeout(4500);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.dunia), "nyata");
  assert(Math.abs(await page.evaluate(() => document.getElementById("projects").getBoundingClientRect().top)) < 80, "lands on the projects");

  // From a NYATA section back to GAIB: lands in the room; all five found.
  await page.evaluate(() => scrollTo(0, document.getElementById("experience").getBoundingClientRect().top + scrollY));
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Gaib", exact: true }).click();
  await page.waitForTimeout(6000);
  assert(Math.abs(await page.evaluate(() => document.getElementById("rumah").getBoundingClientRect().top)) < 80, "lands in the room");

  // Hide and seek: the cat invites, hides three times, then pays out.
  await page.waitForTimeout(800);
  assert.match(await page.locator(".kucing-line").innerText(), /main/, "the cat invites");
  await page.locator(".kucing-btn").click();
  await page.waitForTimeout(3600);
  for (let i = 0; i < 3; i++) {
    assert(await page.locator(".kucing.is-hidden").count(), `hiding (${i + 1})`);
    await page.locator(".kucing-btn").evaluate((el) => el.click());
    await page.waitForTimeout(400);
    assert(await page.locator(".kucing-line").isVisible(), `caught (${i + 1})`);
    await page.waitForTimeout(2700);
  }
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => localStorage.getItem("dukun:rahasia")), "1", "prize unlocked");
  await page.locator(".kucing-prize").getByRole("button", { name: "Padamkan lampu" }).click();
  await page.waitForTimeout(500);
  assert(await page.locator(".rumah-dark").count(), "lights out");
  await page.screenshot({ path: "artifacts/rumah-gelap.png" });
  await page.locator(".kucing-prize").getByRole("button", { name: "Nyalakan lampu" }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator(".rumah-dark").count(), 0, "lights on");

  // Deep link from a case study ("Semua project") opens the wardrobe.
  await page.goto(base + "/#/project/gais");
  await page.waitForTimeout(1500);
  await page.getByRole("link", { name: /Semua project/ }).first().click();
  await page.waitForTimeout(4500);
  assert(await page.locator(".rumah-panel.is-lemari").isVisible(), "back to the wardrobe");
  await page.close();

  // Phone: the head above a swipeable slice of the room, a bottom sheet.
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  phone.on("pageerror", (e) => errors.push("phone: " + e.message));
  await phone.addInitScript(gaib);
  await phone.goto(base);
  await phone.waitForTimeout(6500);
  await toRoom(phone);
  assert(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no page overflow");
  assert(await phone.evaluate(() => { const s = document.querySelector(".rumah-scroller"); return s.scrollWidth > s.clientWidth * 1.5; }), "room swipes");
  await phone.screenshot({ path: "artifacts/rumah-mobile.png" });
  await phone.locator(".rumah-obj.is-lemari").tap();
  await phone.waitForTimeout(1200);
  assert(await phone.getByRole("dialog").isVisible(), "bottom sheet");
  await phone.screenshot({ path: "artifacts/rumah-mobile-lemari.png" });
  await phone.close();

  // Reduced motion: lit at once, panels still open.
  const calm = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await calm.addInitScript(gaib);
  await calm.goto(base);
  await calm.waitForTimeout(3000);
  assert(await calm.locator(".rumah.is-lit").count(), "lit without waiting");
  await calm.evaluate(() => document.querySelector(".rumah-obj.is-kitab").click());
  await calm.waitForTimeout(400);
  assert(await calm.locator(".rumah-panel.is-kitab").count(), "opens under reduced motion");
  await calm.close();

  assert.deepEqual(errors, []);
  console.log("Passed: room replaces sections, wardrobe, focus return, primbon, candle, cat guide and purr, mirror crossing, world anchors, hide and seek, lights out, case-study return, phone swipe and sheet, reduced motion.");
} finally {
  await browser.close();
}
