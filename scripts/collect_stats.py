"""Collect every number used in "2026, Identified" into data/stats.json.

Read-only: runs git/gh against the library checkout and fetches public
PyPI / pepy endpoints. Usage:

    python3 scripts/collect_stats.py /path/to/diff-diff-checkout

Hand-curated values (method lists, benchmark ranges) live in CURATED below,
each with the file it was read from, so a reviewer can re-check them.
"""

from __future__ import annotations

import ast
import datetime as dt
import json
import re
import subprocess
import sys
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = {"User-Agent": "stats-collector"}
MAINTAINER = "igerber"
BOTS = {"dependabot", "dependabot[bot]", "app/dependabot"}


def sh(args: list[str], cwd: Path) -> str:
    return subprocess.run(args, cwd=cwd, check=True, capture_output=True, text=True).stdout


def fetch(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read()


def pypi(repo: Path) -> dict:
    d = json.loads(fetch("https://pypi.org/pypi/diff-diff/json"))
    rel = {v: files[0]["upload_time"][:10] for v, files in d["releases"].items() if files}
    in_2026 = {v: t for v, t in rel.items() if t.startswith("2026")}
    want = ["0.1.0", "1.0.0", "2.0.0", "3.0.0", "4.0.0", d["info"]["version"]]
    return {
        "releases_2026": len(in_2026),
        "latest_version": d["info"]["version"],
        "milestones": {v: rel[v] for v in want if v in rel},
    }


def pepy_total() -> dict:
    svg = fetch("https://static.pepy.tech/badge/diff-diff").decode()
    texts = re.findall(r">([^<>]+)</text>", svg)
    raw = texts[-1].strip()  # e.g. "452k"
    m = re.fullmatch(r"([\d.]+)([kM]?)", raw)
    mult = {"": 1, "k": 1_000, "M": 1_000_000}[m.group(2)]
    return {"badge": raw, "value": int(float(m.group(1)) * mult)}


def pypistats_recent() -> dict:
    return json.loads(fetch("https://pypistats.org/api/packages/diff-diff/recent"))["data"]


def github(repo: Path) -> dict:
    info = json.loads(sh(["gh", "repo", "view", "--json", "stargazerCount,forkCount,createdAt"], repo))
    stars_raw = sh(
        ["gh", "api", "-H", "Accept: application/vnd.github.star+json", "--paginate",
         "repos/igerber/diff-diff/stargazers", "--jq", ".[].starred_at"], repo
    ).split()
    stars = sorted(stars_raw)
    milestones = {str(n): stars[n - 1][:10] for n in (1, 100, 200, 300, 400) if len(stars) >= n}
    by_month = Counter(s[:7] for s in stars)
    cumulative, run = [], 0
    for month in [f"2026-{m:02d}" for m in range(1, 13)]:
        run += by_month.get(month, 0)
        cumulative.append({"month": month, "stars": run})

    prs = json.loads(sh(["gh", "pr", "list", "--state", "all", "--limit", "2000",
                         "--json", "number,author,mergedAt,state"], repo))
    def login(p): return (p.get("author") or {}).get("login", "")
    ext_merged = sorted({login(p) for p in prs if p["mergedAt"] and login(p) not in BOTS | {MAINTAINER}})
    ext_opened = sorted({login(p) for p in prs if login(p) not in BOTS | {MAINTAINER}})
    issues = json.loads(sh(["gh", "issue", "list", "--state", "all", "--limit", "1000",
                            "--json", "number,author"], repo))
    ext_issues = [i for i in issues if (i.get("author") or {}).get("login") not in {MAINTAINER} | BOTS]
    return {
        "stars": info["stargazerCount"],
        "forks": info["forkCount"],
        "repo_created": info["createdAt"],
        "star_milestones": milestones,
        "stars_cumulative": cumulative,
        "merged_prs": sum(1 for p in prs if p["mergedAt"]),
        "external_contributors_merged": ext_merged,
        "external_pr_authors": len(ext_opened),
        "external_issues": len(ext_issues),
    }


def repo_counts(repo: Path) -> dict:
    tests = 0
    for f in (repo / "tests").rglob("*.py"):
        tests += len(re.findall(r"^\s*def test_", f.read_text(errors="ignore"), re.M))
    tutorials = len(list((repo / "docs/tutorials").glob("*.ipynb")))
    refs = len(re.findall(r"^- \*\*", (repo / "docs/references.rst").read_text(), re.M))

    # Classes inheriting BaseEstimator / DifferenceInDifferences (transitively).
    parents: dict[str, list[str]] = {}
    for f in (repo / "diff_diff").rglob("*.py"):
        try:
            tree = ast.parse(f.read_text())
        except SyntaxError:
            continue
        for node in ast.walk(tree):
            if isinstance(node, ast.ClassDef):
                parents[node.name] = [getattr(b, "id", getattr(b, "attr", "")) for b in node.bases]
    roots = {"BaseEstimator"}
    est = set()
    changed = True
    while changed:
        changed = False
        for cls, bases in parents.items():
            if cls not in est and cls not in roots and any(b in roots | est for b in bases):
                est.add(cls)
                changed = True

    r_pkgs = set()
    for f in sh(["git", "ls-files", "*.R"], repo).split():
        r_pkgs |= set(re.findall(r"library\(\s*['\"]?([A-Za-z0-9.]+)", (repo / f).read_text(errors="ignore")))
    utility = {"jsonlite", "data.table", "dplyr", "tidyr", "readr", "haven", "MASS", "Matrix", "parallel",
               "microbenchmark", "optparse", "remotes", "devtools", "tibble", "purrr", "stringr", "ggplot2",
               "readxl", "foreign", "digest", "here", "glue", "magrittr", "bench", "R.utils", "withr",
               "tictoc", "future", "furrr", "Rcpp", "lmtest", "knitr", "testthat", "jsonify", "arrow",
               "fs", "methods", "stats", "utils", "car", "nleqslv", "BMisc", "zoo", "rlang", "pkgload",
               "doParallel", "foreach", "mvtnorm", "plm", "lfe", "sf", "tidyverse", "boot",
               "polars", "slider", "tsibble"}
    stata = len(sh(["git", "ls-files", "*.do"], repo).split())
    return {
        "tests": tests,
        "tutorials": tutorials,
        "cited_works": refs,
        "estimator_classes": len(est),
        "estimator_class_names": sorted(est),
        "r_oracle_packages": sorted(r_pkgs - utility),
        "stata_do_files": stata,
    }


# Hand-curated, each traceable to the cited file in the library checkout.
CURATED = {
    "frontier_methods": {
        "source": "diff_diff/guides/llms.txt catalog citations dated 2024-2026",
        "items": [
            {"name": "Imputation DiD", "cite": "Borusyak, Jaravel & Spiess", "year": 2024},
            {"name": "Continuous DiD", "cite": "Callaway, Goodman-Bacon & Sant'Anna", "year": 2024},
            {"name": "Stacked DiD", "cite": "Wing, Freedman & Hollingsworth", "year": 2024},
            {"name": "Efficient DiD", "cite": "Chen, Sant'Anna & Xie", "year": 2025},
            {"name": "Staggered triple differences", "cite": "Ortiz-Villavicencio & Sant'Anna", "year": 2025},
            {"name": "TROP", "cite": "Athey, Imbens, Qu & Viviano", "year": 2025},
            {"name": "Local Projections DiD", "cite": "Dube, Girardi, Jorda & Taylor", "year": 2025},
            {"name": "Rolling-transformation DiD", "cite": "Lee & Wooldridge", "year": 2025},
            {"name": "TWFE weight diagnostics", "cite": "Baker et al.", "year": 2025},
            {"name": "Heterogeneous adoption DiD", "cite": "de Chaisemartin, Ciccia, D'Haultfoeuille & Knau", "year": 2026},
            {"name": "Duration DiD", "cite": "Deaner & Ku", "year": 2026},
            {"name": "Bad controls", "cite": "Caetano, Callaway, Payne & Sant'Anna", "year": 2026},
        ],
    },
    "speed": {
        "source": "docs/benchmarks.rst (Key Observations)",
        "sdid": {"low": 18, "high": 55, "vs": "R synthdid", "engine": "Rust backend",
                 "note": "matched 200-replication placebo variance"},
        "cs": {"low": 4.6, "high": 15.5, "vs": "R did", "engine": "vectorized Python",
               "note": "grows with scale; 15.5x at 10k units, exact SE parity"},
    },
}


def main() -> None:
    repo = Path(sys.argv[1]).resolve()
    stats = {
        "as_of": dt.date.today().isoformat(),
        "library_commit": sh(["git", "rev-parse", "--short", "HEAD"], repo).strip(),
        "pypi": pypi(repo),
        "pepy": pepy_total(),
        "pypistats_recent": pypistats_recent(),
        "github": github(repo),
        "repo": repo_counts(repo),
        **CURATED,
    }
    out = ROOT / "data/stats.json"
    prev = json.loads(out.read_text()) if out.exists() else {}
    if "demo_flip" in prev:  # written by scripts/check_demo.py; keep it
        stats["demo_flip"] = prev["demo_flip"]
    out.write_text(json.dumps(stats, indent=2) + "\n")
    print(json.dumps({k: v for k, v in stats.items() if k not in CURATED}, indent=2)[:4000])


if __name__ == "__main__":
    main()
