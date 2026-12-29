document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const $ = id => document.getElementById(id), P = self.Physics, U = self.UI, D = self.Detail, make = U.make, svg = U.svg, HALF = 0.6875;
  const NAME = { x: { lo: "West edge", hi: "East edge" }, z: { lo: "North edge", hi: "South edge" } }, SIDE = { x: ["West", "East"], z: ["North", "South"] };
  const WORD = {
    float: ["aligned", "The block past this line catches the boat when a piston moves the block. The boat is not stuck in it."],
    touch: ["on the line", "The edge touches the line exactly. That is not enough: the block does not catch the boat."],
    gap: ["short", "The edge stops just before the line, so the block does not catch the boat."],
    deep: ["too deep", "The edge is over the line by 1e−7 or more. A block here collides with the boat."],
    free: ["free", "This edge is nowhere near a block line."]
  };
  let all = [], pick = null;
  function draw(axes, n) {
    const cx = axes.length > 1 ? n[0] : axes[0][0] === "x" ? n[0] : 0.5, cz = axes.length > 1 ? n[2] : axes[0][0] === "z" ? n[0] : 0.5, x0 = Math.floor(cx) - 2, z0 = Math.floor(cz) - 2, K = 60, X = v => (v - x0) * K, Z = v => (v - z0) * K, W = 5 * K, kids = [];
    for (let i = 0; i <= 5; i++) kids.push(svg("path", { d: `M${i * K} 0V${W}M0 ${i * K}H${W}`, class: "gridline" }));
    kids.push(svg("rect", { x: X(cx - HALF), y: Z(cz - HALF), width: 2 * HALF * K, height: 2 * HALF * K, class: "hull" }), svg("rect", { x: X(cx - HALF) + 11, y: Z(cz - HALF) + 11, width: 2 * HALF * K - 22, height: 2 * HALF * K - 22, class: "hull-in" }));
    for (const e of all) {
      const l = e.axis === "x" ? [X(e.edge), Z(cz - HALF), X(e.edge), Z(cz + HALF)] : [X(cx - HALF), Z(e.edge), X(cx + HALF), Z(e.edge)];
      kids.push(svg("line", { x1: l[0], y1: l[1], x2: l[2], y2: l[3], class: "edge " + e.kind + (e === pick ? " on" : "") }));
    }
    if (axes.length > 1) for (let i = 0; i < 5; i++) { kids.push(svg("text", { x: i * K + K / 2, y: W - 6, "text-anchor": "middle" }, String(x0 + i)), svg("text", { x: 5, y: i * K + K / 2 + 4 }, String(z0 + i))); }
    $("top").replaceChildren(svg("svg", { viewBox: `0 0 ${W} ${W}`, role: "img", "aria-label": "The boat from above, on the block grid" }, ...kids));
  }
  function run() {
    const t = $("paste").value, n = P.parsePos(t), bad = !n && !!t.trim(); $("perr").hidden = !bad; $("paste").setAttribute("aria-invalid", bad ? "true" : "false"); if (!n) return;
    const axes = n.length >= 3 ? [["x", n[0]], ["z", n[2]]] : [[/z/i.test(t) ? "z" : "x", n[0]]]; all = []; for (const [axis, v] of axes) for (const e of P.verdict(v)) all.push(Object.assign({}, e, { axis, pos: v, name: NAME[axis][e.side] }));
    const rank = { float: 0, touch: 1, gap: 2, deep: 3, free: 4 }, best = all.slice().sort((a, b) => rank[a.kind] - rank[b.kind] || Math.abs(a.past) - Math.abs(b.past))[0];
    const show = e => {
      pick = e; for (const b of $("edges").children) b.setAttribute("aria-pressed", b.e === e ? "true" : "false"); $("edge-name").textContent = `${e.name}, block line ${e.axis.toUpperCase()} ${e.boundary}`; $("edge-word").textContent = WORD[e.kind][1]; $("meter").replaceChildren(D.meter(e.past, e.name)); draw(axes, n);
    };
    $("edges").replaceChildren(...all.map(e => { const b = make("button", { type: "button", onclick: () => show(e) }, make("strong", null, e.name), make("span", { class: "where" }, e.kind === "free" ? `${Math.abs(e.past).toFixed(4)} from ${e.boundary}` : e.past === 0 ? `on ${e.boundary}` : `${U.sci(Math.abs(e.past))} ${e.past > 0 ? "past" : "before"} ${e.boundary}`), make("span", { class: "badge" + (e.kind === "float" ? "" : e.kind === "free" ? " off" : " no") }, WORD[e.kind][0])); b.e = e; return b; }));
    const good = all.filter(e => e.kind === "float"); show(best);
    const rows = [], helps = [];
    for (const [axis, v] of axes) for (const from of [-1, 1]) {
      const at = P.restAgainst(v, from), q = P.verdict(at), g = q.find(k => k.kind === "float"), m = g || q.slice().sort((a, b) => Math.abs(a.past) - Math.abs(b.past))[0];
      if (g) helps.push(`${SIDE[axis][from > 0 ? 1 : 0].toLowerCase()} side stops aligned with ${axis.toUpperCase()} ${g.boundary}`);
      rows.push(make("tr", null, make("td", null, SIDE[axis][from > 0 ? 1 : 0]), make("td", { class: "mono" }, `${axis.toUpperCase()} ${at}`), make("td", null, make("span", { class: "badge" + (g ? "" : " off") }, g ? `aligned with ${m.boundary}` : "not aligned"))));
    }
    $("partners").replaceChildren(...rows);
    $("answer").textContent = good.length ? `Aligned with ${good.map(e => `${e.axis.toUpperCase()} ${e.boundary}`).join(" and ")}.` : helps.length ? "A good helper boat." : "Not aligned."; $("answer").className = good.length || helps.length ? "yes" : "nope";
    $("helps").hidden = good.length > 0 || !helps.length; $("helps").textContent = `It is not aligned itself, but a boat pushed against its ${helps.join(", and against its ")}.`;
    const x = axes.length > 1 ? best.axis === "x" : axes[0][0] === "x", lane = n.length >= 3 ? Math.floor(x ? n[2] : n[0]) : 0, y = n.length >= 3 ? Math.floor(n[1] + 0.2) : 64;
    $("find").href = "finder.html#" + new URLSearchParams({ mode: "floor", aim: "exact", axis: x ? "x" : "z", at: String(best.pos), lane, y, cols: 7 }); history.replaceState(null, "", "#pos=" + n.slice(0, 3).join(","));
  }
  $("cmd").append(U.command("/data get entity @e[type=#minecraft:boat,sort=nearest,limit=1] Pos"));
  const demo = [["Aligned", "[119.3125000646d, 64.0d, 40.5d]"], ["Helper boat past the line", "[120.68750000953675d, 64.0d, 40.5d]"], ["Touching", "[119.3125d, 64.0d, 40.5d]"]];
  $("samples").append(...demo.map(([t, v]) => make("button", { class: "btn sm", type: "button", onclick: () => { $("paste").value = v; run(); } }, t)));
  $("paste").addEventListener("input", run); const load = () => { const h = new URLSearchParams(location.hash.slice(1)).get("pos"); $("paste").value = h ? `[${h.split(",").join(", ")}]` : demo[0][1]; run(); }; addEventListener("hashchange", load); load();
});
