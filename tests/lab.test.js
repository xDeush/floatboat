"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), { results, P, F, L } = require("./load.js");
const near = (v, make) => { for (let n = Math.floor(v) - 40; n <= Math.floor(v) + 40; n++) { const p = make(n); if (p && p.end === v) return p; } return null; };

test("the lab data is complete", () => { assert.equal(results.length, 68); assert.equal(results.reduce((n, r) => n + r.measured.length, 0), 180); });
for (const r of results) test(`${r.build} pushed ${r.pushed} ${r.floor || r.sixteenths || ""} at ${r.predicted}`, () => {
  let plan;
  if (r.floor) plan = near(r.predicted, n => L.floorPlan({ dir: r.pushed, col0: n, lane: 0, y: 64, cols: F.parse(r.floor), stop: F.parseStop(r.floor) }));
  else if (r.build === "park") plan = near(r.predicted, n => L.cartPlan({ dir: r.pushed, cell: n, lane: 0, y: 64, px: r.sixteenths }));
  else plan = near(r.predicted, n => L[{ ghast: "ghastFor", trapdoor: "trapdoorFor", honey: "honeyFor", machine: "machineFor" }[r.build]](n, r.pushed, 0, 64));
  assert.ok(plan, "the site no longer calculates this position");
  for (const m of r.measured) assert.equal(m, plan.end);
  if (r.wanted !== undefined) assert.ok(Math.abs(plan.end - r.wanted) < 1e-9);
});
