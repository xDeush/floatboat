document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const $ = id => document.getElementById(id), R = self.LabResults, NAME = { snow: "Floor and powder snow", web: "Floor and cobweb", floor: "Floor only", position: "Floor for a random exact position", ghast: "Dried ghast", trapdoor: "Open trapdoor", honey: "Honey block, half push", park: "Other blocks on the piston", machine: "Flying machine" };
  const cell = t => { const e = document.createElement("td"); e.textContent = t; return e; }, line = (n, l) => { const r = document.createElement("tr"), c = l.flatMap(q => q.measured.map(v => v === q.predicted)); r.append(cell(n), cell(c.length), cell(c.filter(Boolean).length)); return r; };
  $("table").append(...Object.keys(NAME).map(k => line(NAME[k], R.filter(r => r.build === k))), line("All", R)); $("runs").textContent = R.reduce((s, r) => s + r.measured.length, 0);
  const rules = [...document.querySelectorAll(".rule")], topics = [...document.querySelectorAll(".topic")], links = [...document.querySelectorAll(".toc a")], q = $("q");
  q.addEventListener("input", () => {
    const w = q.value.toLowerCase().replace(/-/g, "−").split(/\s+/).filter(Boolean); for (const r of rules) { const t = r.textContent.toLowerCase(); r.hidden = !w.every(k => t.includes(k)); }
    for (const t of topics) t.hidden = t.id === "tests" ? w.length > 0 : ![...t.querySelectorAll(".rule")].some(r => !r.hidden); $("none").hidden = rules.some(r => !r.hidden);
  });
  addEventListener("keydown", e => { if (e.key === "/" && e.target !== q) { e.preventDefault(); q.focus(); } else if (e.key === "Escape" && e.target === q) { q.value = ""; q.dispatchEvent(new Event("input")); } });
  const mark = () => { let on = topics[0]; for (const t of topics) if (!t.hidden && t.getBoundingClientRect().top < 160) on = t; if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) on = topics[topics.length - 1]; for (const a of links) a.classList.toggle("on", a.hash === "#" + on.id); };
  addEventListener("scroll", mark, { passive: true }); mark();
});
