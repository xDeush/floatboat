"use strict";
const test = require("node:test"), assert = require("node:assert"), { read, P, F, L, DIRS } = require("./load.js");
const box = { Physics: P, Floor: F, Plans: L };
for (const f of ["js/scene.js", "js/models.js", "js/shapes.js", "js/player.js"]) new Function("self", read(f))(box);
const { Stage, Player } = box, W = [-105, 64, 73];

function stub() {
  const g = new Map();
  return { o: {}, drop: -1, held: false, group(name, boxes, o) { const v = Object.assign({ name, boxes, off: [0, 0, 0], show: true }, o); g.set(name, v); return v; }, get: n => g.get(n), all: () => [...g.values()], clear() { g.clear(); }, shadows() {}, label(l) { this.marks = l; }, request() {}, home() { this.homes = (this.homes || 0) + 1; } };
}
function boxes(s) {
  return s.all().filter(g => g.show).flatMap(g => g.boxes.map(q => ({ g: g.name, see: Stage.see(q), id: q.id, plain: q.mode === 0 && !q.skin, skin: q.skin, cell: q.skin ? q.skin.name.split("#")[0] : null, lo: q.lo.map((v, i) => v + g.off[i]), hi: q.lo.map((v, i) => v + g.off[i] + q.size[i]) })));
}
const eye = (s, az, el) => { const [lo, hi] = s.fitBox; return lo.map((v, i) => (v + hi[i]) / 2 + 16 * [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)][i]); };
const builds = side => {
  const w = L.wallFace(W, side), y = W[1];
  return { snow: L.shortFloorFor(w.face, w.dir, w.lane, y, "snow"), web: L.shortFloorFor(w.face, w.dir, w.lane, y, "web"), floor: L.labFloorFor(w.face, w.dir, w.lane, y, w.dir), ghast: L.ghastFor(w.face, w.dir, w.lane, y), trapdoor: L.trapdoorFor(w.face, w.dir, w.lane, y), honey: L.honeyFor(w.face, w.dir, w.lane, y), machine: L.machineFor(w.face, w.dir, w.lane, y), face: w.face };
};
const each = fn => { for (const side of DIRS) { const b = builds(side); for (const id in b) if (b[id] && b[id].blocks) { for (const bare of [false, true]) { const s = stub(), p = new Player(s, {}); p.load(b[id], { wall: W, face: b.face, bare }); fn(s, p, `${id} ${side}${bare ? " bare" : ""}`); } } } };

test("turning never moves the build: every corner stays in the free area at one distance", () => {
  for (const half of [[3.5, 1, 1.5], [20, 1.5, 3], [2, 3, 2]]) for (const el of [0.04, 0.3, 0.5, 1, 1.5]) {
    const tx = 0.4, ty = 0.25, d = Stage.reach(half, el, tx, ty), mid = Stage.spread(half, el, d).mid, r = Math.hypot(half[0], half[2]);
    for (let i = 0; i < 360; i++) for (const h of [-half[1], half[1]]) {
      const a = i * Math.PI / 180, x = r * Math.cos(a), b = r * Math.sin(a), w = d - (h * Math.sin(el) + b * Math.cos(el)), up = (h * Math.cos(el) - b * Math.sin(el)) / w - mid;
      assert.ok(w > 0 && Math.abs(x / w) < tx * 1.004 && Math.abs(up) < ty * 1.004, `${half} el ${el} at ${i}`);
    }
  }
});

test("see-through blocks are drawn from far to near from every side", () => {
  each((s, p, name) => {
    p.seek(p.time.settle); const list = boxes(s).filter(q => q.see);
    for (const el of [0.1, 0.5, 1.4]) for (let i = 0; i < 24; i++) {
      const e = eye(s, i * Math.PI / 12, el), out = Stage.order(list, e); assert.equal(new Set(out).size, list.length);
      for (let a = 0; a < out.length; a++) for (let b = a + 1; b < out.length; b++) assert.ok(Stage.before(out[a], out[b], e) <= 0, `${name}: ${out[a].g} drawn before ${out[b].g}`);
    }
  });
});

