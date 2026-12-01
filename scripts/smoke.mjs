import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
const browser = await chromium.launch({
  headless: true,
  channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"].concat(process.platform === "win32" ? ["--use-angle=d3d11"] : []),
});
const base = process.env.TEST_URL || "http://localhost:5173";
await mkdir("artifacts", { recursive: true });
const PROJECTS = JSON.parse(await readFile("public/props/props.json", "utf8")).length;
const CERTIFICATES = JSON.parse(await readFile("public/profile.json", "utf8")).certificates?.length ?? 0;
// Most checks walk through GAIB (the 3D journey). A first visit opens in
// NYATA, so those pages start with GAIB chosen, unless a test switches.
const startInGaib = () => {
  if (!localStorage.getItem("dukun:dunia")) localStorage.setItem("dukun:dunia", "gaib");
  if (!sessionStorage.getItem("smoke")) {
    sessionStorage.setItem("smoke", "1");
    localStorage.removeItem("dukun:gaib-ringan");
  }
};
try {
  // A first visit lands in NYATA: the light page, no 3D scene.
  const first = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await first.goto(base);
  await first.waitForTimeout(4500);
  assert.equal(await first.evaluate(() => document.documentElement.dataset.dunia), "nyata", "first visit opens in NYATA");
  assert.equal(await first.locator("canvas").count(), 0, "no 3D scene on a first visit");
  assert(await first.locator(".hero-nyata h1").isVisible(), "NYATA hero on a first visit");
  await first.close();

  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(startInGaib);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page.waitForTimeout(7000);
  // GAIB opens outside the dukun's house, in 3D.
  assert.equal(await page.locator("canvas").count(), 1, "the 3D house renders");
  assert(await page.locator(".gaib-title h1").isVisible(), "the title outside the house");
  await page.screenshot({ path: "artifacts/gaib.png" });
  // Skipping the tour lands in the front room with the cat.
  await page.getByRole("button", { name: "Lewati tur" }).click();
  await page.waitForTimeout(2500);
  assert.match(await page.locator(".gaib-dialog").innerText(), /lihat-lihat/i, "free roaming after skipping");

  // A case study page (no 3D there).
  await page.goto(base + "/#/project/tixid");
  await page.waitForTimeout(800);
  assert.match(await page.locator("h1").innerText(), /Tixid/);
  assert.equal(await page.locator("canvas").count(), 0, "no 3D scene on a case study");
  assert.equal(await page.getByRole("link", { name: /Kunjungi situs/ }).count(), 0, "no live link without a URL");
  await page.screenshot({ path: "artifacts/case.png" });

  // Next project, then a project with a live site.
  await page.getByRole("link", { name: /Berikutnya/ }).click();
  await page.waitForURL(/#\/project\/helpdesk$/);
  await page.goto(base + "/#/project/gais");
  assert.equal(
    await page.getByRole("link", { name: /Kunjungi situs/ }).getAttribute("href"),
    "https://gais.oceanspace.co.id",
  );

  // "Semua project" goes back into the house with the wardrobe open.
  await page.getByRole("link", { name: /Semua project/ }).click();
  await page.waitForTimeout(4500);
  assert(await page.locator(".rumah-panel.is-lemari").isVisible(), "the wardrobe opens");
  assert.equal(await page.locator(".pusaka-item .pusaka-object").count(), PROJECTS, "every project has its heirloom");
  assert.equal(await page.locator(".pusaka-item .trailer").count(), PROJECTS, "every project has a trailer");
  assert(await page.locator(".trailer.is-playing").count() <= 1, "at most one trailer plays at a time");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
  for (const id of ["projects", "about", "certificates", "contact"]) assert.equal(await page.locator("#" + id).count(), 0, `no #${id} in GAIB`);

  // The world switch: NYATA has the facts and no 3D; GAIB brings the house back.
  await page.getByRole("button", { name: "Nyata", exact: true }).click();
  await page.waitForTimeout(3200);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.dunia), "nyata");
  assert.equal(await page.locator("canvas").count(), 0, "no 3D scene in NYATA");
  assert(await page.locator(".hero-nyata h1").isVisible(), "NYATA hero");
  assert.equal(await page.locator(".project-card").count(), PROJECTS, "NYATA lists every project as a card");
  assert.equal(await page.locator(".pusaka-object").count(), 0, "no heirlooms in NYATA");
  for (const id of ["about", "certificates", "contact"]) assert(await page.locator("#" + id).count(), `#${id} section in NYATA`);
  assert.equal(await page.locator(".cert-card").count(), CERTIFICATES, "every certificate has a card");
  await page.screenshot({ path: "artifacts/nyata.png" });
  await page.getByRole("button", { name: "Gaib", exact: true }).click();
  await page.waitForTimeout(4000);
  assert.equal(await page.locator("canvas").count(), 1, "the house is back in GAIB");
  assert.equal(await page.locator("#rumah").count(), 0, "leaving NYATA is not a context failure");

  // WebGL context loss falls back to the light version (the 2.5D room).
  await page.evaluate(() => document.querySelector("canvas")?.dispatchEvent(new Event("webglcontextlost")));
  await page.waitForTimeout(1200);
  assert.equal(await page.locator("#rumah").count(), 1, "the room survives context loss");
  assert.deepEqual(errors, []);

  // Reduced motion: the light version, no horizontal overflow.
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await mobile.addInitScript(startInGaib);
  await mobile.goto(base);
  await mobile.waitForTimeout(3000);
  assert.equal(await mobile.locator("canvas").count(), 0, "no 3D under reduced motion");
  assert.equal(await mobile.locator(".rumah-obj").count(), 4, "the room under reduced motion");
  assert(
    await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "no horizontal overflow on mobile",
  );
  await mobile.screenshot({ path: "artifacts/mobile-reduced.png" });

  // No WebGL: the light version.
  const noGL = await browser.newPage();
  await noGL.addInitScript(startInGaib);
  await noGL.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return String(type).startsWith("webgl") ? null : get.call(this, type, ...args);
    };
  });
  await noGL.goto(base);
  await noGL.waitForTimeout(2000);
  assert.equal(await noGL.locator("canvas").count(), 0, "no canvas without WebGL");
  assert.equal(await noGL.locator(".rumah-obj").count(), 4, "the room without WebGL");

  console.log(
    "Passed: first visit in NYATA, 3D house, skip tour, case study page, prev/next, live link, back to the wardrobe, trailers, no CV in GAIB, world switch, context loss fallback, reduced motion, mobile overflow, no-WebGL.",
  );
} finally {
  await browser.close();
}
