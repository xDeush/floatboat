(function (root) {
  "use strict";
  const U = root.UI, make = U.make, P = root.Physics, L = root.Plans, C = root.Shapes.colors, HALF = 0.6875;
  const ABBR = { light_gray_concrete: "S", packed_ice: "I", blue_ice: "B", slime_block: "L", sticky_piston: "P", stone_button: "btn", oak_button: "btn", rail: "rail", dried_ghast: "gh", oak_trapdoor: "tr", glass_pane: "pane", iron_chain: "ch", oak_fence: "fe", cobblestone_wall: "wall", honey_block: "H", redstone_block: "R", repeater: "rep", observer: "ob", lever: "lev", redstone_wire: "dust", redstone_wall_torch: "tor", smooth_quartz_stairs: "st", mud: "M", furnace: "F", cobweb: "web", powder_snow: "sn", piston_head: "hd" };
  const TINT = { sticky_piston: C.planks, piston_head: C.planks, stone_button: C.iron, oak_button: C.planks, rail: C.iron, dried_ghast: C.bone, oak_trapdoor: C.planks, glass_pane: C.glass, iron_chain: C.iron, oak_fence: C.planks, cobblestone_wall: C.cobble, honey_block: C.honey, repeater: C.iron, observer: "#93a0ad", lever: C.iron, redstone_wire: "#e06a62", redstone_wall_torch: "#e06a62", redstone_block: "#e06a62", smooth_quartz_stairs: C.quartz, mud: "#a39aa8", furnace: "#97a2ae", cobweb: C.web, powder_snow: C.white };
  const tint = id => TINT[id] || (C[id] && C[id].startsWith("--") ? `var(${C[id]})` : C[id]) || "var(--c-S)";
  const swatch = id => make("span", { class: "sw", style: `--c:${tint(id)}` });
  const join = a => a.join(" ");
  const span = (a, b) => `${Math.min(a, b).toFixed(2)} to ${Math.max(a, b).toFixed(2)}`;

  function levels(plan) {
    const hs = [...new Set(plan.blocks.filter(b => b.id !== "air" || b.tag === "hole").map(b => b.h))].sort((a, b) => a - b);
    return hs.map(h => ({ h, name: h === -1 ? "Floor" : h === 0 ? "On it" : h === 1 ? "Above" : "Top" }));
  }
  function map(plan, h, x) {
    const cells = new Map(plan.blocks.filter(b => b.h === h && (b.id !== "air" || b.tag === "hole")).map(b => [b.pos[0] + "," + b.pos[2], b])), all = plan.blocks.filter(b => b.id !== "air" || b.tag === "hole");
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const b of all) { x0 = Math.min(x0, b.pos[0]); x1 = Math.max(x1, b.pos[0]); z0 = Math.min(z0, b.pos[2]); z1 = Math.max(z1, b.pos[2]); }
    if (x && x.wall) { x0 = Math.min(x0, x.wall[0]); x1 = Math.max(x1, x.wall[0]); z0 = Math.min(z0, x.wall[2]); z1 = Math.max(z1, x.wall[2]); }
    const g = make("div", { class: "map", role: "table", "aria-label": `Layer at Y ${plan.f.y + h}`, style: `grid-template-columns:auto repeat(${x1 - x0 + 1},32px);grid-template-rows:auto` }), out = [];
    out.push(make("div", { class: "h corner" }, "Z \\ X")); for (let i = x0; i <= x1; i++) out.push(make("div", { class: "h top" }, String(i)));
    for (let j = z0; j <= z1; j++) {
      out.push(make("div", { class: "h" }, String(j)));
      for (let i = x0; i <= x1; i++) {
        const b = cells.get(i + "," + j), wall = x && x.wall && x.wall[0] === i && x.wall[2] === j && x.wall[1] === plan.f.y + h;
        if (wall && !b) out.push(make("div", { class: "c goal", title: `Target block, ${i} ${plan.f.y + h} ${j}` }, "T"));
        else if (!b) out.push(make("div"));
        else if (b.tag === "hole") out.push(make("div", { class: "c hole", title: `Leave empty, ${join(b.pos)}` }, "·"));
        else out.push(make("div", { class: "c", style: `--c:${tint(b.id)}`, title: `${L.NAMES[b.id] || b.id}, ${join(b.pos)}${b.props.facing ? ", facing " + b.props.facing : ""}` }, ABBR[b.id] || "?"));
      }
    }
    g.append(...out); return make("div", { class: "map-wrap" }, g);
  }
  function layers(plan, x) {
    const lv = levels(plan), host = make("div"), show = h => host.replaceChildren(map(plan, h, x)), start = plan.kind === "floor" ? -1 : lv.some(q => q.h === 0) ? 0 : lv[0].h, id = "lv" + Math.random().toString(36).slice(2, 7);
    show(start);
    return make("div", null, make("div", { class: "seg", style: "margin-bottom:10px;max-width:320px", role: "radiogroup", "aria-label": "Layer" }, lv.map(q => make("label", null, make("input", { type: "radio", name: id, checked: q.h === start, onchange: () => show(q.h) }), make("span", null, q.name)))), host);
  }
  const materials = plan => make("ul", { class: "mats" }, plan.materials.map(m => make("li", null, swatch(m.id), make("b", null, String(m.n)), m.name)));

  function meter(past, name) {
    const lo = -3e-8, hi = 1.3e-7, at = v => (v - lo) / (hi - lo) * 100, ok = P.isFloat(past), off = past < lo || past > hi;
    return make("div", { class: "meter" }, make("div", { class: "scale", role: "img", "aria-label": `${name || "The boat"} is ${U.sci(past)} past the block line. It has to be between 0 and 1e-7.` }, make("div", { class: "win", style: `left:${at(0)}%;width:${at(1e-7) - at(0)}%` }), off ? null : make("div", { class: "at", style: `left:${at(past)}%` })), make("div", { class: "ends" }, make("span", { style: `margin-left:${at(0) - 2}%` }, "0"), make("span", null, `${U.sci(past)} past the line`), make("span", { style: `margin-right:${100 - at(1e-7) - 3}%` }, "1e−7")));
  }
  const partner = (plan, stopper) => P.restAgainst(plan.end, stopper === "behind" ? -plan.f.sg : plan.f.sg);

  function steps(plan, x) {
    const f = plan.f, out = [], A = f.x ? "X" : "Z", B = f.x ? "Z" : "X", mid = f.lane + 0.5, at = (a, y) => join(f.x ? [a, y, mid] : [mid, y, a]);
    const btn = join(plan.blocks.find(b => b.tag === "button").pos), step = (t, ...more) => out.push(make("li", null, make("div", null, make("strong", null, t), ...more.filter(Boolean).map(m => typeof m === "string" ? make("p", { class: "muted" }, m) : m))));
    const read = U.command("/data get entity @e[type=#minecraft:boat,sort=nearest,limit=1] Pos"), paste = `Paste it with the lowest corner at ${join(plan.lo)}`, note = "Do not rotate or mirror it.";
    if (plan.kind === "floor") {
      step(paste, note, x.wall ? "Leave the target block out for now." : null);
      step("Put the boat in front of the slime block", `${A} ${span(f.along(plan.start.uMin), f.along(plan.start.uMax))}, ${B} ${span(mid - plan.start.wMax, mid + plan.start.wMax)}, nobody in it.`, U.command(`/summon minecraft:oak_boat ${at(f.along(plan.start.u), f.y)}`));
      step(`Press the button at ${btn}`, `The boat slides for ${(plan.run.ticks / 20).toFixed(1)} s.`);
      step(`Check that ${A} is ${plan.end}`, read);
      if (x.wall) step(`Place the target block at ${join(x.wall)}`, "If the game refuses, the boat reaches too far past the line.");
      if (plan.stop) step(`You can take the ${plan.stop.kind === "web" ? "cobweb" : "powder snow"} away now`, "It slows the boat's own movement, not a push from a piston.");
    } else if (plan.kind === "machine") {
      step(paste, `${note} Place the two slime blocks at ${plan.last.map(q => join(q.pos)).join(" and ")} last, or the machine drives off.`);
      step("Put the boat on the mud", `${A} ${span(f.along(plan.start.uMin), f.along(plan.start.uMax))}, ${B} ${span(mid - plan.start.wMax, mid + plan.start.wMax)}, nobody in it.`, U.command(`/summon minecraft:oak_boat ${at(f.along(plan.start.u), f.y - 0.125)}`));
      step(`Press the wooden button at ${btn}`, "The machine carries the boat 25 blocks in about 13 s. It also works in lazy chunks.");
      step(`Check that ${A} is ${plan.end}`, read);
      step(`Send the machine back with the button at ${join(plan.blocks.find(b => b.tag === "return").pos)}`);
    } else {
      const rail = plan.blocks.find(b => b.tag === "rail").pos;
      step(paste, plan.last.length ? `${note} Place the honey block at ${join(plan.last[0].pos)} last, or it is pushed away.` : note);
      step(`Get the boat into a minecart on the rail at ${join(rail)}`, "Without commands: put the boat on this rail and send an empty cart into it from a powered rail right next to it.", U.command(`/summon minecraft:minecart ${at(f.along(plan.start.u), f.y + 0.0625)} {Passengers:[{id:"minecraft:oak_boat"}]}`));
      step("Break the rail", "The piston would drag it along.");
      step(plan.kind === "honey" ? `Flick the lever at ${btn}` : `Press the button at ${btn}`);
      step(`Check that ${A} is ${plan.end}`, read);
      if (x.stopper) step("Push the second boat against it", x.stopper === "behind" ? "It comes from the side the aligned boat should stand on." : "It goes between this boat and the block line, pushed away from the line.", `It stops at ${A} ${partner(plan, x.stopper)} and is the aligned one.`);
      else step("Keep the cart or break it", "The boat stays on the same coordinate either way.");
    }
    return make("ol", { class: "steps" }, out);
  }
  function save(plan, tag, more) {
    const dl = (f, t) => [t, () => U.download(f, plan, tag)];
    return [make("button", { class: "btn main", type: "button", onclick: () => U.download("litematic", plan, tag) }, "Download .litematic"), U.menu("More", [dl("schem", "WorldEdit .schem"), dl("nbt", "Structure block .nbt"), dl("commands", "Commands .mcfunction"), ...(more || [])])];
  }
  root.Detail = { map, layers, levels, materials, meter, steps, partner, save, swatch, tint };
})(self);
