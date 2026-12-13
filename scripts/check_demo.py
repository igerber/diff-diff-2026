"""Check the JS demo estimators against diff-diff and write stats.json["demo_flip"].

Run with a Python that has diff-diff installed (the library checkout's venv):

    node scripts/export_panels.mjs
    /path/to/diff-diff/.venv/bin/python scripts/check_demo.py
"""

from __future__ import annotations

import json
import math
import warnings
from pathlib import Path

import pandas as pd

from diff_diff import BaconDecomposition, CallawaySantAnna

ROOT = Path(__file__).resolve().parent.parent
PANELS = ROOT / "qa/panels"
TOL = 1e-8


def library_estimates(df: pd.DataFrame) -> tuple[float, dict[int, tuple[float, bool]]]:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        bacon = BaconDecomposition().fit(df, outcome="y", unit="unit", time="time", first_treat="first_treat")
        res = CallawaySantAnna(control_group="never_treated", base_period="universal").fit(
            df, outcome="y", unit="unit", time="time", first_treat="first_treat"
        )
        es = res.aggregate("event_study")
    table = es.to_dataframe()
    rows: dict[int, tuple[float, bool]] = {}
    for _, r in table.iterrows():
        rows[int(r["event_time"])] = (float(r["att"]), bool(r["is_reference"]))
    return float(bacon.twfe_estimate), rows


def main() -> None:
    stats_path = ROOT / "data/stats.json"
    stats = json.loads(stats_path.read_text())
    failures = []
    for js_file in sorted(PANELS.glob("*.json")):
        name = js_file.stem
        js = json.loads(js_file.read_text())
        df = pd.read_csv(PANELS / f"{name}.csv")
        lib_twfe, lib_es = library_estimates(df)
        d_twfe = abs(lib_twfe - js["twfe"])
        print(f"[{name}] TWFE lib={lib_twfe:.10f} js={js['twfe']:.10f} |diff|={d_twfe:.2e}")
        if d_twfe > TOL:
            failures.append(f"{name}: TWFE differs by {d_twfe:.2e}")
        js_es = {r["e"]: r for r in js["cs"]}
        if js_es.get(-1, {}).get("effect") != 0:
            failures.append(f"{name}: JS reference row e=-1 is not 0")
        compared, worst = 0, 0.0
        for e, (eff, is_ref) in sorted(lib_es.items()):
            if is_ref:
                continue
            if e not in js_es:
                failures.append(f"{name}: JS missing event time {e}")
                continue
            if not math.isfinite(eff):
                failures.append(f"{name}: library effect at e={e} is not finite")
                continue
            diff = abs(eff - js_es[e]["effect"])
            worst = max(worst, diff)
            compared += 1
            if diff > TOL:
                failures.append(f"{name}: CS e={e} lib={eff:.10f} js={js_es[e]['effect']:.10f}")
        extra = sorted(set(js_es) - set(lib_es) - {-1})
        if extra:
            failures.append(f"{name}: JS has event times the library does not: {extra}")
        print(f"[{name}] CS compared {compared} non-reference event times, max |diff|={worst:.2e}")

        if name == "flip":
            truth = js["truth"]
            if not (lib_twfe < 0 and all(t["effect"] > 0 for t in truth if t["e"] >= 0)):
                failures.append("flip: library TWFE is not < 0 with all post true effects > 0")
            stats["demo_flip"] = {
                "params": js["params"],
                "twfe": lib_twfe,
                "true_overall": js["trueOverall"],
                "cs": [{"e": e, "effect": v[0]} for e, v in sorted(lib_es.items())],
                "truth": truth,
                "source": "diff-diff BaconDecomposition.twfe_estimate + CallawaySantAnna(never_treated, universal).aggregate('event_study')",
            }

    if failures:
        print("FAIL")
        for f in failures:
            print("  -", f)
        raise SystemExit(1)
    stats_path.write_text(json.dumps(stats, indent=2) + "\n")
    print("OK - all checks pass; demo_flip written to data/stats.json")


if __name__ == "__main__":
    main()
