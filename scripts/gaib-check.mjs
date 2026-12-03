// Walks the 3D visit of the dunia gaib (src/gaib/) in a real browser with
// the GPU on: outside, the door, the cat's greeting, every stop of the tour,
// the dukun's room and its three ilmu, free roaming with the yarn ball, and
// the phone layout. Reads the live state from window.__gaib (dev server only).
// Run: node scripts/gaib-check.mjs   (TEST_URL=http://localhost:5180 for another port)
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const base = process.env.TEST_URL || "http://localhost:5173";
await mkdir("artifacts", { recursive: true });
const browser = await chromium.launch({
  headless: true,
  channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=" + (process.platform === "win32" ? "d3d11" : "default")],
});
const fresh = () => {
  if (!sessionStorage.getItem("gaib-check")) {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("dukun:dunia", "gaib");
    localStorage.setItem("dukun:suara", "0");
    sessionStorage.setItem("gaib-check", "1");
  }
};
const errors = [];
const S = (name) => ({ path: `artifacts/gaib-${name}.png` });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(fresh);
  await page.goto(base);
  await page.waitForTimeout(9000);
  const fps = () =>
    page.evaluate(
      () =>
        new Promise((r) => {
          let n = 0;
          const t0 = performance.now();
          const f = () => (++n, performance.now() - t0 < 1000 ? requestAnimationFrame(f) : r(n));
          requestAnimationFrame(f);
        }),
    );
  const said = () => page.evaluate(() => document.querySelector(".gaib-text .visually-hidden")?.textContent || "");
  const cat = () => page.evaluate(() => ({ x: window.__gaib.cat.x, z: window.__gaib.cat.z, sit: window.__gaib.cat.sit }));
  const choose = async (name, wait) => {
    await page.locator(".gaib-choices").getByRole("button", { name }).click();
    await page.waitForTimeout(wait);
  };

  // Outside, at night.
  assert.equal(await page.locator("canvas").count(), 1, "the 3D house renders");
  assert(await page.locator(".gaib-title h1").isVisible(), "the title outside");
  const outsideFps = await fps();
  console.log("fps outside", outsideFps);
  await page.screenshot(S("luar"));

  // Knock: the door opens, we walk in, the cat comes to greet.
  await page.getByRole("button", { name: "Ketuk pintu" }).click();
  await page.waitForTimeout(1500);
  assert(await page.evaluate(() => window.__gaib.door) === 1, "the door opens");
  await page.waitForTimeout(8500);
  assert.match(await said(), /Selamat datang/, "the cat greets");
  const c0 = await cat();
  assert(Math.hypot(c0.x - 0.35, c0.z + 1.5) < 0.2 && c0.sit > 0.8, "the cat sits by the door");
  await page.screenshot(S("sapa"));

  // The tour: the cat walks to each stop (it moves; the text changes).
  const stops = [
    ["Antar aku keliling", /lemari pusaka/, [-3.15, -5.05]],
    ["Lanjut", /primbon/, [-1.0, -3.45]],
    ["Lanjut", /Kuali/, [2.2, -5.0]],
    ["Lanjut", /cermin/, [3.55, -2.0]],
    ["Lanjut", /balik tirai/, [0.1, -7.2]],
  ];
  for (const [btn, text, [x, z]] of stops) {
    await choose(btn, 500);
    assert.match(await said(), text);
    await page.waitForFunction(([x, z]) => Math.hypot(window.__gaib.cat.x - x, window.__gaib.cat.z - z) < 0.15, [x, z], { timeout: 40000 });
    if (String(text) === String(/Kuali/)) {
      // Brew: two ingredients, the pot bursts in smoke, and a key comes out.
      await choose("Racik ramuan", 600);
      await choose("Akar Laravel", 900);
      await choose("Daun Filament", 1700);
      assert.equal(await page.evaluate(() => window.__gaib.racik?.wujud), "kunci", "the brew becomes a key");
      await page.screenshot(S("ramuan-asap"));
      await page.waitForTimeout(1500);
      assert.match(await said(), /Kunci emas/, "the cat names the brew");
      await page.screenshot(S("ramuan"));
      await choose("Selesai meracik", 400);
    }
  }
  await page.screenshot(S("tanya"));

  // Into the dukun's room.
  await choose("Mau, antar aku", 6500);
  assert.match(await said(), /Ada tamu/, "the dukun speaks");
  assert(await page.evaluate(() => window.__gaib.curtain) === 1, "the curtain parts");
  await page.screenshot(S("dukun"));
  await choose("Rapal mantra", 300);
  await page.locator(".gaib-mantra input").fill("Azka");
  await page.locator(".gaib-mantra button[type=submit]").click();
  // every spell starts with his komat-kamit (SPELL.komat, 2.4 s)
  await page.waitForTimeout(1200);
  assert(await page.evaluate(() => window.__gaib._dukunRig?.komat > 0.5), "he mutters the mantra first");
  await page.screenshot(S("komat"));
  await page.waitForTimeout(5900);
  assert.match(await said(), /Azka/, "the spell is cast");
  await page.screenshot(S("mantra"));
  await choose("Panggil petir", 5300);
  await page.screenshot(S("petir"));
  await page.waitForTimeout(1800);
  assert.match(await said(), /Petir/, "lightning");
  await choose("Ilmu melayang", 6600);
  assert(await page.evaluate(() => window.__gaib.levitate > 0.8), "everything floats");
  await page.screenshot(S("melayang"));
  await page.waitForTimeout(3600);
  assert(await page.evaluate(() => window.__gaib.levitate < 0.05), "and comes back down");
  await choose("Panggil khodam", 6400);
  assert.match(await said(), /khodam/, "the khodam is called");
  await page.screenshot(S("khodam"));
  await page.waitForTimeout(4000);
  await choose("Sihir suasana", 7100);
  assert(await page.evaluate(() => window.__gaib.mood.flame.b > 0.6), "the flames turn blue");
  await choose("Panggil Mbah untuk project", 900);
  assert(await page.getByRole("dialog").isVisible(), "contact panel");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);

  // Free roaming: throw the yarn, the cat fetches it.
  await choose("Kembali ke ruang tamu", 6000);
  await choose("Lempar bola benang", 300);
  await page.waitForFunction(() => window.__gaib.ball === null, null, { timeout: 25000 });
  assert.match(await said(), /Dapat/, "the cat fetched the ball");
  const insideFps = await fps();
  console.log("fps inside", insideFps);
  await page.screenshot(S("bebas"));

  // The wardrobe from the menu, then back from a case study reopens it.
  await page.evaluate(() => (location.hash = "#/project/gais"));
  await page.waitForTimeout(1500);
  await page.getByRole("link", { name: /Semua project/ }).first().click();
  await page.waitForTimeout(5000);
  assert(await page.locator(".rumah-panel.is-lemari").isVisible(), "back to the wardrobe");
  await page.close();

  // Phone.
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  phone.on("pageerror", (e) => errors.push("phone: " + e.message));
  await phone.addInitScript(fresh);
  await phone.goto(base);
  await phone.waitForTimeout(8000);
  assert(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no overflow on a phone");
  await phone.screenshot(S("hp-luar"));
  await phone.getByRole("button", { name: "Ketuk pintu" }).click();
  await phone.waitForTimeout(10000);
  assert.match(await phone.evaluate(() => document.querySelector(".gaib-text .visually-hidden")?.textContent || ""), /Selamat datang/);
  await phone.screenshot(S("hp-sapa"));
  await phone.close();

  assert.deepEqual(errors, []);
  console.log("Passed: outside, door, greeting, five tour stops, brewing (smoke and its wujud), dukun room (mantra, petir, melayang, khodam, suasana, contact), yarn fetch, case-study return, phone.");
} finally {
  await browser.close();
}
