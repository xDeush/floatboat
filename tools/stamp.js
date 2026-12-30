"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n"), bare = t => t.replace(/((?:href|src)="(?:site\.css|js\/[\w-]+\.js))\?v=\w*"/g, '$1"');
const pages = fs.readdirSync(root).filter(f => f.endsWith(".html")), files = ["site.css", ...fs.readdirSync(path.join(root, "js")).map(f => "js/" + f), ...pages].sort();
const hash = crypto.createHash("sha256"); for (const f of files) hash.update(f + "\n" + bare(read(f)) + "\n");
const version = hash.digest("hex").slice(0, 8), out = { "version.txt": version + "\n" };
for (const p of pages) out[p] = bare(read(p)).replace(/((?:href|src)="(?:site\.css|js\/[\w-]+\.js))"/g, `$1?v=${version}"`);
if (require.main === module) { for (const f in out) fs.writeFileSync(path.join(root, f), out[f]); console.log(version); }
module.exports = { version, out, read };
