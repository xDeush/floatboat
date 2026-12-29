(function (root, factory) {
  const api = typeof module === "object" && module.exports
    ? factory(require("./physics.js"), require("./floor.js"))
    : factory(root.Physics, root.Floor);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Plans = api;
})(typeof self !== "undefined" ? self : this, function (P, F) {
  "use strict";
  const HALF = 0.6875;
  const LAB_FLOORS = {
    east: { front: "I.L .I. LSI .I. SSI SSS", rear: "..I .SL SSI SII LSL .IB" },
    west: { front: "S.S SIL .SI LSB .SS SSS", rear: "I.I SSI III SSI SSS SSS" },
    south: { front: "..S III .SS LSL SS. SSS", rear: "I.I SSI III ISS SSS SSS" },
    north: { front: "S.S SIL SI. LBS .SS SSS", rear: "I.I SSI III SSI SSS SSS" }
  };
  const FLOOR_BLOCK = { S: "light_gray_concrete", I: "packed_ice", B: "blue_ice", L: "slime_block" };
  const NAMES = {
    light_gray_concrete: "Light gray concrete", packed_ice: "Packed ice", blue_ice: "Blue ice", slime_block: "Slime block",
    sticky_piston: "Sticky piston", furnace: "Furnace", stone_button: "Stone button", rail: "Rail",
    dried_ghast: "Dried ghast", oak_trapdoor: "Oak trapdoor", cobweb: "Cobweb", powder_snow: "Powder snow", glass_pane: "Glass pane", iron_chain: "Iron chain",
    oak_fence: "Oak fence", cobblestone_wall: "Cobblestone wall", honey_block: "Honey block",
    redstone_block: "Block of redstone", repeater: "Repeater", observer: "Observer", lever: "Lever",
    redstone_wire: "Redstone dust", redstone_wall_torch: "Redstone torch", smooth_quartz_stairs: "Smooth quartz stairs", mud: "Mud"
  };
  const HEADS = {
    3: { id: "oak_trapdoor", label: "open trapdoor" },
    9: { id: "glass_pane", label: "glass pane" },
    9.5: { id: "iron_chain", label: "upright chain" },
    10: { id: "oak_fence", label: "fence post" },
    12: { id: "cobblestone_wall", label: "wall post" },
    13: { id: "dried_ghast", label: "dried ghast" },
    15: { id: "honey_block", label: "honey block" }
  };

  function frame(dir, col0, lane, y) {
    const d = P.DIRS[dir], x = d.axis === "x";
    const side = x ? ["south", "north"] : ["east", "west"];
    const base = d.sg > 0 ? col0 : col0 + 1;
    const f = { dir, x, sg: d.sg, col0, lane, y, base, back: P.OPP[dir], right: side[0], left: side[1] };
    f.cell = (u, h, w) => x ? [col0 + d.sg * u, y + h, lane + w] : [lane + w, y + h, col0 + d.sg * u];
    f.along = u => base + d.sg * u;
    f.point = (u, h, w) => x ? [base + d.sg * u, y + h, lane + 0.5 + w] : [lane + 0.5 + w, y + h, base + d.sg * u];
    return f;
  }

  function builder(f) {
    const blocks = new Map();
    const put = (u, h, w, id, props, tag) => {
      const c = f.cell(u, h, w);
      blocks.set(c.join(","), { pos: c, u, h, w, id, props: props || {}, tag });
    };
    return { blocks, put };
  }

  function finish(plan, b, last) {
    for (const [u, h, w] of last || []) b.blocks.get(plan.f.cell(u, h, w).join(",")).last = true;
    const list = [...b.blocks.values()], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const q of list) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q.pos[i]); hi[i] = Math.max(hi[i], q.pos[i]); }
    const count = new Map();
    for (const q of list) if (q.id !== "air" && q.id !== "piston_head") count.set(q.id, (count.get(q.id) || 0) + 1);
    plan.blocks = list; plan.lo = lo; plan.hi = hi; plan.size = hi.map((v, i) => v - lo[i] + 1);
    plan.last = list.filter(q => q.last).map(q => ({ pos: q.pos, name: NAMES[q.id] }));
    plan.materials = [...count].map(([id, n]) => ({ id, name: NAMES[id] || id, n })).sort((p, q) => q.n - p.n);
    return plan;
  }

  const vec = (f, along, side, y) => f.x ? [along, y, side] : [side, y, along];

  function floorPlan(o) {
    const cols = typeof o.cols === "string" ? F.parse(o.cols) : o.cols;
    const stop = o.stop || (typeof o.cols === "string" ? F.parseStop(o.cols) : null);
    const f = frame(o.dir, o.col0, o.lane, o.y), b = builder(f);
    const plain = o.plain || "light_gray_concrete";
    const n = cols.length;
    for (let u = -1; u < n; u++) for (let w = -1; w <= 1; w++) b.put(u, 0, w, "air");
    cols.forEach((c, u) => c.forEach((q, r) => {
      const s = F.SYM[q];
      if (s === ".") b.put(u, -1, r - 1, "air", null, "hole");
      else b.put(u, -1, r - 1, s === "S" ? plain : FLOOR_BLOCK[s], null, "floor");
    }));
    b.put(-1, -1, 0, "air", null, "hole");
    if (stop) b.put(stop.at, 0, 0, stop.kind === "web" ? "cobweb" : "powder_snow", null, "stop");
    b.put(-1, 0, 0, "slime_block", null, "head");
    b.put(-2, 0, 0, "sticky_piston", { facing: f.dir, extended: "false" }, "piston");
    b.put(-3, 0, 0, "light_gray_concrete");
    b.put(-3, 1, 0, "stone_button", { face: "floor", facing: f.dir, powered: "false" }, "button");
    const r = F.run(cols, o.dir, f.base, o.lane, { rear: 0.25, stop });
    const plan = {
      kind: "floor", f, cols, stop, code: F.format(cols, stop), run: r, end: r.end, pulls: cols[0][1] !== 0,
      start: { u: 0.25 + HALF, uMin: HALF, uMax: HALF + 0.5, wMax: 0.18 },
      boat: vec(f, r.end, o.lane + 0.5, o.y)
    };
    return finish(plan, b);
  }

  function cartPlan(o) {
    const f = frame(o.dir, o.cell, o.lane, o.y), b = builder(f), px = o.px, head = HEADS[px];
    const ax = f.x ? ["north", "south"] : ["east", "west"];
    const none = { waterlogged: "false" };
    const props = {
      3: { facing: f.dir, open: "true", half: "bottom", powered: "false", waterlogged: "false" },
      9: { north: "false", south: "false", east: "false", west: "false", waterlogged: "false", [f.back]: "true" },
      9.5: { axis: "y", waterlogged: "false" },
      10: { north: "false", south: "false", east: "false", west: "false", waterlogged: "false", [f.back]: "true" },
      12: { north: "none", south: "none", east: "none", west: "none", up: "true", waterlogged: "false", [f.back]: "low" },
      13: { facing: f.back, hydration: "0", waterlogged: "false" },
      15: {}
    }[px];
    for (let u = -3; u <= 2; u++) for (let w = -1; w <= 1; w++) b.put(u, -1, w, px === 15 && w === 0 && u === -1 ? "air" : px === 15 && w === 0 && u === 0 ? "slime_block" : "light_gray_concrete");
    for (let u = -1; u <= 1; u++) for (let w = -1; w <= 1; w++) b.put(u, 0, w, "air");
    b.put(-1, 0, 0, head.id, props, "head");
    b.put(-2, 0, 0, "sticky_piston", { facing: f.dir, extended: "false" }, "piston");
    b.put(-3, 0, 0, "light_gray_concrete");
    b.put(-3, 1, 0, "stone_button", { face: "floor", facing: f.dir, powered: "false" }, "button");
    b.put(0, 0, 0, "rail", { shape: f.x ? "north_south" : "east_west", waterlogged: "false" }, "rail");
    const face = f.sg > 0 ? px / 16 : 1 - px / 16;
    const start = f.along(0.5), pushes = P.pistonPush(start, P.CART, f.dir, o.cell, face);
    const plan = { kind: "cart", f, px, head, start: { u: 0.5 }, pushes, end: pushes[1],
      win: startWindow(u => P.pistonPush(f.along(u), P.CART, f.dir, o.cell, face)[1], 0.5, pushes[1]), boat: vec(f, pushes[1], o.lane + 0.5, o.y) };
    return finish(plan, b);
  }

  function startWindow(go, u0, end) {
    const ok = u => Math.abs(go(u) - end) < 1e-9;
    let a = u0, b = u0;
    while (a > u0 - 1 && ok(a - 0.01)) a -= 0.01;
    while (b < u0 + 1 && ok(b + 0.01)) b += 0.01;
    return [a, b];
  }

  function honeyPlan(o) {
    const f = frame(o.dir, o.cell, o.lane, o.y), b = builder(f);
    for (let u = -7; u <= -1; u++) for (let w = -1; w <= 1; w++) b.put(u, -1, w, w === 0 && u === -4 ? "air" : w === 0 && u === -3 ? "slime_block" : "light_gray_concrete");
    for (let w = -5; w <= -2; w++) b.put(-6, -1, w, "light_gray_concrete");
    for (let u = -4; u <= -2; u++) for (let w = -1; w <= 1; w++) b.put(u, 0, w, "air");
    b.put(-4, 0, 0, "honey_block", null, "head");
    b.put(-5, 0, 0, "sticky_piston", { facing: f.dir, extended: "false" }, "piston");
    b.put(-6, 0, -1, "redstone_block", null, "kick");
    b.put(-6, 0, -2, "sticky_piston", { facing: f.right, extended: "false" }, "kicker");
    b.put(-6, 0, -3, "repeater", { facing: f.left, delay: "2", locked: "false", powered: "false" });
    b.put(-6, 0, -4, "observer", { facing: f.left, powered: "false" });
    b.put(-6, 0, -5, "lever", { face: "floor", facing: f.dir, powered: "false" }, "button");
    b.put(-3, 0, 0, "rail", { shape: f.x ? "north_south" : "east_west", waterlogged: "false" }, "rail");
    const start = f.along(-2.5), h = P.half(P.CART);
    const go = u => P.pushHalf(f.along(u), h, f.sg, f.sg > 0 ? o.cell - 3 : o.cell + 3, f.sg > 0 ? 15 / 16 : 1 / 16, 0);
    const end = go(-2.5);
    const plan = { kind: "honey", f, px: 15, head: HEADS[15], start: { u: -2.5 }, win: startWindow(go, -2.5, end), pushes: [end], end, boat: vec(f, end, o.lane + 0.5, o.y) };
    return finish(plan, b, [[-4, 0, 0]]);
  }

  function machinePlan(o) {
    const f = frame(o.dir, o.cell, o.lane, o.y), b = builder(f), d = f.dir, k = f.back, r = f.right, l = f.left;
    const st = "light_gray_concrete";
    for (let u = -2; u < 5; u++) for (const w of [-4, -3, -2]) b.put(u, -1, w, st);
    for (const u of [-2, -1]) for (let w = -1; w <= 2; w++) b.put(u, -1, w, st);
    for (let u = 2; u <= 30; u++) for (let w = -1; w <= 1; w++) b.put(u, -1, w, "mud");
    b.put(-2, 0, -4, st);
    b.put(-2, 1, -4, "oak_button", { face: "floor", facing: d, powered: "false" }, "button");
    b.put(-1, 0, -4, "repeater", { facing: k, delay: "4", locked: "false", powered: "false" });
    b.put(0, 0, -4, "repeater", { facing: k, delay: "3", locked: "false", powered: "false" });
    b.put(1, 0, -4, "redstone_wire"); b.put(2, 0, -4, "redstone_wire");
    b.put(3, 0, -4, st); b.put(4, 0, -4, "redstone_wall_torch", { facing: d, lit: "true" });
    for (let w = -3; w < 3; w++) b.put(-2, 0, w, "redstone_wire");
    b.put(-1, 0, 2, st); b.put(0, 1, 2, "furnace", { facing: k, lit: "false" }); b.put(-1, 1, 2, "redstone_wire"); b.put(0, 2, 2, "redstone_wire");
    b.put(4, 0, -3, "sticky_piston", { facing: r, extended: "true" });
    b.put(4, 0, -2, "piston_head", { facing: r, type: "sticky", short: "false" });
    b.put(4, 0, -1, "smooth_quartz_stairs", { facing: d, half: "top", shape: "straight", waterlogged: "false" }, "reset");
    b.put(-1, 2, 1, "furnace", { facing: k, lit: "false" }); b.put(29, 2, 0, "furnace", { facing: k, lit: "false" }); b.put(28, 1, -1, "furnace", { facing: k, lit: "false" });
    b.put(0, 1, 0, "sticky_piston", { facing: d, extended: "false" }, "engine");
    b.put(0, 1, 1, "slime_block", null, "engine"); b.put(1, 1, 0, "slime_block", null, "engine");
    b.put(1, 1, 1, "sticky_piston", { facing: k, extended: "false" }, "engine");
    b.put(1, 0, 0, st, null, "engine");
    b.put(0, 2, 1, "observer", { facing: r, powered: "false" }, "engine");
    b.put(1, 2, 0, "observer", { facing: l, powered: "false" }, "engine");
    b.put(28, 2, -1, "stone_button", { face: "floor", facing: d, powered: "false" }, "return");
    let x = f.along(4.5) - f.sg * HALF;
    const trace = [x];
    for (let i = 0; i < 50; i++) { x += f.sg * 0.51; trace.push(x); }
    const w0 = o.lane - 4, w1 = o.lane + 2;
    const plan = {
      kind: "machine", f, trace, end: x, start: { u: 2.5 + HALF, uMin: 2.02 + HALF, uMax: 3.1 + HALF, wMax: 0.18 },
      chunkOk: Math.floor(w0 / 16) === Math.floor(w1 / 16), boat: vec(f, x, o.lane + 0.5, o.y)
    };
    return finish(plan, b, [[0, 1, 1], [1, 1, 0]]);
  }

  NAMES.oak_button = "Oak button";

  function wallFace(wall, side) {
    const d = P.DIRS[side], i = d.axis === "x" ? 0 : 2;
    return { axis: d.axis, face: wall[i] + (d.sg > 0 ? 1 : 0), dir: P.OPP[side], lane: wall[2 - i] };
  }

  function floatWindow(face, dir) {
    const sg = P.DIRS[dir].sg;
    const mid = face - sg * (HALF - 5e-8);
    return { mid, lo: mid - 5e-8, hi: mid + 5e-8 };
  }

  function ghastFor(face, dir, lane, y) {
    const sg = P.DIRS[dir].sg;
    return cartPlan({ dir, cell: sg > 0 ? face - 2 : face + 1, lane, y, px: 13 });
  }
  function trapdoorFor(face, dir, lane, y) {
    return cartPlan({ dir, cell: P.DIRS[dir].sg > 0 ? face : face - 1, lane, y, px: 3 });
  }
  function honeyFor(face, dir, lane, y) {
    return honeyPlan({ dir, cell: P.DIRS[dir].sg > 0 ? face : face - 1, lane, y });
  }
  function machineFor(face, dir, lane, y) {
    return machinePlan({ dir, cell: P.DIRS[dir].sg > 0 ? face - 30 : face + 29, lane, y });
  }
  function labFloorFor(face, wallDir, lane, y, pushDir) {
    const front = wallDir === pushDir, cols = F.parse(LAB_FLOORS[pushDir][front ? "front" : "rear"]), sg = P.DIRS[pushDir].sg;
    const dist = Math.round(F.run(cols, pushDir, 0, 0).rear + (front ? 2 * HALF : 0));
    return floorPlan({ dir: pushDir, col0: sg > 0 ? face - dist : face + dist - 1, lane, y, cols });
  }

  const SHORT_FLOORS = {
    web: { east: "I.I LIL SSB SSS IIB web@4", west: "L.I LIL LB. IIL BBB web@4", south: "I.S ISB LS. LSB IBL web@4", north: "L.I LIL LB. LII BBB web@4" },
    snow: { east: "S.I .SL SSS SSS snow@3", west: "S.I .SL SSS SSS snow@3", south: "S.I LS. SSS SSS snow@3", north: "S.I LS. SSS SSS snow@3" }
  };
  function shortFloorFor(face, wallDir, lane, y, kind) {
    const dir = P.OPP[wallDir], sg = P.DIRS[dir].sg, code = SHORT_FLOORS[kind][dir], cols = F.parse(code), stop = F.parseStop(code);
    const dist = Math.round(F.run(cols, dir, 0, 0, { stop }).rear);
    return floorPlan({ dir, col0: sg > 0 ? face - dist : face + dist - 1, lane, y, cols, stop });
  }

  function parking(target, axis, lane, y, limit) {
    const out = [];
    for (const dir of axis === "x" ? ["east", "west"] : ["south", "north"]) {
      const sg = P.DIRS[dir].sg;
      for (const k of Object.keys(HEADS)) {
        const px = Number(k), n = Math.round(target - sg * (px / 16 + 0.5));
        const p = cartPlan({ dir, cell: sg > 0 ? n : n - 1, lane, y, px });
        out.push({ plan: p, err: p.end - target });
      }
    }
    out.sort((a, b) => Math.abs(a.err) - Math.abs(b.err));
    return out.slice(0, limit || 6);
  }

  return {
    HALF, LAB_FLOORS, FLOOR_BLOCK, NAMES, HEADS, frame, floorPlan, cartPlan, honeyPlan, machinePlan,
    wallFace, floatWindow, ghastFor, trapdoorFor, honeyFor, machineFor, labFloorFor, shortFloorFor, parking
  };
});
