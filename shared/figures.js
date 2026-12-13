// Every number shown on a slide or card comes from here, formatted once.
// scripts/qa.mjs checks each value appears in the rendered text and that no
// other digit run sneaks into slide copy.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateFmt = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};
const int = (n) => n.toLocaleString("en-US");
const signed = (x, digits) => (x >= 0 ? "+" : "-") + Math.abs(x).toFixed(digits);

export function figures(stats) {
  const s = stats;
  return {
    downloads: s.pepy.badge, // e.g. "452k"
    releases: String(s.pypi.releases_2026),
    stars: int(s.github.stars),
    methods: String(s.repo.estimator_classes),
    frontier: String(s.frontier_methods.items.length),
    tests: int(s.repo.tests),
    r_packages: String(s.repo.r_oracle_packages.length),
    tutorials: String(s.repo.tutorials),
    cited: String(s.repo.cited_works),
    sdid_speed: `${s.speed.sdid.low}-${s.speed.sdid.high}x`,
    cs_speed: `${s.speed.cs.low}-${s.speed.cs.high}x`,
    contributors: String(s.github.external_contributors_merged.length),
    ext_issues: String(s.github.external_issues),
    demo_twfe: signed(s.demo_flip.twfe, 2),
    demo_true: signed(s.demo_flip.true_overall, 1),
    asof: dateFmt(s.as_of),
    first_release: dateFmt(s.pypi.milestones["0.1.0"]),
  };
}

// Digit runs allowed in copy without a figures key: years, the title, slide
// counters, citation years, version-free labels.
export const ALLOWED_NUMBERS = new Set([
  "2026", "2027", "2025", "2024", "2023", "2022", "2021", "2020", "2014", "2010", "2006", "1999",
  "11", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10",
  "2x2",
]);
