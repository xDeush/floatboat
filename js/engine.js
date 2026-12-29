(function (root) {
  "use strict";
  const F = root.Floor;
  const SRC = `const Floor=(${root.FloorSource})();onmessage=e=>{const j=e.data;let last=performance.now(),hits=[],sent=0,part=0,tried=0;const send=end=>{postMessage({tried:tried-sent,part,hits,end});sent=tried;hits=[];last=performance.now();};for(const s of Floor[j.kind](j.job)){if(!s)continue;tried=s.tried;if(s.part)part=s.part;if(s.hits&&s.hits.length)hits.push(...s.hits);if(performance.now()-last>120)send(false);}part=1;send(true);};`;
  const threads = () => Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 2));
  const RATE = { search: 9e6, stopped: 3e7, deep: 3e7 };

  class Finder {
    constructor(cb) { this.cb = cb; this.workers = []; this.running = false; }
    jobs(goals, cols, use, n) {
      const allowed = [1, ...use.filter(q => q <= 4 && q !== 1)].sort((a, b) => a - b), { first, rest } = F.choices(allowed), out = [], A = first.length, R = rest.length;
      const add = (kind, job, w) => out.push({ kind, w, job: Object.assign({ allowed, goals }, job) });
      for (let m = 2; m <= Math.min(cols, 6); m++) { const w = A * Math.pow(R, m - 1), split = m > 4 ? A : 1; for (let p = 0; p < split; p++) add("search", { minCols: m, maxCols: m, parts: split, part: p }, w / split / RATE.search); }
      const stops = [["web", 5], ["snow", 6]].filter(q => use.includes(q[1])).map(q => q[0]);
      for (const stop of stops) for (let m = 3; m <= Math.min(cols, 6); m++) { const w = A * Math.pow(R, m - 1), split = m > 4 ? A : 1; for (let p = 0; p < split; p++) add("stopped", { cols: m, stop, parts: split, part: p }, w / split / RATE.stopped); }
      out.sort((a, b) => (a.job.maxCols || a.job.cols) - (b.job.maxCols || b.job.cols));
      if (cols > 6) for (let p = 0; p < n; p++) add("deep", { cols, parts: n, part: p, seed: p + 1, keep: 24 }, A * Math.pow(R, cols - 1) / n / 6e8);
      return out;
    }
    start(goals, cols, use) {
      this.stop(); this.running = true; this.tried = 0; this.doneW = 0; this.t0 = performance.now(); const n = threads();
      this.queue = this.jobs(goals, cols, use, n); this.total = this.queue.reduce((s, q) => s + q.w, 0);
      let url = null; try { url = URL.createObjectURL(new Blob([SRC], { type: "text/javascript" })); } catch (e) { }
      if (url) for (let i = 0; i < Math.min(n, this.queue.length); i++) {
        try { const w = new Worker(url); w.part = 0; w.onmessage = e => this.message(w, e.data); w.onerror = () => { this.close(); this.cb.fail && this.cb.fail(); }; this.workers.push(w); this.next(w); } catch (e) { break; }
      }
      this.threads = this.workers.length;
      if (!this.threads) { this.local(); }
      this.timer = setInterval(() => this.report(), 160); this.report();
    }
    next(w) { const q = this.queue.shift(); w.task = q || null; w.part = 0; if (q) w.postMessage(q); else if (!this.workers.some(v => v.task)) this.finish(); }
    message(w, m) { if (!this.running || !w.task) return; this.tried += m.tried; w.part = m.part; if (m.hits.length) this.cb.hits(m.hits); if (this.running && m.end) { this.doneW += w.task.w; this.next(w); } }
    async local() {
      this.threads = 1; const run = this.run = {};
      for (const q of this.queue) { let t = performance.now(), sent = 0; for (const s of F[q.kind](q.job)) { if (run !== this.run) return; if (s) { this.tried += s.tried - sent; sent = s.tried; if (s.hits && s.hits.length) this.cb.hits(s.hits); } if (performance.now() - t > 24) { await new Promise(r => setTimeout(r)); t = performance.now(); } } this.doneW += q.w; }
      if (run === this.run) this.finish();
    }
    report(end) {
      const live = this.workers.reduce((s, w) => s + (w.task ? w.task.w * w.part : 0), 0), part = end ? 1 : Math.min(0.995, (this.doneW + live) / this.total);
      this.cb.progress({ part, tried: this.tried, seconds: (performance.now() - this.t0) / 1000, threads: this.threads });
    }
    close() { this.running = false; clearInterval(this.timer); for (const w of this.workers) w.terminate(); this.workers = []; this.run = null; }
    finish() { this.report(true); this.close(); this.cb.done(true); }
    stop() { if (!this.running) return; this.report(); this.close(); this.cb.done(false); }
  }
  root.Finder = Finder;
})(self);
