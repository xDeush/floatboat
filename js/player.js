(function (root) {
  "use strict";
  const HALF = 0.6875, { clamp } = root.Ease, P = root.Physics, L = root.Plans;
  const TIP = { smooth_stone: "Any ordinary full block works.", packed_ice: "Friction 0.98.", blue_ice: "Friction 0.989.", slime_block: "Friction 0.8 under the boat.", cobweb: "Stops the boat one tick after it touches.", powder_snow: "Stops the boat one tick after it touches.", rail: "Break it before the push." };
  const sample = (a, p) => { if (p <= 0) return a[0]; const i = Math.floor(p); return i >= a.length - 1 ? a[a.length - 1] : a[i] + (a[i + 1] - a[i]) * (p - i); };
  const hold = p => p < 20 ? clamp(p / 2, 0, 1) : clamp(1 - (p - 20) / 2, 0, 1);

  function timeline(plan) {
    const f = plan.f, lead = 16, wait = "Waiting for the push";
    if (plan.kind === "floor") {
      const tr = plan.run.trace, n = tr.length - 1;
      return { lead, settle: lead + n, total: lead + Math.max(n, 24) + 40, rate: 20, trace: tr, at(t) { const p = t - lead; return { along: sample(tr, p), y: 0, ext: hold(p), tick: clamp(Math.floor(p), 0, n), of: n, phase: p <= 0 ? wait : p < 1 ? "The slime block pushes the boat" : p >= n ? "Stopped" : plan.stop && p >= n - 1 ? "Caught by the " + L.NAMES[plan.stop.kind === "web" ? "cobweb" : "powder_snow"].toLowerCase() : "Sliding over the floor" }; } };
    }
    if (plan.kind === "cart" || plan.kind === "honey") {
      const honey = plan.kind === "honey", tr = [f.along(plan.start.u), ...plan.pushes], n = tr.length - 1;
      return { lead, settle: lead + n, total: lead + 56, rate: 20, trace: tr, at(t) {
        const p = t - lead, s = { along: sample(tr, p), y: 0.1875, cart: true, rail: p < -7, tick: clamp(Math.floor(p), 0, n), of: n, phase: p < -7 ? "The cart holds the boat on the rail" : p <= 0 ? "Rail broken" : p >= n ? "Parked" : "The piston pushes the cart" };
        if (honey) { s.ext = p < 0 ? 0 : p < 1 ? p * 0.5 : p < 4 ? 1 : clamp(1 - (p - 4) / 2, 0, 1); s.head = p < 0 ? 0 : clamp(p * 0.5, 0, 1); s.kick = p < -5 ? 0 : p < -3 ? (p + 5) / 2 : p < 1 ? 1 : clamp(1 - (p - 1) / 2, 0, 1); } else { s.ext = hold(p); s.head = s.ext; }
        return s;
      } };
    }
    const cyc = 10, steps = 27, half = []; let rear = plan.start.u - HALF; half.push(rear);
    for (let i = 0; i < 4; i++) { const face = 2 + 0.5 * (i + 1); if (face > rear) rear = Math.min(3.125, rear + Math.min(face - rear, 0.5) + 0.01); half.push(rear); }
    for (let i = 1; i < plan.trace.length; i++) half.push((plan.trace[i] - f.base) * f.sg - HALF);
    return { lead, settle: lead + cyc * (steps - 1) + 2, total: lead + cyc * steps + 90, rate: 60, trace: half.map(h => f.along(h + HALF)), at(t) {
      const p = Math.max(0, t - lead), c = Math.min(steps, Math.floor(p / cyc)), q = c >= steps ? cyc : p - c * cyc;
      return { along: f.along(sample(half, c * 2 + clamp(q, 0, 2)) + HALF), y: -0.125, front: c >= steps ? steps : c + clamp(q / 2, 0, 1), back: c >= steps ? steps : c + clamp((q - 5) / 2, 0, 1), reset: clamp((p - 2 * cyc + 5) / 2, 0, 1), tick: Math.min(c + 1, 25), of: 25, unit: "step", phase: p <= 0 ? "Waiting for the button" : c >= steps - 1 ? "Parked" : "The flying machine carries the boat" };
    } };
  }

  class Player {
    constructor(stage, opt) {
      this.s = stage; this.o = opt || {}; this.t = 0; this.speed = this.o.speed || 1; this.playing = false; this.after = 0;
      stage.tick = dt => this.tick(dt); stage.rebuild = () => { if (this.plan) this.build(); };
    }
    load(plan, opt) {
      this.plan = plan; this.x = Object.assign({}, opt); this.time = timeline(plan); this.t = 0; this.after = 0;
      this.build(); const s = this.s, d = plan.f.dir, base = { east: 0, south: -Math.PI / 2, west: Math.PI, north: Math.PI / 2 }[d];
      s.o.az = base + (this.o.az === undefined ? 0.5 : this.o.az); if (this.x.keep !== true) s.home();
      s.drop = this.x.drop && !this.o.still ? 0 : -1; this.apply();
    }
    build() {
      const s = this.s, plan = this.plan, f = plan.f, O = plan.lo, x = this.x, G = {}, into = (g, ...b) => (G[g] = G[g] || []).push(...b);
      const map = new Map(plan.blocks.filter(b => b.id !== "air").map(b => [b.pos.join(","), b])), face = f.dir;
      const picks = [], cells = new Map(); s.clear();
      const DYN = { head: "head", rail: "rail", kick: "kick", reset: "reset" };
      const delay = b => (b.u + 7) * 0.035 + (b.h + 1) * 0.12 + Math.abs(b.w) * 0.02;
      const span = Math.max(...plan.blocks.map(b => b.u)) + 8, slow = this.dropTime = s.dropTime = Math.min(1.5, span * 0.035 + 0.8), k = slow / (span * 0.035 + 0.8);
      for (const b of plan.blocks) {
        const at = b.pos.map((v, i) => v - O[i]);
        if (b.id === "air") { if (b.tag === "hole") { into("holes", { lo: at.map((v, i) => i === 1 ? v + 0.02 : v + 0.03), size: [0.94, 0.96, 0.94], c: "--glass", a: 0.75, mode: 2, delay: delay(b) * k }); picks.push({ lo: at, hi: at.map(v => v + 1), tip: ["Leave this cell empty", b.pos.join(" "), "A hole changes the average friction."] }); } continue; }
        const near = (dx, dy, dz) => map.get([b.pos[0] + dx, b.pos[1] + dy, b.pos[2] + dz].join(","));
        const g = b.tag === "engine" ? (b.u === 1 ? "front" : "back") : b.id === "piston_head" ? "reset" : DYN[b.tag] || "base", q = root.Shapes.boxes(b, near, O);
        for (const v of q) v.delay = delay(b) * k; into(g, ...q);
        if (b.id === "sticky_piston" && b.props.extended !== "true") {
          const h = root.Shapes.boxes({ id: "piston_head", pos: b.pos, props: b.props }, near, O); for (const v of h) v.delay = delay(b) * k;
          h[1].lo = h[1].lo.map((v, i) => v + 0); into(b.tag === "kicker" ? "kick" : b.tag === "engine" ? (b.u === 0 ? "front" : "back") : "ram", h[0]);
          const rod = root.Shapes.orient(b.props.facing, [1, 12, 6, 10, 6, 10]); if (b.tag !== "engine") into(b.tag === "kicker" ? "kick" : "ram", { lo: rod.lo.map((v, i) => v + at[i]), size: rod.size, c: root.Shapes.colors.plank2, delay: delay(b) * k });
        }
        picks.push({ lo: at, hi: at.map(v => v + 1), group: g === "base" ? null : g, tip: [L.NAMES[b.id] || b.id, b.pos.join(" "), b.tag === "floor" || TIP[b.id] && b.tag === "stop" ? TIP[b.id] : b.id === "rail" ? TIP.rail : null] });
        const c = at[0] + "," + at[2]; cells.set(c, [at[0], at[2]]);
      }
      for (const g in G) s.group(g, G[g], { drop: true });
      const E = root.Shapes, dir = face, edge = { lo: [-HALF - 0.004, 0, -HALF - 0.004], size: [HALF * 2 + 0.008, 0.5665, HALF * 2 + 0.008], c: "--ok", a: 0.95, mode: 2 };
      s.group("boat", E.boat(dir), {}); s.group("boatbox", [edge], {}); s.group("cart", E.cart(dir), {});
      const lane = f.lane + 0.5, vec = (a, y) => f.x ? [a - O[0], y - O[1], lane - O[2]] : [lane - O[0], y - O[1], a - O[2]]; this.vec = vec;
      const dots = [], seen = new Set(), dotY = f.y + 0.03;
      this.time.trace.forEach((a, i) => { const key = Math.round(a * 40); if (seen.has(key)) return; seen.add(key); const c = vec(a, dotY), r = 0.045; dots.push({ lo: [c[0] - r, c[1], c[2] - r], size: [r * 2, 0.02, r * 2], c: "--focus", a: 0.95, mode: 3 }); });
      const a = vec(this.time.trace[0], dotY), b = vec(this.time.trace[this.time.trace.length - 1], dotY), lo = a.map((v, i) => Math.min(v, b[i]) - (i === 1 ? 0 : 0.012));
      dots.unshift({ lo, size: a.map((v, i) => i === 1 ? 0.01 : Math.abs(v - b[i]) + 0.024), c: "--focus", a: 0.5, mode: 3 });
      s.group("path", dots, {});
      if (x.wall) {
        const w = x.wall.map((v, i) => v - O[i]); s.group("goal", [{ lo: w.map(v => v - 0.004), size: [1.008, 1.008, 1.008], c: "--focus", a: 0.9, mode: 2 }], {}); s.group("solid", [{ lo: w, size: [1, 1, 1], c: "--target" }], {});
        picks.push({ lo: w, hi: w.map(v => v + 1), tip: ["The block to align with", x.wall.join(" "), x.wallNow ? "It can stand here from the start." : "Place it after the boat has stopped."] });
      }
      if (x.face !== undefined && !x.quiet) { const q = x.face - (f.x ? O[0] : O[2]), y = f.y - O[1] + 0.012, z = lane - (f.x ? O[2] : O[0]); s.group("line", [{ lo: f.x ? [q - 0.014, y, z - 1.6] : [z - 1.6, y, q - 0.014], size: f.x ? [0.028, 0.012, 3.2] : [3.2, 0.012, 0.028], c: "--ok", a: 0.95, mode: 3 }], {}); }
      if (x.second !== undefined) { s.group("boat2", E.boat(dir), {}); s.group("boat2box", [edge], {}); }
      s.group("start", [{ lo: vec(this.time.trace[0], f.y).map((v, i) => i === 1 ? v : v - HALF), size: [HALF * 2, 0.02, HALF * 2], c: "--glass", a: 0.8, mode: 2 }], {});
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
      const e = q.ext || 0, ready = s.drop < 0 || s.drop > this.dropTime * 0.8, end = this.t >= this.time.settle;
      set("ram", k(u, e)); set("head", k(u, q.head === undefined ? e : q.head)); set("kick", k(w, q.kick || 0)); set("rail", null, q.cart ? q.rail : undefined);
      set("front", k(u, q.front || 0)); set("back", k(u, q.back || 0)); set("reset", k(w, -(q.reset || 0)));
      const p = this.vec(q.along, f.y + q.y); set("boat", p, ready); set("boatbox", p, ready); set("cart", this.vec(q.along, f.y + 0.0625), ready && !!q.cart); set("path", null, ready); set("start", null, ready);
      if (this.x.second !== undefined) { const go = clamp((this.t - this.time.settle - 8) / 14, 0, 1), from = this.x.second + (this.x.second - q.along) * 1.1 * (1 - go), v = this.vec(from, f.y); set("boat2", v, ready && end && go > 0); set("boat2box", v, ready && end && go > 0); }
      const placed = this.x.wallNow || (end && this.t > this.time.settle + (this.x.second !== undefined ? 26 : 6)); set("goal", null, ready && !placed); set("solid", null, ready && !!placed);
      q.end = end; q.t = this.t; q.ready = ready; this.state = q; if (this.o.onState) this.o.onState(q, this.time); s.request();
    }
    tick(dt) {
      const s = this.s; let more = false;
      if (s.drop >= 0) { s.drop += dt; more = true; if (s.drop > this.dropTime + 0.6) s.drop = -1; this.apply(); if (s.drop >= 0 && s.drop < this.dropTime * 0.8) return true; }
      if (this.playing && this.plan) {
        this.t += dt * this.time.rate * this.speed; more = true;
        if (this.t >= this.time.total) { this.t = this.time.total; this.after += dt; if (this.o.onEnd && this.after > (this.o.pause || 0.9)) { this.after = 0; this.o.onEnd(); } else if (!this.o.onEnd) { this.playing = false; if (this.o.onPlay) this.o.onPlay(false); } }
        this.apply();
      }
      if (this.o.spin && this.playing && !s.held && !s.touched) { s.turn += dt * this.o.spin; more = true; }
      return more;
    }
    play(on) { if (on && this.t >= this.time.total - 0.01) this.t = 0; this.playing = on; this.after = 0; if (this.o.onPlay) this.o.onPlay(on); this.s.last = 0; this.s.request(); }
    seek(t) { this.s.drop = -1; this.t = clamp(t, 0, this.time.total); this.apply(); }
    step(n) { this.play(false); const l = this.time.lead, k = this.plan.kind === "machine" ? 10 : 1; this.seek(l + Math.round((this.t - l) / k + n) * k); }
  }

  function bar(player) {
    const { make } = root.UI, btn = make("button", { class: "btn sm main", type: "button", style: "min-width:70px" }, "Play"), range = make("input", { type: "range", min: 0, max: 1000, value: 0, "aria-label": "Time" }), read = make("span", { class: "read" }), sp = make("button", { class: "btn sm", type: "button", "aria-label": "Playback speed" }, "1×"), sizes = [1, 0.5, 0.25];
    const el = make("div", { class: "play" }, btn, range, read, sp), was = player.o.onState;
    btn.addEventListener("click", () => player.play(!player.playing)); range.addEventListener("input", () => { player.play(false); player.seek(range.value / 1000 * player.time.total); });
    sp.addEventListener("click", () => { const i = (sizes.indexOf(player.speed) + 1) % 3; player.speed = sizes[i]; sp.textContent = ["1×", "½×", "¼×"][i]; });
    player.o.onPlay = on => { btn.textContent = on ? "Pause" : "Play"; };
    player.o.onState = (q, T) => { range.value = q.t / T.total * 1000; read.innerHTML = `<b>${q.tick}</b> / ${q.of}`; read.title = q.unit ? "Steps" : "Game ticks"; if (was) was(q, T); };
    el.addEventListener("keydown", e => e.stopPropagation());
    return el;
  }
  root.Player = Player; root.playBar = bar;
})(self);
