// Screenshot every story card at phone + desktop sizes, the demo at each preset,
// and fail on console errors or layout overflow. Usage: node scripts/qa_site.mjs [baseURL]
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { serve, launch, overflowCheck, SAFE } from "./render.mjs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "qa/site");
await mkdir(OUT, { recursive: true });
let server = null;
let base = process.argv[2];
if (!base) { server = await serve(); base = `http://localhost:${server.address().port}`; }
const browser = await launch();
const problems = [];

for (const [name, vp] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1440, height: 900 }]]) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2, isMobile: name === "phone", hasTouch: name === "phone" });
  page.on("pageerror", (e) => problems.push(`${name} pageerror: ${e}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${name} console: ${m.text()}`));
  page.on("requestfailed", (r) => problems.push(`${name} request failed: ${r.url()}`));
  await page.goto(`${base}/`);
  await page.waitForSelector("body[data-ready='1']", { state: "attached", timeout: 15000 });
  const n = await page.$$eval(".card-wrap", (w) => w.length);
  // document-level horizontal overflow
  const docOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (docOverflow) problems.push(`${name}: page scrolls horizontally`);
  for (let i = 0; i < n; i++) {
    await page.waitForTimeout(1700); // let entrance animations finish
    const id = await page.$eval(".card-wrap.active", (w) => w.dataset.id);
    await page.screenshot({ path: join(OUT, `${name}-${String(i + 1).padStart(2, "0")}-${id}.png`) });
    const layout = await page.evaluate(overflowCheck, { rootSel: ".card-wrap.active .slide", safe: SAFE, skipSel: ".cover-art" });
    problems.push(...layout.map((p) => `${name}: ${p}`));
    const panel = await page.evaluate(() => {
      const p = document.querySelector(".card-wrap.active .panel");
      if (!p) return [];
      const out = [];
      if (p.scrollWidth > p.clientWidth + 1) out.push("panel scrolls horizontally");
      const r = p.getBoundingClientRect();
      for (const el of p.querySelectorAll("*")) {
        const b = el.getBoundingClientRect();
        if (b.width && (b.left < r.left - 0.5 || b.right > r.right + 0.5) && !el.closest("pre")) out.push(`<${el.tagName.toLowerCase()} ${el.id || el.className}> outside panel`);
      }
      // the active card must sit inside the viewport
      const s = document.querySelector(".card-wrap.active").firstElementChild.getBoundingClientRect();
      if (s.left < -0.5 || s.right > innerWidth + 0.5 || s.top < -0.5 || s.bottom > innerHeight + 0.5) out.push("card outside viewport");
      return out;
    });
    problems.push(...panel.map((p) => `${name} ${id}: ${p}`));
    const inView = await page.evaluate(() => {
      const s = document.querySelector(".card-wrap.active .scaler");
      if (!s) return true;
      const b = s.getBoundingClientRect();
      return b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5;
    });
    if (!inView) problems.push(`${name} ${id}: scaled card outside viewport`);
    if (id === "demo") {
      for (const preset of ["default", "flip"]) {
        await page.click(`[data-preset="${preset}"]`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(OUT, `${name}-demo-${preset}.png`), fullPage: false });
        const panelEl = await page.$(".card-wrap.active .panel");
        await panelEl.screenshot({ path: join(OUT, `${name}-demo-${preset}-panel.png`) }).catch(() => {});
      }
      const twfe = await page.$eval("#r-twfe", (e) => e.textContent);
      if (!twfe.startsWith("-")) problems.push(`${name}: flip preset TWFE readout is ${twfe}, expected negative`);
    }
    await page.click("#next").catch(() => {});
  }
  await page.close();
}
await browser.close();
server?.close();
if (problems.length) { console.log("SITE QA FAIL"); for (const p of [...new Set(problems)]) console.log("  -", p); process.exit(1); }
console.log("SITE QA OK - screenshots in qa/site/");
