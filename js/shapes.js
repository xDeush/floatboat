(function (root) {
  "use strict";
  const C = {
    light_gray_concrete: "--c-S", packed_ice: "--c-I", blue_ice: "--c-B", slime_block: "--c-L", mud: "#5b5560", planks: "#b7935c", plank2: "#8f6e40", dark: "#4d5a68", iron: "#a3afbb", red: "#d23b33", redoff: "#7c2a2a",
    bone: "#d5cec4", bone2: "#4a4650", honey: "#eda63a", quartz: "#e6e4df", cobble: "#7a8590", obs: "#56616e", white: "#f3f7fb", glass: "#bfe0f2", web: "#e8eef4"
  };
  const TEX = { [C.light_gray_concrete]: 4, [C.packed_ice]: 2, [C.blue_ice]: 2, [C.planks]: 3, [C.plank2]: 3, "--hull": 3, "--hull-in": 3, [C.white]: 4, "--target": 4, [C.cobble]: 5, [C.obs]: 5, [C.mud]: 5 };
  const p = v => v / 16;
  const full = (c, a, mode) => [[0, 16, 0, 16, 0, 16, c, a, mode]];
  function arms(props, facing, one, center) {
    const out = [...center];
    for (const d of ["north", "south", "east", "west"]) { const v = props[d]; if (v && v !== "false" && v !== "none") for (const q of one) out.push({ dir: d, q }); }
    return out;
  }
  const SHAPES = {
    light_gray_concrete: () => full(C.light_gray_concrete), packed_ice: () => full(C.packed_ice), blue_ice: () => full(C.blue_ice), mud: () => full(C.mud), redstone_block: () => full(C.red), powder_snow: () => full(C.white), drift: () => full(C.white, 0.42, 1), frame: () => full("--glass", 0.6, 2).map(q => [...q, 0.17]),
    slime_block: () => [[3, 13, 3, 13, 3, 13, C.slime_block, 0.8], [0, 16, 0, 16, 0, 16, C.slime_block, 0.5]],
    honey_block: () => [[3, 13, 2, 12, 3, 13, C.honey, 0.8], [1, 15, 0, 15, 1, 15, C.honey, 0.55]],
    furnace: () => [[0, 16, 0, 16, 0, 16, C.obs], [15.8, 16.2, 2, 7, 3, 13, C.dark], [15.8, 16.2, 10, 13, 3, 13, C.dark]], glass: () => full(C.glass, 0.16),
    cobweb: () => [[0, 16, 0, 16, 0, 16, C.web, 0.55, 2], [0.2, 15.8, 7.6, 8.4, 7.6, 8.4, C.web, 1, 0], [7.6, 8.4, 0.2, 15.8, 7.6, 8.4, C.web, 1, 0], [7.6, 8.4, 7.6, 8.4, 0.2, 15.8, C.web, 1, 0], [4, 12, 4, 12, 4, 12, C.web, 0.7, 2]],
    sticky_piston: () => [[0, 12, 0, 16, 0, 16, C.cobble]],
    piston_head: () => [[12, 16, 0, 16, 0, 16, C.planks], [-4, 12, 6, 10, 6, 10, C.plank2]],
    stone_button: () => [[6, 10, 0, 2, 5, 11, C.iron]], oak_button: () => [[6, 10, 0, 2, 5, 11, C.planks]],
    lever: () => [[4, 12, 0, 3, 5, 11, C.cobble], [7, 9, 3, 12, 7, 9, C.plank2]],
    repeater: () => [[0, 16, 0, 2, 0, 16, C.iron], [3, 5, 2, 6, 7, 9, C.red], [9, 11, 2, 6, 7, 9, C.red]],
    observer: () => [[0, 16, 0, 16, 0, 16, C.obs], [15.7, 16.2, 9, 12, 3, 13, C.dark], [-0.2, 0.2, 6, 10, 6, 10, C.red]],
    dried_ghast: () => [[3, 13, 0, 10, 3, 13, C.bone], [12.8, 13.15, 5, 7, 4.5, 6.5, C.bone2], [12.8, 13.15, 5, 7, 9.5, 11.5, C.bone2], [12.8, 13.15, 2.5, 3.6, 6.5, 9.5, C.bone2]],
    oak_trapdoor: () => [[0, 3, 0, 16, 0, 16, C.planks], [2.9, 3.2, 3, 13, 3, 13, C.plank2]],
    iron_chain: () => [[6.5, 9.5, 0, 16, 6.5, 9.5, C.iron]],
    smooth_quartz_stairs: () => [[0, 16, 8, 16, 0, 16, C.quartz], [8, 16, 0, 8, 0, 16, C.quartz]],
    redstone_wall_torch: () => [[0, 5, 5, 7, 7, 9, C.plank2], [4, 7, 7, 13, 7, 9, C.plank2], [3.5, 7.5, 12, 15, 6.5, 9.5, C.red]],
    glass_pane: b => arms(b.props, 0, [[8, 16, 0, 16, 7, 9, C.glass, 0.5]], [[7, 9, 0, 16, 7, 9, C.glass, 0.5]]),
    oak_fence: b => arms(b.props, 0, [[10, 16, 6, 9, 7, 9, C.planks], [10, 16, 12, 15, 7, 9, C.planks]], [[6, 10, 0, 16, 6, 10, C.planks]]),
    cobblestone_wall: b => arms(b.props, 0, [[12, 16, 0, 14, 5, 11, C.cobble]], [[4, 12, 0, 16, 4, 12, C.cobble]]),
    rail: b => {
      const long = b.props.shape === "north_south" ? "south" : "east", q = [[0, 16, 0.6, 1.4, 2, 4, C.iron], [0, 16, 0.6, 1.4, 12, 14, C.iron]];
      for (let i = 1; i < 16; i += 4) q.push([i, i + 2, 0, 0.7, 0.5, 15.5, C.plank2]); return q.map(v => ({ dir: long, q: v }));
    },
    redstone_wire: (b, near) => {
      const out = [[6, 10, 0, 0.6, 6, 10, C.red]]; for (const [d, x, z] of [["east", 1, 0], ["west", -1, 0], ["south", 0, 1], ["north", 0, -1]]) if ([0, 1, -1].some(y => { const n = near(x, y, z); return n && (n.id === "redstone_wire" || (y === 0 && /repeater|torch/.test(n.id))); })) out.push({ dir: d, q: [10, 16, 0, 0.6, 7, 9, C.red] }); return out;
    }
  };
  function orient(dir, q) {
    const [u0, u1, h0, h1, w0, w1] = q.slice(0, 6).map(p), s = [u1 - u0, h1 - h0, w1 - w0];
    if (dir === "west") return { lo: [1 - u1, h0, 1 - w1], size: [s[0], s[1], s[2]] };
    if (dir === "south") return { lo: [1 - w1, h0, u0], size: [s[2], s[1], s[0]] };
    if (dir === "north") return { lo: [w0, h0, 1 - u1], size: [s[2], s[1], s[0]] };
    return { lo: [u0, h0, w0], size: s };
  }
  function boxes(b, near, origin) {
    const f = SHAPES[b.id]; if (!f) return [];
    return f(b, near || (() => null)).map(q => { const d = q.dir || b.props.facing || "east", v = q.q || q, r = orient(d, v); r.lo = r.lo.map((n, i) => n + b.pos[i] - origin[i]); r.c = v[6]; r.tex = TEX[v[6]]; if (v[7] !== undefined) r.a = v[7]; if (v[8] !== undefined) r.mode = v[8]; if (v[9] !== undefined) r.fill = v[9]; return r; });
  }
  const turned = (dir, list) => list.map(q => { const r = orient(dir, q.map((v, i) => i === 0 || i === 1 || i === 4 || i === 5 ? v + 8 : v)); r.lo[0] -= 0.5; r.lo[2] -= 0.5; r.c = q[6]; r.tex = TEX[q[6]]; return r; });
  const slim = list => list.map(q => [q[0] * 0.985, q[1] * 0.985, q[2], q[3] * 0.99, q[4] * 0.985, q[5] * 0.985, q[6]]);
  const boat = dir => turned(dir, slim([[-14, 14, 0, 2, -7.8, 7.8, "--hull-in"], [-14, 14, 1, 8, -10, -8, "--hull"], [-14, 14, 1, 8, 8, 10, "--hull"], [-16, -14, 1, 8, -9, 9, "--hull"], [14, 16, 1, 8, -8, 8, "--hull"], [-6, 8, 7.4, 8.8, -13, -11.6, "--hull-in"], [-10, -6, 6.8, 9.4, -13.4, -11.2, "--hull-in"], [-6, 8, 7.4, 8.8, 11.6, 13, "--hull-in"], [-10, -6, 6.8, 9.4, 11.2, 13.4, "--hull-in"], [3, 4.4, 7, 8.6, -11.8, -9, "--hull-in"], [3, 4.4, 7, 8.6, 9, 11.8, "--hull-in"]]));
  const cart = dir => turned(dir, slim([[-8, 8, 0, 2, -7, 7, C.dark], [-10, 10, 1, 10, -8, -6, C.obs], [-10, 10, 1, 10, 6, 8, C.obs], [-10, -8, 1, 10, -6, 6, C.obs], [8, 10, 1, 10, -6, 6, C.obs]]));
  root.Shapes = { boxes, boat, cart, colors: C, orient, TEX };
})(self);
