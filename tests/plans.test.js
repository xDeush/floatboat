"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), { read, P, F, L, DIRS } = require("./load.js");
const FACES = [-1234567, -65003, -10007, -300, -17, 0, 1, 40, 120, 5000, 64999, 2097000], BUILDS = {
  floor: (q, y) => L.labFloorFor(q.face, q.dir, q.lane, y, q.dir), back: (q, y) => L.labFloorFor(q.face, q.dir, q.lane, y, P.OPP[q.dir]),
  snow: (q, y) => L.shortFloorFor(q.face, q.dir, q.lane, y, "snow"), web: (q, y) => L.shortFloorFor(q.face, q.dir, q.lane, y, "web"),
  ghast: (q, y) => L.ghastFor(q.face, q.dir, q.lane, y), trapdoor: (q, y) => L.trapdoorFor(q.face, q.dir, q.lane, y), honey: (q, y) => L.honeyFor(q.face, q.dir, q.lane, y), machine: (q, y) => L.machineFor(q.face, q.dir, q.lane, y)
};
const each = f => { for (const side of DIRS) for (const x of FACES) { const wall = side === "east" || side === "west" ? [x, 64, -77] : [-77, 64, x]; f(L.wallFace(wall, side), wall, side); } };

for (const [name, make] of Object.entries(BUILDS)) test(`${name}: the boat ends up aligned on every side`, () => each((q, wall, side) => {
  const plan = make(q, 64); if (!plan) return assert.fail(`${name} ${side} ${wall}`);
  let end = plan.end; if (name === "trapdoor") end = P.restAgainst(end, P.DIRS[q.dir].sg * -1); if (name === "honey") end = P.restAgainst(end, P.DIRS[q.dir].sg);
  const past = P.overlap(name === "honey" || name === "trapdoor" ? aligned(plan, q, name) : end, q.dir, q.face);
  if (name === "machine" && !machineWorks(q.face)) return;
  assert.ok(P.isFloat(past), `${name} ${side} of ${wall}: ${past}`);
}));
const aligned = (plan, q, name) => P.restAgainst(plan.end, name === "trapdoor" ? -P.DIRS[q.dir].sg : P.DIRS[q.dir].sg);
const machineWorks = v => { const a = Math.abs(v); return [[16, 32], [64, 128], [2048, 16384], [32768, 65536], [131072, 2097152]].some(([l, h]) => a > l + 30 && a < h - 30); };

test("no build needs obsidian", () => { for (const make of Object.values(BUILDS)) each(q => { for (const b of make(q, 64).blocks) assert.ok(!/obsidian/.test(b.id)); }); });
test("blocks stay inside the box and never share a place", () => { for (const [name, make] of Object.entries(BUILDS)) each(q => {
  const p = make(q, 64), seen = new Set(); for (const b of p.blocks) { const k = b.pos.join(); assert.ok(!seen.has(k), `${name} ${k} twice`); seen.add(k); for (let i = 0; i < 3; i++) assert.ok(b.pos[i] >= p.lo[i] && b.pos[i] < p.lo[i] + p.size[i], `${name} ${k} outside`); }
}); });
test("the block in front of the boat is never part of a floor build", () => { for (const n of ["floor", "back", "snow", "web"]) each((q, wall) => assert.ok(!BUILDS[n](q, 64).blocks.some(b => b.id !== "air" && b.pos.join() === wall.join()), n)); });
test("a floor code survives writing and reading", () => { for (const c of ["S.I .SL SSS SSS snow@3", "I.I LIL SSB SSS IIB web@4", "I.L .I. LSI .I. SSI SSS"]) assert.equal(F.format(F.parse(c), F.parseStop(c)), c); });
test("the 1e-7 limits", () => { assert.ok(!P.isFloat(0)); assert.ok(P.isFloat(9.9e-8)); assert.ok(!P.isFloat(1e-7)); assert.ok(!P.isFloat(-1e-9)); });
test("positions are read the way the game prints them", () => {
  assert.deepEqual(P.parsePos("Oak Boat has the following entity data: [-1234.509568312327d, 72.0d, 5678.68750001908d]"), [-1234.509568312327, 72, 5678.68750001908]); assert.equal(P.parsePos("boat"), null);
});
test("the example the finder opens with stops exactly where it says", () => {
  const src = read("js/finder.js"), m = src.match(/EXAMPLE = \{ at: ([\d.]+), code: "([^"]+)", dir: "(\w+)", base: (\d+) \}/), value = src.match(/value: ([\d.]+), lane: (-?\d+), y: (\d+)/); assert.ok(m && value); assert.equal(value[1], m[1]);
  for (const lane of [Number(value[2]), -7, 100000]) assert.equal(L.floorPlan({ dir: m[3], col0: Number(m[4]), lane, y: 64, cols: F.parse(m[2]) }).end, Number(m[1]), `lane ${lane}`);
});
