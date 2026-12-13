// Staggered-rollout simulator + two estimators, used by the web demo and by
// scripts/export_panels.mjs (whose CSVs are checked against diff-diff itself).
//
// twfe(): static TWFE, y ~ D_it + unit FE + calendar-period FE, by two-way
//         demeaning on a balanced panel. Same estimand as
//         diff_diff.BaconDecomposition(...).fit(...).twfe_estimate.
// cs():   Callaway-Sant'Anna ATT(g,t) with never-treated controls and a
//         universal base period (g-1), aggregated to an event study with
//         cohort-size weights. Same estimand as
//         CallawaySantAnna(control_group="never_treated", base_period="universal")
//         .fit(...).aggregate("event_study").

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand) {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export const DEFAULTS = {
  nUnits: 120,
  T: 12,
  firstCohort: 3,
  spread: 3, // periods between cohorts
  neverShare: 0.3,
  jump: 1.0, // effect on impact
  growth: 0.3, // extra effect per period since adoption
  noise: 0.5,
  seed: 7,
};

// Cohorts: three adoption dates, firstCohort + k*spread (k = 0, 1, 2).
export function cohortsFor(p) {
  return [0, 1, 2].map((k) => p.firstCohort + k * p.spread).filter((g) => g <= p.T);
}

export function trueEffect(p, g, t) {
  return g > 0 && t >= g ? p.jump + p.growth * (t - g) : 0;
}

export function simulate(params) {
  const p = { ...DEFAULTS, ...params };
  const rand = mulberry32(p.seed);
  const cohorts = cohortsFor(p);
  const nNever = Math.max(1, Math.round(p.nUnits * p.neverShare));
  const nTreated = p.nUnits - nNever;
  const timeFE = Array.from({ length: p.T }, (_, i) => 0.15 * (i + 1) + 0.3 * Math.sin(i));
  const rows = [];
  for (let i = 0; i < p.nUnits; i++) {
    const g = i < nTreated ? cohorts[i % cohorts.length] : 0;
    const unitFE = gauss(rand);
    for (let t = 1; t <= p.T; t++) {
      const y = unitFE + timeFE[t - 1] + trueEffect(p, g, t) + p.noise * gauss(rand);
      rows.push({ unit: i + 1, time: t, first_treat: g, y });
    }
  }
  return { params: p, rows };
}

export function twfe(rows) {
  const units = new Map();
  const times = new Map();
  let n = 0, sumD = 0;
  const d = rows.map((r) => (r.first_treat > 0 && r.time >= r.first_treat ? 1 : 0));
  rows.forEach((r, k) => {
    units.set(r.unit, (units.get(r.unit) || [0, 0]).map((v, j) => v + (j === 0 ? d[k] : 1)));
    times.set(r.time, (times.get(r.time) || [0, 0]).map((v, j) => v + (j === 0 ? d[k] : 1)));
    n++;
    sumD += d[k];
  });
  const meanD = sumD / n;
  let num = 0, den = 0;
  rows.forEach((r, k) => {
    const [su, nu] = units.get(r.unit);
    const [st, nt] = times.get(r.time);
    const dt = d[k] - su / nu - st / nt + meanD;
    num += dt * r.y;
    den += dt * dt;
  });
  return num / den;
}

function cellMeans(rows) {
  // mean y by (first_treat, time) and cohort sizes
  const sums = new Map();
  const size = new Map();
  for (const r of rows) {
    const key = r.first_treat + "|" + r.time;
    const s = sums.get(key) || [0, 0];
    s[0] += r.y;
    s[1] += 1;
    sums.set(key, s);
    if (r.time === 1) size.set(r.first_treat, (size.get(r.first_treat) || 0) + 1);
  }
  const mean = (g, t) => {
    const s = sums.get(g + "|" + t);
    return s ? s[0] / s[1] : NaN;
  };
  return { mean, size };
}

// Returns [{e, effect, isReference}] sorted by e, plus the ATT(g,t) cells.
export function cs(rows) {
  const { mean, size } = cellMeans(rows);
  const T = Math.max(...rows.map((r) => r.time));
  const tMin = Math.min(...rows.map((r) => r.time));
  const cohorts = [...size.keys()].filter((g) => g > tMin).sort((a, b) => a - b);
  const cells = [];
  for (const g of cohorts) {
    const b = g - 1;
    for (let t = tMin; t <= T; t++) {
      const effect =
        t === b ? 0 : mean(g, t) - mean(g, b) - (mean(0, t) - mean(0, b));
      cells.push({ g, t, e: t - g, effect, w: size.get(g), isReference: t === b });
    }
  }
  const byE = new Map();
  for (const c of cells) {
    const s = byE.get(c.e) || { num: 0, den: 0, ref: c.isReference };
    s.num += c.w * c.effect;
    s.den += c.w;
    byE.set(c.e, s);
  }
  const es = [...byE.entries()]
    .map(([e, s]) => ({ e, effect: s.num / s.den, isReference: e === -1 }))
    .sort((a, b) => a.e - b.e);
  return { es, cells };
}

// True ATT by event time, aggregated with the same cohort-size weights.
export function trueES(params, rows) {
  const p = { ...DEFAULTS, ...params };
  const { size } = cellMeans(rows);
  const T = p.T;
  const byE = new Map();
  for (const [g, w] of size) {
    if (g === 0) continue;
    for (let t = 1; t <= T; t++) {
      const e = t - g;
      const s = byE.get(e) || { num: 0, den: 0 };
      s.num += w * trueEffect(p, g, t);
      s.den += w;
      byE.set(e, s);
    }
  }
  return [...byE.entries()].map(([e, s]) => ({ e, effect: s.num / s.den })).sort((a, b) => a.e - b.e);
}

// Overall true ATT across treated post cells (unit-weighted).
export function trueOverall(params, rows) {
  const p = { ...DEFAULTS, ...params };
  let num = 0, n = 0;
  for (const r of rows) {
    if (r.first_treat > 0 && r.time >= r.first_treat) {
      num += trueEffect(p, r.first_treat, r.time);
      n++;
    }
  }
  return num / n;
}
