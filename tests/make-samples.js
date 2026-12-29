"use strict";
const fs = require("fs"), path = require("path");
const L = require("../js/plans.js"), S = require("../js/schematic.js");
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
(async () => {
  const list = [];
  for (const dir of ["east", "west", "north", "south"]) {
    const away = { east: "west", west: "east", north: "south", south: "north" }[dir];
    list.push([`snow-${dir}`, L.shortFloorFor(120, dir, 40, 64, "snow")], [`web-${dir}`, L.shortFloorFor(120, dir, 40, 64, "web")], [`floor-${dir}`, L.labFloorFor(120, dir, 40, 64, away)], [`ghast-${dir}`, L.ghastFor(120, dir, 40, 64)], [`trapdoor-${dir}`, L.trapdoorFor(120, dir, 40, 64)], [`honey-${dir}`, L.honeyFor(-77, dir, -13, 64)], [`machine-${dir}`, L.machineFor(120, dir, 40, 64)]);
  }
  for (const [name, plan] of list) {
    for (const f of ["litematic", "schem", "nbt"]) fs.writeFileSync(path.join(out, `${name}.${f}`), await S.build(f, plan, name, "test"));
    fs.writeFileSync(path.join(out, name + ".json"), JSON.stringify({ lo: plan.lo, size: plan.size, blocks: plan.blocks.map(b => [b.pos, S.stateKey(b)]) }));
  }
  console.log(list.length, "builds written");
})();
