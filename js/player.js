(function (root) {
  "use strict";
  const HALF = 0.6875, { clamp, ease } = root.Ease, P = root.Physics, L = root.Plans;
  const TIP = { light_gray_concrete: "Any ordinary full block works.", packed_ice: "Friction 0.98.", blue_ice: "Friction 0.989.", slime_block: "Friction 0.8 under the boat.", cobweb: "Stops the boat one tick after it touches.", powder_snow: "Stops the boat one tick after it touches.", rail: "Break it before the push." };
  const sample = (a, p) => { if (p <= 0) return a[0]; const i = Math.floor(p); return i >= a.length - 1 ? a[a.length - 1] : a[i] + (a[i + 1] - a[i]) * (p - i); };
  const pulse = (p, on, off) => p < off ? clamp((p - on) / 2, 0, 1) : clamp(1 - (p - off) / 2, 0, 1), hold = p => pulse(p, 0, 20), press = (p, n) => p < 0 ? clamp((p + 2) / 2, 0, 1) : clamp((n - p) / 2, 0, 1);

  function timeline(plan, wait0) {
    const f = plan.f, lead = wait0 || 16, wait = "Waiting for the push";
    if (plan.kind === "floor") {
      const tr = plan.run.trace, n = tr.length - 1;
      return { lead, settle: lead + n, total: lead + Math.max(n, 24) + 34, rate: 20, trace: tr, at(t) { const p = t - lead; return { along: sample(tr, p), y: 0, ext: hold(p), hit: press(p, 20), tick: clamp(Math.floor(p), 0, n), of: n, phase: p <= 0 ? wait : p < 1 ? "The slime block pushes the boat" : p >= n ? "Stopped" : plan.stop && p >= n - 1 ? "Caught by the " + L.NAMES[plan.stop.kind === "web" ? "cobweb" : "powder_snow"].toLowerCase() : "Sliding over the floor" }; } };
    }
    if (plan.kind === "cart" || plan.kind === "honey") {
      const honey = plan.kind === "honey", cut = honey ? -11 : -7, tr = [f.along(plan.start.u), ...plan.pushes], n = tr.length - 1;
      return { lead, settle: lead + n, total: lead + 56, rate: 20, trace: tr, at(t) {
        const p = t - lead, s = { along: sample(tr, p), y: 0.1875, cart: true, rail: p < cut, tick: clamp(Math.floor(p), 0, n), of: n, phase: p < cut ? "The cart holds the boat on the rail" : p <= 0 ? "Rail broken" : p >= n ? "Parked" : "The piston pushes the cart" };
        if (honey) { s.ext = pulse(p, 0, 1); s.head = p < 1 ? s.ext : 1; s.kick = pulse(p, -3, 1); } else { s.ext = hold(p); s.head = s.ext; s.hit = press(p, 20); }
        return s;
      } };
    }
    const cyc = 10, steps = 27, half = []; let rear = plan.start.u - HALF; half.push(rear);
    for (let i = 0; i < 4; i++) { const face = 2 + 0.5 * (i + 1); if (face > rear) rear = Math.min(3.125, rear + Math.min(face - rear, 0.5) + 0.01); half.push(rear); }
    for (let i = 1; i < plan.trace.length; i++) half.push((plan.trace[i] - f.base) * f.sg - HALF);
    return { lead, settle: lead + cyc * (steps - 1) + 2, total: lead + cyc * steps + 40, rate: 20, trace: half.map(h => f.along(h + HALF)), at(t) {
      const p = Math.max(0, t - lead), c = Math.min(steps, Math.floor(p / cyc)), q = c >= steps ? 0 : p - c * cyc, front = c + clamp(q / 2, 0, 1), back = c + clamp((q - 6) / 2, 0, 1), out = pulse(q, 0, 2), rear = pulse(q, 4, 6);
      return { along: f.along(sample(half, c * 2 + clamp(q, 0, 2)) + HALF), y: -0.125, front, back, out, rear, reset: clamp((p - 14) / 2, 0, 1) - clamp((p - 44) / 2, 0, 1), hit: press(t - lead, 28), mark: c * 2 + clamp(q, 0, 2), tick: Math.min(c + 1, 25), of: 25, unit: "step", phase: p <= 0 ? "Waiting for the button" : c >= steps - 1 ? "Parked" : "The flying machine carries the boat" };
    } };
  }

  const BASE = { east: 0, south: -Math.PI / 2, west: Math.PI, north: Math.PI / 2 }, FALL = 0.42, BARE = { light_gray_concrete: "frame", powder_snow: "drift" }, ROD = { long: [-4.5, 12, 6, 10, 6, 10], short: [1, 12, 6, 10, 6, 10] };

  class Player {
    constructor(stage, opt) {
      this.s = stage; this.o = opt || {}; this.t = 0; this.speed = this.o.speed || 1; this.playing = false; this.after = 0; this.leaving = -1;
      stage.tick = dt => this.tick(dt); stage.rebuild = () => { if (this.plan) this.build(); };
    }
    load(plan, opt) {
      this.plan = plan; this.x = Object.assign({}, opt); this.time = timeline(plan, this.o.lead); this.t = 0; this.after = 0; this.leaving = -1; this.landed = false;
      const s = this.s; s.out = -1; s.bits = []; this.build();
      const view = BASE[plan.f.dir] + (this.x.flip ? Math.PI : 0); if (this.x.glide) { this.sway(0); s.follow(view); } else if (this.o.sway) { s.az = view; this.sway(0); } else { s.glide = null; s.o.az = BASE[plan.f.dir] + (this.o.az === undefined ? 0.5 : this.o.az); if (this.x.keep !== true) s.home(); }
      s.drop = this.x.drop && !this.o.still ? 0 : -1; this.apply();
    }
    sway(dt) { this.clock = (this.clock || 0) + dt; const [lean, wide, pace] = this.o.sway; this.s.turn = wide * Math.sin(this.clock * pace) + lean * (this.x.flip ? -1 : 1); }
    leave(then) { this.leaving = 0; this.then = then; this.playing = true; this.s.request(); }
    build() {
      const s = this.s, plan = this.plan, f = plan.f, O = plan.lo, x = this.x, G = {}, into = (g, ...b) => (G[g] = G[g] || []).push(...b);
      const map = new Map(plan.blocks.filter(b => b.id !== "air").map(b => [b.pos.join(","), b])), face = f.dir;
      const picks = [], cells = new Map(); s.clear();
      const DYN = { head: "head", rail: "rail", kick: "kick", reset: "reset" };
      const real = plan.blocks.filter(b => b.id !== "air").sort((a, b) => a.h - b.h || (a.u + a.w * 0.34) - (b.u + b.w * 0.34)), gap = Math.min(0.052, 1.05 / real.length), turn = new Map(real.map((b, i) => [b, i * gap])), delay = b => turn.get(b) || 0;
      this.dropTime = s.dropTime = (real.length - 1) * gap + FALL; s.fall = FALL; this.ready = this.dropTime + FALL - 0.12;
      for (const b of plan.blocks) {
        const at = b.pos.map((v, i) => v - O[i]);
        if (b.id === "air") { if (b.tag === "hole" && !x.bare) { into("holes", { lo: at.map((v, i) => i === 1 ? v + 0.02 : v + 0.03), size: [0.94, 0.96, 0.94], c: "--glass", a: 0.75, mode: 2, delay: 0 }); picks.push({ lo: at, hi: at.map(v => v + 1), tip: ["Leave this cell empty", b.pos.join(" "), "A hole changes the average friction."] }); } continue; }
        const near = (dx, dy, dz) => map.get([b.pos[0] + dx, b.pos[1] + dy, b.pos[2] + dz].join(","));
        const g = b.tag === "engine" ? (b.u === 1 ? "front" : "back") : /_button$/.test(b.id) && b.tag === "button" ? "press" : DYN[b.tag] || "base", q = root.Shapes.boxes(x.bare && BARE[b.id] ? Object.assign({}, b, { id: BARE[b.id] }) : b, near, O);
        for (const v of q) v.delay = delay(b); if (b.id !== "piston_head") into(g, ...q);
        if (b.id === "piston_head" || (b.id === "sticky_piston" && b.props.extended !== "true")) {
          const n = b.id === "piston_head" ? "hold" : b.tag === "kicker" ? "kick" : b.tag === "engine" ? (b.u === 0 ? "arm" : "lift") : "ram", [top] = root.Shapes.boxes({ id: "piston_head", pos: b.pos, props: b.props }, near, O); top.delay = delay(b); into(n, top);
          for (const [end, size] of [["+", ROD.long], ["-", ROD.short]]) { const rod = root.Shapes.orient(b.props.facing, size); into(n + end, { lo: rod.lo.map((v, i) => v + at[i]), size: rod.size, c: root.Shapes.colors.plank2, tex: 3, delay: delay(b) }); }
        }
        picks.push({ lo: at, hi: at.map(v => v + 1), group: b.id === "piston_head" ? "hold" : g === "base" ? null : g, tip: [L.NAMES[b.id] || b.id, b.pos.join(" "), b.tag === "floor" || TIP[b.id] && b.tag === "stop" ? TIP[b.id] : b.id === "rail" ? TIP.rail : null] });
        const c = at[0] + "," + at[2]; if (!cells.has(c)) cells.set(c, [at[0], at[2], delay(b)]);
      }
      for (const g in G) s.group(g, G[g], { drop: true });
      const E = root.Shapes, dir = face, edge = c => ({ lo: [-HALF - 0.004, 0, -HALF - 0.004], size: [HALF * 2 + 0.008, 0.5665, HALF * 2 + 0.008], c, a: 0.95, mode: 2 });
      s.group("boat", E.boat(dir), {}); s.group("boatbox", [edge("--glass")], {}); s.group("boatok", [edge("--ok")], {}); s.group("cart", E.cart(dir), {});
      const lane = f.lane + 0.5, vec = (a, y) => f.x ? [a - O[0], y - O[1], lane - O[2]] : [lane - O[0], y - O[1], a - O[2]]; this.vec = vec;
      const tr = this.time.trace, end = tr[tr.length - 1], side = x.face !== undefined && (x.face - end) * f.sg > 0 ? 1 : -1; this.edge = side * f.sg * HALF; this.held = x.face !== undefined && x.second === undefined && [f.dir, P.OPP[f.dir]].some(d => P.isFloat(P.overlap(plan.end, d, x.face)));
      const marks = [], clear = v => (x.face === undefined || Math.abs(v + this.edge - x.face) > 0.05) && marks.every(i => Math.abs(tr[i] - v) > 0.05); tr.forEach((v, i) => { if (clear(v)) marks.push(i); }); this.marks = marks;
      s.group("path", marks.map(i => tr[i]).map(v => { const c = vec(v + this.edge, f.y + 0.006), t = 0.013; return { lo: f.x ? [c[0] - t, c[1], c[2] - HALF] : [c[0] - HALF, c[1], c[2] - t], size: f.x ? [t * 2, 0.008, HALF * 2] : [HALF * 2, 0.008, t * 2], c: "--boat", a: 0.95, mode: 3 }; }), {});
      if (x.wall) {
        const w = x.wall.map((v, i) => v - O[i]); if (!x.bare) s.group("goal", [{ lo: w.map(v => v - 0.004), size: [1.008, 1.008, 1.008], c: "--glass", a: 0.7, mode: 2 }], {}); s.group("solid", [{ lo: w, size: [1, 1, 1], c: "--target" }], {});
        picks.push({ lo: w, hi: w.map(v => v + 1), tip: ["The block to align with", x.wall.join(" "), x.wallNow ? "It can stand here from the start." : "Place it after the boat has stopped."] });
      }
      if (x.face !== undefined && !x.quiet) { const q = x.face - (f.x ? O[0] : O[2]), y = f.y - O[1] + 0.012, z = lane - (f.x ? O[2] : O[0]); s.group("line", [{ lo: f.x ? [q - 0.014, y, z - 1.6] : [z - 1.6, y, q - 0.014], size: f.x ? [0.028, 0.012, 3.2] : [3.2, 0.012, 0.028], c: "--ok", a: 1, mode: 3 }], {}); }
      if (x.second !== undefined) { s.group("boat2", E.boat(dir), {}); s.group("boat2box", [edge("--ok")], {}); }
      picks.push({ group: "boat", lo: [-HALF, 0, -HALF], hi: [HALF, 0.5625, HALF], tip: ["The boat", null, "1.375 blocks wide. The outline is its hitbox."] });
      s.pickable = picks;
      const lo2 = [Infinity, 0, Infinity], hi2 = [-Infinity, 1.6, -Infinity]; let ground = Infinity;
      for (const q of plan.blocks) if (q.id !== "air") for (let i = 0; i < 3; i++) { const v = q.pos[i] - O[i]; if (i === 1) { ground = Math.min(ground, v); hi2[1] = Math.max(hi2[1], v + 1); } else { lo2[i] = Math.min(lo2[i], v); hi2[i] = Math.max(hi2[i], v + 1); } }
      if (x.wall) x.wall.forEach((v, i) => { if (i !== 1) { lo2[i] = Math.min(lo2[i], v - O[i]); hi2[i] = Math.max(hi2[i], v - O[i] + 1); } });
      lo2[1] = ground; s.fitBox = [lo2, hi2]; s.shadows([...cells.values()], ground);
      if (this.o.labels !== false) this.labels();
      this.apply();
    }
    labels() {
      const plan = this.plan, x = this.x, O = plan.lo, out = [], top = (b, h) => [b.pos[0] - O[0] + 0.5, b.pos[1] - O[1] + h, b.pos[2] - O[2] + 0.5], btn = plan.blocks.find(b => b.tag === "button");
      const g = this.s;
      out.push({ text: x.second !== undefined ? "helper boat" : "the boat", at: () => { const o = g.get("boat").off; return [o[0], o[1] + 0.6, o[2]]; } });
      if (x.second !== undefined) out.push({ text: "aligned boat", cls: "edge", at: () => { const b = g.get("boat2"), o = b.off || [0, 0, 0]; return b.show ? [o[0], o[1] + 0.6, o[2]] : null; } });
      if (btn) out.push({ text: btn.id === "lever" ? "lever" : "button", at: top(btn, 0.3) });
      if (x.wall) out.push({ text: "target block", cls: "edge", at: [x.wall[0] - O[0] + 0.5, x.wall[1] - O[1] + 1, x.wall[2] - O[2] + 0.5] });
      const st = plan.blocks.find(b => b.tag === "stop"); if (st) out.push({ text: L.NAMES[st.id].toLowerCase(), at: top(st, 1) });
      g.label(out);
    }
    apply() {
      const s = this.s, plan = this.plan, f = plan.f, q = this.time.at(this.t), u = f.x ? [f.sg, 0, 0] : [0, 0, f.sg], r = P.DIRS[f.right], w = [r.dx, 0, r.dz], k = (v, n) => v.map(c => c * n), set = (n, off, show) => { const g = s.get(n); if (g) { if (off) g.off = off; if (show !== undefined) g.show = show; } };
      const e = q.ext || 0, end = this.t >= this.time.settle, ready = s.drop < 0 || s.drop > this.ready - 0.05, gone = this.leaving < 0 ? 1 : clamp(1 - this.leaving / 0.24, 0, 1);
      const fall = v => ({ up: (1 - ease(v)) * 1.7, fade: clamp(v * 2.6, 0, 1) * gone }), lift = (n, off, v, show) => { const g = s.get(n); if (!g) return; const d = fall(clamp(v, 0, 1)); g.off = [off[0], off[1] + d.up, off[2]]; g.fade = d.fade; g.show = show !== false && d.fade > 0; };
      const glow = (n, v) => { const g = s.get(n); if (g) { g.fade = v * gone; g.show = g.fade > 0; } }, came = s.drop < 0 ? 1 : (s.drop - this.ready + FALL) / FALL, on = clamp(came * 2 - 1, 0, 1);
      const ram = (n, off, v) => { set(n, off); set(n + "+", off, v > 0.5); set(n + "-", off, v <= 0.5); }, reset = q.reset || 0;
      ram("ram", k(u, e), e); set("head", k(u, q.head === undefined ? e : q.head)); ram("kick", k(w, q.kick || 0), q.kick || 0); set("rail", null, q.cart ? q.rail : undefined);
      set("front", k(u, q.front || 0)); set("back", k(u, q.back || 0)); set("reset", k(w, -reset)); ram("hold", k(w, -reset), 1 - reset); if (q.out !== undefined) { ram("arm", k(u, q.back + q.out), q.out); ram("lift", k(u, q.front - q.rear), q.rear); } set("press", [0, -0.06 * clamp(q.hit || 0, 0, 1), 0]);
      const past = this.t - this.time.lead, p = this.vec(q.along, f.y + q.y), held = this.held, done = clamp((this.t - this.time.settle) / 5, 0, 1);
      lift("boat", p, came); lift("boatbox", p, came); lift("boatok", p, came); lift("cart", this.vec(q.along, f.y + 0.0625), came, !!q.cart);
      { const a = s.get("boatbox"), b = s.get("boatok"), v = held ? done : 0; if (a) { a.fade *= 1 - v; a.show = a.show && a.fade > 0; } if (b) { b.fade *= v; b.show = b.show && b.fade > 0; } }
      glow("path", on); glow("line", 0.45 * on + 0.55 * (held ? done : 0)); const path = s.get("path"), step = q.mark === undefined ? past : q.mark; if (path) path.each = i => this.marks[i] <= step + 1e-6 ? 1 : this.x.bare ? 0 : 0.2;
      if (this.x.second !== undefined) { const go = clamp((this.t - this.time.settle - 8) / 14, 0, 1), from = this.x.second + (this.x.second - q.along) * 1.1 * (1 - go), v = this.vec(from, f.y); for (const n of ["boat2", "boat2box"]) { set(n, v, ready && end && go > 0); glow(n, end && go > 0 ? clamp(go * 3, 0, 1) : 0); } }
      const w0 = this.wallAt = this.time.settle + (this.x.second !== undefined ? 26 : 6), drop = this.x.wallNow ? came : (this.t - w0) / 10; lift("solid", [0, 0, 0], drop); glow("goal", drop > 0 ? 0 : on);
      q.end = end; q.t = this.t; q.ready = ready; this.state = q; if (this.o.onState) this.o.onState(q, this.time); s.request();
    }
    dust(from) {
      const s = this.s, plan = this.plan, f = plan.f, T = this.time, to = this.t, hit = v => from < v && to >= v; if (this.o.still || !s.burst) return;
      const at = (a, y) => this.vec(a, f.y + (y || 0.03)), wide = f.x ? [0.1, 1.2] : [1.2, 0.1];
      if (plan.kind === "floor") {
        const p = to - T.lead, i = Math.floor(p), n = T.trace.length - 1;
        if (i >= 0 && i < n && Math.floor(from - T.lead) < i) {
          const v = Math.abs(T.trace[i + 1] - T.trace[i]), a = T.trace[i], u = Math.floor((a - f.base) * f.sg);
          for (const w of [-1, 0, 1]) { const b = plan.blocks.find(q => q.tag === "floor" && q.u === u && q.w === w); if (!b || Math.random() > v * 1.6) continue; const c = at(a), r = P.DIRS[f.right]; s.burst([c[0] + r.dx * w * 0.62, c[1], c[2] + r.dz * w * 0.62], { n: 1 + Math.round(v * 3), c: root.Shapes.colors[b.id], speed: 0.9, up: 1.7, life: 0.55, size: 0.065, wide: [0.4, 0.4] }); }
        }
      }
      if (hit(T.settle)) s.burst(at(T.trace[T.trace.length - 1] + this.edge), { n: 8, c: "--glass", speed: 0.7, up: 1, life: 0.5, size: 0.05, wide });
      if (this.x.wall && !this.x.wallNow && hit(this.wallAt + 7)) {
        const w = this.x.wall.map((v, i) => v - plan.lo[i]), c = [w[0] + 0.5, w[1] + 0.02, w[2] + 0.5]; s.burst(c, { n: 12, c: "--glass", speed: 1.5, up: 1, life: 0.5, size: 0.06, wide: [0.9, 0.9] });
        s.burst(at(this.x.face, 0.1), { n: 26, c: "--ok", speed: 1.5, up: 3.2, life: 1, size: 0.07, wide: f.x ? [0.05, 1.3] : [1.3, 0.05] });
      }
    }
    tick(dt) {
      const s = this.s; let more = false;
      if (this.leaving >= 0) {
        this.leaving += dt; s.out = this.leaving; this.apply();
        if (this.leaving > root.Stage.LEAVE.time) { const f = this.then; this.leaving = -1; this.then = null; if (f) f(); }
        if (this.o.sway) this.sway(dt); return true;
      }
      if (this.o.sway && this.playing) { this.sway(dt); more = true; }
      if (s.drop >= 0) {
        s.drop += dt; more = true; if (!this.landed && s.drop > this.ready - 0.16) { this.landed = true; if (s.burst) s.burst(this.vec(this.time.trace[0], this.plan.f.y + 0.03), { n: 12, c: "--glass", speed: 1.5, up: 0.9, life: 0.45, size: 0.055, wide: [1.2, 1.2] }); }
        if (s.drop > this.ready + 0.1) s.drop = -1; this.apply(); if (s.drop >= 0) return true;
      }
      if (this.playing && this.plan) {
        const from = this.t; this.t += dt * this.time.rate * this.speed; more = true;
        if (this.t >= this.time.total) { this.t = this.time.total; this.after += dt; if (this.o.onEnd && this.after > (this.o.pause || 0.9)) { this.after = 0; this.o.onEnd(); } else if (!this.o.onEnd) { this.playing = false; if (this.o.onPlay) this.o.onPlay(false); } }
        this.apply(); this.dust(from);
      }
      return more;
    }
    play(on) { if (on && this.t >= this.time.total - 0.01) this.t = 0; this.playing = on; this.after = 0; if (this.o.onPlay) this.o.onPlay(on); this.s.last = 0; this.s.request(); }
    seek(t) { this.s.drop = -1; this.t = clamp(t, 0, this.time.total); this.apply(); }
    step(n) { this.play(false); const l = this.time.lead, k = this.plan.kind === "machine" ? 10 : 1; this.seek(l + Math.round((this.t - l) / k + n) * k); }
  }

  function bar(player) {
    const { make } = root.UI, btn = make("button", { class: "btn sm main", type: "button", style: "min-width:70px" }, "Play"), range = make("input", { type: "range", min: 0, max: 1000, value: 0, "aria-label": "Time" }), read = make("span", { class: "read" }), sp = make("button", { class: "btn sm", type: "button", "aria-label": "Playback speed", title: "1× is game speed, 20 ticks a second" }, "1×"), sizes = () => player.plan && player.plan.kind === "machine" ? [1, 3, 0.5] : [1, 0.5, 0.25];
    const el = make("div", { class: "play" }, btn, range, read, sp), was = player.o.onState;
    btn.addEventListener("click", () => player.play(!player.playing)); range.addEventListener("input", () => { player.play(false); player.seek(range.value / 1000 * player.time.total); });
    sp.addEventListener("click", () => { const all = sizes(); player.speed = all[(all.indexOf(player.speed) + 1) % 3]; sp.textContent = { 3: "3×", 1: "1×", 0.5: "½×", 0.25: "¼×" }[player.speed]; });
    player.o.onPlay = on => { btn.textContent = on ? "Pause" : "Play"; };
    player.o.onState = (q, T) => { range.value = q.t / T.total * 1000; read.innerHTML = `<b>${q.tick}</b> / ${q.of}`; read.title = q.unit ? "Steps" : "Game ticks"; if (was) was(q, T); };
    el.addEventListener("keydown", e => e.stopPropagation());
    return el;
  }
  Player.BASE = BASE; root.Player = Player; root.playBar = bar;
})(self);
