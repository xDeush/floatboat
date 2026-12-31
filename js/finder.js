document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const $ = id => document.getElementById(id), P = self.Physics, F = self.Floor, L = self.Plans, U = self.UI, D = self.Detail, make = U.make, HALF = 0.6875, KEEP = 60;
  const S = { mode: "floor", aim: "exact", wall: [120, 64, 40], side: "west", axis: "x", value: 118.42209288896369, lane: 40, y: 64, push: "any", cols: 6, use: [0, 2, 3, 4, 5, 6] };
  const EXAMPLE = { at: 118.42209288896369, code: ".S. S.I SLS SSS ISI", dir: "east", base: 115 };
  const HINT = { 5: "Under a second. Lands within about 1e−8 of an exact position.", 6: "Ten to twenty seconds. Usually within 1e−9.", 7: "About a minute. Usually within 1e−11.", 8: "Runs until you stop it. Gets down to the last digit the game stores." };
  let fixed = [], found = [], own = [], open = null, goal = null, ran = false, drawAt = 0, detail = null, stage = null, player = null, view = null;

  const radio = (n, v) => { for (const r of document.querySelectorAll(`input[name="${n}"]`)) r.checked = r.value === String(v); };
  const ulp = v => P.ulp(v), W = n => n.toLocaleString("en-US");

  function read() {
    let ok = true; const bad = (id, b) => { $(id).setAttribute("aria-invalid", b ? "true" : "false"); if (b) ok = false; };
    if (S.aim === "wall") ["wx", "wy", "wz"].forEach((id, i) => { const v = Math.floor(U.num($(id).value)); bad(id, !isFinite(v) || Math.abs(v) > 3e7); S.wall[i] = v; });
    else { S.value = U.num($("value").value); S.lane = Math.floor(U.num($("lane").value)); S.y = Math.floor(U.num($("fy").value)); bad("value", !isFinite(S.value) || Math.abs(S.value) > 3e7); bad("lane", !isFinite(S.lane)); bad("fy", !isFinite(S.y)); }
    $("error").hidden = ok; $("find").disabled = !ok; return ok;
  }
  function target() {
    if (S.aim === "wall") { const w = L.wallFace(S.wall, S.side), q = L.floatWindow(w.face, w.dir); return { axis: w.axis, face: w.face, toward: w.dir, lane: w.lane, y: S.wall[1], mid: q.mid, lo: q.lo, hi: q.hi, wall: S.wall.slice() }; }
    return { axis: S.axis, lane: S.lane, y: S.y, mid: S.value, lo: S.value - 1e-6, hi: S.value + 1e-6 };
  }
  const pushes = g => { const all = g.axis === "x" ? ["east", "west"] : ["south", "north"]; return all.includes(S.push) ? [S.push] : all; };
  const machineOk = face => { const a = Math.abs(face); return [[16, 32], [64, 128], [2048, 16384], [32768, 65536], [131072, 2097152]].some(([p, q]) => a - 32 >= p && a + 1 < q); };

  function ready(g) {
    const out = [], add = (id, plan, name, more) => out.push(Object.assign({ id, plan, name, end: plan.end, size: 0, dir: plan.f.dir }, more));
    if (S.mode === "floor") {
      if (!g.wall) {
        if (g.axis === "x" && g.mid === EXAMPLE.at && pushes(g).includes(EXAMPLE.dir)) { const cols = F.parse(EXAMPLE.code); add("example", L.floorPlan({ dir: EXAMPLE.dir, col0: EXAMPLE.base, lane: g.lane, y: g.y, cols }), null, { cols, code: EXAMPLE.code, note: "example" }); }
        return out;
      }
      for (const d of [g.toward, P.OPP[g.toward]]) if (pushes(g).includes(d)) { const p = L.labFloorFor(g.face, g.toward, g.lane, g.y, d); add("ready-" + d, p, null, { cols: p.cols, code: p.code, note: "tested in game" }); }
      const short = (k, n, name) => { if (S.use.includes(n) && pushes(g).includes(P.OPP[g.toward])) { const p = L.shortFloorFor(g.face, g.toward, g.lane, g.y, k); add(k, p, null, { cols: p.cols, code: p.code, note: "tested in game, " + name }); } };
      short("snow", 6, "smallest"); short("web", 5, "no buckets"); out.sort((p, q) => (q.id === "snow") - (p.id === "snow"));
      const m = L.machineFor(g.face, g.toward, g.lane, g.y); if (machineOk(g.face) && P.isFloat(P.overlap(m.end, g.toward, g.face))) add("machine", m, "Flying machine", { note: "works in lazy chunks" });
    } else if (g.wall) {
      add("ghast", L.ghastFor(g.face, g.toward, g.lane, g.y), "Dried ghast", { note: "aligns this boat" });
      add("trapdoor", L.trapdoorFor(g.face, g.toward, g.lane, g.y), "Open trapdoor", { stopper: "behind", note: "second boat against it" });
      add("honey", L.honeyFor(g.face, g.toward, g.lane, g.y), "Honey block", { stopper: "front", note: "second boat against it" });
    } else L.parking(g.mid, g.axis, g.lane, g.y, 40).filter(q => pushes(g).includes(q.plan.f.dir)).slice(0, 8).forEach((q, i) => add("cart" + i, q.plan, q.plan.head.label[0].toUpperCase() + q.plan.head.label.slice(1)));
    return out;
  }
  const planOf = r => r.plan || (r.plan = L.floorPlan({ dir: r.dir, col0: P.DIRS[r.dir].sg > 0 ? r.base : r.base - 1, lane: r.lane, y: goal.y, cols: r.cols, stop: r.stop }));
  const edgeOf = r => r.stopper ? D.partner(planOf(r), r.stopper) : r.end;
  const floats = r => goal.wall ? P.isFloat(P.overlap(edgeOf(r), goal.toward, goal.face)) : false;

  function rows() { const have = new Set(fixed.map(r => r.dir + edgeOf(r))); return [...own, ...fixed, ...found.filter(r => !have.has(r.dir + edgeOf(r))).slice(0, KEEP)]; }
  function row(r, i) {
    const v = edgeOf(r), past = goal.wall ? P.overlap(v, goal.toward, goal.face) : v - goal.mid, p = r.plan, ticks = r.ticks || (p && p.run && p.run.ticks);
    const what = r.cols ? make("td", null, U.floor(r.cols, r.stop || (p && p.stop))) : make("td", null, make("strong", null, r.name));
    const ok = floats(r), state = goal.wall ? make("span", { class: "badge" + (ok ? "" : " no") }, ok ? "aligned" : "not aligned") : past === 0 ? make("span", { class: "badge" }, "exact") : Math.abs(past) <= ulp(goal.mid) ? make("span", { class: "badge" }, "last digit") : null;
    const b = make("button", { class: "btn sm", type: "button", "aria-expanded": r === open ? "true" : "false" }, r === open ? "Close" : "Open");
    const tr = make("tr", { class: "r" + (r === open ? " open" : "") }, make("td", { class: "mono muted opt" }, String(i + 1)), what, make("td", { class: "opt" }, r.dir), make("td", { class: "mono" }, U.digits(v, goal.wall ? undefined : goal.mid), r.note ? make("div", { class: "hint", style: "font-family:var(--sans)" }, r.note) : null), make("td", { class: "mono" }, U.sci(past)), make("td", { class: "opt" }, state), make("td", { class: "opt num mono" }, ticks ? (ticks / 20).toFixed(1) + " s" : ""), make("td", { class: "num" }, b));
    tr.addEventListener("click", e => { if (!e.target.closest("a")) toggle(r); }); return tr;
  }
  function draw() {
    drawAt = performance.now(); const list = rows(), body = $("rows"), out = []; if (!goal) return;
    list.forEach((r, i) => { out.push(row(r, i)); if (r === open) out.push(detail); });
    if (open && !list.includes(open)) { out.push(row(open, list.length), detail); }
    const keep = view && view.isConnected; body.replaceChildren(...out); if (keep && stage) stage.request();
    $("off").textContent = goal.wall ? "Past the line" : "Off by"; $("table").hidden = !list.length; $("empty").hidden = list.length > 0;
    if (!list.length) $("empty").textContent = finder.running ? "Nothing yet." : ran ? "No floor this long gets there. Allow more columns or more blocks." : "Press Find floors to search.";
    const best = found.length && !goal.wall ? found[0] : null;
    $("best").textContent = best ? `Best so far: ${best.err === 0 ? "exact" : "off by " + U.sci(best.err)}. Positions here are stored in steps of ${U.sci(ulp(goal.mid))}.` : found.length ? `${found.length >= KEEP ? KEEP + "+" : found.length} floors found.` : "";
  }

  function toggle(r) { if (open === r) { open = null; draw(); save(); } else show(r); }
  function show(r, quiet) {
    open = r; const plan = planOf(r), f = plan.f, A = f.x ? "X" : "Z", second = r.stopper ? edgeOf(r) : undefined, x = { wall: goal.wall, face: goal.face, stopper: r.stopper };
    const past = goal.wall ? P.overlap(edgeOf(r), goal.toward, goal.face) : null;
    if (!view) {
      view = make("div", { class: "gl" }); stage = new self.Stage(view, { pad: [30, 44, 30, 26], el: 0.46 });
      if (!stage.dead) { player = new self.Player(stage, { still: U.still }); view.playbar = self.playBar(player); } else view.playbar = make("div");
    }
    const n = plan.materials.reduce((s, m) => s + m.n, 0), fact = (k, v) => [make("div", null, make("dt", null, k), make("dd", null, v))];
    const inside = make("div", { class: "detail-in" },
      make("dl", { class: "facts" }, fact(r.stopper ? "Helper boat parks at " + A : "Boat stops at " + A, String(plan.end)), r.stopper ? fact("Second boat stops at " + A, String(second)) : fact("Pushed", f.dir), fact("Size", plan.size.join(" × ")), fact("Blocks", String(n))),
      make("div", { class: "view3" }, view, view.playbar),
      make("div", { class: "under" }, D.save(plan, r.cols ? "floor" : r.id, [r.cols ? ["Copy floor code", e => U.copy(plan.code, e)] : null, ["Copy link to this build", e => U.copy(location.href, e)]].filter(Boolean)), make("span", { class: "grow" }), make("button", { class: "btn", type: "button", onclick: () => stage && !stage.dead && stage.home() }, "Reset view")),
      make("div", { class: "how" }, make("div", null, make("h3", null, "Build it"), D.steps(plan, x)), make("div", null, make("h3", null, "Blocks by layer"), D.layers(plan, x), D.materials(plan), past === null ? null : make("div", { style: "margin-top:20px" }, make("h3", null, "The edge, magnified"), D.meter(past, r.stopper ? "The second boat" : "The boat")))));
    detail = make("tr", { class: "detail" }, make("td", { colspan: 8 }, inside)); draw();
    if (player) { player.load(plan, { wall: goal.wall, face: goal.face, want: goal.wall ? undefined : goal.mid, second, wallNow: !!goal.wall && plan.kind === "cart" && !r.stopper, drop: !quiet }); stage.size(); if (U.still) player.seek(player.time.settle + 20); else player.play(true); }
    save();
  }

  const finder = new self.Finder({
    hits(h) {
      const key = q => q.dir + q.end + (q.stop ? q.stop.kind || "stop" : ""), at = new Map(found.map((r, i) => [key(r), i])); let n = 0;
      for (const q of h) {
        q.id = "f"; const k = key(q), i = at.get(k);
        if (i === undefined) { at.set(k, found.push(q) - 1); n++; } else if (found[i] !== open && (q.size < found[i].size || (q.size === found[i].size && q.cost < found[i].cost))) { found[i] = q; n++; }
      }
      if (!n) return;
      found.sort(goal.wall ? (a, b) => a.size - b.size || a.cost - b.cost || Math.abs(a.err) - Math.abs(b.err) : (a, b) => Math.abs(a.err) - Math.abs(b.err) || a.size - b.size || a.cost - b.cost);
      found.length = Math.min(found.length, 200);
      if (!goal.wall && found[0].err === 0 && S.cols === 8) { finder.stop(); return; }
      if (performance.now() - drawAt > 350) draw(); else { clearTimeout(finder.late); finder.late = setTimeout(draw, 360); }
    },
    progress(p) {
      $("fill").style.transform = `scaleX(${p.part})`; $("boat").style.left = p.part * 100 + "%";
      $("ptext").textContent = `${p.tried >= 1e9 ? (p.tried / 1e9).toFixed(2) + " billion" : p.tried >= 1e6 ? (p.tried / 1e6).toFixed(1) + " million" : W(p.tried)} floors tried in ${p.seconds.toFixed(1)} s on ${p.threads} thread${p.threads > 1 ? "s" : ""}`;
    },
    done() { ran = true; $("find").textContent = "Find floors"; $("find").classList.add("main"); draw(); if (!open && rows()[0]) show(rows()[0]); }
  });
  function search() {
    if (finder.running) { finder.stop(); return; } if (!read()) return;
    refresh(true); $("progress").hidden = false; $("find").textContent = "Stop"; $("find").classList.remove("main");
    finder.start(pushes(goal).map(d => ({ id: d, dir: d, lane: goal.lane, mid: goal.mid, lo: goal.lo, hi: goal.hi, tol: goal.hi - goal.mid })), S.cols, S.use); draw();
  }
  function refresh(keep) {
    finder.stop(); if (!read()) return; goal = target(); ran = false; found = []; own = []; fixed = ready(goal); open = null; detail = null; if (!keep) $("progress").hidden = true;
    if (fixed[0] && !keep) show(fixed[0]); else draw(); save();
  }

  function custom(code, dir, first, quiet) {
    const cols = F.parse(code), stop = F.parseStop(code), sg = P.DIRS[dir].sg, g = goal, onAxis = P.DIRS[dir].axis === g.axis; if (!onAxis) return "The push has to go along " + g.axis.toUpperCase() + " for this target.";
    const base = first === null ? Math.round(g.mid - F.run(cols, dir, 0, 0, { stop }).end) : sg > 0 ? first : first + 1, e = F.run(cols, dir, base, g.lane, { stop });
    if (!e.ok) return "The boat slides off the end of this floor. Add a column.";
    const r = { id: "own", cols, stop, code: F.format(cols, stop), dir, base, lane: g.lane, end: e.end, err: e.end - g.mid, ticks: e.ticks, size: cols.length, note: "your floor" }; own = [r]; show(r, quiet); return null;
  }
  function check() {
    const code = $("code").value.trim().toUpperCase().replace(/WEB@/g, "web@").replace(/SNOW@/g, "snow@"), first = $("first").value.trim() === "" ? null : Math.floor(U.num($("first").value)), say = t => { $("cerr").hidden = !t; $("cerr").textContent = t || ""; $("code").setAttribute("aria-invalid", t ? "true" : "false"); };
    if (!read()) return; if (!/^[.SIBL]{3}( +[.SIBL]{3}){1,11}( +(web|snow)@\d+)?$/.test(code)) return say("Write each column as three letters: S solid block, I packed ice, B blue ice, L slime, . empty. For example: .S. SIS SSS");
    if (F.parse(code).some(c => !c.some(q => q))) return say("Every column needs at least one block."); if (first !== null && !isFinite(first)) return say("The first block has to be a whole number, or empty.");
    if (S.mode !== "floor") { S.mode = "floor"; fill(); refresh(); } say(custom(code, $("cdir").value, first));
  }

  function save() {
    const q = new URLSearchParams({ mode: S.mode, aim: S.aim }); if (S.aim === "wall") { q.set("block", S.wall.join(",")); q.set("side", S.side); } else { q.set("axis", S.axis); q.set("at", String(S.value)); q.set("lane", S.lane); q.set("y", S.y); }
    if (S.push !== "any") q.set("push", S.push); if (S.cols !== 6) q.set("cols", S.cols); if (S.use.length !== 6) q.set("use", S.use.join(""));
    if (open && open.cols && !fixed.includes(open)) { q.set("floor", F.format(open.cols, open.stop).replace(/ /g, "_")); q.set("dir", open.dir); q.set("base", open.base); } else if (open) q.set("build", open.id);
    history.replaceState(null, "", "#" + q.toString().replace(/%2C/g, ",").replace(/%40/g, "@"));
  }
  function load() {
    const q = new URLSearchParams(location.hash.slice(1)), one = (k, l) => l.includes(q.get(k)) ? q.get(k) : null, SIDES = ["east", "west", "north", "south"];
    S.mode = one("mode", ["floor", "cart"]) || S.mode; S.aim = one("aim", ["wall", "exact"]) || S.aim; S.side = one("side", SIDES) || S.side; S.axis = one("axis", ["x", "z"]) || S.axis; S.push = one("push", SIDES) || "any"; S.cols = Number(one("cols", ["5", "6", "7", "8"])) || 6;
    const w = (q.get("block") || "").split(",").map(Number); if (w.length === 3 && w.every(isFinite)) S.wall = w.map(Math.floor);
    for (const [k, n] of [["at", "value"], ["lane", "lane"], ["y", "y"]]) { const v = Number(q.get(k)); if (q.get(k) !== null && isFinite(v)) S[n] = v; }
    if (/^[02-6]+$/.test(q.get("use") || "")) S.use = [...q.get("use")].map(Number);
    const code = (q.get("floor") || "").replace(/_/g, " "), dir = one("dir", SIDES), base = q.get("base") === null ? null : Number(q.get("base"));
    return { build: q.get("build"), floor: dir && /^[.SIBL]{3}( [.SIBL]{3}){1,11}( (web|snow)@\d+)?$/.test(code) ? { code, dir, base } : null };
  }
  function fill() {
    for (const k of ["mode", "aim", "side", "axis", "push", "cols"]) radio(k, S[k]);
    ["wx", "wy", "wz"].forEach((id, i) => { $(id).value = S.wall[i]; }); $("value").value = String(S.value); $("lane").value = S.lane; $("fy").value = S.y;
    for (const c of document.querySelectorAll('input[name="use"]')) c.checked = S.use.includes(Number(c.value)); faces();
  }
  function faces() {
    $("aim-wall").hidden = S.aim !== "wall"; $("aim-exact").hidden = S.aim !== "exact"; const x = S.aim === "wall" ? P.DIRS[S.side].axis === "x" : S.axis === "x", d = x ? ["east", "west"] : ["south", "north"];
    $("lane-l").textContent = S.axis === "x" ? "Z of the middle row" : "X of the middle row"; $("value-l").textContent = `Boat ${S.axis.toUpperCase()}`;
    if (S.push !== "any" && !d.includes(S.push)) S.push = "any";
    const p = [...document.querySelectorAll('input[name="push"]')]; [1, 2].forEach(i => { p[i].value = d[i - 1]; p[i].nextElementSibling.textContent = d[i - 1][0].toUpperCase() + d[i - 1].slice(1); }); radio("push", S.push);
    $("cdir").replaceChildren(...d.map(v => make("option", { value: v }, v[0].toUpperCase() + v.slice(1)))); $("floor-only").hidden = S.mode !== "floor"; $("go").hidden = S.mode !== "floor"; $("cols-h").textContent = HINT[S.cols]; $("cart-h").hidden = S.mode !== "cart";
    $("cart-h").textContent = S.aim === "wall" ? "The boat sits in a minecart from the start. One piston push parks it." : "A cart can only park at sixteenths of a block. These are the closest ones.";
  }
  const restore = h => { if (h.floor && S.mode === "floor") { const sg = P.DIRS[h.floor.dir].sg; custom(h.floor.code, h.floor.dir, h.floor.base === null || !isFinite(h.floor.base) ? null : sg > 0 ? h.floor.base : h.floor.base - 1, true); } else if (h.build) { const r = fixed.find(q => q.id === h.build); if (r && r !== open) show(r, true); } };

  for (const k of ["mode", "aim", "side", "axis", "push"]) for (const r of document.querySelectorAll(`input[name="${k}"]`)) r.addEventListener("change", () => { S[k] = r.value; faces(); refresh(); });
  for (const r of document.querySelectorAll('input[name="cols"]')) r.addEventListener("change", () => { S.cols = Number(r.value); faces(); save(); });
  for (const c of document.querySelectorAll('input[name="use"]')) c.addEventListener("change", () => { S.use = [...document.querySelectorAll('input[name="use"]:checked')].map(q => Number(q.value)); save(); });
  let wait; for (const id of ["wx", "wy", "wz", "value", "lane", "fy"]) {
    const e = $(id); e.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => refresh(), 400); });
    e.addEventListener("keydown", v => { if (v.key === "Enter") { clearTimeout(wait); if (S.mode === "floor") search(); else refresh(); } });
    e.addEventListener("paste", v => {
      const n = P.parsePos(v.clipboardData.getData("text")); if (!n || n.length < 3) return; v.preventDefault();
      if (id[0] === "w") ["wx", "wy", "wz"].forEach((q, i) => { $(q).value = Math.floor(n[i]); }); else { $("value").value = String(S.axis === "x" ? n[0] : n[2]); $("lane").value = Math.floor(S.axis === "x" ? n[2] : n[0]); $("fy").value = Math.floor(n[1] + 0.2); } refresh();
    });
  }
  $("settings").addEventListener("submit", e => { e.preventDefault(); search(); }); $("checkbar").addEventListener("submit", e => { e.preventDefault(); check(); });
  addEventListener("hashchange", () => { const h = load(); fill(); refresh(); restore(h); }); U.onTheme(() => { if (stage && !stage.dead) stage.theme(); });
  const h = load(); fill(); refresh(); restore(h); self.floatboat = { S, finder, get stage() { return stage; }, get player() { return player; }, rows, show, search };
});
