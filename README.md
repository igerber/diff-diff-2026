# 2026, Identified

Year-in-review for [diff-diff](https://github.com/igerber/diff-diff): a 11-slide LinkedIn
carousel (`out/diff-diff-2026-identified.pdf`) and a tap-through web story with a live
TWFE vs Callaway-Sant'Anna demo (`index.html`, served by GitHub Pages).

## Rebuild

```bash
python3 scripts/collect_stats.py /path/to/diff-diff        # -> data/stats.json (public APIs + repo, read-only)
node scripts/export_panels.mjs                              # demo panels -> qa/panels/
/path/to/diff-diff/.venv/bin/python scripts/check_demo.py   # JS estimators vs diff-diff; writes demo_flip
npm i && node scripts/render.mjs                            # slides -> out/*.png, PDF, og.png + layout/copy QA
node scripts/qa_site.mjs                                    # site screenshots at phone/desktop + QA
```

Every number on a slide comes from `data/stats.json` through `shared/figures.js`;
`render.mjs` fails on any unkeyed number, overflow, or em dash.

The demo's `flip` preset came from a grid search over the simulator: every true effect
is positive, yet static TWFE (`BaconDecomposition.twfe_estimate`) is negative.

Fonts: Inter and JetBrains Mono (SIL OFL 1.1, licences in `shared/fonts/`).