test("no two solid faces share a plane", () => {
  each((s, p, name) => {
    for (const t of [0, p.time.lead - 8, p.time.lead, ...[1, 1.5, 2, 3, 5, 6.5, 7, 14.5, 21].map(v => p.time.lead + v), p.time.settle, p.time.total]) {
      p.seek(t); const list = boxes(s);
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]; if ((a.see && b.see) || (a.plain && b.plain) || (a.skin && a.skin.rot) || (b.skin && b.skin.rot) || (a.cell && a.cell === b.cell && a.g === b.g)) continue;
        for (let k = 0; k < 3; k++) for (const e of ["lo", "hi"]) {
          const face = k * 2 + (e === "hi" ? 0 : 1); if ([a, b].some(q => q.skin && !q.skin.faces[face])) continue;
          if ((k === 1 && e === "lo") || Math.abs(a[e][k] - b[e][k]) > 5e-4) continue;
          let area = 1; for (let m = 0; m < 3; m++) if (m !== k) area *= Math.max(0, Math.min(a.hi[m], b.hi[m]) - Math.max(a.lo[m], b.lo[m]));
          if (area < 1e-4) continue;
          const at = a[e][k] + (e === "hi" ? 1e-3 : -1e-3), o = [0, 1, 2].filter(m => m !== k), c = o.map(m => (Math.max(a.lo[m], b.lo[m]) + Math.min(a.hi[m], b.hi[m])) / 2);
          const covered = list.some(q => !q.see && q !== a && q !== b && at > q.lo[k] && at < q.hi[k] && o.every((m, n) => c[n] > q.lo[m] && c[n] < q.hi[m]));
          assert.ok(covered, `${name} at ${t}: ${a.g} and ${b.g} on ${"xyz"[k]} ${e} [${a.lo.map(v => v.toFixed(3))}] [${b.lo.map(v => v.toFixed(3))}]`);
        }
      }
    }
  });
});

test("the rail is gone before the cart is pushed", () => {
  each((s, p, name) => { const r = s.get("rail"); if (!r || p.plan.kind === "floor" || p.plan.kind === "machine") return; p.seek(0); assert.equal(r.show, true, name); p.seek(p.time.lead); assert.equal(r.show, false, name); });
});

test("a view the visitor turned stays when the next floor loads", () => {
  const b = builds("west"), s = stub(), p = new Player(s, {}); p.load(b.snow, {}); assert.equal(s.homes, 1); p.load(b.web, { keep: true }); assert.equal(s.homes, 1);
  s.turn = 0.3; p.playing = true; for (let i = 0; i < 20; i++) p.tick(0.1); assert.equal(s.turn, 0.3);
});

test("on the home page the camera sways a little and never leaves its side of the build", () => {
  const b = builds("west"), s = stub(), p = new Player(s, { sway: [0.5, 0.25, 0.3] }), seen = [];
  for (const flip of [false, true]) { p.load(b.snow, { flip }); p.play(true); for (let i = 0; i < 600; i++) { p.playing = true; p.tick(0.05); seen.push(flip ? -s.turn : s.turn); } }
  assert.ok(Math.min(...seen) >= 0.2499 && Math.max(...seen) <= 0.7501); assert.ok(Math.max(...seen) - Math.min(...seen) > 0.4); assert.equal(s.homes, undefined);
});

test("blocks come in one at a time and the boat comes last", () => {
  each((s, p, name) => {
    const at = s.all().flatMap(g => g.boxes.filter(q => g.drop && q.delay !== undefined).map(q => q.delay)), times = [...new Set(at)].sort((a, b) => a - b), real = p.plan.blocks.filter(q => q.id !== "air").length;
    if (!at.length) return; assert.ok(times.length >= real * 0.8, `${name}: ${times.length} of ${real}`); assert.ok(times[times.length - 1] <= 1.06, name); assert.ok(p.ready > times[times.length - 1], name);
  });
});

test("a scene that leaves calls back once and then takes the next floor", () => {
  const b = builds("west"), s = stub(), p = new Player(s, {}); let n = 0; p.load(b.snow, { drop: true }); p.leave(() => { n++; p.load(b.web, { drop: true }); }); for (let i = 0; i < 30; i++) p.tick(0.05); assert.equal(n, 1); assert.equal(p.plan, b.web); assert.equal(s.out, -1);
});

test("every piston rod reaches from its base to its head and never sticks out behind", () => {
  each((s, p, name) => {
    if (/bare/.test(name)) return; const step = 0.25;
    for (let t = 0; t <= p.time.total; t += step) {
      p.seek(t); const list = boxes(s), rods = list.filter(q => /^(ram|kick|arm|lift|hold)[+-]$/.test(q.g)), pistons = p.plan.blocks.filter(b => b.id === "sticky_piston").length;
      assert.equal(rods.length, pistons, `${name} at ${t}: ${rods.length} rods for ${pistons} pistons`);
      for (const r of rods) {
        const size = r.hi.map((v, i) => v - r.lo[i]), k = size.indexOf(Math.max(...size)), side = [0, 1, 2].filter(i => i !== k), mid = side.map(i => (r.lo[i] + r.hi[i]) / 2);
        const near = ok => list.filter(q => ok(q) && side.every((i, n) => q.lo[i] < mid[n] && q.hi[i] > mid[n]) && q.lo[k] < r.hi[k] + 1e-6 && q.hi[k] > r.lo[k] - 1e-6);
        const base = near(q => q.id === "sticky_piston"), head = near(q => /^(ram|kick|arm|lift|hold)$/.test(q.g));
        assert.ok(base.length, `${name} at ${t}: ${r.g} does not reach its base`); assert.ok(head.length, `${name} at ${t}: ${r.g} does not reach its head`);
        assert.ok(base.some(b => r.lo[k] >= b.lo[k] - 1e-6 && r.lo[k] < b.hi[k] || r.hi[k] <= b.hi[k] + 1e-6 && r.hi[k] > b.lo[k]), `${name} at ${t}: ${r.g} sticks out behind its base`);
      }
    }
  });
});

