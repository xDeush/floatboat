(function (root) {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const hex = s => { s = s.trim().replace("#", ""); if (s.length === 3) s = s.replace(/./g, "$&$&"); const n = parseInt(s, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const css = name => hex(getComputedStyle(document.documentElement).getPropertyValue(name) || "#888888");

  const BOX_VS = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
  layout(location=2) in vec3 iMin; layout(location=3) in vec3 iSize; layout(location=4) in vec4 iCol; layout(location=5) in vec2 iMisc;
  uniform mat4 uVP; uniform vec3 uOff; uniform float uDrop;
  out vec2 vUV; flat out vec2 vDim; flat out vec4 vCol; flat out float vMode; flat out float vLit; out float vDist;
  void main(){
    float k = uDrop < 0. ? 1. : clamp((uDrop - iMisc.y) / .42, 0., 1.);
    float e = 1. - pow(1. - k, 3.);
    vec3 c = iMin + iSize * .5, p = c + (aPos - .5) * iSize * mix(.55, 1., e);
    p.y += (1. - e) * 1.6;
    if (k <= 0.) p = vec3(0., -9999., 0.);
    vec3 n = abs(aNrm);
    vUV = n.x > .5 ? aPos.zy * iSize.zy : n.y > .5 ? aPos.xz * iSize.xz : aPos.xy * iSize.xy;
    vDim = n.x > .5 ? iSize.zy : n.y > .5 ? iSize.xz : iSize.xy;
    vLit = n.x > .5 ? .68 : n.z > .5 ? .83 : aNrm.y > 0. ? 1. : .5;
    vCol = iCol; vMode = iMisc.x;
    gl_Position = uVP * vec4(p + uOff, 1.); vDist = gl_Position.w;
  }`;
  const BOX_FS = `#version 300 es
  precision highp float;
  in vec2 vUV; flat in vec2 vDim; flat in vec4 vCol; flat in float vMode; flat in float vLit; in float vDist;
  uniform vec3 uFogC; uniform vec2 uFog; uniform float uPx; out vec4 o;
  void main(){
    vec2 d = min(vUV, vDim - vUV) / max(fwidth(vUV), vec2(1e-6));
    float w = (vMode > 1.5 ? 1.15 : .8) * uPx, line = 1. - smoothstep(w - .6, w + .6, min(d.x, d.y));
    vec3 c = vCol.rgb * mix(1., vLit, vMode > 2.5 ? 0. : 1.); float a = vCol.a;
    if (vMode > 2.5) a = vCol.a;
    else if (vMode > 1.5) { a = mix(vCol.a * .12, vCol.a, line); c = vCol.rgb; }
    else if (vMode > .5) { c = mix(c, c * .5, line * .75); a = mix(a, max(a, .85), line); }
    float f = clamp((vDist - uFog.x) / (uFog.y - uFog.x), 0., 1.);
    o = vec4(mix(c, uFogC, f), a);
    if (o.a < .004) discard;
  }`;
  const GND_VS = `#version 300 es
  layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec3 uC; uniform float uR; out vec2 vP;
  void main(){ vP = uC.xz + aPos * uR; gl_Position = uVP * vec4(vP.x, uC.y, vP.y, 1.); }`;
  const GND_FS = `#version 300 es
  precision highp float; in vec2 vP; uniform vec3 uC; uniform float uR; uniform vec3 uBg; uniform vec3 uGrid; uniform vec4 uTex; uniform sampler2D uS; uniform float uK; uniform float uPx; out vec4 o;
  void main(){
    vec2 w = max(fwidth(vP), vec2(1e-5)), g = abs(fract(vP - .5) - .5) / w;
    float line = 1. - smoothstep(.2, 1.1 * uPx, min(g.x, g.y)); line *= 1. - smoothstep(.25, .8, max(w.x, w.y));
    float far = 1. - smoothstep(.35, 1., length(vP - uC.xz) / uR);
    vec2 t = (vP - uTex.xy) / uTex.zw; float s = all(greaterThan(t, vec2(0.))) && all(lessThan(t, vec2(1.))) ? texture(uS, t).r * uK : 0.;
    vec3 c = mix(uBg, uGrid, line * far); o = vec4(c * (1. - s * .42), 1.);
  }`;

  function mul(a, b) { const m = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return m; }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  const ring = Array.from({ length: 48 }, (_, i) => [Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24)]);
  function spread(half, el, d) {
    const r = Math.hypot(half[0], half[2]), ce = Math.cos(el), se = Math.sin(el); let x = 0, lo = Infinity, hi = -Infinity;
    for (const h of [-half[1], half[1]]) for (const [c, s] of ring) { const w = d - (h * se + r * s * ce); if (w <= 0) return null; x = Math.max(x, Math.abs(r * c) / w); const y = (h * ce - r * s * se) / w; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return { x, y: (hi - lo) / 2, mid: (hi + lo) / 2 };
  }
  function reach(half, el, tx, ty) {
    let a = 0.5, b = 4000; for (let i = 0; i < 44; i++) { const d = (a + b) / 2, q = spread(half, el, d); if (q && q.x <= tx && q.y <= ty) b = d; else a = d; }
    return b;
  }
  function before(a, b, eye) {
    let r = 0;
    for (let k = 0; k < 3; k++) {
      const s = a.lo[k] >= b.hi[k] - 1e-4 ? (eye[k] > a.lo[k] ? 1 : eye[k] < b.hi[k] ? -1 : 2) : b.lo[k] >= a.hi[k] - 1e-4 ? (eye[k] > b.lo[k] ? -1 : eye[k] < a.hi[k] ? 1 : 2) : 0;
      if (s === 2 || (s && r && s !== r)) return 0; if (s) r = s;
    }
    if (r) return r;
    const inside = (p, q) => p.lo.every((v, i) => v >= q.lo[i] - 1e-4 && p.hi[i] <= q.hi[i] + 1e-4);
    return inside(b, a) ? 1 : inside(a, b) ? -1 : 0;
  }
  function order(list, eye) {
    const n = list.length, need = new Int32Array(n), over = list.map(() => []), out = [], done = new Uint8Array(n);
    const far = list.map(q => { let s = 0; for (let k = 0; k < 3; k++) { const v = Math.max(q.lo[k] - eye[k], 0, eye[k] - q.hi[k]); s += v * v; } return s; });
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const r = before(list[i], list[j], eye); if (r > 0) { need[i]++; over[j].push(i); } else if (r < 0) { need[j]++; over[i].push(j); } }
    while (out.length < n) {
      let best = -1, any = -1; for (let i = 0; i < n; i++) if (!done[i]) { if (!need[i] && (best < 0 || far[i] > far[best])) best = i; if (any < 0 || far[i] > far[any]) any = i; }
      const i = best < 0 ? any : best; done[i] = 1; out.push(list[i]); for (const j of over[i]) need[j]--;
    }
    return out;
  }

  class Stage {
    constructor(host, opt) {
      const o = this.o = Object.assign({ pad: [24, 24, 24, 24], az: 0.55, el: 0.5 }, opt);
      this.host = host;
      const cv = this.cv = document.createElement("canvas"); host.prepend(cv);
      cv.tabIndex = 0; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", o.name || "3D view of the build. Drag to turn, arrow keys also turn it.");
      const gl = this.gl = cv.getContext("webgl2", { antialias: true, alpha: false });
      if (!gl) { cv.remove(); const m = document.createElement("div"); m.className = "gl-none"; m.textContent = "The 3D view needs WebGL 2."; host.prepend(m); this.dead = true; return; }
      this.box = this.program(BOX_VS, BOX_FS); this.gnd = this.program(GND_VS, GND_FS);
      this.cube = this.buffer(cube());
      this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad); this.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
      this.tex = gl.createTexture(); this.texBox = [0, 0, 1, 1];
      this.flow = this.vao(gl.createBuffer()); this.groups = new Map(); this.marks = []; this.pickable = [];
      this.az = o.az; this.el = o.el; this.zoom = 1; this.pan = [0, 0]; this.fitBox = [[0, 0, 0], [1, 1, 1]]; this.drop = -1; this.ground = 0; this.turn = 0;
      this.lab = document.createElement("div"); this.lab.className = "gl-labels"; host.append(this.lab);
      this.tip = document.createElement("div"); this.tip.className = "gl-tip"; this.tip.hidden = true; host.append(this.tip);
      this.input(); this.theme();
      new ResizeObserver(() => { this.size(); this.draw(); }).observe(host); this.size();
      this.seen = true; new IntersectionObserver(e => { this.seen = e[e.length - 1].isIntersecting; if (this.seen) this.request(); }).observe(host);
      cv.addEventListener("webglcontextlost", e => { e.preventDefault(); this.dead = true; });
    }
    program(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i).name; u[q] = gl.getUniformLocation(p, q); }
      return { p, u };
    }
    buffer(data) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
    vao(b) {
      const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cube);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      [[2, 3, 0], [3, 3, 12], [4, 4, 24], [5, 2, 40]].forEach(([l, n, at]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 48, at); gl.vertexAttribDivisor(l, 1); });
      gl.bindVertexArray(null); return { vao, b, n: 0 };
    }
    theme() { this.pal = {}; this.bg = css("--scene"); this.grid = css("--grid"); if (this.rebuild) this.rebuild(); this.request(); }
    color(c) { if (Array.isArray(c)) return c; if (c[0] === "#") return hex(c); return this.pal[c] || (this.pal[c] = css(c)); }

    clear() { const gl = this.gl; for (const g of this.groups.values()) if (g.solid) { gl.deleteBuffer(g.solid.b); gl.deleteVertexArray(g.solid.vao); } this.groups.clear(); this.pickable = []; }
    group(name, boxes, o) {
      const g = Object.assign({ name, off: [0, 0, 0], show: true, drop: false }, o), gl = this.gl;
      const row = q => { const c = this.color(q.c); return [...q.lo, ...q.size, c[0], c[1], c[2], q.a === undefined ? 1 : q.a, q.mode === undefined ? 1 : q.mode, g.drop ? q.delay || 0 : -1e3]; };
      const see = q => (q.a !== undefined && q.a < 1) || q.mode === 2, solid = boxes.filter(q => !see(q));
      if (solid.length) { g.solid = this.vao(gl.createBuffer()); gl.bindBuffer(gl.ARRAY_BUFFER, g.solid.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(solid.flatMap(row)), gl.STATIC_DRAW); g.solid.n = solid.length; }
      g.clear = boxes.filter(see).map(q => ({ row: row(q), lo: q.lo, hi: q.lo.map((v, i) => v + q.size[i]) }));
      this.groups.set(name, g); this.request(); return g;
    }
    shadows(cells, ground) {
      this.ground = ground; const k = 12, m = 2;
      if (!cells.length) { this.texBox = [0, 0, 1, 1]; cells = [[-99, -99]]; }
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of cells) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x + 1); z1 = Math.max(z1, z + 1); }
      x0 -= m; z0 -= m; x1 += m; z1 += m; const w = Math.round((x1 - x0) * k), h = Math.round((z1 - z0) * k); let a = new Float32Array(w * h);
      for (const [x, z] of cells) for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) a[((z - z0) * k + j) * w + (x - x0) * k + i] = 1;
      const r = 6;
      for (let pass = 0; pass < 2; pass++) for (const v of [0, 1]) { const b = new Float32Array(w * h), n = v ? h : w, m2 = v ? w : h, st = v ? w : 1, sl = v ? 1 : w; for (let l = 0; l < m2; l++) { let s = 0; for (let i = -r; i < n; i++) { const p = i + r, q = i - r - 1; if (p < n) s += a[l * sl + p * st]; if (q >= 0) s -= a[l * sl + q * st]; if (i >= 0) b[l * sl + i * st] = s / (2 * r + 1); } } a = b; }
      const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(a, q => q * 255));
      for (const [p, q] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, q);
      this.texBox = [x0, z0, x1 - x0, z1 - z0];
    }
    get(name) { return this.groups.get(name); }

    size() {
      if (this.dead) return;
      const r = Math.min(2, devicePixelRatio || 1), w = this.host.clientWidth, h = this.host.clientHeight;
      this.W = w || 1; this.H = h || 1; this.px = r;
      const cw = Math.max(1, Math.round(w * r)), ch = Math.max(1, Math.round(h * r));
      if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
      if (this.o.resize) this.o.resize(this);
    }
    camera() {
      const az = this.az + this.turn, el = this.el, ce = Math.cos(el), se = Math.sin(el), sa = Math.sin(az), ca = Math.cos(az);
      const back = [sa * ce, se, ca * ce], right = [ca, 0, -sa], up = [-sa * se, ce, -ca * se];
      const t = Math.tan(0.27), [pl, pt, pr, pb] = this.o.pad, fw = Math.max(60, this.W - pl - pr), fh = Math.max(60, this.H - pt - pb);
      const asp = this.W / this.H, tx = t * asp * fw / this.W, ty = t * fh / this.H, [lo, hi] = this.fitBox, key = [el, this.o.el, tx, ty, ...lo, ...hi].join();
      if (this.fitKey !== key) { this.fitKey = key; const half = lo.map((v, i) => (hi[i] - v) / 2), d = Math.max(reach(half, this.o.el, tx, ty), reach(half, el, tx, ty)); this.fit = { d, mid: spread(half, el, d).mid }; }
      const d = this.fit.d / this.zoom, u = 2 * d * t / this.H, c = lo.map((v, i) => (v + hi[i]) / 2 - right[i] * this.pan[0] * u + up[i] * this.pan[1] * u);
      const eye = c.map((v, i) => v + back[i] * d), n = Math.max(0.05, d * 0.02), f = d * 12 + 60;
      const V = new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right, eye), -dot(up, eye), -dot(back, eye), 1]);
      const ox = (pl - pr) / this.W, oy = (pb - pt) / this.H - this.fit.mid / t;
      const Pm = new Float32Array([1 / (t * asp), 0, 0, 0, 0, 1 / t, 0, 0, -ox, -oy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
      this.cam = { vp: mul(Pm, V), eye, back, right, up, d, t, asp, ox, oy, c };
    }
    project(p) { const m = this.cam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w + 1) / 2 * this.W, (1 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w) / 2 * this.H, w]; }

    draw() {
      if (this.dead || !this.W) return;
      this.camera();
      const gl = this.gl, { vp, eye, d, c } = this.cam;
      gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(...this.bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true);
      gl.useProgram(this.gnd.p); let u = this.gnd.u;
      gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3f(u.uC, c[0], this.ground - 0.004, c[2]); gl.uniform1f(u.uR, d * 2.4 + 6); gl.uniform3fv(u.uBg, this.bg); gl.uniform3fv(u.uGrid, this.grid); gl.uniform4fv(u.uTex, this.texBox); gl.uniform1f(u.uPx, this.px);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(u.uS, 0); gl.uniform1f(u.uK, this.drop < 0 ? 1 : Math.max(0, Math.min(1, (this.drop - 0.35) / Math.max(0.3, (this.dropTime || 1) - 0.35))));
      gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(this.box.p); u = this.box.u; gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uFogC, this.bg); gl.uniform2f(u.uFog, d * 2.2 + 14, d * 5 + 40); gl.uniform1f(u.uPx, this.px);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      const all = [...this.groups.values()].filter(g => g.show); gl.uniform1f(u.uDrop, this.drop);
      for (const g of all) if (g.solid) { gl.uniform3fv(u.uOff, g.off); gl.bindVertexArray(g.solid.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, g.solid.n); }
      const list = []; for (const g of all) for (const q of g.clear) list.push({ row: q.row, lo: q.lo.map((v, i) => v + g.off[i]), hi: q.hi.map((v, i) => v + g.off[i]) });
      if (list.length) {
        const data = new Float32Array(list.length * 12); order(list, eye).forEach((q, i) => { data.set(q.row, i * 12); data.set(q.lo, i * 12); });
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform3f(u.uOff, 0, 0, 0);
        gl.bindVertexArray(this.flow.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.flow.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, list.length);
      }
      gl.depthMask(true); gl.bindVertexArray(null);
      this.place();
    }
    label(list) {
      this.marks = list.map(m => { const e = document.createElement("div"); if (m.cls) e.className = m.cls; if (m.n) { const i = document.createElement("i"); i.textContent = m.n; e.append(i); } e.append(m.text); return Object.assign({ e }, m); });
      this.lab.replaceChildren(...this.marks.map(m => m.e)); for (const m of this.marks) { m.w = m.e.offsetWidth; m.h = m.e.offsetHeight; } this.request();
    }
    place() {
      const used = [];
      for (const m of this.marks) {
        const o = m.lift || 0, p = typeof m.at === "function" ? m.at() : m.at; if (!p || (m.when && !m.when())) { m.e.style.visibility = "hidden"; continue; }
        const [x, y, w] = this.project(p); let X = clamp(x - m.w / 2, 6, Math.max(6, this.W - m.w - 6)), Y = y - m.h - 10, n = 0; const top = Y;
        while (n++ < 8) { const hit = used.find(r => X < r[2] + 4 && X + m.w > r[0] - 4 && Y < r[3] + 4 && Y + m.h > r[1] - 4); if (!hit) break; Y = hit[1] - m.h - 5; }
        const full = top - Y, fresh = m.e.style.visibility !== "visible"; m.lift = fresh || Math.abs(full - o) < 0.5 ? full : o + (full - o) * 0.22; if (m.lift !== full) this.request(); used.push([X, Y, X + m.w, Y + m.h]); Y = top - m.lift;
        const ok = w > 0 && Y > 2 && Y < this.H - m.h && x > -20 && x < this.W + 20; m.e.style.visibility = ok ? "visible" : "hidden";
        if (ok) m.e.style.transform = `translate(${Math.round(X)}px,${Math.round(Y)}px)`; else used.pop();
      }
    }
    ray(mx, my) { const k = this.cam, X = (mx / this.W * 2 - 1 - k.ox) * k.t * k.asp, Y = (1 - my / this.H * 2 - k.oy) * k.t; return [k.eye, k.right.map((r, i) => r * X + k.up[i] * Y - k.back[i])]; }
    pick(mx, my) {
      if (!this.cam) return null; const [o, d] = this.ray(mx, my); let best = null, bt = Infinity;
      for (const q of this.pickable) {
        const g = q.group && this.groups.get(q.group); if (g && !g.show) continue; const f = g ? g.off : [0, 0, 0]; let a = 0, b = Infinity;
        for (let i = 0; i < 3; i++) { const u = (q.lo[i] + f[i] - o[i]) / d[i], v = (q.hi[i] + f[i] - o[i]) / d[i]; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
        if (a <= b && a < bt) { bt = a; best = q; }
      }
      return best;
    }
    input() {
      const cv = this.cv, pts = new Map(); let mode = null, gap = 0;
      const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); mode = e.shiftKey || e.button ? "pan" : "turn"; this.tip.hidden = true; this.held = true; gap = 0; });
      cv.addEventListener("pointermove", e => {
        const p = at(e), q = pts.get(e.pointerId);
        if (!q) { if (e.pointerType === "mouse") this.hover(p); return; }
        pts.set(e.pointerId, p); this.touched = true;
        if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.zoom = clamp(this.zoom * g / gap, 0.4, 14); gap = g; }
        else if (mode === "pan") { this.pan[0] += p[0] - q[0]; this.pan[1] += p[1] - q[1]; }
        else { this.az -= (p[0] - q[0]) * 0.008; this.el = clamp(this.el + (p[1] - q[1]) * 0.006, 0.04, 1.5); }
        this.request();
      });
      const up = e => { pts.delete(e.pointerId); gap = 0; if (!pts.size) this.held = false; };
      cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("pointerleave", () => { this.tip.hidden = true; });
      cv.addEventListener("contextmenu", e => e.preventDefault());
      cv.addEventListener("wheel", e => { if (!e.ctrlKey && document.activeElement !== cv) return; e.preventDefault(); this.touched = true; this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0014), 0.4, 14); this.request(); }, { passive: false });
      cv.addEventListener("dblclick", () => this.home());
      cv.addEventListener("keydown", e => {
        const k = e.key; if (k === "ArrowLeft") this.az += 0.12; else if (k === "ArrowRight") this.az -= 0.12; else if (k === "ArrowUp") this.el = clamp(this.el + 0.08, 0.04, 1.5); else if (k === "ArrowDown") this.el = clamp(this.el - 0.08, 0.04, 1.5);
        else if (k === "+" || k === "=") this.zoom = clamp(this.zoom * 1.15, 0.4, 14); else if (k === "-") this.zoom = clamp(this.zoom / 1.15, 0.4, 14); else if (k === "0") this.home(); else return;
        if (k !== "0") this.touched = true; e.preventDefault(); e.stopPropagation(); this.request();
      });
    }
    home() { this.az = this.o.az; this.el = this.o.el; this.zoom = 1; this.pan = [0, 0]; this.turn = 0; this.touched = false; this.request(); }
    hover(p) {
      const q = this.pick(p[0], p[1]);
      if (!q || !q.tip) { this.tip.hidden = true; return; }
      if (this.tipFor !== q) { this.tipFor = q; const b = document.createElement("b"); b.textContent = q.tip[0]; const list = [b]; if (q.tip[1]) { const c = document.createElement("code"); c.textContent = q.tip[1]; list.push(c); } if (q.tip[2]) { const s = document.createElement("div"); s.textContent = q.tip[2]; list.push(s); } this.tip.replaceChildren(...list); }
      this.tip.hidden = false; const w = this.tip.offsetWidth, h = this.tip.offsetHeight;
      this.tip.style.left = clamp(p[0] + 16, 4, this.W - w - 4) + "px"; this.tip.style.top = clamp(p[1] + 16 + h > this.H ? p[1] - h - 10 : p[1] + 16, 4, this.H - h - 4) + "px";
    }
    request() { if (this.dead || this.raf) return; this.raf = requestAnimationFrame(t => { this.raf = 0; const dt = Math.min(0.12, (t - (this.last || t)) / 1000); this.last = t; const more = this.tick ? this.tick(dt) : false; if (this.seen !== false) this.draw(); if (more && this.seen !== false && !document.hidden) this.request(); else this.last = 0; }); }
  }

  function cube() {
    const out = [], F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
    for (const [n, u, v] of F) { const o = n.map(q => q > 0 ? 1 : 0), p = (a, b) => o.map((q, i) => q + u[i] * a + v[i] * b); for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) out.push(...p(a, b), ...n); }
    return new Float32Array(out);
  }
  Object.assign(Stage, { spread, reach, before, order }); root.Stage = Stage; root.Ease = { clamp, ease };
})(self);
