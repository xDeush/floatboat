document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const $ = id => document.getElementById(id), P = self.Physics, L = self.Plans, U = self.UI, D = self.Detail, make = U.make, W = [120, 64, 40];
  const LIST = [
    { id: "snow", name: "Floor and powder snow", line: "Smallest. Four columns, the boat stops after 4 ticks.", make: w => L.shortFloorFor(w.face, w.dir, w.lane, W[1], "snow"), why: ["The slime block sets the boat to exactly one block per tick, wherever it stood.", "The floor slows it so that it reaches the powder snow at the right moment. Snow lets it move once more, at nine tenths of its speed, and then stops it dead."] },
    { id: "web", name: "Floor and cobweb", line: "Five columns. Same idea, no bucket of snow.", make: w => L.shortFloorFor(w.face, w.dir, w.lane, W[1], "web"), why: ["The slime block sets the boat to exactly one block per tick, wherever it stood.", "After touching the cobweb the boat gets one last move at a quarter of its speed. That last move is short, so it is a fine adjustment."] },
    { id: "floor", name: "Floor only", line: "Six columns of ordinary blocks, ice and slime.", make: w => L.labFloorFor(w.face, w.dir, w.lane, W[1], w.dir), why: ["The slime block sets the boat to exactly one block per tick, wherever it stood.", "Every tick the speed is multiplied by the average slipperiness of the blocks under the boat, so the floor alone decides where it stops. Empty cells do not count towards the average."] },
    { id: "ghast", name: "Dried ghast", line: "Boat in a cart. The boat stays exact with or without the cart.", make: w => L.ghastFor(w.face, w.dir, w.lane, W[1]), why: ["A piston leaves a cart 0.01 past the block that pushed it. A cart is also a tiny bit wider than 0.98 because of rounding.", "A dried ghast is 13 sixteenths deep. Together that puts the front of the boat in the cart 9.5e−9 past the line."] },
    { id: "trapdoor", name: "Open trapdoor", line: "Boat in a cart as a stopper. A second boat stops against it.", stopper: "behind", make: w => L.trapdoorFor(w.face, w.dir, w.lane, W[1]), why: ["The trapdoor is 3 sixteenths deep and parks a helper boat one boat length past the line.", "A second boat pushed against the helper stops with its edge 9.5e−9 past the line. The helper stays, so you can repeat it with any boat."] },
    { id: "honey", name: "Honey block", line: "The same, with the stopper on the side you come from.", stopper: "front", make: w => L.honeyFor(w.face, w.dir, w.lane, W[1]), why: ["The piston gets a pulse that is too short, so the honey block carries the cart for half a block and comes back.", "The helper boat ends on the side you come from. The second boat goes between the helper and the line."] },
    { id: "machine", name: "Flying machine", line: "Works in lazy chunks, where boats do not move by themselves.", make: w => L.machineFor(w.face, w.dir, w.lane, W[1]), why: ["In a lazy chunk a boat only moves when a piston moves it. The machine carries it 25 blocks in steps of one.", "Every step rounds the position a little, always the same way. After 25 steps the edge is past the line by the last digits of the number. It depends on the distance from 0, and the finder shows it only where it works."] }
  ];
  const S = { b: LIST[0], push: "west" }, SIDES = ["north", "south", "west", "east"];
  const stage = new self.Stage($("stage"), { pad: [56, 40, 36, 36], el: 0.46 }); let plan, w, second, A;
  const player = stage.dead ? null : new self.Player(stage, { still: U.still, onState(q) {
    if (!plan) return; $("now").textContent = (q.along).toFixed(q.end ? 14 : 6).slice(0, 18); if (q.end) $("now").textContent = String(plan.end); $("phase").textContent = q.phase;
  } });
  if (player) $("bar").append(self.playBar(player)); else $("bar").remove();

  function results(id, side) {
    const all = self.LabResults.filter(r => r.build === id), here = all.filter(r => r.side === side), n = all.reduce((s, r) => s + r.measured.length, 0), ok = all.reduce((s, r) => s + r.measured.filter(v => v === r.predicted).length, 0);
    return { n, ok, here, sides: new Set(all.map(r => r.side)).size };
  }
  function show(first) {
    const side = SIDES.find(s => S.b.make(L.wallFace(W, s)).f.dir === S.push); w = L.wallFace(W, side); plan = S.b.make(w); A = plan.f.x ? "X" : "Z"; second = S.b.stopper ? D.partner(plan, S.b.stopper) : undefined;
    const v = second === undefined ? plan.end : second, past = P.overlap(v, w.dir, w.face), r = results(S.b.id, side), row = (k, t) => make("div", null, make("dt", null, k), make("dd", null, t));
    for (const b of $("list").querySelectorAll("input")) b.checked = b.value === S.b.id; for (const b of document.querySelectorAll('input[name="push"]')) b.checked = b.value === S.push;
    $("name").textContent = S.b.name; $("now-l").textContent = (S.b.stopper ? "Helper boat " : "Boat ") + A;
    $("why").replaceChildren(...S.b.why.map(t => make("p", null, t)));
    $("facts").replaceChildren(...[row(S.b.stopper ? "Helper boat stops at" : "Boat stops at", `${A} ${plan.end}`), S.b.stopper ? row("Second boat stops at", `${A} ${second}`) : null, row("Float aligned", `with ${A} ${w.face}, by ${U.sci(past)}`), row("Size", plan.size.join(" × ")), row("Blocks", String(plan.materials.reduce((s, m) => s + m.n, 0))), row("Takes", plan.kind === "machine" ? "13 s" : plan.run && plan.run.ticks ? (plan.run.ticks / 20).toFixed(1) + " s" : "0.1 s"), row("Measured in game", r.n ? `${r.ok} of ${r.n} exact` : "not yet")].filter(Boolean));
    $("tested").textContent = r.n ? `Predicted to the last digit in ${r.ok} of ${r.n} runs, in ${r.sides} directions.` : "";
    $("open").href = "finder.html#" + new URLSearchParams({ mode: S.b.stopper || S.b.id === "ghast" ? "cart" : "floor", aim: "wall", block: W.join(","), side, build: S.b.id === "floor" ? "ready-" + plan.f.dir : S.b.id }).toString().replace(/%2C/g, ",");
    $("layers").replaceChildren(D.layers(plan), D.materials(plan)); $("get").replaceChildren(...D.save(plan, S.b.id));
    if (player) { player.load(plan, { face: second === undefined ? undefined : w.face, second, drop: !first || !U.still }); stage.size(); if (U.still) player.seek(player.time.settle + 40); else player.play(true); }
    history.replaceState(null, "", `#build=${S.b.id}&push=${S.push}`);
  }
  function load() { const q = new URLSearchParams(location.hash.slice(1)); S.b = LIST.find(b => b.id === q.get("build")) || S.b; if (SIDES.includes(q.get("push"))) S.push = q.get("push"); else if (SIDES.includes(q.get("side"))) S.push = S.b.make(L.wallFace(W, q.get("side"))).f.dir; }
  $("list").append(...LIST.map(b => make("label", { class: "pick" }, make("input", { type: "radio", name: "build", value: b.id, onchange: () => { S.b = b; show(); } }), make("span", null, make("strong", null, b.name), make("span", null, b.line)))));
  for (const r of document.querySelectorAll('input[name="push"]')) r.addEventListener("change", () => { S.push = r.value; show(); });
  $("reset").addEventListener("click", () => stage.home && stage.home());
  addEventListener("keydown", e => { if (!player || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY|A)$/.test(e.target.tagName)) return; if (e.key === " ") { e.preventDefault(); player.play(!player.playing); } else if (e.key === ",") player.step(-1); else if (e.key === ".") player.step(1); });
  addEventListener("hashchange", () => { load(); show(); }); U.onTheme(() => { if (!stage.dead) stage.theme(); });
  load(); show(true); self.floatboat = { stage, player, S, LIST, show };
});
