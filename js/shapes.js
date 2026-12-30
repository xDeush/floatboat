(function (root) {
  "use strict";
  const M = root.Models, SIDE = { east: [0, 1, 0, 0], west: [1, -1, 0, 0], up: [2, 0, 1, 0], down: [3, 0, -1, 0], south: [4, 0, 0, 1], north: [5, 0, 0, -1] }, OPP = { east: "west", west: "east", north: "south", south: "north" };
  const SOLID = new Set(["light_gray_concrete", "packed_ice", "blue_ice", "mud", "redstone_block", "furnace"]), WIRE = "#4c0000", skins = new Map();
  const PLAIN = { frame: { c: "--glass", a: 0.6, mode: 2, fill: 0.17 } };

  function wire(near) {
    const at = {}, flat = ["north", "south", "east", "west"], is = (n, id) => n && n.id === id;
    for (const d of flat) {
      const [, x, , z] = SIDE[d], n = near(x, 0, z), roof = near(0, 1, 0), axis = n && (n.props.facing === d || n.props.facing === OPP[d]);
      at[d] = n && SOLID.has(n.id) && !(roof && SOLID.has(roof.id)) && is(near(x, 1, z), "redstone_wire") ? "up"
        : n && (n.id === "redstone_wire" || /torch|lever|redstone_block/.test(n.id) || (n.id === "repeater" && axis) || (n.id === "observer" && n.props.facing === d)) || (!(n && SOLID.has(n.id)) && is(near(x, -1, z), "redstone_wire")) ? "side" : "none";
    }
    const ns = at.north === "none" && at.south === "none", ew = at.east === "none" && at.west === "none";
    if (ns && !ew) for (const d of ["east", "west"]) if (at[d] === "none") at[d] = "side";
    if (ew && !ns) for (const d of ["north", "south"]) if (at[d] === "none") at[d] = "side";
    return at;
  }
  function state(b, near) {
    const p = b.id === "redstone_wire" ? wire(near) : b.id === "sticky_piston" ? { facing: b.props.facing, extended: "true" } : b.props;
    return b.id + "|" + Object.keys(p).sort().map(k => k + "=" + p[k]).join(",");
  }
  function skin(key, i, faces, rot, off) {
    const name = `${key}#${i}#${off || 0}`;
    if (!skins.has(name)) skins.set(name, { name, faces: faces.map((f, n) => f && !((off || 0) >> n & 1) ? M.faces[f - 1] : null), rot: rot && [...rot.slice(0, 4), ...rot.slice(4).map(v => v / 16)] });
    return skins.get(name);
  }
  function model(key, at, off) {
    const list = M.states[key]; if (!list) throw new Error("no model for " + key);
    return list.map(([q, faces, flags, rot], i) => {
      const whole = !rot && [0, 1, 2].every(k => q[k] === 0 && q[k + 3] === 16);
      const gap = flags & 1 && !whole ? 0.004 : 0;
      return { lo: [0, 1, 2].map(k => at[k] + q[k] / 16 + gap), size: [0, 1, 2].map(k => (q[k + 3] - q[k]) / 16 - gap * 2), skin: skin(key, i, faces, rot, whole ? off : 0), soft: (flags & 1) === 1, c: flags & 2 ? WIRE : [1, 1, 1], mode: whole && !(flags & 1) ? 1 : 0, id: key.split("|")[0] };
    });
  }
  function boxes(b, near, origin) {
    const at = b.pos.map((v, i) => v - origin[i]), look = near || (() => null);
    if (PLAIN[b.id]) return [Object.assign({ lo: at, size: [1, 1, 1], id: b.id }, PLAIN[b.id])];
    if (b.id === "drift") return model("powder_snow|", at).map(q => Object.assign(q, { a: 0.5, id: b.id }));
    let off = 0; if (b.id === "slime_block" || b.id === "honey_block") for (const d in SIDE) { const [n, x, y, z] = SIDE[d], o = look(x, y, z); if (o && (o.id === b.id || SOLID.has(o.id))) off |= 1 << n; }
    return model(state(b, look), at, off);
  }
  function head(facing, at) {
    const x = facing === "east" || facing === "west", back = facing === "east" || facing === "south", k = x ? 0 : 2;
    const [plate, long] = model(`piston_head|facing=${facing},short=false,type=sticky`, at), short = model(`piston_head|facing=${facing},short=true,type=sticky`, at)[1], s = 0.03125;
    long.size[k] += s; short.size[k] -= s; if (back) { long.lo[k] -= s; short.lo[k] += s; }
    return { plate, long, short };
  }
  const zero = [0, 0, 0], sides = (q, f, axes) => { for (const k of axes) { q.lo[k] *= f; q.size[k] *= f; } return q; }, along = dir => dir === "east" || dir === "west";
  const boat = dir => model("=boat|" + dir, zero).map((q, i) => i > 4 ? q : sides(q, i > 2 ? 0.99 : 1.012, [along(dir) ? 2 : 0])), cart = dir => model("=cart|" + (along(dir) ? "z" : "x"), zero).map(q => { q.lo[1] -= 0.004; return sides(q, 0.985, [0, 2]); });
  root.Shapes = { boxes, boat, cart, head, state, tones: M.tones };
  if (root.document) {
    const css = document.createElement("style"), [w, h] = M.size;
    css.textContent = `.tx{background-image:url(${M.sheet});background-size:calc(${w}px*var(--k,1)) calc(${h}px*var(--k,1));background-position:calc(var(--x)*var(--k,1)) calc(var(--y)*var(--k,1));image-rendering:pixelated}` + Object.entries(M.icons).map(([id, [x, y]]) => `.tx-${id}{--x:${-x}px;--y:${-y}px}`).join("");
    document.head.append(css);
  }
})(self);
