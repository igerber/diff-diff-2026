// The ten cards, shared by the carousel (slides/) and the web story (site/).
// Each builder returns inner HTML for a card body; numbers come from figures().

import { figures } from "./figures.js";
import { eventStudy, starsLine, speedBars } from "./charts.js";

// Carousel space is tight: 3+ author papers show as "First et al."
const SHORT = {"Borusyak, Jaravel & Spiess": "Borusyak et al.", "Callaway, Goodman-Bacon & Sant'Anna": "Callaway et al.", "Wing, Freedman & Hollingsworth": "Wing et al.", "Chen, Sant'Anna & Xie": "Chen et al.", "Athey, Imbens, Qu & Viviano": "Athey et al.", "Dube, Girardi, Jorda & Taylor": "Dube et al.", "de Chaisemartin, Ciccia, D'Haultfoeuille & Knau": "de Chaisemartin et al.", "Caetano, Callaway, Payne & Sant'Anna": "Caetano et al."};
const shortCite = (c) => SHORT[c] ?? c;
const SITE_URL = "igerber.github.io/diff-diff-2026";

export function buildCards(stats) {
  const F = figures(stats);
  const flip = stats.demo_flip;
  const esRange = { eMin: -6, eMax: 9 };

  const cards = [];

  // 1 - cover
  cards.push({
    id: "cover",
    foot: null,
    html: `
      <div class="cover-art">${eventStudy({ ...flip, twfe: null }, { ...esRange, faint: true, w: 904, h: 380, aria: "Decorative event study" })}</div>
      <div class="kicker">Year one</div>
      <h1 class="title">2026,<br><span class="accent">Identified.</span></h1>
      <p class="lede">A year of modern Difference-in-Differences, in&nbsp;Python.</p>
      <div class="cover-foot"><code>pip install diff-diff</code><span>Swipe &rarr;</span></div>`,
  });

  // 2 - headline
  cards.push({
    id: "headline",
    foot: `Downloads: pepy.tech, all-time, as of ${F.asof}. Releases: PyPI. Stars: GitHub.`,
    html: `
      <div class="kicker">First release: ${F.first_release}</div>
      <div class="hero-num">${F.downloads}+</div>
      <div class="hero-label">downloads in year one.</div>
      <div class="stat-row">
        <div><div class="n">${F.releases}</div><div class="l">releases</div></div>
        <div><div class="n">${F.stars}</div><div class="l">GitHub stars</div></div>
        <div><div class="n">${F.methods}</div><div class="l">estimators and diagnostics</div></div>
      </div>
      <div class="stars-chart"><div class="mini-h">GitHub stars, cumulative</div>${starsLine(stats.github.stars_cumulative, { endLabel: F.stars })}</div>`,
  });

  // 3 - frontier
  const fm = stats.frontier_methods.items;
  cards.push({
    id: "frontier",
    foot: "Methods are the papers' authors'; diff-diff implements them. Years as cited in the docs.",
    html: `
      <div class="kicker">Implemented: the frontier</div>
      <h2>${F.frontier} methods from<br>2024-2026 papers.</h2>
      <p class="lede">Implemented from the papers, tested, and available together in one Python library.</p>
      <div class="mlist two">${fm
        .map((m) => `<div class="row"><div><div class="name">${m.name}</div><div class="cite">${shortCite(m.cite)}</div></div><div class="yr">${m.year}</div></div>`)
        .join("")}</div>`,
  });

  // 4 - staggered
  cards.push({
    id: "staggered",
    foot: "Simulated staggered rollout; estimates computed with diff-diff.",
    html: `
      <div class="kicker">Implemented: staggered adoption</div>
      <h2>Your rollout wasn't simultaneous.</h2>
      <p class="lede">Every true effect here is positive, averaging <b>${F.demo_true}</b>. Naive two-way fixed effects reports <b class="warn">${F.demo_twfe}</b>. Callaway-Sant'Anna, as implemented in diff-diff, recovers the truth.</p>
      <div class="es-wrap">${eventStudy(flip, { ...esRange, labels: true, w: 904, h: 395, aria: "Event study: true effects, Callaway-Sant'Anna estimates, and naive TWFE" })}
      <div class="legend"><span><i class="dash" style="border-color:var(--truth)"></i>True effect</span><span><i class="dot" style="background:var(--accent)"></i>Callaway-Sant'Anna</span><span><i style="border-color:var(--warn)"></i>Naive TWFE</span></div></div>
      <p class="also">Also implemented, with the same interface: Sun-Abraham, imputation, two-stage, stacked and extended TWFE.</p>`,
  });

  // 5 - messy treatment
  cards.push({
    id: "messy",
    foot: null,
    html: `
      <div class="kicker">Implemented: real treatments</div>
      <h2>Treatment is messy.</h2>
      <p class="lede">Policies switch off, effects spill across borders, and eligibility takes more than one rule. diff-diff brings the estimators built for each case to Python.</p>
      <div class="cards">
        <div class="card"><div class="q">It switches on and off</div><div class="t">Reversible treatments</div><div class="d">de Chaisemartin &amp; D'Haultfoeuille estimator with dynamic effects and placebos. <span class="c">2020</span></div></div>
        <div class="card"><div class="q">It spills over</div><div class="t">Spillover-aware DiD</div><div class="d">Direct and spillover effects by distance ring, with Conley spatial standard errors. <span class="c">Butts 2021 &middot; Conley 1999</span></div></div>
        <div class="card"><div class="q">It needs two criteria</div><div class="t">Triple differences</div><div class="d">The 2x2x2 design, plus staggered adoption from the same estimator.</div></div>
      </div>`,
  });

  // 6 - beyond the canonical design
  cards.push({
    id: "beyond",
    foot: null,
    html: `
      <div class="kicker">Implemented: beyond the canonical design</div>
      <h2>When the standard design isn't enough.</h2>
      <p class="lede">Few treated units, one treated unit, whole distributions, rich confounding, or a cutoff instead of a rollout. One library, one interface.</p>
      <div class="mlist roomy">
        <div class="row"><div><div class="name">Synthetic DiD</div><div class="cite">Few treated units, weighted controls and periods</div></div><div class="yr">2021</div></div>
        <div class="row"><div><div class="name">Synthetic control</div><div class="cite">One treated unit, with placebo and conformal inference</div></div><div class="yr">2010</div></div>
        <div class="row"><div><div class="name">Changes-in-changes</div><div class="cite">Effects on the whole outcome distribution</div></div><div class="yr">2006</div></div>
        <div class="row"><div><div class="name">Double ML DiD</div><div class="cite">Machine-learned nuisances, conditional parallel trends</div></div><div class="yr">2020</div></div>
        <div class="row"><div><div class="name">Regression discontinuity</div><div class="cite">Sharp and fuzzy, with robust bias-corrected inference</div></div><div class="yr">2014</div></div>
      </div>`,
  });

  // 7 - credibility
  cards.push({
    id: "credible",
    foot: null,
    html: `
      <div class="kicker">Implemented: credibility checks</div>
      <h2>Is your design credible?</h2>
      <p class="lede">The diagnostics the literature recommends, run on any fitted model.</p>
      <div class="cards grid2">
        <div class="card"><div class="q">How wrong could parallel trends be?</div><div class="t">HonestDiD sensitivity</div><div class="d">Robust intervals and breakdown values. <span class="c">Rambachan &amp; Roth 2023</span></div></div>
        <div class="card"><div class="q">Could my pre-test even see a violation?</div><div class="t">Pre-trends power</div><div class="d">Power and minimum detectable violations. <span class="c">Roth 2022</span></div></div>
        <div class="card"><div class="q">What is TWFE averaging?</div><div class="t">Goodman-Bacon decomposition</div><div class="d">Every 2x2 comparison and its weight. <span class="c">2021</span></div></div>
        <div class="card"><div class="q">Will this design work?</div><div class="t">Design diagnosis</div><div class="d">Size, power and bias on your own untreated data, before you see outcomes.</div></div>
      </div>`,
  });

  // 8 - real-world data
  cards.push({
    id: "realworld",
    foot: null,
    html: `
      <div class="kicker">Built for practitioners</div>
      <h2>Real-world data,<br>real-world outputs.</h2>
      <p class="lede">For the data practitioners actually have, and the people they report to.</p>
      <div class="cards grid2">
        <div class="card"><div class="q">Survey data</div><div class="t">Complex survey designs</div><div class="d">Strata, clusters and replicate weights, validated against R's survey package.</div></div>
        <div class="card"><div class="q">Stakeholders</div><div class="t">Plain-language reports <span class="tag">experimental</span></div><div class="d">A fitted model, summarized for people who don't read regression tables.</div></div>
        <div class="card"><div class="q">Marketing science</div><div class="t">MMM calibration export</div><div class="d">Experiment results as calibration inputs for PyMC-Marketing and Meridian.</div></div>
        <div class="card"><div class="q">AI agents</div><div class="t">Guides for LLMs</div><div class="d">A practitioner workflow your coding agent reads, shipped in the package.</div></div>
      </div>`,
  });

  // 9 - trust
  const sp = stats.speed;
  cards.push({
    id: "trust",
    foot: "Speed: docs/benchmarks.rst, matched settings vs R; the Callaway-Sant'Anna gap grows with data size.",
    html: `
      <div class="kicker">Built to be trusted</div>
      <h2>Validated against R and Stata.</h2>
      <p class="lede">Estimators are checked against the established R and Stata packages wherever they exist, and match their estimates.</p>
      <div class="stat-row">
        <div><div class="n">${F.tests}</div><div class="l">tests</div></div>
        <div><div class="n">${F.r_packages}</div><div class="l">R packages + Stata as reference oracles</div></div>
        <div><div class="n">${F.cited}</div><div class="l">cited works</div></div>
      </div>
      <div class="speed"><div class="mini-h">Times faster than R</div>${speedBars([
        { name: "Synthetic DiD", sub: `Rust backend vs R synthdid`, low: sp.sdid.low, high: sp.sdid.high, label: F.sdid_speed },
        { name: "Callaway-Sant'Anna", sub: `vectorized Python vs R did`, low: sp.cs.low, high: sp.cs.high, label: F.cs_speed },
      ])}</div>
      `,
  });

  // 10 - thanks
  const people = stats.github.external_contributors_merged;
  cards.push({
    id: "thanks",
    foot: null,
    html: `
      <div class="kicker">Thank you</div>
      <h2>Built in the open.</h2>
      <p class="lede">Code merged from ${F.contributors} outside contributors, ${F.ext_issues} issues from the community, and ${F.tutorials} tutorials to learn from.</p>
      <div class="people">${people.map((p) => `<div><span>@</span>${p}</div>`).join("")}</div>
      <p class="also">And thank you to everyone who starred, filed an issue, or shared it with a colleague.</p>
      <div class="cta"><code>pip install diff-diff</code><div class="u">github.com/igerber/diff-diff</div><div class="u">${SITE_URL}</div></div>`,
  });

  // breadth (overview of the whole library)
  const groups = [
    ["Staggered adoption", ["Callaway-Sant'Anna", "Sun-Abraham", "Imputation", "Two-stage", "Stacked", "Efficient DiD", "Extended TWFE", "Rolling-transformation", "Local projections"]],
    ["Messy treatments", ["Reversible (dCDH)", "Continuous dose", "Heterogeneous adoption", "Duration", "Spillovers", "Triple differences"]],
    ["Beyond the canonical design", ["Synthetic DiD", "Synthetic control", "TROP", "Changes-in-changes", "Double ML DiD", "Regression discontinuity"]],
    ["Credibility and design", ["HonestDiD", "Pre-trends power", "Bacon decomposition", "TWFE weights", "Design diagnosis", "Power analysis"]],
  ];
  cards.push({
    id: "breadth",
    foot: null,
    html: `
      <div class="kicker">The whole toolkit</div>
      <h2>Modern DiD, in one place.</h2>
      <p class="lede">${F.methods} estimators and diagnostics, one consistent interface, one pip install.</p>
      <div class="groups">${groups.map(([g, xs]) => `<div class="group"><div class="gh">${g}</div><div class="chips">${xs.map((x) => `<span class="chip">${x}</span>`).join("")}</div></div>`).join("")}</div>
      <pre class="api"><span class="k">est</span> = CallawaySantAnna()   <span class="c"># or any other estimator</span>
<span class="k">res</span> = est.fit(df, outcome=<span class="s">"y"</span>, unit=<span class="s">"id"</span>, time=<span class="s">"t"</span>, ...)
res.summary()</pre>`,
  });

  const ORDER = ["cover", "headline", "breadth", "trust", "frontier", "staggered", "messy", "beyond", "credible", "realworld", "thanks"];
  cards.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

  return { cards, F };
}
