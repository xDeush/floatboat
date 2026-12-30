"use strict";
const { P, F, L, DIRS, read } = require("../tests/load.js");
const box = { Physics: P, Floor: F, Plans: L, Models: { states: {}, faces: [] } };
new Function("self", read("js/shapes.js"))(box);
const wall = [-105, 64, 73], out = new Set(["cyan_concrete|"]);
for (const side of DIRS) {
  const w = L.wallFace(wall, side), y = wall[1], at = [w.face, w.dir, w.lane, y];
  const plans = [L.shortFloorFor(...at, "snow"), L.shortFloorFor(...at, "web"), L.honeyFor(...at), L.machineFor(...at), ...Object.keys(L.HEADS).map(px => L.cartPlan({ dir: w.dir, cell: 0, lane: 0, y, px: Number(px) }))];
  for (const p of plans) {
    const map = new Map(p.blocks.filter(b => b.id !== "air").map(b => [b.pos.join(","), b]));
    for (const b of map.values()) out.add(box.Shapes.state(b, (x, h, z) => map.get([b.pos[0] + x, b.pos[1] + h, b.pos[2] + z].join(","))));
  }
  for (const short of [true, false]) out.add(`piston_head|facing=${side},short=${short},type=sticky`);
}
console.log([...out].sort().join("\n"));
