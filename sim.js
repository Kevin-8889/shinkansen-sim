/* 模擬核心：路線產生、列車物理、ATC、時刻表、評分。與畫面無關，可單獨測試。 */
const DS = 20, CH = 200, KMH = 3.6;
function mulberry(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (x,a,b) => x < a ? a : x > b ? b : x;
const lerp = (a,b,t) => a + (b - a) * t;
const smooth = (a,b,x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SCENE = { // c 建築密度, m 山, sea 海在哪側(下行方向), snow 積雪
  city:{c:1,m:0}, sub:{c:.5,m:.05}, field:{c:.12,m:0}, hill:{c:.14,m:.45}, mtn:{c:.05,m:1},
  seaL:{c:.16,m:.35,sea:-1}, seaR:{c:.16,m:.35,sea:1}, fuji:{c:.22,m:.08}, snow:{c:.08,m:.8,snow:1}, seikan:{c:0,m:.5,sea:1}
};
class Route {
  constructor(line, from, to, svcIdx, real){
    this.line = line; this.real = real; this.dir = to > from ? 1 : -1;
    const rnd = mulberry(line.id.length * 977 + from * 131 + to * 17 + (real ? 5 : 0) + 7);
    this.trainLen = line.cars * 25;
    const stops = line.svc[svcIdx][2];
    this.st = []; let s = 1200;
    for (let i = from; ; i += this.dir) {
      const b = line.st[i];
      if (i !== from) {
        const sec = line.st[Math.min(i, i - this.dir)], km = Math.abs(b.km - line.st[i - this.dir].km);
        s += real ? Math.max(km * 1000, 2500) : sec.v <= 130 ? 3600 : sec.v <= 180 ? 5200 : clamp(5500 + km * 110, 6800, 12500);
        this.st[this.st.length - 1].sec = sec;
      }
      this.st.push({ ...b, s: Math.round(s / 20) * 20, idx: i, stop: i === from || i === to || !stops || stops.includes(b.n) });
      s = this.st[this.st.length - 1].s;
      if (i === to) break;
    }
    const last = this.st[this.st.length - 1];
    last.sec = { ...last, tun: 0, sc: last.big ? 'city' : 'field' };
    this.end = last.s + 4200;
    const N = this.N = Math.ceil(this.end / DS) + 2;
    const kap = new Float64Array(N); this.vz = new Float32Array(N);
    this.city = new Float32Array(N); this.mtn = new Float32Array(N); this.sea = new Float32Array(N); this.snow = new Float32Array(N);
    const NC = Math.ceil(this.end / CH) + 1;
    this.tun = new Uint8Array(NC); this.bridge = new Uint8Array(NC);
    this.fast = { a: real ? 1 : 2.2, b: real ? 1 : 1.5 };
    this.bmax = .75 * this.fast.b; this.ap = this.bmax * .62;
    let head = 0; this.fuji = null;
    for (let k = 0; k < this.st.length; k++) {
      const A = this.st[k], B = this.st[k + 1], sc = A.sec, S = SCENE[sc.sc];
      const s0 = k ? A.s : 0, s1 = B ? B.s : this.end;
      const vmax = Math.min(sc.v, line.vmax) / KMH;
      for (let i = Math.floor(s0 / DS); i < Math.min(N, Math.ceil(s1 / DS) + 1); i++) {
        this.vz[i] = vmax; this.city[i] = S.c; this.mtn[i] = S.m; this.sea[i] = (S.sea || 0) * this.dir; this.snow[i] = S.snow || 0;
      }
      if (!B) continue;
      const len = B.s - A.s;
      if (sc.sc === 'fuji' && !this.fuji) this.fuji = { s: B.s, side: this.dir };
      // 曲線
      let c = A.s + 700; const cEnd = B.s - this.trainLen - 700;
      while (c < cEnd - 800) {
        c += 200 + rnd() * (real ? 2500 : 900);
        const cl = Math.min(500 + rnd() * (real ? 2600 : 1300), cEnd - c); if (cl < 400) break;
        const tight = rnd() < .4 && vmax > 60, R = tight ? line.rmin : line.rmin * (1.3 + rnd() * 1.6);
        const sg = Math.abs(head) > .5 ? -Math.sign(head) : rnd() < .5 ? 1 : -1;
        for (let i = Math.ceil(c / DS); i < (c + cl) / DS; i++) { kap[i] = sg / R; if (tight) this.vz[i] = Math.min(this.vz[i], vmax - (line.rmin < 3000 ? 30 : 40) / KMH); }
        head += sg * cl / R; c += cl;
      }
      // 隧道、橋（對齊區塊）
      const ca = Math.ceil((A.s + 600) / CH), cb = Math.floor((B.s - this.trainLen - 600) / CH);
      if (sc.tun >= .75) { const pad = Math.floor((cb - ca) * (1 - sc.tun) / 2); this.tun.fill(1, ca + pad, cb - pad); }
      else if (sc.tun > 0) {
        let q = ca + 1 + Math.floor(rnd() * 3);
        while (q < cb - 1) { const t = 2 + Math.floor(rnd() * (real ? 14 : 7)); const e = Math.min(q + t, cb - 1); this.tun.fill(1, q, e); q = e + 2 + Math.round(t * (1 - sc.tun) / sc.tun * (.6 + rnd() * .8)); }
      }
      if (!['mtn','snow','seikan'].includes(sc.sc)) for (let n = 0; n < (real ? 1 + len / 9000 : 1.5); n++) {
        const q = ca + 1 + Math.floor(rnd() * Math.max(1, cb - ca - 4));
        if (q > ca && q + 2 < cb && !this.tun[q - 1] && !this.tun[q] && !this.tun[q + 1] && !this.tun[q + 2]) this.bridge[q] = this.bridge[q + 1] = 1 + (n & 1);
      }
    }
    for (const a of this.st) for (let i = Math.max(0, Math.floor((a.s - 1300) / DS)); i < Math.min(N, (a.s + 900) / DS); i++) {
      const w = 1 - smooth(350, 1000, Math.abs(i * DS - (a.s - 200)));
      this.city[i] = Math.max(this.city[i], lerp(this.city[i], a.big ? 1.15 : .55, w)); this.mtn[i] *= 1 - w * .85;
    }
    for (const arr of [kap, kap, this.city, this.mtn, this.mtn, this.sea, this.sea, this.snow]) boxBlur(arr, arr === kap ? 5 : 14);
    // 中心線
    this.x = new Float64Array(N); this.z = new Float64Array(N); this.y = new Float64Array(N); this.h = new Float64Array(N); this.kap = kap;
    for (let i = 1; i < N; i++) {
      this.h[i] = this.h[i - 1] + kap[i] * DS; const m = (this.h[i] + this.h[i - 1]) / 2;
      this.x[i] = this.x[i - 1] + Math.sin(m) * DS; this.z[i] = this.z[i - 1] - Math.cos(m) * DS;
      const p = i * DS; let w = 1; for (const a of this.st) w = Math.min(w, smooth(500, 1500, Math.abs(p - a.s + 200)));
      this.y[i] = 6 * w * (Math.sin(p / 420) * .7 + Math.sin(p / 1100 + 1));
    }
    this.rebuildLimits();
  }
  rebuildLimits(){ // 尾端通過後才解除限速 + 向後推算煞車曲線
    const N = this.N, tl = Math.ceil(this.trainLen / DS), v = this.lim = new Float32Array(N), p = this.pat = new Float32Array(N);
    for (let i = 0; i < N; i++) { let m = this.vz[i]; for (let j = Math.max(0, i - tl); j < i; j++) if (this.vz[j] < m) m = this.vz[j]; v[i] = m; }
    p[N - 1] = v[N - 1];
    for (let i = N - 2; i >= 0; i--) p[i] = Math.min(v[i], Math.sqrt(p[i + 1] ** 2 + 2 * this.ap * DS));
  }
  restrict(s0, s1, v){ for (let i = Math.floor(s0 / DS); i < Math.min(this.N, s1 / DS); i++) this.vz[i] = Math.min(this.vz[i], v); this.rebuildLimits(); }
  at(s, o = {}){ const f = clamp(s / DS, 0, this.N - 1.001), i = f | 0, t = f - i;
    o.x = lerp(this.x[i], this.x[i + 1], t); o.y = lerp(this.y[i], this.y[i + 1], t); o.z = lerp(this.z[i], this.z[i + 1], t); o.h = lerp(this.h[i], this.h[i + 1], t); o.k = lerp(this.kap[i], this.kap[i + 1], t); return o; }
  val(arr, s){ const f = clamp(s / DS, 0, this.N - 1.001), i = f | 0; return lerp(arr[i], arr[i + 1], f - i); }
  inTunnel(s){ return !!this.tun[clamp(Math.floor(s / CH), 0, this.tun.length - 1)]; }
  patAt(s, target){ const v = this.val(this.pat, s); return target == null ? v : Math.min(v, target + 25 > s ? Math.sqrt(2 * this.ap * (target + 25 - s)) : 0); }
}
function boxBlur(a, r){ const n = a.length, o = Float64Array.from(a); let s = 0; for (let i = -r; i <= r; i++) s += o[clamp(i, 0, n - 1)]; for (let i = 0; i < n; i++) { a[i] = s / (2 * r + 1); s += o[clamp(i + r + 1, 0, n - 1)] - o[clamp(i - r, 0, n - 1)]; } }

class Sim {
  constructor(route, opt = {}){
    this.r = route; this.opt = opt; this.emit = opt.emit || (() => {});
    this.s = route.st[0].s; this.v = 0; this.a = 0; this.P = 0; this.B = 4; this.eb = false;
    this.cruise = null; this.auto = !!opt.auto; this.usedAuto = this.auto; this.atc = 0;
    this.t = opt.t0 || 6 * 3600; this.from = 0; this.results = []; this.bonus = 0; this.delayAllow = 0;
    this.rnd = opt.rnd || Math.random; this.state = 'dwell'; this.timer = 9; this.evt = null; this.evtDone = 0; this.done = false; this.cue = null;
    this.depT = this.t + 12; this.plan(); this.resetLeg();
  }
  resetLeg(){ this.pen = { atc: 0, jerk: 0, eb: 0 }; this.cued = {}; this.jerkT = 0; }
  plan(){ const st = this.r.st; let k = this.from + 1; while (!st[k].stop) k++; this.next = k; this.target = st[k].s; this.arrT = this.depT + this.legTime(st[this.from].s, this.target); }
  accelMax(v, P = 13){ const f = P / 13; return this.r.fast.a * Math.min(.72 * Math.min(1, f * 1.5), f * 25 / Math.max(v, 1)); }
  drag(v){ return .012 + .0004 * v + 1.25e-5 * v * v; }
  legTime(s0, s1){ const n = Math.max(2, Math.round((s1 - s0) / DS)), v = new Float32Array(n + 1), r = this.r;
    for (let i = 0; i <= n; i++) v[i] = r.patAt(s0 + i * DS) * .98; v[0] = 0; v[n] = 0;
    for (let i = 1; i <= n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * DS * Math.max(.03, this.accelMax(v[i - 1]) * .92 - this.drag(v[i - 1]))));
    for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * DS * r.ap * .78));
    let t = 0; for (let i = 0; i < n; i++) t += DS / Math.max(1.2, (v[i] + v[i + 1]) / 2);
    return Math.ceil((t * 1.01 + 9) / 5) * 5; }
  get limit(){ let v = this.r.patAt(this.s, this.target); if (this.evt && this.evt.type === 'quake') v = 0; return v; }
  get dist(){ return this.target - this.s; }
  setP(n){ if (this.state === 'dwell' && n > 0) return this.emit('msg', '車門尚未關閉，等「戶閉」燈亮起再加速'); this.cruise = null; this.P = clamp(n, 0, 13); if (this.P) { this.B = 0; } }
  setB(n){ this.cruise = null; this.B = clamp(n, 0, 7); if (this.B) this.P = 0; }
  setEB(on){ if (on) { this.eb = true; this.P = 0; this.cruise = null; if (this.v > 1 && !this.evt) this.pen.eb++; } else if (this.v < .1) { this.eb = false; this.B = 7; } }
  toggleCruise(){ if (this.cruise != null) { this.cruise = null; this.P = 0; } else if (this.v > 8) { this.cruise = Math.min(this.v, this.limit - 1); this.B = 0; } }
  step(dt){
    if (this.done) return; const r = this.r; this.t += dt;
    if (this.state === 'dwell') { this.v = 0; this.timer -= dt; if (this.timer < 6 && !this.mel) { this.mel = 1; this.emit('melody'); } if (this.timer < 2 && this.mel === 1) { this.mel = 2; this.emit('doorclose'); }
      if (this.timer <= 0 && this.t >= this.depT - 3) { this.state = 'run'; this.mel = 0; this.legStart = this.s; this.emit('ready'); this.pushCue('go', '出発進行', '出發進行'); } return; }
    // --- 事件 ---
    if (this.evt) { const e = this.evt; e.t += dt;
      if (e.type === 'quake') { if (e.t > 5 && !this.eb) { this.setEB(true); this.emit('msg', 'ATC 已自動施加緊急煞車'); }
        if (this.v < .05) { e.stop = (e.stop || 0) + dt; if (e.stop > 8) { this.delayAllow += e.t + (r.real ? 90 : 45); this.eb = false; this.B = 7; this.evt = null; this.emit('evtend'); } } } }
    // --- ATC ---
    const lim = this.limit, over = this.v - lim;
    if (!this.atc && over > .7 && this.v > 1) { this.atc = 1; if (!this.evt) this.pen.atc++; this.P = 0; if (this.cruise != null) this.cruise = null; this.emit('atc'); }
    else if (this.atc && over < -1.2) { this.atc = 0; this.emit('atcoff'); }
    // --- 自動駕駛 / 定速 ---
    let P = this.P, B = this.B, g = r.at(this.s + 5).y - r.at(this.s - 5).y;
    const grade = -9.8 * g / 10 * (r.real ? 1 : .5);
    if (this.auto && !this.eb && this.t >= this.depT) {
      const d = this.dist, vs = d > 0 ? Math.sqrt(2 * r.ap * .8 * Math.max(0, d - .25)) : 0;
      let vt = Math.min(r.patAt(this.s) - 1.2, r.patAt(this.s + this.v * 1.2) - 1, vs), ff = 0;
      if (vs <= vt + .5) ff = -r.ap * .8; else if (r.patAt(this.s + this.v) < r.patAt(this.s) - .2) ff = -r.ap;
      if (this.evt) vt = 0;
      const need = clamp((vt - this.v) * .9, -1.5, 1.5) + ff + this.drag(this.v) - grade;
      if (d < .35 && this.v < .6) { P = 0; B = 7; } else if (need > 0) { P = clamp(need / Math.max(.05, this.accelMax(this.v)) * 13, 0, 13); B = 0; } else { P = 0; B = clamp(-need / r.bmax * 7, 0, 7); }
      this.P = Math.round(P); this.B = Math.round(B);
    } else if (this.cruise != null) {
      this.cruise = Math.min(this.cruise, Math.max(0, lim - 1)); const need = (this.cruise - this.v) * .8 + this.drag(this.v) - grade;
      if (need > 0) { P = clamp(need / this.accelMax(this.v) * 13, 0, 13); B = 0; } else { P = 0; B = clamp(-need / r.bmax * 7, 0, 4); }
    }
    this.effB = B;
    let a = P > 0 ? this.accelMax(this.v, P) : 0;
    let br = B / 7 * r.bmax; if (this.atc) { a = 0; br = Math.max(br, r.bmax * .85); } if (this.eb) { a = 0; br = 1.2 * r.fast.b; }
    const want = a - br - (this.v > .01 ? this.drag(this.v) : 0) + grade, tau = this.eb ? .25 : .45;
    const pa = this.aLP || 0; this.aLP = pa + (want - pa) * Math.min(1, dt / tau);
    const jerk = Math.abs(this.aLP - pa) / dt; if (br > 0 && jerk > 1.4 * r.fast.b && !this.eb && !this.atc && !this.auto && this.jerkT <= 0 && this.v > 1) { this.pen.jerk++; this.jerkT = 4; } this.jerkT -= dt;
    let nv = this.v + this.aLP * dt;
    if (nv <= 0 || (this.v < .02 && this.aLP <= 0)) { if (this.v > .02) { this.shock = Math.abs(br); this.emit('halt'); } nv = 0; if (a <= br) this.aLP = 0; }
    if (this.v < .05 && a - br <= .02) nv = 0;
    this.a = (nv - this.v) / dt; this.v = nv; this.s += nv * dt;
    this.cues(); if (this.cue && (this.cue.t -= dt) <= 0) { this.cue = null; this.emit('cue', null); }
    this.maybeEvent();
    // --- 停車判定 ---
    if (this.s - this.target > 60) { this.s = this.target + 60; this.v = 0; }
    if (this.v === 0) { const e = this.s - this.target; this.haltT = (this.haltT || 0) + dt; if (Math.abs(e) <= 8 && this.haltT > .6 && !this.evt) this.arrive(e, false); else if (e > 8 && this.haltT > 2.5) this.arrive(e, true); else if (e > -400 && e < -8 && this.haltT > 2 && !this.shortMsg) { this.shortMsg = 1; this.emit('msg', `還差 ${Math.round(-e)} 公尺，請再輕輕往前開`); } }
    else this.haltT = 0;
  }
  arrive(err, over){
    const st = this.r.st[this.next], late = this.t - this.arrT - this.delayAllow, ab = Math.abs(err);
    const stop = over ? 0 : Math.round(40 * (1 - smooth(.3, 8, ab))), time = Math.round(30 * (1 - smooth(15, 90, Math.max(late, -late - 25 - (this.arrT - this.depT) * .03))));
    const ride = clamp(30 - this.pen.atc * 5 - this.pen.jerk * 3 - this.pen.eb * 12 - ((this.shock || 0) > .5 * this.r.fast.b ? 4 : 0), 0, 30);
    const res = { st, err, late, stop, time, ride, over, total: stop + time + ride, atc: this.pen.atc, eb: this.pen.eb, auto: this.usedAuto }; this.results.push(res);
    this.s = over ? this.target : this.s; this.v = 0; this.a = this.aLP = 0; this.P = 0; this.B = 7; this.eb = false; this.atc = 0; this.cruise = null; this.shortMsg = 0; this.usedAuto = this.auto; this.cue = null;
    const last = this.next === this.r.st.length - 1; this.emit('arrive', res, last);
    if (last) { this.done = true; this.emit('finish'); return; }
    this.from = this.next; this.depT = Math.max(this.arrT + this.delayAllow + 25, this.t + 15); this.delayAllow = 0; this.state = 'dwell'; this.timer = Math.min(14, this.depT - this.t - 3); this.plan(); this.resetLeg();
  }
  pushCue(id, jp, zh){ if (this.cued[id]) return; this.cued[id] = 1; this.cue = { jp, zh, t: 6 }; this.emit('cue', this.cue); }
  hitCue(){ if (this.cue) { this.bonus++; this.cue = null; this.emit('cuehit'); } }
  cues(){ const r = this.r, s = this.s, i = Math.floor(s / DS); if (this.v < 5) return;
    const look = Math.floor(clamp(this.v * this.v / (2 * r.ap) * .45 + 350, 400, 3500) / DS), L1 = r.lim[Math.min(r.N - 1, i + look)], L0 = r.lim[i];
    if (L1 < L0 - 3) this.pushCue('l' + Math.round((i + look) * DS / 1500), `制限 ${Math.round(L1 * KMH)}`, `前方限速 ${Math.round(L1 * KMH)} 公里`);
    for (let k = this.from + 1; k <= this.next; k++) { const st = r.st[k], d = st.s - s;
      if (!st.stop && d > 0 && d < this.v * 9) this.pushCue('p' + k, `${st.n} 通過`, `${st.n}站 通過`);
      if (k === this.next && d < Math.max(1800, this.v * this.v / (2 * r.ap) + 700)) { if (!this.cued['s' + k]) this.emit('approach', st); this.pushCue('s' + k, `${st.n} 停車`, `下一站 ${st.n} 停車`); } } }
  maybeEvent(){ if (!this.opt.events || this.evt || this.evtDone >= 2) return; const r = this.r, L = this.target - r.st[this.from].s, p = this.s - r.st[this.from].s;
    if (this.cued.e || p < L * .25 || p > L * .4) return; this.cued.e = 1; const q = this.rnd(); if (q > .42) return;
    const need = this.v ** 2 / (2 * r.ap) + 500;
    if (q < .16 && !this.quaked) { this.quaked = 1; this.evtDone++; this.evt = { type: 'quake', t: 0 }; this.emit('event', 'quake'); }
    else if (this.dist > need + 3500 && r.val(r.lim, this.s) > 55) { this.evtDone++; const s0 = this.s + need; r.restrict(s0, s0 + 1500, 170 / KMH); this.delayAllow += 25; this.emit('event', 'rain'); } }
  summary(){ const n = this.results.length, sum = this.results.reduce((a, x) => a + x.total, 0), sc = Math.min(100, Math.round(sum / n + Math.min(5, this.bonus * .5))); return { score: sc, grade: sc >= 95 ? 'S' : sc >= 85 ? 'A' : sc >= 70 ? 'B' : sc >= 50 ? 'C' : 'D', auto: this.results.some(x => x.auto) }; }
}
if (typeof module !== 'undefined') module.exports = { Route, Sim };
