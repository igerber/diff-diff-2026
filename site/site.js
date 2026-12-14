import { buildCards } from "../shared/content.js";
import { eventStudy } from "../shared/charts.js";
import { simulate, twfe, cs, trueES, trueOverall } from "../shared/sim.js";
import { PRESETS } from "../shared/presets.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const stats = await (await fetch("data/stats.json")).json();
const { cards } = buildCards(stats);
const total = cards.length;

// ---------- demo state (declared before the story is built) ----------
const SLIDERS = [
  { key: "jump", label: "Effect on impact", min: 0, max: 2, step: 0.25, fmt: (v) => v.toFixed(2) },
  { key: "growth", label: "Extra effect per period", min: 0, max: 1.2, step: 0.1, fmt: (v) => v.toFixed(1) },
  { key: "neverShare", label: "Never-treated share", min: 0.1, max: 0.6, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: "spread", label: "Periods between cohorts", min: 1, max: 4, step: 1, fmt: (v) => String(v) },
  { key: "noise", label: "Noise", min: 0, max: 1.5, step: 0.1, fmt: (v) => v.toFixed(1) },
];
let demo = { ...PRESETS.flip };

// ---------- build the story ----------
const slideHTML = (c, i) => `
  <section class="slide" id="${c.id}">
    <div class="top"><span class="mark"><b>diff-diff</b></span><span>2026, Identified &middot; ${String(i + 1).padStart(2, "0")}/${String(total).padStart(2, "0")}</span></div>
    <div class="body">${c.html}</div>
    ${c.foot ? `<div class="foot">${c.foot}</div>` : ""}
  </section>`;

const items = cards.map((c, i) => ({ kind: "slide", html: slideHTML(c, i), id: c.id }));
// The demo follows the staggered-adoption card.
items.splice(items.findIndex((x) => x.id === "staggered") + 1, 0, { kind: "demo", id: "demo" });
items.push({ kind: "end", id: "end" });

const stage = document.getElementById("stage");
stage.innerHTML = items
  .map((it) => {
    if (it.kind === "slide")
      return `<div class="card-wrap" data-id="${it.id}"><div class="scaler">${it.html}</div><div class="tap l" data-dir="-1" aria-hidden="true"></div><div class="tap r" data-dir="1" aria-hidden="true"></div></div>`;
    if (it.kind === "demo") return `<div class="card-wrap" data-id="demo">${demoPanel()}</div>`;
    return `<div class="card-wrap" data-id="end">${endPanel()}</div>`;
  })
  .join("");
const wraps = [...stage.querySelectorAll(".card-wrap")];
document.getElementById("progress").innerHTML = items.map(() => "<i></i>").join("");
const bars = [...document.querySelectorAll(".progress i")];

function fit() {
  const r = stage.getBoundingClientRect();
  const s = Math.min(r.width / 1080, r.height / 1350);
  for (const el of stage.querySelectorAll(".scaler")) el.style.transform = `scale(${s})`;
  for (const el of stage.querySelectorAll(".scaler")) el.parentElement.style.setProperty("--s", s);
}
addEventListener("resize", fit);

// ---------- navigation ----------
let idx = 0;
function show(i) {
  idx = Math.max(0, Math.min(items.length - 1, i));
  wraps.forEach((w, k) => w.classList.toggle("active", k === idx));
  bars.forEach((b, k) => { b.className = k < idx ? "done" : k === idx ? "on" : ""; });
  document.getElementById("count").textContent = `${idx + 1} / ${items.length}`;
  document.getElementById("prev").disabled = idx === 0;
  document.getElementById("next").disabled = idx === items.length - 1;
  history.replaceState(null, "", `#${items[idx].id}`);
  countUp(wraps[idx]);
  if (items[idx].kind === "demo") renderDemo();
}
document.getElementById("prev").onclick = () => show(idx - 1);
document.getElementById("next").onclick = () => show(idx + 1);
stage.addEventListener("click", (e) => { const t = e.target.closest(".tap"); if (t) show(idx + Number(t.dataset.dir)); });
addEventListener("keydown", (e) => {
  if (e.target.matches("input, button") && !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  if (e.target.matches("input[type=range]")) return;
  if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); show(idx + 1); }
  if (e.key === "ArrowLeft") show(idx - 1);
});
let x0 = null;
stage.addEventListener("touchstart", (e) => { x0 = e.target.closest("input, .panel") ? null : e.touches[0].clientX; }, { passive: true });
stage.addEventListener("touchend", (e) => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0;
  if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
  x0 = null;
});

