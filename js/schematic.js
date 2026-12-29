(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Schematic = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const DATA_VERSION = 4903;
  const T = { byte: 1, short: 2, int: 3, long: 4, byteArray: 7, string: 8, list: 9, compound: 10, intArray: 11, longArray: 12 };
  const tag = (t, v) => ({ t, v });
  const int = v => tag(T.int, v), str = v => tag(T.string, v), long = v => tag(T.long, BigInt(v)), short = v => tag(T.short, v);
  const comp = o => tag(T.compound, o), list = (t, a) => tag(T.list, { t, a });
  const ints = a => list(T.int, a.map(int));

  class Out {
    constructor() { this.b = new Uint8Array(65536); this.v = new DataView(this.b.buffer); this.n = 0; }
    need(k) {
      if (this.n + k <= this.b.length) return;
      const g = new Uint8Array(Math.max(this.b.length * 2, this.n + k));
      g.set(this.b.subarray(0, this.n)); this.b = g; this.v = new DataView(g.buffer);
    }
    u8(x) { this.need(1); this.v.setUint8(this.n, x); this.n += 1; }
    i16(x) { this.need(2); this.v.setInt16(this.n, x); this.n += 2; }
    i32(x) { this.need(4); this.v.setInt32(this.n, x); this.n += 4; }
    i64(x) { this.need(8); this.v.setBigInt64(this.n, BigInt.asIntN(64, x)); this.n += 8; }
    raw(a) { this.need(a.length); this.b.set(a, this.n); this.n += a.length; }
    text(s) { const e = new TextEncoder().encode(s); this.i16(e.length); this.raw(e); }
    payload(q) {
      const v = q.v;
      switch (q.t) {
        case T.byte: this.u8(v); break;
        case T.short: this.i16(v); break;
        case T.int: this.i32(v); break;
        case T.long: this.i64(v); break;
        case T.string: this.text(v); break;
        case T.byteArray: this.i32(v.length); this.raw(v); break;
        case T.intArray: this.i32(v.length); for (const x of v) this.i32(x); break;
        case T.longArray: this.i32(v.length); for (const x of v) this.i64(x); break;
        case T.list: this.u8(v.a.length ? v.t : 0); this.i32(v.a.length); for (const x of v.a) this.payload(x); break;
        case T.compound: for (const k of Object.keys(v)) { this.u8(v[k].t); this.text(k); this.payload(v[k]); } this.u8(0); break;
      }
    }
  }

  function encode(name, rootTag) {
    const o = new Out();
    o.u8(T.compound); o.text(name); o.payload(rootTag);
    return o.b.slice(0, o.n);
  }

  async function gzip(bytes) {
    const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  const stateKey = b => {
    const k = Object.keys(b.props || {}).sort();
    return "minecraft:" + b.id + (k.length ? "[" + k.map(p => p + "=" + b.props[p]).join(",") + "]" : "");
  };
  function stateTag(b) {
    const o = { Name: str("minecraft:" + b.id) }, k = Object.keys(b.props || {}).sort();
    if (k.length) { const p = {}; for (const q of k) p[q] = str(String(b.props[q])); o.Properties = comp(p); }
    return comp(o);
  }

  function grid(plan) {
    const [sx, sy, sz] = plan.size, pal = [{ id: "air", props: {} }], seen = new Map([["minecraft:air", 0]]);
    const cells = new Uint16Array(sx * sy * sz);
    let solid = 0;
    for (const b of plan.blocks) {
      const k = stateKey(b);
      if (!seen.has(k)) { seen.set(k, pal.length); pal.push(b); }
      const x = b.pos[0] - plan.lo[0], y = b.pos[1] - plan.lo[1], z = b.pos[2] - plan.lo[2];
      cells[(y * sz + z) * sx + x] = seen.get(k);
      if (b.id !== "air") solid++;
    }
    return { sx, sy, sz, pal, cells, solid };
  }

  function structure(plan) {
    const pal = [], seen = new Map(), blocks = [];
    for (const b of plan.blocks) {
      const k = stateKey(b);
      if (!seen.has(k)) { seen.set(k, pal.length); pal.push(stateTag(b)); }
      blocks.push(comp({ pos: ints(b.pos.map((v, i) => v - plan.lo[i])), state: int(seen.get(k)) }));
    }
    return encode("", comp({
      DataVersion: int(DATA_VERSION), size: ints(plan.size),
      palette: list(T.compound, pal), blocks: list(T.compound, blocks), entities: list(T.compound, [])
    }));
  }

  function litematic(plan, name, description, now) {
    const g = grid(plan), bits = Math.max(2, 32 - Math.clz32(g.pal.length - 1)), total = g.cells.length;
    const words = new BigUint64Array(Math.ceil(total * bits / 64)), B = BigInt(bits);
    for (let i = 0; i < total; i++) {
      const at = BigInt(i) * B, w = Number(at >> 6n), s = at & 63n, v = BigInt(g.cells[i]);
      words[w] |= v << s;
      if (s + B > 64n) words[w + 1] |= v >> (64n - s);
    }
    const xyz = (x, y, z) => comp({ x: int(x), y: int(y), z: int(z) });
    const time = long(now === undefined ? Date.now() : now);
    return encode("", comp({
      MinecraftDataVersion: int(DATA_VERSION), Version: int(7), SubVersion: int(1),
      Metadata: comp({
        Name: str(name), Author: str("floatboat"), Description: str(description || ""),
        RegionCount: int(1), TotalBlocks: int(g.solid), TotalVolume: int(total),
        TimeCreated: time, TimeModified: time, EnclosingSize: xyz(g.sx, g.sy, g.sz)
      }),
      Regions: comp({
        [name]: comp({
          Position: xyz(0, 0, 0), Size: xyz(g.sx, g.sy, g.sz),
          BlockStatePalette: list(T.compound, g.pal.map(stateTag)),
          BlockStates: tag(T.longArray, words),
          Entities: list(T.compound, []), TileEntities: list(T.compound, []),
          PendingBlockTicks: list(T.compound, []), PendingFluidTicks: list(T.compound, [])
        })
      })
    }));
  }

  function sponge(plan) {
    const g = grid(plan), pal = {}, data = [];
    g.pal.forEach((b, i) => { pal[stateKey(b)] = int(i); });
    for (const v of g.cells) { let q = v; while (q > 127) { data.push(q & 127 | 128); q >>>= 7; } data.push(q); }
    return encode("Schematic", comp({
      Version: int(2), DataVersion: int(DATA_VERSION),
      Metadata: comp({ WEOffsetX: int(0), WEOffsetY: int(0), WEOffsetZ: int(0) }),
      Width: short(g.sx), Height: short(g.sy), Length: short(g.sz),
      Offset: tag(T.intArray, plan.lo),
      PaletteMax: int(g.pal.length), Palette: comp(pal),
      BlockData: tag(T.byteArray, Uint8Array.from(data)), BlockEntities: list(T.compound, [])
    }));
  }

  const commandState = b => stateKey(b).replace("minecraft:", "");
  function commands(plan) {
    const rank = b => (b.id === "air" ? 0 : b.h < 0 ? 1 : b.id === "stone_button" || b.id === "lever" || b.id === "oak_button" ? 3 : 2);
    return plan.blocks.slice().sort((a, b) => rank(a) - rank(b))
      .map(b => `setblock ${b.pos.join(" ")} ${commandState(b)}${b.id === "air" ? "" : " strict"}`);
  }

  async function build(format, plan, name, description) {
    if (format === "litematic") return gzip(litematic(plan, name, description));
    if (format === "schem") return gzip(sponge(plan));
    if (format === "nbt") return gzip(structure(plan));
    return new TextEncoder().encode(commands(plan).join("\n") + "\n");
  }

  return { DATA_VERSION, structure, litematic, sponge, commands, commandState, stateKey, gzip, build, grid };
});
