(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.Floor = factory(); root.FloorSource = factory.toString(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const f = Math.fround;
  const SYM = ".SIBL";
  const FR = [0, f(0.6), f(0.98), f(0.989), f(0.8)];
  const HALF = 0.6875, LEN = 1.375, START = 0.51, E = 1e-7;
  const STOPS = { web: 0.25, snow: f(0.9) };
  const DIRS = { east: [1, 1], west: [1, -1], south: [0, 1], north: [0, -1] };

  function parse(text) {
    return text.trim().split(/\s+/).filter(c => !c.includes("@")).map(c => [...c].map(ch => SYM.indexOf(ch)));
  }
  function parseStop(text) {
    const m = /(web|snow)@(\d+)/.exec(text);
    return m ? { kind: m[1], at: Number(m[2]) } : null;
  }
  const format = (cols, stop) => cols.map(c => c.map(q => SYM[q]).join("")).join(" ") + (stop ? ` ${stop.kind}@${stop.at}` : "");

  function cellAt(cols, sg, base, lane, u, v) {
    const i = sg > 0 ? u - base : base - 1 - u, r = v - lane + 1;
    return i >= 0 && i < cols.length && r >= 0 && r < 3 ? cols[i][r] : 0;
  }

  function run(cols, dir, base, lane, opts) {
    const [isX, sg] = DIRS[dir], o = opts || {};
    const side = lane + 0.5 + (o.side || 0);
    const rear = o.rear === undefined ? 0.25 : o.rear;
    let x = base + sg * (rear + HALF);
    const trace = [x];
    const lo = sg > 0 ? base : base - 0.5, hi = sg > 0 ? base + 0.5 : base;
    const mn = x - HALF, mx = x + HALF;
    if (!(lo < mx && hi > mn)) return { trace, end: NaN, ok: false };
    let d = sg > 0 ? hi - mn : mx - lo;
    d = Math.min(d, 0.5) + 0.01;
    x = x + d * sg;
    trace.push(x);
    let vel = sg, ok = false, stuck = 0;
    const net = o.stop ? base + sg * (o.stop.at + 1e-5) : 0;
    const v0 = Math.floor(side - HALF), v1 = Math.ceil(side + HALF);
    for (let t = 0; t < 4000; t++) {
      const u0 = Math.floor(x - HALF + E), u1 = Math.ceil(x + HALF - E);
      let sum = 0, n = 0;
      if (isX) {
        for (let u = u0; u < u1; u++) for (let v = v0; v < v1; v++) {
          const q = cellAt(cols, sg, base, lane, u, v);
          if (q) { sum = f(sum + FR[q]); n++; }
        }
      } else {
        for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) {
          const q = cellAt(cols, sg, base, lane, u, v);
          if (q) { sum = f(sum + FR[q]); n++; }
        }
      }
      const last = sg > 0 ? u1 - 1 - base : base - 1 - u0;
      if (!n || last >= cols.length) break;
      vel = vel * f(sum / n);
      if (stuck) { x = x + vel * stuck; trace.push(x); ok = Math.abs(x - base) + HALF <= cols.length; break; }
      if (vel * vel <= 1e-7) { ok = true; break; }
      x = x + vel;
      trace.push(x);
      if (o.stop && (x + sg * HALF - net) * sg > 0) stuck = STOPS[o.stop.kind];
    }
    return { trace, end: x, ok, ticks: trace.length - 1, rear: (x - sg * HALF - base) * sg };
  }

  function types(allowed) {
    const out = [];
    for (let a = 0; a < allowed.length; a++) for (let b = a; b < allowed.length; b++) for (let c = b; c < allowed.length; c++) {
      const w = [allowed[a], allowed[b], allowed[c]];
      if (!w.some(q => q === 1 || q === 2 || q === 3)) continue;
      let sum = 0, n = 0, cost = 0;
      for (const q of w) { if (q) { sum += FR[q]; n++; } if (q !== 1) cost++; }
      out.push({ w, sum, n, cost });
    }
    out.sort((p, q) => p.cost - q.cost);
    return out;
  }
  const PERM = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  function perms(w, first) {
    const seen = new Set(), out = [];
    for (const p of PERM) {
      const q = [w[p[0]], w[p[1]], w[p[2]]], k = q.join("");
      if (seen.has(k) || (first ? q[1] !== 0 : q[1] === 0 || q[1] === 4)) continue;
      seen.add(k); out.push(q);
    }
    return out;
  }

  function choices(allowed) {
    const T = types([0, ...allowed.filter(q => q)]), hole = allowed.includes(0), all = T.map((_, i) => i);
    return {
      T,
      first: all.filter(i => T[i].w.includes(0)),
      rest: all.filter(i => (hole || !T[i].w.includes(0)) && perms(T[i].w, false).length)
    };
  }

  function* search(job) {
    const { T, first: usable, rest: every } = choices(job.allowed), goals = job.goals, slack = 2e-6;
    const P = T.map(t => [perms(t.w, true), perms(t.w, false)]);
    const first = job.parts ? usable.filter((_, i) => i % job.parts === job.part) : usable;
    const sums = Float64Array.from(T, t => t.sum), ns = Int32Array.from(T, t => t.n);
    const depth = new Int32Array(16);
    let tried = 0, exact = 0, tick = 0;
    const want = goals.map(g => {
      const sg = DIRS[g.dir][1];
      const c = sg * g.mid - HALF;
      return { g, frac: c - Math.floor(c), tol: g.tol };
    });
    const hits = [];
    function finish(cols, t) {
      tried++;
      const fr = t - Math.floor(t);
      for (const w of want) {
        let d = Math.abs(fr - w.frac); if (d > 0.5) d = 1 - d;
        if (d > w.tol + slack) continue;
        const g = w.g, sg = DIRS[g.dir][1], base = Math.round(g.mid - sg * (t + HALF));
        const lists = [];
        for (let i = 0; i < cols; i++) lists.push(P[depth[i]][i ? 1 : 0]);
        if (lists.some(l => !l.length)) continue;
        const idx = new Int32Array(cols);
        let guard = 0;
        for (;;) {
          const pat = lists.map((l, i) => l[idx[i]]);
          const r = run(pat, g.dir, base, g.lane);
          exact++;
          if (r.ok && r.end > g.lo && r.end < g.hi) {
            let cost = 0; for (const q of pat) for (const z of q) if (z !== 1) cost++;
            hits.push({ goal: g.id, dir: g.dir, base, lane: g.lane, cols: pat, code: format(pat), end: r.end, err: r.end - g.mid, ticks: r.ticks, cost, size: cols });
          }
          let i = 0;
          while (i < cols && ++idx[i] >= lists[i].length) idx[i++] = 0;
          if (i >= cols || ++guard > 4000) break;
        }
      }
    }
    function* rec(cols, t, v, max) {
      for (;;) {
        const a = Math.floor(t + E), b = Math.ceil(t + LEN - E);
        if (b > cols) {
          if (cols >= max) return;
          const list = cols ? every : first;
          for (let j = 0; j < list.length; j++) {
            depth[cols] = list[j];
            yield* rec(cols + 1, t, v, max);
          }
          return;
        }
        let s = 0, n = 0;
        for (let x = a; x < b; x++) { s += sums[depth[x]]; n += ns[depth[x]]; }
        if (!n) return;
        const fr = s / n;
        for (;;) {
          v *= fr;
          if (v * v <= 1e-7) { if (cols === max || max === 2) finish(cols, t); if ((++tick & 2047) === 0) yield null; return; }
          t += v;
          if (Math.floor(t + E) !== a || Math.ceil(t + LEN - E) !== b) break;
        }
      }
    }
    for (let max = job.minCols || 2; max <= job.maxCols; max++) {
      const it = rec(0, START, 1, max);
      for (const _ of it) yield { tried, exact, cols: max, hits: hits.splice(0) };
      yield { tried, exact, cols: max, hits: hits.splice(0), done: max };
    }
  }

  function* stopped(job) {
    const { T, first, rest } = choices(job.allowed), goals = job.goals, slack = 2e-6, N = job.cols, m = STOPS[job.stop];
    const sums = Float64Array.from(T, t => t.sum), ns = Int32Array.from(T, t => t.n);
    const P = T.map(t => [perms(t.w, true), perms(t.w, false)]), col = new Int32Array(16);
    const heads = job.parts ? first.filter((_, i) => i % job.parts === job.part) : first;
    const want = goals.map(g => { const c = DIRS[g.dir][1] * g.mid - HALF; return { g, frac: c - Math.floor(c) }; });
    let tried = 0, tick = 0, hits = [];
    function test(at, end) {
      tried++;
      if (Math.ceil(end + LEN - E) !== N) return;
      const fr = end - Math.floor(end);
      for (const w of want) {
        let d = Math.abs(fr - w.frac); if (d > 0.5) d = 1 - d;
        if (d > slack) continue;
        const g = w.g, sg = DIRS[g.dir][1], base = Math.round(g.mid - sg * (end + HALF)), lists = [], seen = new Set();
        for (let i = 0; i < N; i++) lists.push(P[col[i]][i ? 1 : 0]);
        let size = 1; for (const l of lists) size *= l.length;
        for (let q = 0; q < Math.min(size, 4000); q++) {
          let r = q; const pat = lists.map(l => { const x = l[r % l.length]; r = r / l.length | 0; return x; });
          const stop = { kind: job.stop, at }, e = run(pat, g.dir, base, g.lane, { stop });
          if (!e.ok || seen.has(e.end) || !(e.end > g.lo && e.end < g.hi)) continue;
          seen.add(e.end);
          let cost = 1; for (const c of pat) for (const z of c) if (z !== 1) cost++;
          hits.push({ goal: g.id, dir: g.dir, base, lane: g.lane, cols: pat, stop, code: format(pat, stop), end: e.end, err: e.end - g.mid, ticks: e.ticks, cost, size: N });
        }
      }
    }
    function* rec(n, t, v, at, stuck) {
      const a = Math.floor(t + E), b = Math.ceil(t + LEN - E);
      if (b > n) {
        if (n >= N) return;
        const list = n ? rest : heads;
        for (let j = 0; j < list.length; j++) { col[n] = list[j]; yield* rec(n + 1, t, v, at, stuck); }
        if ((++tick & 1023) === 0) yield null;
        return;
      }
      let s = 0, c = 0;
      for (let x = a; x < b; x++) { s += sums[col[x]]; c += ns[col[x]]; }
      v *= s / c;
      if (stuck) {
        const end = t + v * m;
        if (n < N) { if (Math.ceil(end + LEN - E) > n) for (let j = 0; j < rest.length; j++) { col[n] = rest[j]; test(at, end); } }
        else test(at, end);
        return;
      }
      if (v * v <= 1e-7) return;
      t += v;
      yield* rec(n, t, v, at, t + LEN > at + 1e-5);
    }
    for (const at of [N - 1, N - 2]) if (at >= 2) {
      for (const _ of rec(0, START, 1, at, false)) yield { tried, hits: hits.splice(0) };
      yield { tried, hits: hits.splice(0) };
    }
  }

  function* deep(job) {
    const N = job.cols, { T, first, rest } = choices(job.allowed), goals = job.goals, R = rest.length;
    const sums = Float64Array.from(T, t => t.sum), ns = Int32Array.from(T, t => t.n);
    const P = T.map(t => [perms(t.w, true), perms(t.w, false)]);
    const free = Math.min(4, N - 4), fixed = N - 4 - free, keep = job.keep || 30, slack = 2e-6;
    const want = goals.map(g => { const c = DIRS[g.dir][1] * g.mid - HALF; return { g, frac: c - Math.floor(c), best: [] }; });
    let seed = (job.seed || 1) * 7919 + 13;
    const rnd = n => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 8) * n) / 16777216 | 0; };
    const col = new Int32Array(N), tab = new Float64Array(8), stack = new Int32Array(256);
    const EDGE = 0.625 + E, total = Math.pow(R, 2 + fixed), step = job.parts || 1;
    let at = job.part || 0, tried = 0, hits = [];
    const mult = 7368787 % total || 1, jump = gcd(mult, total) === 1 ? mult : 1;

    function prefix(tt, vv, id) {
      let m = 0;
      (function go(k, t, v, code) {
        for (;;) {
          const a = Math.floor(t + E), b = Math.ceil(t + LEN - E);
          if (b > k) {
            if (k === N - 2) { tt[m] = t - (N - 4); vv[m] = v; id[m++] = code; return; }
            const q = k < free ? k ? rest : first : null;
            if (!q) { go(k + 1, t, v, code); return; }
            for (let j = 0; j < q.length; j++) { col[k] = q[j]; go(k + 1, t, v, code * 64 + j); }
            return;
          }
          let s = 0, n = 0;
          for (let x = a; x < b; x++) { s += sums[col[x]]; n += ns[col[x]]; }
          const fr = s / n;
          for (;;) {
            v *= fr;
            if (v * v <= 1e-7) return;
            t += v;
            if (Math.floor(t + E) !== a || Math.ceil(t + LEN - E) !== b) break;
          }
        }
      })(0, START, 1, 0);
      return m;
    }

    const cap = first.length * Math.pow(R, free - 1);
    const tt = new Float64Array(cap), vv = new Float64Array(cap), id = new Int32Array(cap);
    const nl = [], nh = [], ct = [], cv = [], rt = [], rv = [], left = [], right = [];
    function swap(i, j) { let q = tt[i]; tt[i] = tt[j]; tt[j] = q; q = vv[i]; vv[i] = vv[j]; vv[j] = q; q = id[i]; id[i] = id[j]; id[j] = q; }
    function build(l, h) {
      let t0 = 9, t1 = -9, v0 = 9, v1 = -9;
      for (let i = l; i < h; i++) { const t = tt[i], v = vv[i]; if (t < t0) t0 = t; if (t > t1) t1 = t; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const k = nl.length;
      nl.push(l); nh.push(h); ct.push((t0 + t1) / 2); cv.push((v0 + v1) / 2); rt.push((t1 - t0) / 2); rv.push((v1 - v0) / 2); left.push(-1); right.push(-1);
      if (h - l <= 6) return k;
      const A = t1 - t0 > (v1 - v0) * 5 ? tt : vv, mid = (l + h) >> 1;
      let a = l, b = h - 1;
      while (a < b) {
        const p = A[(a + b) >> 1]; let i = a, j = b;
        while (i <= j) { while (A[i] < p) i++; while (A[j] > p) j--; if (i <= j) { swap(i, j); i++; j--; } }
        if (mid <= j) b = j; else if (mid >= i) a = i; else break;
      }
      left[k] = build(l, mid); right[k] = build(mid, h);
      return k;
    }
    function tail(t, v) {
      for (;;) {
        const a = (t + E) | 0, fr = tab[(a << 1) + (t - a > EDGE ? 1 : 0)];
        if (fr === 0) return -1;
        v *= fr;
        if (v * v <= 1e-7) return t;
        t += v;
      }
    }
    function windows() {
      const c = [col[N - 4], col[N - 3], col[N - 2], col[N - 1]];
      for (let a = 0; a < 4; a++) for (let w = 0; w < 2; w++) {
        let s = 0, n = 0;
        for (let x = a; x < a + 2 + w; x++) { if (x > 3) { n = 0; break; } s += sums[c[x]]; n += ns[c[x]]; }
        tab[a * 2 + w] = n && a + 2 + w <= 4 ? s / n : 0;
      }
    }
    function exact(w, end, code) {
      const g = w.g, sg = DIRS[g.dir][1], cols = new Array(N);
      for (let k = free - 1; k >= 0; k--) { cols[k] = (k ? rest : first)[code & 63]; code >>= 6; }
      for (let k = free; k < N; k++) cols[k] = col[k];
      const lists = cols.map((c, i) => P[c][i ? 1 : 0]);
      let size = 1; for (const l of lists) size *= l.length;
      const base = Math.round(g.mid - sg * (end + N - 4 + HALF)), all = size <= 96, seen = new Set();
      for (let q = 0, m = all ? size : 96; q < m; q++) {
        let r = q; const pat = lists.map(l => { if (!all) return l[rnd(l.length)]; const x = l[r % l.length]; r = r / l.length | 0; return x; });
        const e = run(pat, g.dir, base, g.lane);
        if (!e.ok || seen.has(e.end) || !(e.end > g.lo && e.end < g.hi)) continue;
        seen.add(e.end);
        const err = e.end - g.mid, B = w.best;
        if (B.length >= keep && Math.abs(err) >= Math.abs(B[B.length - 1])) continue;
        B.push(err); B.sort((x, y) => Math.abs(x) - Math.abs(y)); if (B.length > keep) B.pop();
        let cost = 0; for (const c of pat) for (const z of c) if (z !== 1) cost++;
        hits.push({ goal: g.id, dir: g.dir, base, lane: g.lane, cols: pat, code: format(pat), end: e.end, err, ticks: e.ticks, cost, size: N });
      }
    }

    for (; at < total; at += step) {
      let c = (at * jump) % total;
      for (let k = free; k < N - 2; k++) { col[k] = rest[c % R]; c = Math.floor(c / R); }
      const m = prefix(tt, vv, id);
      if (!m) continue;
      for (const x of [nl, nh, ct, cv, rt, rv, left, right]) x.length = 0;
      build(0, m);
      for (let p = 0; p < R; p++) for (let q = 0; q < R; q++) {
        col[N - 2] = rest[p]; col[N - 1] = rest[q]; windows();
        let sp = 0; stack[sp++] = 0;
        while (sp) {
          const k = stack[--sp];
          if (left[k] < 0) {
            for (let i = nl[k]; i < nh[k]; i++) {
              const e = tail(tt[i], vv[i]); if (e < 0) continue;
              const fr = e - (e | 0);
              for (const w of want) { let d = Math.abs(fr - w.frac); if (d > 0.5) d = 1 - d; if (d < slack && e + LEN > 3) exact(w, e, id[i]); }
            }
            continue;
          }
          const v = cv[k], t = ct[k], e = tail(t, v), rad = e < 0 ? 1 : (rt[k] + rv[k] * (e - t) / v) * 1.15 + 1e-3;
          let ok = rad > 0.3;
          if (!ok) { const fr = e - (e | 0); for (const w of want) { let d = Math.abs(fr - w.frac); if (d > 0.5) d = 1 - d; if (d <= rad) { ok = true; break; } } }
          if (ok) { stack[sp++] = right[k]; stack[sp++] = left[k]; }
        }
        if (q === R - 1 && (p & 3) === 3) yield { tried, hits: hits.splice(0) };
      }
      tried += m * R * R;
      yield { tried, hits: hits.splice(0), part: Math.min(1, (at + step) / total) };
    }
  }
  function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }

  function key(cols) {
    return cols.map(c => c.slice().sort().join("")).join(" ");
  }

  function count(maxCols) {
    const n = types([0, 1, 2, 3, 4]).length;
    return Math.pow(n, maxCols);
  }

  return { SYM, FR, parse, parseStop, format, run, search, deep, stopped, STOPS, choices, types, key, count, START, HALF, LEN };
});