// ---------- count-up on hero numbers ----------
function countUp(root) {
  if (reduceMotion) return;
  for (const el of root.querySelectorAll(".hero-num, .stat-row .n")) {
    const final = el.dataset.final ?? el.textContent;
    el.dataset.final = final;
    const m = final.match(/^([\d,]+)(.*)$/);
    if (!m) continue;
    const target = Number(m[1].replace(/,/g, ""));
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 900);
      const v = Math.round(target * (1 - Math.pow(1 - p, 3)));
      el.textContent = (m[1].includes(",") ? v.toLocaleString("en-US") : String(v)) + m[2];
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// ---------- demo ----------


function demoPanel() {
  return `<div class="panel demo" id="demo-panel">
    <div class="d-head">
      <div class="kicker">Try it</div>
      <h2>See the sign flip yourself.</h2>
      <p>Every true effect here is positive. Drag the sliders and watch naive TWFE drift, even flip sign, while <b>Callaway-Sant'Anna</b> tracks the truth.</p>
      <div class="presets" role="group" aria-label="Presets">
        <button data-preset="flip">Flip the sign</button>
        <button data-preset="default">Milder rollout</button>
      </div>
    </div>
    <div class="d-chart">
      <div class="readout">
        <div><div class="k">True average effect</div><div class="v ok" id="r-true"></div></div>
        <div><div class="k">Naive TWFE estimate</div><div class="v warn" id="r-twfe"></div></div>
      </div>
      <div class="demo-chart" id="demo-chart"></div>
      <div class="legend"><span><i class="dash" style="border-color:var(--truth)"></i>True effect</span><span><i class="dot" style="background:var(--accent)"></i>Callaway-Sant'Anna</span><span><i style="border-color:var(--warn)"></i>Naive TWFE</span></div>
    </div>
    <div class="sliders d-sliders" id="d-sliders"><div class="s-title">Adjust the rollout</div>${SLIDERS.map((s) => `<label>${s.label}<output id="o-${s.key}"></output><input type="range" id="s-${s.key}" min="${s.min}" max="${s.max}" step="${s.step}"></label>`).join("")}</div>
    <div class="d-code">
    <pre class="snippet"><span class="k">pip install</span> diff-diff

<span class="k">from</span> diff_diff <span class="k">import</span> CallawaySantAnna
res = CallawaySantAnna(control_group=<span class="k">"never_treated"</span>,
                       base_period=<span class="k">"universal"</span>).fit(
    df, outcome=<span class="k">"y"</span>, unit=<span class="k">"unit"</span>, time=<span class="k">"time"</span>,
    first_treat=<span class="k">"first_treat"</span>)
res.aggregate(<span class="k">"event_study"</span>)</pre>
    <p class="note">Illustrative simulation (120 units, 12 periods). These JS estimators match diff-diff's BaconDecomposition TWFE and CallawaySantAnna event study to 1e-14 on the preset panels.</p>
    </div>
    <div class="cue-wrap"><button class="scroll-cue" id="scroll-cue" type="button">Scroll to adjust the sliders <span aria-hidden="true">&darr;</span></button></div>
  </div>`;
}

function renderDemo() {
  const s = simulate(demo);
  const est = { cs: cs(s.rows).es, truth: trueES(demo, s.rows), twfe: twfe(s.rows) };
  const tOverall = trueOverall(demo, s.rows);
  const sign = (x, d) => (x >= 0 ? "+" : "-") + Math.abs(x).toFixed(d);
  document.getElementById("r-true").textContent = sign(tOverall, 2);
  document.getElementById("r-twfe").textContent = sign(est.twfe, 2);
  document.getElementById("demo-chart").innerHTML = eventStudy(est, { labels: true, w: 900, h: innerWidth < 1000 ? 500 : 560, aria: "Event study for the current simulation" });
  for (const sl of SLIDERS) {
    const input = document.getElementById(`s-${sl.key}`);
    input.value = demo[sl.key];
    document.getElementById(`o-${sl.key}`).textContent = sl.fmt(Number(demo[sl.key]));
  }
  for (const b of document.querySelectorAll("[data-preset]")) {
    const p = PRESETS[b.dataset.preset];
    b.classList.toggle("on", Object.keys(p).every((k) => p[k] === demo[k]));
  }
}

// hide the mobile scroll cue once the reader has scrolled or touched a slider
stage.addEventListener("scroll", (e) => {
  if (e.target.id === "demo-panel" && e.target.scrollTop > 40) e.target.classList.add("scrolled");
}, true);
stage.addEventListener("input", (e) => {
  document.getElementById("demo-panel")?.classList.add("scrolled");
  if (!e.target.id?.startsWith("s-")) return;
  demo = { ...demo, [e.target.id.slice(2)]: Number(e.target.value) };
  renderDemo();
});
stage.addEventListener("click", (e) => {
  const b = e.target.closest("[data-preset]");
  if (b) { demo = { ...PRESETS[b.dataset.preset] }; renderDemo(); }
  if (e.target.closest("#scroll-cue")) {
    const panel = document.getElementById("demo-panel");
    const head = panel.querySelector(".d-chart").getBoundingClientRect().height;
    const top = document.getElementById("d-sliders").getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    panel.scrollTo({ top: top - head - 10, behavior: reduceMotion ? "auto" : "smooth" });
  }
  const sh = e.target.closest("#share");
  if (sh) share();
});

// ---------- end card ----------
function endPanel() {
  return `<div class="panel">
    <div class="kicker">2026, Identified</div>
    <h2>Thanks for reading.</h2>
    <p>diff-diff is free and open source. If it helps your work, a star or a share helps other people find it.</p>
    <div class="endlinks">
      <a href="https://github.com/igerber/diff-diff" target="_blank" rel="noopener">Star on GitHub<span>github.com/igerber/diff-diff</span></a>
      <a href="https://diff-diff.readthedocs.io/" target="_blank" rel="noopener">Read the docs and tutorials<span>diff-diff.readthedocs.io</span></a>
      <a href="out/diff-diff-2026-identified.pdf" download>Download the carousel<span>PDF, ${total} slides</span></a>
      <button id="share" type="button">Share this page<span id="share-status">igerber.github.io/diff-diff-2026</span></button>
    </div>
    <pre class="snippet"><span class="k">pip install</span> diff-diff</pre>
  </div>`;
}
async function share() {
  const url = location.href.split("#")[0];
  const status = document.getElementById("share-status");
  try {
    if (navigator.share) await navigator.share({ title: "2026, Identified", url });
    else { await navigator.clipboard.writeText(url); status.textContent = "Link copied"; }
  } catch { status.textContent = url; }
}

// ---------- start ----------
await document.fonts.ready;
fit();
const start = items.findIndex((x) => `#${x.id}` === location.hash);
show(start >= 0 ? start : 0);
document.body.dataset.ready = "1";
