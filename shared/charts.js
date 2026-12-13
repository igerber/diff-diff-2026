// Hand-written SVG charts. Each returns an SVG string sized by viewBox.

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

function scale(d0, d1, r0, r1) {
  return (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

function niceTicks(lo, hi, n = 5) {
  const step0 = (hi - lo) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

/**
 * Event study: true ATT (dashed), CS estimates (dots + line), static TWFE (horizontal line).
 * opts: {w, h, eMin, eMax, faint (bool: background art, no text), labels (bool)}
 */
export function eventStudy({ cs, truth, twfe }, opts = {}) {
  const w = opts.w ?? 904, h = opts.h ?? 560;
  const m = opts.faint ? { l: 0, r: 0, t: 0, b: 0 } : { l: 64, r: 24, t: 24, b: 62 };
  const eMin = opts.eMin ?? Math.min(...cs.map((d) => d.e));
  const eMax = opts.eMax ?? Math.max(...cs.map((d) => d.e));
  const csIn = cs.filter((d) => d.e >= eMin && d.e <= eMax);
  const trIn = truth.filter((d) => d.e >= eMin && d.e <= eMax);
  const hasTwfe = typeof twfe === "number";
  const vals = [...csIn.map((d) => d.effect), ...trIn.map((d) => d.effect), ...(hasTwfe ? [twfe] : []), 0];
  const yLo = Math.min(...vals) - (opts.labels ? 1.4 : 0.6), yHi = Math.max(...vals) + 0.6;
  const x = scale(eMin - 0.5, eMax + 0.5, m.l, w - m.r);
  const y = scale(yLo, yHi, h - m.b, m.t);
  const path = (pts) => pts.map((d, i) => `${i ? "L" : "M"}${x(d.e).toFixed(1)},${y(d.effect).toFixed(1)}`).join("");
  const parts = [];
  if (!opts.faint) {
    for (const t of niceTicks(yLo, yHi, 5)) {
      parts.push(`<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${y(t)}" y2="${y(t)}"/>`);
      parts.push(`<text x="${m.l - 14}" y="${y(t) + 7}" text-anchor="end" font-size="20">${t}</text>`);
    }
    for (let e = eMin; e <= eMax; e++) {
      if (e % 2 !== 0) continue;
      parts.push(`<text x="${x(e)}" y="${h - m.b + 34}" text-anchor="middle" font-size="20">${e}</text>`);
    }
    parts.push(`<text x="${(m.l + w - m.r) / 2}" y="${h - 4}" text-anchor="middle" font-size="19">periods since adoption</text>`);
    parts.push(`<line x1="${x(-0.5)}" x2="${x(-0.5)}" y1="${m.t}" y2="${h - m.b}" stroke="#3a4456" stroke-dasharray="4 6"/>`);
  }
  parts.push(`<line class="zero" x1="${m.l}" x2="${w - m.r}" y1="${y(0)}" y2="${y(0)}"/>`);
  // truth
  parts.push(`<path d="${path(trIn)}" fill="none" stroke="var(--truth)" stroke-width="${opts.faint ? 3 : 3}" stroke-dasharray="10 9" opacity="${opts.faint ? 0.5 : 0.9}"/>`);
  // TWFE
  if (hasTwfe) parts.push(`<line x1="${m.l}" x2="${w - m.r}" y1="${y(twfe)}" y2="${y(twfe)}" stroke="var(--warn)" stroke-width="4" opacity="${opts.faint ? 0.5 : 1}"/>`);
  // CS
  parts.push(`<path d="${path(csIn)}" fill="none" stroke="var(--accent)" stroke-width="3" opacity="${opts.faint ? 0.7 : 1}"/>`);
  if (!opts.faint) {
    for (const d of csIn) {
      parts.push(`<circle cx="${x(d.e)}" cy="${y(d.effect)}" r="7" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"><title>e=${d.e}: ${d.effect.toFixed(2)}</title></circle>`);
    }
  }
  if (opts.labels) {
    const lastCs = csIn[csIn.length - 1];
    parts.push(`<text class="lbl" x="${x(lastCs.e) - 14}" y="${y(lastCs.effect) - 2}" text-anchor="end" font-size="24" style="fill:var(--accent-ink)">${esc(opts.csLabel ?? "Callaway-Sant'Anna")}</text>`);
    parts.push(`<text class="lbl" x="${w - m.r}" y="${y(twfe) + 32}" text-anchor="end" font-size="24" style="fill:var(--warn)">${esc(opts.twfeLabel ?? "Naive TWFE")}</text>`);
  }
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(opts.aria ?? "Event study chart")}">${parts.join("")}</svg>`;
}

/** Cumulative stars by month (area + line), direct-labelled end value. */
export function starsLine(cumulative, opts = {}) {
  const w = opts.w ?? 904, h = opts.h ?? 260;
  const m = { l: 8, r: 90, t: 20, b: 40 };
  const n = cumulative.length;
  const maxV = Math.max(...cumulative.map((d) => d.stars));
  const x = scale(0, n - 1, m.l, w - m.r);
  const y = scale(0, maxV, h - m.b, m.t);
  const pts = cumulative.map((d, i) => `${x(i).toFixed(1)},${y(d.stars).toFixed(1)}`);
  const area = `M${x(0)},${y(0)}L${pts.join("L")}L${x(n - 1)},${y(0)}Z`;
  const months = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  const ticks = cumulative.map((d, i) => `<text x="${x(i)}" y="${h - 8}" text-anchor="middle" font-size="18">${months[+d.month.slice(5) - 1]}</text>`).join("");
  const last = cumulative[n - 1];
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="GitHub stars by month, 2026">
    <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1ab0a2" stop-opacity="0.35"/><stop offset="1" stop-color="#1ab0a2" stop-opacity="0"/></linearGradient></defs>
    <line class="zero" x1="${m.l}" x2="${w - m.r}" y1="${y(0)}" y2="${y(0)}"/>
    <path d="${area}" fill="url(#sg)"/>
    <polyline points="${pts.join(" ")}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="${x(n - 1)}" cy="${y(last.stars)}" r="8" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>
    <text class="lbl" x="${x(n - 1) + 16}" y="${y(last.stars) + 8}" font-size="24">${opts.endLabel ?? last.stars}</text>
    ${ticks}
  </svg>`;
}

/** Horizontal range bars for speedups (low..high x faster). */
export function speedBars(items, opts = {}) {
  const w = opts.w ?? 904;
  const rowH = 128, m = { l: 0, r: 30, t: 10, b: 48 };
  const h = m.t + rowH * items.length + m.b;
  const maxV = opts.max ?? 60;
  const x = scale(0, maxV, m.l, w - m.r);
  const parts = [];
  for (const t of [0, 10, 20, 30, 40, 50, 60].filter((t) => t <= maxV)) {
    parts.push(`<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${m.t}" y2="${h - m.b}"/>`);
    parts.push(`<text x="${x(t)}" y="${h - 14}" text-anchor="middle" font-size="19">${t}x</text>`);
  }
  items.forEach((it, i) => {
    const y0 = m.t + i * rowH;
    parts.push(`<text class="lbl" x="${m.l}" y="${y0 + 34}" font-size="27">${esc(it.name)}</text>`);
    parts.push(`<text x="${w - m.r}" y="${y0 + 34}" text-anchor="end" font-size="22" style="fill:var(--ink-2)">${esc(it.sub)}</text>`);
    const bx = x(it.low), bw = Math.max(x(it.high) - x(it.low), 8);
    parts.push(`<line x1="${x(0)}" x2="${bx}" y1="${y0 + 74}" y2="${y0 + 74}" stroke="var(--rule)" stroke-width="2"/>`);
    parts.push(`<rect x="${bx}" y="${y0 + 56}" width="${bw}" height="36" rx="4" fill="var(--accent)"/>`);
    const label = it.label;
    const inside = bw > 190;
    parts.push(`<text x="${inside ? bx + bw - 14 : bx + bw + 14}" y="${y0 + 82}" text-anchor="${inside ? "end" : "start"}" font-size="23" style="fill:${inside ? "var(--bg)" : "var(--ink)"};font-weight:500">${esc(label)}</text>`);
  });
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Speed versus R">${parts.join("")}</svg>`;
}
