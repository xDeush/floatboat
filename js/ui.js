(function (root) {
  "use strict";
  const doc = document.documentElement, listeners = [];
  function make(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { const v = attrs[k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "class") e.className = v; else e.setAttribute(k, v === true ? "" : v); }
    for (const q of kids.flat(Infinity)) if (q !== undefined && q !== null && q !== false) e.append(q);
    return e;
  }
  const NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, ...kids) { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); e.append(...kids.flat(Infinity).filter(Boolean)); return e; }
  async function copy(text, b) { const old = b.textContent; try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch (e) { b.textContent = "Could not copy"; } setTimeout(() => { b.textContent = old; }, 1300); }
  const command = text => make("div", { class: "cmd" }, make("code", null, text), make("button", { type: "button", onclick: e => copy(text, e.currentTarget) }, "Copy"));
  const TILE = ["o", "tx tx-light_gray_concrete", "tx tx-packed_ice", "tx tx-blue_ice", "tx tx-slime_block"], WORDS = ["empty", "concrete", "packed ice", "blue ice", "slime"];
  function floor(cols, stop) {
    return make("span", { class: "floor", role: "img", "aria-label": cols.map(c => c.map(q => WORDS[q]).join(", ")).join("; ") }, cols.map((c, u) => make("span", { class: "col" + (stop && stop.at === u ? " web" : "") }, c.map(q => make("i", { class: TILE[q] })))), stop ? make("span", { class: "stop" }, stop.kind === "web" ? "+ cobweb" : "+ powder snow") : null);
  }
  const sci = v => { if (!v) return "0"; const [m, e] = Math.abs(v).toExponential(2).split("e"); return (v < 0 ? "−" : "") + m + "e" + (e[0] === "-" ? "−" + e.slice(1) : e.slice(1)); };
  function digits(v, target) {
    const s = String(v), t = target === undefined ? s : String(target); let i = 0; while (i < s.length && s[i] === t[i]) i++;
    if (Number(s) === Number(t)) i = s.length; return make("span", { class: "dg" }, make("b", null, s.slice(0, i)), make("u", null, s.slice(i)));
  }
  const num = t => { const s = String(t).trim().replace(/−/g, "-").replace(",", "."); return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?d?$/i.test(s) ? parseFloat(s) : NaN; };
  function setTheme(t) { doc.dataset.theme = t; try { localStorage.setItem("floatboat-theme", t); } catch (e) { } name(); for (const f of listeners) f(); }
  const name = () => { for (const b of document.querySelectorAll("[data-theme-toggle]")) b.setAttribute("aria-label", doc.dataset.theme === "light" ? "Switch to dark colours" : "Switch to light colours"); };
  document.addEventListener("click", e => { if (e.target.closest("[data-theme-toggle]")) setTheme(doc.dataset.theme === "light" ? "dark" : "light"); for (const d of document.querySelectorAll(".menu > div:not([hidden])")) if (!d.parentElement.contains(e.target)) { d.hidden = true; d.previousElementSibling.setAttribute("aria-expanded", "false"); } });
  document.addEventListener("keydown", e => { if (e.key === "Escape") for (const d of document.querySelectorAll(".menu > div:not([hidden])")) { d.hidden = true; d.previousElementSibling.focus(); } });
  document.addEventListener("DOMContentLoaded", name);
  function menu(label, items) {
    const box = make("div", { hidden: true }, items.map(([t, f]) => make("button", { type: "button", onclick: e => { f(e.currentTarget); } }, t)));
    return make("div", { class: "menu" }, make("button", { class: "btn", type: "button", "aria-expanded": "false", onclick: e => { box.hidden = !box.hidden; e.currentTarget.setAttribute("aria-expanded", String(!box.hidden)); } }, label), box);
  }
  function download(format, plan, tag) {
    const f = plan.f, title = `floatboat ${tag} ${f.dir} ${f.x ? "x" : "z"}${plan.end.toFixed(4)}`;
    return root.Schematic.build(format, plan, title, `Boat stops at ${f.x ? "X" : "Z"} ${plan.end}. Lowest corner at ${plan.lo.join(" ")}. Made with floatboat.`).then(d => {
      const ext = { litematic: "litematic", schem: "schem", nbt: "nbt", commands: "mcfunction" }[format], a = make("a", { href: URL.createObjectURL(new Blob([d])), download: title.replace(/[^a-z0-9.-]+/gi, "_").toLowerCase() + "." + ext });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
  }
  root.UI = { make, svg, copy, command, floor, sci, digits, num, menu, download, onTheme: f => listeners.push(f), still: matchMedia("(prefers-reduced-motion: reduce)").matches };
})(self);
