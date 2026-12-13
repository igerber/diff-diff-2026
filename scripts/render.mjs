// Render the carousel: one PNG per slide + a combined PDF, then run layout
// and copy QA. Usage: node scripts/render.mjs
//
// QA (exit 1 on any failure):
//  - overflow: each .slide has scroll size == client size, and every
//    descendant element's box sits inside the 64px safe area
//    (decorative .cover-art excluded)
//  - copy: every figures() value appears in the slide text, and every digit
//    run in the text is either a figures() value or on the allowlist
//  - em dashes are banned in copy

import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".pdf": "application/pdf" };

export function serve(root = ROOT) {
  const server = createServer(async (req, res) => {
    const path = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
    if (!path.startsWith(root)) return res.writeHead(403).end();
    try {
      const file = existsSync(path) && statSync(path).isFile() ? path : join(path, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((r) => server.listen(0, () => r(server)));
}

export function launch() {
  const candidates = [
    `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  const executablePath = candidates.find((p) => existsSync(p));
  return chromium.launch({ executablePath });
}

export const SAFE = 64;

// Runs in the page: returns a list of layout violations inside `root`.
export function overflowCheck({ rootSel, safe: safe0, skipSel }) {
  const out = [];
  for (const root of document.querySelectorAll(rootSel)) {
    const id = root.id || rootSel;
    if (root.scrollHeight > root.clientHeight + 1 || root.scrollWidth > root.clientWidth + 1)
      out.push(`${id}: content overflows (${root.scrollWidth}x${root.scrollHeight} > ${root.clientWidth}x${root.clientHeight})`);
    const r = root.getBoundingClientRect();
    const k = r.width / root.offsetWidth; // CSS transform scale (1 in the carousel)
    const safe = safe0 * k;
    const body = root.querySelector(".body");
    const bb = body ? body.getBoundingClientRect() : null;
    const foot = root.querySelector(".foot");
    const fb = foot ? foot.getBoundingClientRect() : null;
    for (const el of root.querySelectorAll("*")) {
      if (skipSel && el.closest(skipSel)) continue;
      if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      const bad = b.left < r.left + safe - 0.5 || b.right > r.right - safe + 0.5 || b.top < r.top + safe - 0.5 || b.bottom > r.bottom - safe + 0.5;
      if (bad) {
        const label = (el.className?.baseVal ?? el.className) || el.tagName;
        out.push(`${id}: <${el.tagName.toLowerCase()} class="${label}"> outside safe area [${Math.round(b.left - r.left)},${Math.round(b.top - r.top)},${Math.round(b.right - r.left)},${Math.round(b.bottom - r.top)}]`);
      }
      if (bb && body.contains(el) && !(skipSel && el.closest(skipSel))) {
        const limit = fb ? fb.top : bb.bottom;
        if (b.bottom > limit + 0.5) out.push(`${id}: <${el.tagName.toLowerCase()} class="${(el.className?.baseVal ?? el.className) || ""}"> collides with footer/bottom (${Math.round(b.bottom - r.top)} > ${Math.round(limit - r.top)})`);
      }
      // text clipped inside its own box
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== "visible" && el.tagName !== "svg")
        out.push(`${id}: <${el.tagName.toLowerCase()}> text clipped horizontally`);
    }
  }
  return out;
}

export async function copyCheck(page, textSel) {
  const { figures, ALLOWED_NUMBERS } = await import("../shared/figures.js");
  const stats = JSON.parse(await readFile(join(ROOT, "data/stats.json"), "utf8"));
  const F = figures(stats);
  const text = await page.$$eval(textSel, (els) =>
    els.map((e) => { const c = e.cloneNode(true); c.querySelectorAll("svg").forEach((s) => s.remove()); document.body.appendChild(c); const t = c.innerText; c.remove(); return t; }).join("\n"));
  const fullText = await page.$$eval(textSel, (els) => els.map((e) => e.innerText + " " + [...e.querySelectorAll("svg text")].map((t) => t.textContent).join(" ")).join("\n"));
  const problems = [];
  for (const [k, v] of Object.entries(F)) if (!fullText.toLowerCase().includes(v.toLowerCase())) problems.push(`figure ${k}="${v}" not found in text`);
  const allowed = new Set([...Object.values(F), ...ALLOWED_NUMBERS]);
  // Split figure strings into their digit runs too (e.g. "18-55x" -> 18, 55).
  for (const v of Object.values(F)) for (const run of v.match(/\d[\d,.]*/g) || []) allowed.add(run.replace(/[.,]$/, ""));
  for (const m of text.matchAll(/\d[\d,.]*/g)) {
    const run = m[0].replace(/[.,]$/, "");
    if (!allowed.has(run)) problems.push(`unkeyed number "${run}" near "${text.slice(Math.max(0, m.index - 30), m.index + 20).replace(/\n/g, " ")}"`);
  }
  if (text.includes("—")) problems.push("em dash found in copy");
  return problems;
}

async function main() {
  await mkdir(join(ROOT, "out"), { recursive: true });
  const server = await serve();
  const base = `http://localhost:${server.address().port}`;
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${base}/slides/`);
  await page.waitForSelector("body[data-ready='1']");

  const slides = await page.$$(".slide");
  for (let i = 0; i < slides.length; i++) {
    await slides[i].screenshot({ path: join(ROOT, `out/slide-${String(i + 1).padStart(2, "0")}.png`) });
  }
  await page.pdf({ path: join(ROOT, "out/diff-diff-2026-identified.pdf"), width: "1080px", height: "1350px", printBackground: true, preferCSSPageSize: true });

  const og = await browser.newPage({ viewport: { width: 1200, height: 627 } });
  await og.goto(`${base}/og/`);
  await og.waitForSelector("body[data-ready='1']");
  await og.locator("#og").screenshot({ path: join(ROOT, "out/og.png") });
  await og.close();

  const layout = await page.evaluate(overflowCheck, { rootSel: ".slide", safe: SAFE, skipSel: ".cover-art" });
  const copy = await copyCheck(page, ".slide");
  await browser.close();
  server.close();

  const all = [...errors.map((e) => `console: ${e}`), ...layout, ...copy];
  console.log(`rendered ${slides.length} slides -> out/`);
  if (all.length) {
    console.log("QA FAIL");
    for (const p of all) console.log("  -", p);
    process.exit(1);
  }
  console.log("QA OK - no overflow, every number keyed, no em dashes");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
