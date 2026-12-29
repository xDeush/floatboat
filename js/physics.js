(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Physics = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const f = Math.fround;
  const EPS = 1e-7;
  const BOAT = f(1.375), CART = f(0.98);
  const half = w => f(f(w) / f(2));
  const DIRS = {
    east: { axis: "x", sg: 1, dx: 1, dz: 0 },
    west: { axis: "x", sg: -1, dx: -1, dz: 0 },
    south: { axis: "z", sg: 1, dx: 0, dz: 1 },
    north: { axis: "z", sg: -1, dx: 0, dz: -1 }
  };
  const OPP = { east: "west", west: "east", south: "north", north: "south", up: "down", down: "up" };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function limitPiston(amount) {
    const v = clamp(amount + 0, -0.51, 0.51) - 0;
    return Math.abs(v) <= f(1e-5) ? 0 : v;
  }

  function stop(pos, h, move, face) {
    if (move > 0) {
      const d = face - (pos + h);
      return d >= -EPS ? Math.min(move, d) : move;
    }
    const d = face - (pos - h);
    return d <= EPS ? Math.max(move, d) : move;
  }

  function pushHalf(pos, h, sg, cell, faceLocal, half2, stopper) {
    const off = (half2 === 0 ? -1 : -0.5);
    const face = faceLocal + (cell + off * sg);
    const lo = sg > 0 ? face + 0 : face + -0.5, hi = sg > 0 ? face + 0.5 : face + 0;
    const mn = pos - h, mx = pos + h;
    if (!(lo < mx && hi > mn)) return pos;
    let delta = sg > 0 ? hi - mn : mx - lo;
    if (delta <= 0) return pos;
    delta = Math.min(delta, 0.5) + 0.01;
    let mv = limitPiston(delta * sg);
    if (stopper !== undefined && stopper !== null) mv = stop(pos, h, mv, stopper);
    if (mv * mv <= EPS && Math.abs(delta) > 1e-3 && mv !== 0) return pos;
    return pos + mv;
  }

  function pistonPush(pos, width, dir, cell, faceLocal, stopper) {
    const h = half(width), sg = DIRS[dir].sg;
    const a = pushHalf(pos, h, sg, cell, faceLocal, 0, stopper);
    const b = pushHalf(a, h, sg, cell, faceLocal, 1, stopper);
    return [a, b];
  }

  function edges(pos, width) {
    const h = half(width === undefined ? BOAT : width);
    return { lo: pos - h, hi: pos + h };
  }

  function overlap(pos, dir, face, width) {
    const e = edges(pos, width);
    return DIRS[dir].sg > 0 ? e.hi - face : face - e.lo;
  }

  const isFloat = o => o > 0 && o < EPS;

  function ulp(x) {
    const b = new Float64Array([Math.abs(x)]), i = new BigInt64Array(b.buffer);
    const lo = b[0]; i[0] += 1n;
    return b[0] - lo;
  }

  function verdict(pos, width) {
    const e = edges(pos, width), out = [];
    for (const [side, edge, sg] of [["lo", e.lo, -1], ["hi", e.hi, 1]]) {
      const n = Math.round(edge), past = (edge - n) * sg;
      let kind;
      if (past === 0) kind = "touch";
      else if (past > 0 && past < EPS) kind = "float";
      else if (past < 0 && past > -1e-4) kind = "gap";
      else if (past > 0 && past < 1e-4) kind = "deep";
      else kind = "free";
      out.push({ side, sg, edge, boundary: n, past, kind });
    }
    return out;
  }

  function restAgainst(stopperPos, from, width) {
    const h = half(width === undefined ? BOAT : width), s = edges(stopperPos);
    const face = from > 0 ? s.hi : s.lo, sg = -from;
    let x = face + from * (h + 0.3);
    const mv = stop(x, h, sg * 0.51, face);
    return x + mv;
  }

  function parsePos(text) {
    const m = String(text).replace(/−/g, "-").match(/-?\d+(?:[.,]\d+)?(?:[eE][-+]?\d+)?/g);
    if (!m) return null;
    let raw = String(text).replace(/−/g, "-");
    const br = raw.match(/\[([^\]]*)\]/);
    if (br) raw = br[1];
    const nums = (raw.match(/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g) || []).map(Number);
    return nums.length ? nums : null;
  }

  return { f, EPS, BOAT, CART, half, DIRS, OPP, pushHalf, pistonPush, stop, edges, overlap, isFloat, ulp, verdict, restAgainst, parsePos };
});