const GAME = {
  snow: { ram: [[0, 0], [1, 0.5], [2, 1], [20, 1], [21, 0.5], [22, 0]] }, ghast: { ram: [[0, 0], [1, 0.5], [2, 1], [20, 1], [21, 0.5], [22, 0]] },
  honey: { kick: [[-3, 0], [-2, 0.5], [-1, 1], [1, 1], [2, 0.5], [3, 0]], ram: [[0, 0], [0.98, 0.49], [1, 1], [2, 0.5], [3, 0]], head: [[0, 0], [0.98, 0.49], [1, 1], [3, 1]] },
  machine: { front: [[0, 0], [1, 0.5], [2, 1], [10, 1], [12, 2], [262, 27], [300, 27]], back: [[0, 0], [6, 0], [7, 0.5], [8, 1], [16, 1], [18, 2], [268, 27], [300, 27]], arm: [[0, 0], [2, 1], [3, 0.5], [4, 0], [6, 0], [8, 1], [12, 2], [14, 1]], lift: [[0, 0], [2, 1], [4, 1], [5, 0.5], [6, 0], [8, 1], [12, 2], [16, 1]], hold: [[0, 0], [14, 0], [15, 1 / 2], [16, 1], [44, 1], [46, 0]] }
};
test("pistons move in the same ticks as in the game", () => {
  for (const side of DIRS) { const b = builds(side); for (const id in GAME) {
    const s = stub(), p = new Player(s, {}); p.load(b[id], { wall: W, face: b.face }); assert.equal(p.time.rate, 20, `${id} runs at 20 ticks a second`);
    for (const g in GAME[id]) for (const [t, v] of GAME[id][g]) { p.seek(p.time.lead + t); const o = s.get(g + (s.get(g) ? "" : "+")).off, d = Math.hypot(...o); assert.ok(Math.abs(d - v) < 1e-9, `${id} ${side} ${g} at tick ${t}: ${d}, the game has ${v}`); }
  } }
});
test("the home page and the first speed step play at game speed", () => {
  assert.ok(!/speed:\s*[\d.]+/.test(read("js/home.js")));
  const s = stub(), p = new Player(s, {}); p.load(builds("west").snow, { wall: W }); p.play(true); const t = p.t; p.tick(0.05); assert.ok(Math.abs(p.t - t - 1) < 1e-9);
});

test("every block has its model from the game and every face stays inside its own texture", () => {
  const { size, faces, states, icons } = box.Models, seen = new Set(); let n = 0;
  each((s, p) => { for (const q of s.all().flatMap(g => g.boxes)) if (q.skin) seen.add(q.skin); });
  for (const k of seen) for (const f of k.faces) if (f) { n++; const [u, v, a, b, c, d] = f, us = [u, u + a, u + c, u + a + c], vs = [v, v + b, v + d, v + b + d]; assert.ok(Math.min(...us) >= 8 && Math.min(...vs) >= 8 && Math.max(...us) <= size[0] - 8 && Math.max(...vs) <= size[1] - 8, k.name); }
  assert.ok(n > 300); assert.ok(faces.length > 300 && Object.keys(states).length > 80);
  for (const side of DIRS) { const b = builds(side); for (const id in b) if (b[id] && b[id].blocks) for (const q of b[id].blocks) if (q.id !== "air") assert.ok(icons[q.id], `no picture for ${q.id}`); }
});
test("the model file has every state the site can draw", () => {
  const out = require("child_process").execFileSync(process.execPath, [require("path").join(__dirname, "../tools/states.js")], { encoding: "utf8" }).trim().split("\n"); assert.ok(out.length > 80); for (const k of out) assert.ok(box.Models.states[k.trim()], k);
});
test("the boat stops with its edge on the line, and no block drops in", () => {
  for (const side of DIRS) {
    const b = builds(side), plan = b.snow, f = plan.f;
    const s = stub(), p = new Player(s, {}); p.load(plan, {}); assert.ok(Math.abs(p.line - (plan.end + f.sg * 0.6875)) < 1e-12, side); assert.ok(p.held, side); assert.ok(!s.get("solid") && !s.get("goal"), side);
    p.load(plan, { want: plan.end + 0.25 }); assert.ok(!p.held, `${side} misses the wanted position`); assert.ok(Math.abs(p.line - (plan.end + 0.25 + f.sg * 0.6875)) < 1e-12, side);
    p.load(plan, { wall: W, face: b.face }); assert.ok(s.get("goal") && !s.get("solid"), `${side} shows the typed block as an outline`);
  }
});
