document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const $ = id => document.getElementById(id), P = self.Physics, F = self.Floor, L = self.Plans, U = self.UI, DIRS = ["east", "south", "west", "north"];
  const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
  const pad = s => { const w = s.host.clientWidth; s.o.pad = w > 900 ? [480, 60, w > 1100 ? 40 : 24, 60] : w > 720 ? [30, 90, 30, 300] : [10, 70, 10, 16]; };
  const stage = new self.Stage($("stage"), { pad: [470, 60, 40, 60], el: 0.52, resize: pad, name: "Live view of random floors pushing a boat" });
  if (stage.dead) { $("live").hidden = true; return; }
  let ran = 0, floats = 0, cur = null, counted = false, last = null;

  function random() {
    for (let i = 0; i < 400; i++) {
      const dir = pick(DIRS), n = 4 + rnd(3), cols = [];
      for (let u = 0; u < n; u++) { const c = [0, 1, 2].map(() => pick([0, 1, 1, 2, 3, 4])); c[1] = u ? pick([1, 1, 2, 3]) : 0; cols.push(c); }
      if (cols.some(c => !c.some(q => q))) continue;
      const base = rnd(400) - 200, r = F.run(cols, dir, base, rnd(60)); if (!r.ok || Math.ceil(r.rear + 1.375) !== n) continue;
      return { cols, dir, base, lane: rnd(60) };
    }
  }
  function next() {
    const known = ran % 2 === 0; let plan, wall = null, face;
    if (known) {
      let dir = pick(DIRS); if (dir === last) dir = P.OPP[dir]; const w = [rnd(300) - 150, 64, rnd(300) - 150], q = L.wallFace(w, dir);
      const kind = ran % 4 ? "floor" : pick(["snow", "web"]); plan = kind === "floor" ? L.labFloorFor(q.face, q.dir, q.lane, 64, q.dir) : L.shortFloorFor(q.face, q.dir, q.lane, 64, kind); wall = w; face = q.face; if (!P.isFloat(P.overlap(plan.end, q.dir, q.face))) wall = null; cur = { plan, wall, side: dir, past: P.overlap(plan.end, q.dir, q.face) };
    } else { const q = random(); plan = L.floorPlan({ dir: q.dir, col0: P.DIRS[q.dir].sg > 0 ? q.base : q.base - 1, lane: q.lane, y: 64, cols: q.cols }); cur = { plan, wall: null }; }
    last = plan.f.dir; counted = false; player.load(plan, { wall, face, drop: true, keep: stage.touched || stage.held });
    $("axis").textContent = "Boat " + (plan.f.x ? "X" : "Z");
    $("code").replaceChildren(U.floor(plan.cols, plan.stop));
    const h = wall ? { mode: "floor", aim: "wall", block: wall.join(","), side: cur.side } : { mode: "floor", aim: "exact", axis: plan.f.x ? "x" : "z", at: plan.end, lane: plan.f.lane, y: 64, floor: plan.code.replace(/ /g, "_"), dir: plan.f.dir };
    $("open").href = "finder.html#" + new URLSearchParams(h);
    player.play(!U.still); if (U.still) player.seek(player.time.settle + 10);
  }
  const W = 340, H = 64;
  function graph(t) {
    const tr = player.time.trace, n = tr.length - 1, a = tr[0], b = tr[n], k = Math.max(0, Math.min(n, t - player.time.lead)), pt = (i, v) => [(i / n * W).toFixed(1), (H - 4 - (v - a) / (b - a) * (H - 8)).toFixed(1)].join(" "), d = ["M" + pt(0, a)];
    for (let i = 1; i <= Math.floor(k); i++) d.push("L" + pt(i, tr[i]));
    const i = Math.floor(k), v = i >= n ? b : tr[i] + (tr[i + 1] - tr[i]) * (k - i), e = pt(k, v); d.push("L" + e);
    $("trace").setAttribute("d", d.join("")); $("goal").setAttribute("y1", H - 4 - (H - 8)); $("goal").setAttribute("y2", H - 4 - (H - 8)); const [x, y] = e.split(" "); $("head").setAttribute("cx", x); $("head").setAttribute("cy", y);
  }
  const player = new self.Player(stage, {
    labels: false, spin: 0.09, speed: 1.15, pause: 1.1, az: 0.35, still: U.still,
    onState(q) {
      if (!cur) return; const s = String(q.end ? cur.plan.end : q.along); $("now").textContent = q.end ? s : q.along.toFixed(9);
      if (q.end && !counted) { counted = true; ran++; if (cur.wall) floats++; }
      $("tally").textContent = q.end ? (cur.wall ? `aligned, ${U.sci(cur.past)} past the line` : "stopped, no block line here") : q.phase.toLowerCase(); $("sum").textContent = `${ran} floor${ran === 1 ? "" : "s"} · ${floats} aligned`;
      graph(q.t);
    },
    onEnd() { if (U.still || stage.held) return; stage.cv.style.opacity = 0; setTimeout(() => { next(); stage.cv.style.opacity = 1; }, 380); }
  });
  stage.cv.style.transition = "opacity .35s"; pad(stage); next(); U.onTheme(() => stage.theme()); self.floatboat = { stage, player };
});
