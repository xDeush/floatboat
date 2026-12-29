document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const $ = id => document.getElementById(id), P = self.Physics, F = self.Floor, L = self.Plans, U = self.UI, DIRS = ["east", "south", "west", "north"];
  const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
  const pad = s => { const w = s.host.clientWidth, side = Math.max(24, w / 2 - 680); s.o.pad = w > 900 ? [side + 460, 92, Math.min(side, 120), 84] : [16, 176, 16, 34]; };
  const stage = new self.Stage($("stage"), { pad: [470, 60, 40, 60], el: 0.44, room: 4.1, fixed: true, still: U.still, resize: pad, name: "A boat is pushed over one floor after another" });
  if (stage.dead) { $("live").hidden = true; return; }
  let ran = 0, floats = 0, cur = null, counted = false, last = null;

  function random(dir) {
    for (let i = 0; i < 400; i++) {
      const n = 4 + rnd(3), cols = [];
      for (let u = 0; u < n; u++) { const c = [0, 1, 2].map(() => pick([0, 1, 1, 2, 3, 4])); c[1] = u ? pick([1, 1, 2, 3]) : 0; cols.push(c); }
      if (cols.some(c => !c.some(q => q))) continue;
      const base = rnd(400) - 200, r = F.run(cols, dir, base, rnd(60)); if (!r.ok || Math.ceil(r.rear + 1.375) !== n) continue;
      return { cols, dir, base, lane: rnd(60) };
    }
  }
  function next(first) {
    const known = ran % 3 !== 2, dir = first ? "east" : pick(DIRS.filter(d => d !== last)); last = dir; let plan, wall = null, face;
    if (known) {
      const w = [rnd(300) - 150, 64, rnd(300) - 150], q = L.wallFace(w, P.OPP[dir]), kind = ["snow", "floor", "web"][(ran - Math.floor(ran / 3)) % 3];
      plan = kind === "floor" ? L.labFloorFor(q.face, q.dir, q.lane, 64, q.dir) : L.shortFloorFor(q.face, q.dir, q.lane, 64, kind); const past = P.overlap(plan.end, q.dir, q.face);
      if (P.isFloat(past)) { wall = w; face = q.face; } cur = { plan, wall, side: P.OPP[dir], past };
    } else { const q = random(dir); plan = L.floorPlan({ dir: q.dir, col0: P.DIRS[q.dir].sg > 0 ? q.base : q.base - 1, lane: q.lane, y: 64, cols: q.cols }); cur = { plan, wall: null }; }
    counted = false; trail(plan.run.trace); player.load(plan, { wall, face, drop: true, bare: true, glide: !first, flip: !first && Math.random() < 0.5 });
    $("axis").textContent = "Boat " + (plan.f.x ? "X" : "Z");
    $("code").replaceChildren(U.floor(plan.cols, plan.stop));
    const h = wall ? { mode: "floor", aim: "wall", block: wall.join(","), side: cur.side } : { mode: "floor", aim: "exact", axis: plan.f.x ? "x" : "z", at: plan.end, lane: plan.f.lane, y: 64, floor: plan.code.replace(/ /g, "_"), dir: plan.f.dir };
    $("open").href = "finder.html#" + new URLSearchParams(h);
    player.play(!U.still); if (U.still) player.seek(player.time.settle + 30);
  }
  const W = 460, H = 110;
  const spot = (tr, i, v) => [(i / (tr.length - 1) * W).toFixed(1), (H - 6 - (v - tr[0]) / (tr[tr.length - 1] - tr[0]) * (H - 12)).toFixed(1)].join(" ");
  const trail = tr => $("goal").setAttribute("d", "M" + tr.map((v, i) => spot(tr, i, v)).join("L"));
  function graph(t) {
    const tr = player.time.trace, n = tr.length - 1, k = Math.max(0, Math.min(n, t - player.time.lead)), pt = (i, v) => spot(tr, i, v), d = ["M" + pt(0, tr[0])];
    for (let i = 1; i <= Math.floor(k); i++) d.push("L" + pt(i, tr[i]));
    const i = Math.floor(k), v = i >= n ? tr[n] : tr[i] + (tr[i + 1] - tr[i]) * (k - i), e = pt(k, v); d.push("L" + e);
    $("trace").setAttribute("d", d.join("")); $("head").setAttribute("d", `M${e}h.01`);
  }
  const player = new self.Player(stage, {
    labels: false, sway: [0.52, 0.26, 0.32], speed: 1.1, pause: 0.35, lead: 8, still: U.still,
    onState(q) {
      if (!cur) return; const s = String(q.end ? cur.plan.end : q.along); $("now").textContent = q.end ? s : q.along.toFixed(9);
      if (q.end && !counted) { counted = true; ran++; if (cur.wall) floats++; }
      $("tally").textContent = q.end ? (cur.wall ? `aligned, ${U.sci(cur.past)} past the line` : "stopped, no block line here") : q.phase.toLowerCase(); $("sum").textContent = `${ran} floor${ran === 1 ? "" : "s"} · ${floats} aligned`;
      graph(q.t);
    },
    onEnd() { if (!U.still) player.leave(() => next()); }
  });
  pad(stage); next(true); U.onTheme(() => stage.theme()); self.floatboat = { stage, player };
});
