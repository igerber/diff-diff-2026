// Writes qa/panels/<preset>.csv and <preset>.json (JS estimates) for
// scripts/check_demo.py to compare against diff-diff.
import { writeFileSync } from "node:fs";
import { simulate, twfe, cs, trueES, trueOverall } from "../shared/sim.js";
import { PRESETS } from "../shared/presets.js";

for (const [name, p] of Object.entries(PRESETS)) {
  const s = simulate(p);
  const csv = ["unit,time,first_treat,y", ...s.rows.map((r) => `${r.unit},${r.time},${r.first_treat},${r.y.toPrecision(17)}`)].join("\n");
  writeFileSync(new URL(`../qa/panels/${name}.csv`, import.meta.url), csv + "\n");
  const res = { params: s.params, twfe: twfe(s.rows), cs: cs(s.rows).es, truth: trueES(p, s.rows), trueOverall: trueOverall(p, s.rows) };
  writeFileSync(new URL(`../qa/panels/${name}.json`, import.meta.url), JSON.stringify(res, null, 2));
  console.log(name, "twfe", res.twfe.toFixed(4), "true overall", res.trueOverall.toFixed(4));
}
