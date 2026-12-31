"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { root, read } = require("./load.js");
const pages = fs.readdirSync(root).filter(f => f.endsWith(".html")), css = read("site.css");
const vars = sel => Object.fromEntries([...css.slice(css.indexOf(sel)).split("}")[0].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map(m => [m[1], m[2]]));
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const [name, t] of [["dark", vars(":root {")], ["light", vars(':root[data-theme="light"]')]]) test(`${name}: text and controls have enough contrast`, () => {
  for (const f of ["fg", "fg-2", "fg-3", "brand-text", "ok", "bad", "boat"]) for (const b of ["bg", "card", "raise", "field"]) assert.ok(ratio(t[f], t[b]) >= 4.5, `${f} on ${b}: ${ratio(t[f], t[b]).toFixed(2)}`);
  for (const f of ["fg", "fg-2", "ok", "boat"]) assert.ok(ratio(t[f], t.scene) >= 4.5, `${f} on scene`);
  assert.ok(ratio(t["on-brand"], t.brand) >= 4.5, "button text"); for (const b of ["bg", "card", "field"]) { assert.ok(ratio(t["line-2"], t[b]) >= 3, `line-2 on ${b}`); assert.ok(ratio(t.focus, t[b]) >= 3, `focus on ${b}`); }
});
test("every local link and file exists", () => { for (const p of pages) for (const [, u] of read(p).matchAll(/(?:href|src)="([^"#?]+)/g)) if (!/^(https?:|mailto:|data:)/.test(u)) assert.ok(fs.existsSync(path.join(root, u)), `${p} → ${u}`); for (const [, u] of css.matchAll(/url\((fonts[^)]+)\)/g)) assert.ok(fs.existsSync(path.join(root, u)), u); });
test("nothing is loaded from another site", () => { for (const p of pages) assert.ok(!/<(?:script|img|link|iframe)[^>]+(?:src|href)="https?:(?!\/\/[^"]*"[^>]*rel="canonical")/.test(read(p)), p); assert.ok(!/url\(['"]?https?:/.test(css)); });
test("every page credits floatcart and has a title, a description and one h1", () => { for (const p of pages) { const h = read(p); assert.match(h, /github\.com\/obsidivision\/Minecart/, p); assert.match(h, /<title>[^<]+<\/title>/, p); assert.match(h, /name="description" content="[^"]{30,}"/, p); assert.equal((h.match(/<h1/g) || []).length, 1, p); } });
test("ids are unique and every label points at a field", () => { for (const p of pages) { const h = read(p), ids = [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]); assert.equal(new Set(ids).size, ids.length, p); for (const [, f] of h.matchAll(/<label[^>]*\sfor="([^"]+)"/g)) assert.ok(ids.includes(f), `${p} label ${f}`); } });
test("every page asks for the current files, so no browser shows an old version", () => { const s = require("../tools/stamp.js"); for (const f in s.out) assert.equal(s.read(f), s.out[f], `${f} is out of date, run npm run stamp`); for (const p of pages) for (const [, u] of read(p).matchAll(/(?:href|src)="((?:site\.css|js\/)[^"]*)"/g)) assert.ok(u.endsWith("?v=" + s.version), `${p}: ${u}`); });
test("every page says whose the textures are and that this is not official", () => { for (const p of pages) { const h = read(p); assert.match(h, /textures[^<]*belong to Mojang/, p); assert.match(h, /Not an official Minecraft product\. Not approved by or associated with Mojang or Microsoft\./, p); } });
test("the maker's name links to the channel wherever it stands", () => { const link = '<a href="https://www.youtube.com/@xDeush" target="_blank" rel="noopener">xDeush</a>'; for (const p of pages) { const h = read(p); assert.ok(h.includes(link), p); assert.ok(!h.split(link).join("").includes("xDeush"), `${p} has the name without the link`); } });
test("the site speaks of an exact position, not of a target block", () => { for (const p of [...pages, ...fs.readdirSync(path.join(root, "js")).map(f => "js/" + f)]) assert.ok(!/target block/i.test(read(p)), p); });
