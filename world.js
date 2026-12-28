/* 3D 世界：依路線即時產生軌道、地形、車站、隧道與對向列車（three.js r160） */
const T = THREE, OPP = 4.3, col = h => new T.Color(h);
const TIMES = {
  day:   { sky:['#2f7fd0','#8fc4ea','#dcedf5'], fog:'#cfe3ee', sun:'#fff4dd', si:2.3, hs:'#cfe6ff', hg:'#b3b0a4', hi:2.1, dir:[-.5,.8,.35], glow:0 },
  sunset:{ sky:['#2c3f78','#e88a62','#ffd49a'], fog:'#eeb48c', sun:'#ffb070', si:2.2, hs:'#ffd2b8', hg:'#94796a', hi:1.6, dir:[-.75,.22,-.62], glow:.45 },
  night: { sky:['#05091c','#0d1a3a','#22335c'], fog:'#141f3c', sun:'#8fa8e0', si:.45, hs:'#4a5c94', hg:'#2a3048', hi:1.1, dir:[.4,.7,.3], glow:1 }
};
function canvasTex(w, h, draw, rep = true){ const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function vnoise(x, y){ const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }

class Strip { // 沿線擠出的網格
  constructor(){ this.p = []; this.c = []; this.u = []; this.i = []; this.n = 0; }
  // rows: s 陣列；pts: [lat,h,color,u] 陣列或函式 (s)=>pts；pos(s,lat,h)->[x,y,z]
  add(rows, pts, pos, vScale = 1){
    const fn = typeof pts === 'function' ? pts : () => pts, m = fn(rows[0]).length, base = this.n;
    for (const s of rows) for (const q of fn(s)) { const w = pos(s, q[0], q[1]); this.p.push(w[0], w[1], w[2]); const k = q[2]; this.c.push(k.r, k.g, k.b); this.u.push(q[3] || 0, s * vScale); }
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < m - 1; k++) { const a = base + r * m + k; this.i.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
    this.n += rows.length * m; return this;
  }
  mesh(mat, flat){ const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals(); return new T.Mesh(g, mat); }
}
// 分開頂點的折線：讓轉角清楚
const poly = (list, c) => { const o = []; for (let i = 0; i < list.length - 1; i++) o.push([[...list[i], c], [...list[i + 1], c]]); return o; };

class World {
  constructor(canvas, quality){
    this.q = quality; this.gl = new T.WebGLRenderer({ canvas, antialias: quality > 0, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, quality > 1 ? 2 : quality ? 1.5 : 1));
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(58, 1, .3, 24000); this.root = new T.Group(); this.scene.add(this.root);
    this.view = quality ? 3200 : 2000; this.back = 700; this.chunks = new Map(); this.look = { yaw: 0, pitch: 0 }; this.mode = 0; this.o = {}; this.origin = { x: 0, y: 0, z: 0 };
    this.hemi = new T.HemisphereLight(); this.sun = new T.DirectionalLight(); this.scene.add(this.hemi, this.sun, this.sun.target);
    this.scene.fog = new T.Fog(0xffffff, 300, this.view);
    this.spot = new T.SpotLight('#fff3d6', 0, 420, .26, 1, .75); this.scene.add(this.spot, this.spot.target);
    this.makeShared();
  }
  makeShared(){
    const L = o => new T.MeshLambertMaterial(o);
    const track = canvasTex(256, 256, (g, w, h) => { // u 0..1 = 一條軌道寬 3.6m, v = 2.5m
      g.fillStyle = '#a3a19a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 130 + Math.random() * 60; g.fillStyle = `rgba(${v},${v - 4},${v - 12},.5)`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      g.fillStyle = '#c1c0ba'; g.fillRect(w * .16, 6, w * .68, h - 12); g.fillStyle = '#8b8983'; for (let i = 0; i < 4; i++) for (const x of [.27, .67]) g.fillRect(w * x, 24 + i * 64, w * .07, 18);
      for (const x of [.295, .69]) { g.fillStyle = '#5a4a3e'; g.fillRect(w * x, 0, 7, h); g.fillStyle = '#e8ecef'; g.fillRect(w * x + 2, 0, 3, h); } });
    const win = (cols, rows, seed, glow) => canvasTex(256, 256, (g, w, h) => { const r = mulberry(seed); g.fillStyle = glow ? '#000' : '#f2f0ea'; g.fillRect(0, 0, w, h); const cw = w / cols, ch = h / rows;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const lit = r() < .42; g.fillStyle = glow ? (lit ? ['#ffd98f', '#fff0cc', '#cfe4ff'][r() * 3 | 0] : '#000') : (r() < .5 ? '#5f7f95' : '#7d9bae'); g.fillRect(x * cw + cw * .18, y * ch + ch * .25, cw * .64, ch * .5); } });
    this.mTrack = L({ map: track, vertexColors: true, side: 2 }); this.mCon = L({ vertexColors: true, side: 2 }); this.mSta = L({ vertexColors: true, side: 2, emissive: '#45443f' });
    this.mTrackT = new T.MeshBasicMaterial({ map: track, vertexColors: true, side: 2, fog: false });
    const ground = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { const v = 200 + Math.random() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v},.6)`; g.fillRect(Math.random() * w, Math.random() * h, 5, 5); } });
    this.mGround = L({ map: ground, vertexColors: true, side: 2 }); this.mWater = new T.MeshPhongMaterial({ color: '#3d7fa3', shininess: 90, specular: '#cfe6f2' });
    const tube = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#5b5852'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(Math.random() * w, Math.random() * h, 8, 12); } g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, 4);
      const gr = x => { const q = g.createRadialGradient(x, 128, 1, x, 128, 60); q.addColorStop(0, 'rgba(255,226,160,.75)'); q.addColorStop(1, 'rgba(255,226,160,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6d8'; g.fillRect(x - 1, 112, 3, 32); }; gr(17); gr(47); });
    this.mTube = new T.MeshBasicMaterial({ map: tube, vertexColors: true, side: 2, fog: false });
    this.wins = [win(5, 3, 3, 0), win(7, 9, 5, 0), win(9, 22, 9, 0)]; this.glows = [win(5, 3, 3, 1), win(7, 9, 5, 1), win(9, 22, 9, 1)];
    this.mBld = this.wins.map((m, i) => L({ map: m, emissiveMap: this.glows[i], emissive: '#ffffff', emissiveIntensity: 0 }));
    const box = new T.BoxGeometry(1, 1, 1); box.translate(0, .5, 0); { const uv = box.attributes.uv; for (let i = 8; i < 16; i++) uv.setXY(i, .02, .02); } this.gBox = box;
    const roof = new T.CylinderGeometry(.02, .74, 1, 4, 1); roof.rotateY(Math.PI / 4); roof.translate(0, .5, 0); this.gRoof = roof; this.mRoof = L({ flatShading: true });
    { const c = [[.5, .55, .1], [.4, .5, .34], [.27, .42, .6]].map(([R, H, y]) => { const g = new T.ConeGeometry(R, H, 7); g.translate(0, y + H / 2, 0); return g; }); const tk = new T.CylinderGeometry(.05, .06, .2, 5); tk.translate(0, .08, 0); this.gCed = merge([...c, tk]); } this.gBlob = new T.IcosahedronGeometry(.6, 1); this.gBlob.translate(0, .5, 0); this.mTree = L({ flatShading: true });
    this.gPad = new T.PlaneGeometry(1, 1); this.gPad.rotateX(-Math.PI / 2); this.mPad = L({});
    // 架線柱（門型）
    const parts = []; const bx = (w, h, d, x, y) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, 0); parts.push(g); };
    bx(.22, 8.2, .22, -3.1, 3.6); bx(.22, 8.2, .22, 7.4, 3.6); bx(10.6, .2, .2, 2.15, 7.5); bx(10.6, .1, .1, 2.15, 6.7); for (const x of [0, OPP]) { bx(.07, 1.3, .07, x + .5, 6.7); bx(1.2, .05, .05, x + .1, 5.9); }
    this.gPole = merge(parts); this.mPole = L({ color: '#8d969b' }); this.gPier = new T.BoxGeometry(6.5, 1, 2); this.gPier.translate(2.15, -.5, 0); this.mPier = L({ color: '#b3b1a9' });
    // 桁架橋單元 (25 m)
    const tr = []; for (const x of [-4.1, 8.4]) { const b = (w, h, d, y, z, rx = 0) => { const g = new T.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); tr.push(g); }; b(.4, .5, 25, 8, 0); b(.4, .5, 25, .2, 0); b(.3, 7.6, .4, 4, -12.5); const l = Math.hypot(12.5, 7.6), a = Math.atan2(7.6, 12.5); b(.3, .35, l, 4, -6.25, -a); b(.3, .35, l, 4, 6.25, a); } { const g = new T.BoxGeometry(12.5, .4, .4); g.translate(2.15, 8, -12.5); tr.push(g); } this.gTruss = merge(tr); this.mTruss = L({ color: '#c94f3d' });
    // 人
    const pp = []; { let g = new T.CylinderGeometry(.18, .24, 1.25, 6); g.translate(0, .7, 0); pp.push(g); g = new T.SphereGeometry(.15, 6, 5); g.translate(0, 1.5, 0); pp.push(g); } this.gMan = merge(pp); this.mMan = L({});
    this.mLine = new T.LineBasicMaterial({ color: '#4c555b' }); this.mLamp = new T.MeshBasicMaterial({ color: '#fffdf2' });
  }
  setEnv(time, weather){
    const E = this.env = { ...TIMES[time] }; this.weather = weather; this.time = time; const wet = weather === 'rain', sn = weather === 'snow', dull = wet || sn;
    const g = c => { const k = col(c); if (dull) { const l = (k.r + k.g + k.b) / 3; k.lerp(new T.Color(l, l * 1.02, l * 1.06), .72).multiplyScalar(time === 'night' ? .9 : .82); } return k; };
    this.fogC = g(E.fog); this.scene.fog.color.copy(this.fogC); this.scene.fog.near = dull ? 80 : 500; this.scene.fog.far = dull ? this.view * .62 : this.view;
    this.hemi.color.set(E.hs); this.hemi.groundColor.set(E.hg); this.hemi.intensity = E.hi * (dull ? .95 : 1); this.sun.color.set(E.sun); this.sun.intensity = E.si * (dull ? .3 : 1);
    this.sunDir = new T.Vector3(...E.dir).normalize(); for (const m of this.mBld) m.emissiveIntensity = E.glow * 1.1 + (dull ? .15 : 0);
    this.mWater.color.copy(time === 'night' ? col('#0d1c38') : time === 'sunset' ? col('#8a6a76') : g('#3f86ad')); this.spot.intensity = time === 'night' ? 70 : 0; this.lampOn = E.glow > .3 || dull;
    if (this.sky) { this.scene.remove(this.sky); this.sky.material.map.dispose(); this.sky.material.dispose(); }
    const S = E.sky.map(g), css = k => '#' + k.getHexString(), dir = this.sunDir;
    const tex = canvasTex(1024, 512, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h / 2); gr.addColorStop(0, css(S[0])); gr.addColorStop(.68, css(S[1])); gr.addColorStop(1, css(this.fogC)); c.fillStyle = gr; c.fillRect(0, 0, w, h / 2); c.fillStyle = css(this.fogC); c.fillRect(0, h / 2, w, h / 2);
      const r = mulberry(5); if (time === 'night' && !dull) for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(255,255,255,${.2 + r() * .7})`; const z = r() < .06 ? 2 : 1; c.fillRect(r() * w, r() * h * .47, z, z); }
      const sx = ((Math.atan2(dir.z, -dir.x) / (2 * Math.PI)) % 1 + 1) % 1 * w, sy = (.5 - Math.asin(dir.y) / Math.PI) * h;
      if (!dull) { const R = time === 'sunset' ? 170 : 90; for (const ox of [-w, 0, w]) { const q = c.createRadialGradient(sx + ox, sy, 2, sx + ox, sy, R); q.addColorStop(0, time === 'night' ? 'rgba(220,230,255,.9)' : 'rgba(255,250,230,1)'); q.addColorStop(time === 'night' ? .07 : .1, time === 'night' ? 'rgba(190,205,255,.25)' : 'rgba(255,236,190,.6)'); q.addColorStop(1, 'rgba(255,220,170,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h / 2); } }
      const cl = time === 'night' ? '60,75,120' : time === 'sunset' ? '255,190,160' : dull ? '225,230,236' : '255,255,255';
      for (let i = 0; i < (dull ? 90 : 34); i++) { const x = r() * w, y = h * (.2 + r() * .25), n = 6 + r() * 10, sz = 6 + r() * 14; for (let k = 0; k < n; k++) { const px = x + (k - n / 2) * sz * .9, rr = sz * (.7 + r() * .8); const q = c.createRadialGradient(px, y, 0, px, y, rr); q.addColorStop(0, `rgba(${cl},${dull ? .16 : .34})`); q.addColorStop(1, `rgba(${cl},0)`); c.save(); c.translate(0, y * .55); c.scale(1, .45); c.fillStyle = q; c.fillRect(px - rr, y - rr, rr * 2, rr * 2); c.restore(); } } });
    this.sky = new T.Mesh(new T.SphereGeometry(15000, 48, 24), new T.MeshBasicMaterial({ map: tex, side: 1, fog: false, depthWrite: false, depthTest: false })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
    if (this.ring) { this.scene.remove(this.ring); this.ring.geometry.dispose(); }
    { const p = [], c = [], ix = [], n = 220; const near = this.fogC.clone(), hill = g(time === 'night' ? '#0b1330' : time === 'sunset' ? '#8d5f66' : '#7fa3b8').lerp(this.fogC, .45); let v = 0;
      for (let L = 0; L < 2; L++) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, f = Math.abs(((i / n * 24 + L * .5) % 24)); const e = (.35 + .65 * vnoise(i % n * .16 + L * 60, 3)) * (.5 + .5 * vnoise(i % n * .6, 9 + L)) * Math.min(1, 6 * Math.min(i, n - i) / n + .3); const R = 12000 - L * 1500, H = (L ? 620 : 1050) * e; p.push(Math.cos(a) * R, H, Math.sin(a) * R, Math.cos(a) * R, -300, Math.sin(a) * R); const k = hill.clone().lerp(this.fogC, L ? -.15 : .3); c.push(k.r, k.g, k.b, near.r, near.g, near.b); if (i < n) ix.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); v += 2; }
      const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(p, 3)); ge.setAttribute('color', new T.Float32BufferAttribute(c, 3)); ge.setIndex(ix); this.ring = new T.Mesh(ge, new T.MeshBasicMaterial({ vertexColors: true, side: 2, fog: false, depthWrite: false, depthTest: false })); this.ring.renderOrder = -9; this.ring.frustumCulled = false; this.scene.add(this.ring); this.ring.visible = !dull; }
    if (this.prec) { this.scene.remove(this.prec); this.prec = null; }
    if (dull) { const n = this.q ? 1100 : 500, p = new Float32Array(n * (wet ? 6 : 3)); this.pp = []; for (let i = 0; i < n; i++) this.pp.push([(Math.random() - .5) * 44, Math.random() * 24 - 8, -Math.random() * 60]); const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.BufferAttribute(p, 3)); this.prec = wet ? new T.LineSegments(ge, new T.LineBasicMaterial({ color: '#dfe9f2', transparent: true, opacity: .38, fog: false })) : new T.Points(ge, new T.PointsMaterial({ color: '#ffffff', size: .075, transparent: true, opacity: .9, fog: false })); this.prec.frustumCulled = false; this.scene.add(this.prec); }
  }
  load(route){
    for (const c of this.chunks.values()) this.drop(c); this.chunks.clear(); if (this.stG) for (const g of this.stG) { this.root.remove(g); dispose(g); } this.stG = []; this.stMap = new Map();
    this.r = route; if (this.train) this.root.remove(this.train.g, this.opp.g);
    this.train = new Train(route.line, route.line.cars, 1); this.opp = new Train(route.line, Math.min(route.line.cars, 12), -1); this.root.add(this.train.g, this.opp.g); this.opp.g.visible = false; this.oppS = -1e9; this.oppWait = 8; this.fly = null;
    if (this.fuji) { this.root.remove(this.fuji); this.fuji = null; }
    if (route.fuji && !this.prec) { const p = route.at(route.fuji.s + 2500), sd = route.fuji.side, pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new T.Vector2(lerp(330, 5000, Math.pow(t, 1.75)), 1450 * (1 - t))); }
      const g = new T.LatheGeometry(pts, 60), c = [], P = g.attributes.position, base = col(this.time === 'night' ? '#131d3e' : this.time === 'sunset' ? '#8c5a6c' : '#6f90ae').lerp(this.fogC, .25), snow = col(this.time === 'night' ? '#5a6a98' : this.time === 'sunset' ? '#ffd2bd' : '#ffffff');
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), a = Math.atan2(P.getZ(i), P.getX(i)); const k = y > 900 + Math.sin(a * 9) * 130 + Math.sin(a * 23) * 90 ? snow : base.clone().lerp(this.fogC, clamp(1 - y / 700, 0, 1) * .8); c.push(k.r, k.g, k.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); this.fuji = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, depthTest: false })); this.fuji.renderOrder = -8; this.fuji.frustumCulled = false; this.fujiP = { x: p.x + Math.cos(p.h) * 6800 * sd, y: -40, z: p.z + Math.sin(p.h) * 6800 * sd }; this.root.add(this.fuji); }
  }
  pos(O){ const r = this.r, q = {}; return (s, lat, h) => { r.at(s, q); return [q.x + Math.cos(q.h) * lat - O.x, q.y + h - O.y, q.z + Math.sin(q.h) * lat - O.z]; }; }
  tunAmp(s){ const c = Math.floor(s / CH), r = this.r; let d = 9e9; for (let k = -2; k <= 2; k++) if (r.tun[c + k]) d = Math.min(d, k === 0 ? 0 : k > 0 ? (c + k) * CH - s : s - (c + k + 1) * CH); return 1 - smooth(20, 330, d); }
  gh(s, lat, inTun){ const r = this.r, m = r.val(r.mtn, s), sea = r.val(r.sea, s), al = Math.abs(lat - 2);
    let h = -8 + m * smooth(30, 420, al) * (30 + 190 * smooth(100, 1500, al)) * (.25 + .95 * vnoise(s / 420 + 7, lat / 330)) + smooth(500, 1600, al) * 60 * vnoise(s / 700, lat / 500 + 40);
    const ta = inTun ? 1 : this.tunAmp(s); if (ta > 0) h = lerp(h, Math.max(h, 16 + 26 * vnoise(s / 260, lat / 160 + 9)), ta * smooth(12, 60, al)); if (inTun) h = Math.max(h, lerp(17, h, smooth(10, 60, al)));
    if (Math.abs(sea) > .05 && Math.sign(lat) === Math.sign(sea)) h = lerp(h, -17, smooth(.05, .8, Math.abs(sea)) * smooth(45, 130, al)); return h; }
  build(c){
    const r = this.r, s0 = c * CH, s1 = s0 + CH, O = r.at(s0, {}), P = this.pos(O), g = new T.Group(), rows = []; for (let s = s0; s <= s1; s += DS) rows.push(s);
    const tun = r.tun[c], br = r.bridge[c], mid = s0 + CH / 2, city = r.val(r.city, mid), mtn = r.val(r.mtn, mid), sea = r.val(r.sea, mid), snow = Math.max(r.val(r.snow, mid), this.weather === 'snow' ? 1 : 0), rnd = mulberry(c * 7919 + 13);
    const st = r.st.find(a => s1 > a.s - r.trainLen - 30 && s0 < a.s + 30), white = col('#ffffff'), con = col('#c6c4bc'), con2 = col('#a9a79f');
    // 軌道
    const tk = new Strip(), tc = tun ? col('#6e6a62') : white; for (const x of [0, OPP]) tk.add(rows, [[x - 1.8, 0, tc, 0], [x + 1.8, 0, tc, 1]], P, .4); g.add(tk.mesh(tun ? this.mTrackT : this.mTrack));
    // 高架橋面與側牆
    const ct = new Strip(); if (!tun) { const pr = [[-3.6, 1.15], [-3.35, 1.15], [-3.35, -.05], [7.65, -.05], [7.65, 1.15], [7.9, 1.15], [7.9, -.9], [5.8, -2], [-1.5, -2], [-3.6, -.9], [-3.6, 1.15]]; for (const q of st ? poly([[-3.35, -.05], [7.65, -.05], [7.9, -2], [-3.6, -2], [-3.35, -.05]], con2) : poly(pr, con)) ct.add(rows, q, P); g.add(ct.mesh(this.mCon)); }
    // 隧道
    if (tun) { const pts = [], n = 18, dim = col('#9a9388'); for (let i = 0; i <= n; i++) { const a = Math.PI * (1.1 - 1.2 * i / n); pts.push([2.15 + Math.cos(a) * 5.4, 1.6 + Math.sin(a) * 5.6, dim, i / n]); } const tb = new Strip().add(rows, pts, P, 1 / 25); g.add(tb.mesh(this.mTube));
      const fl = new Strip(), fc = col('#2f2d2a'); fl.add(rows, [[-3.4, -.04, fc], [7.7, -.04, fc]], P); g.add(fl.mesh(new T.MeshBasicMaterial({ vertexColors: true, side: 2, fog: false }))); }
    for (const [is, s, sg] of [[tun && !r.tun[c - 1], s0, -1], [tun && !r.tun[c + 1], s1, 1]]) if (is) { // 洞門
      const hole = () => { const p = new T.Path(); p.moveTo(-3.3, -.2); for (let i = 0; i <= 16; i++) { const a = Math.PI * (1.1 - 1.2 * i / 16); p.lineTo(2.15 + Math.cos(a) * 5.3, 1.6 + Math.sin(a) * 5.5); } p.lineTo(7.6, -.2); return p; };
      const face = (w, top, mat, off) => { const sh = new T.Shape(); sh.moveTo(2 - w, -22); sh.lineTo(2 + w, -22); for (let i = 12; i >= 0; i--) { const x = 2 - w + 2 * w * i / 12; sh.lineTo(x, top(x)); } sh.holes.push(hole()); const m = new T.Mesh(new T.ShapeGeometry(sh), mat); const q = r.at(s, {}); m.position.set(q.x - O.x - Math.sin(q.h) * -off * sg, q.y - O.y, q.z - O.z + Math.cos(q.h) * -off * sg); m.rotation.y = -q.h; g.add(m); };
      const gm = new T.MeshLambertMaterial({ color: snow > .5 ? '#dfe6ea' : '#6f8f55', side: 2 }); face(64, x => this.gh(s, x, true) + .3, gm, 0); face(11, () => 11.5, new T.MeshLambertMaterial({ color: '#bdbab1', side: 2 }), .6); }
    // 地形
    const lats = [-1700, -1100, -700, -420, -260, -170, -110, -70, -40, -22, -10, 2, 14, 26, 44, 74, 114, 174, 264, 424, 704, 1104, 1700], gc = [col('#9db36a'), col('#5f8248'), col('#a9a69c'), col('#eef3f6'), col('#d6c79a'), col('#7d9a5a')];
    const gr = new Strip(); gr.add(rows.filter((_, i) => i % 2 === 0), s => lats.map(x => { let h = this.gh(s, x, tun); if (br && Math.abs(s - s0) > 0 || br && r.bridge[c - 1]) { h -= 9 * (r.bridge[c - 1] ? 1 - smooth(s1 - 30, s1, s) : smooth(s0, s0 + 30, s)) * (h < 8 ? 1 : .2); }
      const hill = smooth(-6, 14, h), k = gc[0].clone().lerp(gc[2], clamp(r.val(r.city, s) * 1.1 - .15, 0, .9) * (1 - hill)).lerp(gc[1], hill); if (h < -13) k.lerp(gc[4], .7); k.lerp(gc[3], snow * .88); k.multiplyScalar(.82 + .3 * hash(s, x * 3)); return [x, h, k, x / 40]; }), P, 1 / 40); g.add(gr.mesh(this.mGround));
    if (Math.abs(sea) > .06) { const d = Math.sign(sea), w = new Strip(); w.add(rows, d > 0 ? [[50, -14.5, white], [3000, -14.5, white]] : [[-3000, -14.5, white], [-46, -14.5, white]], P); g.add(w.mesh(this.mWater)); }
    if (br) { const w = new Strip(); w.add([s0 + (r.bridge[c - 1] ? 0 : 12), s1 - (r.bridge[c + 1] ? 0 : 12)], [[-1700, -15, white], [1700, -15, white]], P); g.add(w.mesh(this.mWater)); if (br === 2) this.inst(g, this.gTruss, this.mTruss, 8, i => this.xf(P, r, s0 + 12.5 + i * 25, 0, 0, 1, 1, 1)); }
    // 橋墩、架線
    if (!tun) { this.inst(g, this.gPier, this.mPier, 8, i => this.xf(P, r, s0 + 12.5 + i * 25, 0, -2, 1, br ? 16 : 9, 1));
      this.inst(g, this.gPole, this.mPole, 4, i => this.xf(P, r, s0 + 25 + i * 50, 0, 0, 1, 1, 1)); }
    { const p = []; for (const x of [0, OPP]) for (let i = 0; i < 4; i++) { const a = s0 + 25 + (i - 1) * 50; let l = null, m = null; for (let k = 0; k <= 5; k++) { const s = a + 50 + k * 10 - 50, u = k / 5, w = P(clamp(s, 0, r.end), x, 5.05), y = P(clamp(s, 0, r.end), x, 5.6 + .7 * (2 * u - 1) ** 2); if (l) p.push(...l, ...w, ...m, ...y); p.push(...w, ...y); l = w; m = y; } } const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.add(new T.LineSegments(ge, this.mLine)); }
    // 建物
    const dens = this.q ? 1 : .55, bl = [[], [], [], []], ok = (s, x) => { const h = this.gh(s, x, tun); return h > -12 && h < 6 ? h : null; };
    if (!tun) for (let i = 0, n = Math.round(74 * city * dens); i < n; i++) { const sd = rnd() < .5 ? -1 : 1, d = 22 + Math.pow(rnd(), 1.5) * 620, x = 2 + sd * d, s = s0 + rnd() * CH, h = ok(s, x); if (h == null || (br && d < 2000)) continue; const q = rnd() * (.35 + city * .75);
      if (st && Math.abs(x - 2) < 45) continue;
      if (q > .62) bl[2].push([s, x, h, 18 + rnd() * 18, 38 + rnd() * 75 * city, 18 + rnd() * 14]); else if (q > .3) bl[1].push([s, x, h, 12 + rnd() * 16, 13 + rnd() * 18, 10 + rnd() * 12]); else { const w = 8 + rnd() * 5, l = 7 + rnd() * 4, t = 5 + rnd() * 1.5; bl[0].push([s, x, h, w, t, l]); bl[3].push([s, x, h + t, w * 1.06, 2.2 + rnd(), l * 1.06]); } }
    const wall = ['#f4efe4', '#e4dccb', '#d8dde0', '#c9b9a4', '#ffffff', '#b9c3c9', '#d9c6b8'], rf = snow > .5 ? ['#f3f6f8', '#e6edf1'] : ['#4a5b6b', '#6d4a3f', '#3f4a50', '#7a5a4a', '#54708a'];
    bl.forEach((a, k) => a.length && this.inst(g, k === 3 ? this.gRoof : this.gBox, k === 3 ? this.mRoof : this.mBld[k], a.length, i => this.xf(P, r, a[i][0], a[i][1], a[i][2], a[i][3], a[i][4], a[i][5]), i => col((k === 3 ? rf : wall)[hash(i, c * 5 + 1) * (k === 3 ? rf : wall).length | 0])));
    // 田
    if (!tun && !br && city < .6 && mtn < .5) { const a = []; for (let i = 0; i < 26 * dens; i++) { const sd = rnd() < .5 ? -1 : 1, x = 2 + sd * (24 + rnd() * 380), s = s0 + Math.floor(rnd() * 5) * 40 + 20; const h = ok(s, x); if (h != null && h < -7.2) a.push([s, x, h + .25 + rnd() * .1, 26 + rnd() * 34, 1, 36]); } const pc = snow > .5 ? ['#f7fafb', '#e9f0f4'] : ['#7fae3e', '#a8bf4b', '#d8b84a', '#6b9a3c', '#8fb7bd', '#93b552']; if (a.length) this.inst(g, this.gPad, this.mPad, a.length, i => this.xf(P, r, ...a[i]), i => col(pc[hash(i, c) * pc.length | 0])); }
    // 樹
    { const a = [], b = []; const n = (14 + 90 * mtn + 20 * (1 - city)) * dens; for (let i = 0; i < n; i++) { const sd = rnd() < .5 ? -1 : 1, x = 2 + sd * (27 + Math.pow(rnd(), 1.4) * 420), s = s0 + rnd() * CH, h = this.gh(s, x, tun); if (h < -12 || (br && h < 2) || (tun && Math.abs(x - 2) < 26) || (st && Math.abs(x) < 45)) continue; const z = 6 + rnd() * 8; (rnd() < .3 + mtn * .5 ? a : b).push([s, x, h - .4, z * .55, z, z * .55]); }
      const tcC = snow > .5 ? ['#c8d6d8', '#7f9a90', '#e6eef0'] : ['#35603a', '#2f5533', '#44703c'], tb = snow > .5 ? ['#dfe7ea', '#b9c6c4'] : ['#5f8a3f', '#7a9c45', '#4f7c3c', '#8aa14c']; if (a.length) this.inst(g, this.gCed, this.mTree, a.length, i => this.xf(P, r, ...a[i]), i => col(tcC[hash(i, c) * tcC.length | 0])); if (b.length) this.inst(g, this.gBlob, this.mTree, b.length, i => this.xf(P, r, ...b[i]), i => col(tb[hash(i, c) * tb.length | 0])); }
    g.traverse(o => o.frustumCulled = !o.isInstancedMesh ? true : false); g.userData = { x: O.x, y: O.y, z: O.z, s0 }; this.root.add(g); this.chunks.set(c, g);
  }
  xf(P, r, s, lat, h, sx, sy, sz){ const m = this._m || (this._m = new T.Object3D()), p = P(s, lat, h); m.position.set(p[0], p[1], p[2]); m.rotation.set(0, -r.val(r.h, s), 0); m.scale.set(sx, sy, sz); m.updateMatrix(); return m.matrix; }
  inst(g, geo, mat, n, mx, cl){ const m = new T.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { m.setMatrixAt(i, mx(i)); if (cl) m.setColorAt(i, cl(i)); } m.userData.shared = 1; g.add(m); return m; }
  drop(g){ this.root.remove(g); dispose(g); }
  station(k){
    const r = this.r, st = r.st[k], L = r.trainLen, a = st.s - L - 12, b = st.s + 12, O = r.at(st.s, {}), P = this.pos(O), g = new T.Group(), rows = []; for (let s = a; s <= b + .1; s += (b - a) / 24) rows.push(s); const M = this.mSta, big = st.big, line = r.line;
    const S = new Strip(), pf = col('#d9d6cd'), yl = col('#f2c230'), wh = col('#f7f6f2'), dk = col('#8d8b85');
    for (const [e, d] of [[-1.85, -1], [OPP + 1.85, 1]]) { S.add(rows, [[e, -.05, dk], [e, 1.1, dk]], P); S.add(rows, [[e, 1.1, wh], [e + d * .5, 1.1, wh]], P); S.add(rows, [[e + d * 1.0, 1.11, yl], [e + d * 1.35, 1.11, yl]], P); S.add(rows, [[e + d * .5, 1.1, pf], [e + d * 9, 1.1, pf]], P); S.add(rows, [[e + d * 9, 1.1, wh], [e + d * 9, 3.6, wh]], P); S.add(rows, [[e + d * 9.05, -2, dk], [e + d * 9.05, 1.1, dk]], P);
      if (!big) { S.add(rows, [[e + d * .1, 5.9, wh], [e + d * 10, 5.5, wh]], P); S.add(rows, [[e + d * .1, 6.15, dk], [e + d * 10, 5.75, dk]], P); S.add(rows, [[e + d * .1, 5.9, dk], [e + d * .1, 6.15, dk]], P); }
      S.add(rows, [[e + d * .45, 1.1, wh], [e + d * .45, 2.3, wh]], P); S.add(rows, [[e + d * .43, 2.05, col(line.c)], [e + d * .43, 2.2, col(line.c)]], P); }
    if (big) { S.add(rows, [[-12, 3.6, wh], [-12, 9, wh], [-6, 11.2, wh], [2.15, 12, wh], [10.3, 11.2, wh], [16.3, 9, wh], [16.3, 3.6, wh]], P); S.add(rows, [[-6, 11.5, dk], [2.15, 12.3, dk], [10.3, 11.5, dk]], P); }
    g.add(S.mesh(M));
    const ends = new T.MeshLambertMaterial({ color: '#cfccc3', side: 2 }); for (const s of [a, b]) for (const x of [-6.3, 10.6]) { const p = P(s, x, 0), m = new T.Mesh(new T.PlaneGeometry(9, 3), ends); m.position.set(p[0], p[1] - .4, p[2]); m.rotation.y = -O.h; g.add(m); }
    const n = Math.floor((b - a) / 20), pg = new T.BoxGeometry(.35, big ? 10 : 4.8, .35); this.inst(g, pg, this.mPole, n * 2, i => this.xf(P, r, a + 10 + (i >> 1) * 20, i & 1 ? 12 : -7.7, 1.1 + (big ? 4.6 : 2.3), 1, 1, 1)); if (big) this.inst(g, new T.BoxGeometry(28, .4, .4), this.mPole, n, i => this.xf(P, r, a + 10 + i * 20, 2.15, 9.2, 1, 1, 1));
    this.inst(g, new T.BoxGeometry(.25, .12, 6), this.mLamp, n * 2, i => this.xf(P, r, a + 10 + (i >> 1) * 20, i & 1 ? 9.5 : -5.2, big ? 8.9 : 5.35, 1, 1, 1));
    // 站名牌
    const prev = r.st[k - 1], next = r.st[k + 1], tex = canvasTex(768, 256, (c, w, h) => { c.fillStyle = '#fdfdfb'; c.fillRect(0, 0, w, h); c.fillStyle = line.c; c.fillRect(0, 176, w, 80); c.textAlign = 'center'; c.fillStyle = '#15181c'; let z = 104; c.font = `800 ${z}px "Noto Sans JP","Hiragino Sans","Microsoft JhengHei","Noto Sans CJK JP",sans-serif`; while (c.measureText(st.n).width > 720) c.font = c.font.replace(/\d+px/, (z -= 6) + 'px'); c.fillText(st.n, w / 2, 104); c.font = '600 34px "Noto Sans JP","Noto Sans CJK JP",sans-serif'; c.fillText(st.k + '  ' + st.r, w / 2, 156); c.fillStyle = '#fff'; c.font = '700 38px "Noto Sans JP","Noto Sans CJK JP",sans-serif'; c.textAlign = 'left'; if (prev) c.fillText('◀ ' + prev.n, 24, 230); c.textAlign = 'right'; if (next) c.fillText(next.n + ' ▶', w - 24, 230); }, false);
    const sm = new T.MeshBasicMaterial({ map: tex }), sg = new T.PlaneGeometry(4.2, 1.4), dark = this.time === 'night' ? .92 : 1; sm.color.setScalar(dark);
    for (let s = a + 30; s < b; s += 60) for (const [x, ry] of [[-10.7, 1], [15, -1]]) { const p = P(s, x, 2.75), m = new T.Mesh(sg, sm); m.position.set(...p); m.rotation.y = -O.h + ry * Math.PI / 2; g.add(m); }
    for (let s = a + 45; s < b; s += 95) { const p = P(s, -5.4, 4.2), m = new T.Mesh(sg, sm); m.position.set(...p); m.rotation.y = -O.h; m.scale.setScalar(.8); g.add(m); }
    // 停止位置目標
    if (st.stop) { const t2 = canvasTex(128, 128, (c, w) => { c.fillStyle = '#ffd400'; c.fillRect(0, 0, w, w); c.fillStyle = '#d3122a'; c.fillRect(8, 8, 112, 112); c.fillStyle = '#fff'; c.font = '900 74px sans-serif'; c.textAlign = 'center'; c.fillText(line.cars, 64, 90); }, false), m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: t2, side: 2 })), p = P(st.s + 1.2, -2.7, 2.9); m.position.set(...p); m.rotation.y = -O.h; g.add(m);
      const p2 = P(st.s, 0, .06), q = new T.Mesh(new T.PlaneGeometry(3.2, .5), new T.MeshBasicMaterial({ color: '#ffd400' })); q.position.set(...p2); q.rotation.set(-Math.PI / 2, 0, O.h); q.rotation.order = 'YXZ'; q.rotation.set(-Math.PI / 2, -O.h, 0); g.add(q); }
    const mn = Math.round((big ? 90 : 26) * (this.q ? 1 : .5)), mc = ['#2b3440', '#7b8794', '#c9b8a0', '#3d5a80', '#9b2f3f', '#e8e4da', '#50604a']; this.inst(g, this.gMan, this.mMan, mn, i => this.xf(P, r, a + 15 + hash(i, k) * (b - a - 30), i & 1 ? OPP + 3.6 + hash(i, 5) * 5 : -3.6 - hash(i, 5) * 5, 1.1, 1, .9 + hash(i, 8) * .2, 1), i => col(mc[hash(i, 3) * 7 | 0]));
    if (big) this.inst(g, this.gBox, this.mBld[1], 4, i => this.xf(P, r, st.s - L * .5 + (i - 1.5) * 70, i & 1 ? 42 : -38, -8, 30, 24 + i * 7, 60), i => col(['#dfe5e8', '#f3efe6'][i & 1]));
    g.traverse(o => { if (o.isInstancedMesh) o.frustumCulled = false; }); g.userData = { x: O.x, y: O.y, z: O.z, s0: a }; this.root.add(g); this.stMap.set(k, g); this.stG.push(g);
  }
  resize(w, h){ this.w = w; this.hh = h; this.gl.setSize(w, h, false); this.cam.aspect = w / h; }
  frame(sim, dt, view){
    const r = this.r, s = sim.s, mode = view.mode, o = this.o, tl = r.trainLen; this.mode = mode; const v = sim.v;
    // 鏡頭
    let cs = s, lat = 0, h = 2.95, yaw = this.look.yaw, pitch = this.look.pitch, fov = 56, tgt = null;
    if (mode === 0) { cs = s - 2.2; if (this.w < this.hh) fov = 72; }
    else if (mode === 1) { cs = s - 46; let w = 0; for (const a of r.st) w = Math.max(w, smooth(a.s - tl - 110, a.s - tl - 30, cs) * (1 - smooth(a.s + 25, a.s + 90, cs))); let inside = 0; for (let q = -30; q <= 170; q += 40) if (r.inTunnel(cs + q)) inside = 1; this.tc = this.pm !== 1 ? inside : lerp(this.tc || 0, inside, Math.min(1, dt * 4)); lat = lerp(lerp(22, 8.4, w), 4.9, this.tc); h = lerp(lerp(9, 4.4, w), 4.7, this.tc); if (this.tc < .5 && !w) h = Math.max(h, this.gh(cs, lat, false) + 3); }
    else if (mode === 4) { cs = s + 30; lat = -21; h = 3.4; h = Math.max(h, this.gh(cs, lat, false) + 2); fov = this.w < this.hh ? 60 : 40; }
    else if (mode === 2) { if (!this.fly || s - tl > this.fly.s + 60 || s < this.fly.s - 1400 || (v < 3 && Math.abs(this.fly.s - s) > 120)) { const d = v < 12 ? 24 : clamp(v * 4.2, 60, 420); let q = s + d; for (let k = 0; k < 8 && r.inTunnel(q); k++) q += 150; const sd = hash(q, 3) < .55 ? -1 : 1; this.fly = { s: Math.min(q, r.end - 300), lat: sd < 0 ? -11 - hash(q, 4) * 16 : 17 + hash(q, 4) * 14, h: 2.5 + hash(q, 5) * 7 }; for (const a of r.st) if (this.fly.s > a.s - tl - 40 && this.fly.s < a.s + 40) { this.fly.lat = -6; this.fly.h = 3; } } cs = this.fly.s; lat = this.fly.lat; h = Math.max(this.fly.h, this.gh(cs, lat, false) + 2.5); fov = 46; tgt = 1; }
    else if (mode === 3) { cs = s - tl * .4; lat = -1.3; h = 2.35; yaw += -Math.PI * .4; fov = 60; }
    this.pm = mode; cs = clamp(cs, 2, r.end - 10); r.at(cs, o); const C = this.origin; C.x = o.x + Math.cos(o.h) * lat; C.z = o.z + Math.sin(o.h) * lat; C.y = o.y + h; if (mode === 0 || mode === 3) { const t = performance.now() / 1000, m = Math.min(1, v / 80) * .012; C.y += Math.sin(t * 9.1) * m * .6; C.x += Math.sin(t * 6.3) * m; }
    const cam = this.cam; cam.position.set(0, 0, 0); cam.rotation.order = 'YXZ';
    if (mode === 1 || mode === 2 || mode === 4) { const q = r.at(clamp(mode === 1 ? s - 8 : mode === 4 ? s - 16 : s - Math.min(tl * .25, 20), 0, r.end), {}), dx = q.x - C.x, dy = q.y + 2 - C.y, dz = q.z - C.z; cam.rotation.set(Math.atan2(dy, Math.hypot(dx, dz)) + pitch, Math.atan2(-dx, -dz) - yaw, 0); if (mode === 2) { const D = Math.hypot(dx, dz); fov = clamp(46 - (D - 60) * .1, 16, 52); } }
    else cam.rotation.set(pitch + (mode === 0 ? -.01 : 0), -o.h - yaw, mode === 0 ? clamp(-o.k * v * v * .012, -.05, .05) : 0);
    if (cam.fov !== fov || this._asp !== cam.aspect || this._sh !== view.shift + (view.sx || 0)) { cam.fov = fov; this._asp = cam.aspect; this._sh = view.shift + (view.sx || 0); if (view.shift || view.sx) cam.setViewOffset(this.w, this.hh, -this.w * (view.sx || 0), this.hh * view.shift, this.w, this.hh); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
    // 區塊
    const base = Math.min(cs, s), c0 = Math.max(0, Math.floor((cs - this.back) / CH)), c1 = Math.min(r.tun.length - 2, Math.floor((cs + this.view) / CH)); let n = this.chunks.size < 4 || view.fill ? 99 : 2;
    const cc = Math.floor(cs / CH); for (let k = 0; k <= c1 - c0 && n > 0; k++) for (const c of k ? [cc + k, cc - k] : [cc]) if (c >= c0 && c <= c1 && !this.chunks.has(c) && n-- > 0) this.build(c);
    for (const [c, g] of this.chunks) if (c < c0 - 1 || c > c1 + 1) { this.drop(g); this.chunks.delete(c); } else g.position.set(g.userData.x - C.x, g.userData.y - C.y, g.userData.z - C.z);
    r.st.forEach((a, k) => { const near = a.s > cs - this.back - 100 && a.s - tl < cs + this.view; const g = this.stMap.get(k); if (near && !g) this.station(k); else if (!near && g) { this.root.remove(g); dispose(g); this.stMap.delete(k); this.stG = this.stG.filter(x => x !== g); } }); for (const g of this.stMap.values()) g.position.set(g.userData.x - C.x, g.userData.y - C.y, g.userData.z - C.z);
    // 列車
    this.train.g.visible = mode === 1 || mode === 2 || mode === 4; if (this.train.g.visible) this.train.place(r, s, 0, C, 1);
    this.oppWait -= dt; if (!this.opp.g.visible && this.oppWait < 0 && v > 25) { this.oppS = Math.min(cs + this.view + 300, r.end - 50); this.opp.g.visible = this.oppS > s + 800; } if (this.opp.g.visible) { const ov = Math.max(r.val(r.lim, this.oppS) * .95, 20), before = this.oppS; this.oppS -= ov * dt; if (before > cs && this.oppS <= cs) view.onPass && view.onPass(this.opp.len / (ov + v)); this.opp.place(r, this.oppS, OPP, C, -1); if (this.oppS + this.opp.len < cs - 400 || this.oppS < 30) { this.opp.g.visible = false; this.oppWait = 25 + Math.random() * 45; } }
    // 環境
    const inT = r.inTunnel(cs) && (mode === 0 || mode === 3); this.tk = lerp(this.tk || 0, inT ? 1 : 0, Math.min(1, dt * 5)); this.sky.visible = true; if (this.ring) this.ring.position.y = -C.y * .5 - 60; if (this.fuji) { this.fuji.position.set(this.fujiP.x - C.x, this.fujiP.y - C.y, this.fujiP.z - C.z); this.fuji.visible = !inT && Math.hypot(this.fuji.position.x, this.fuji.position.z) < 16500; }
    this.sun.position.copy(this.sunDir).multiplyScalar(500); this.sun.target.position.set(0, 0, 0); if (this.spot.intensity) { const q = r.at(s + 170, {}), a = r.at(s, {}); this.spot.position.set(a.x - C.x, a.y + 2 - C.y, a.z - C.z); this.spot.target.position.set(q.x - C.x, q.y - 1 - C.y, q.z - C.z); }
    if (this.prec) { this.prec.visible = !inT; const A = this.prec.geometry.attributes.position, wet = this.weather === 'rain', hd = -o.h, ch = Math.cos(hd), sh = Math.sin(hd), vf = (mode === 2 || mode === 4 ? 2 : v) * .8, vy = wet ? 16 : 2.4, k = .028; let i = 0; for (const p of this.pp) { p[2] += (vf + 1) * dt; p[1] -= vy * dt; if (p[2] > 2) { p[2] -= 60; } if (p[1] < -8) p[1] += 24; if (p[1] > 16) p[1] -= 24; const X = p[0] * ch + p[2] * sh, Z = -p[0] * sh + p[2] * ch; A.setXYZ(i++, X, p[1], Z); if (wet) { const z2 = p[2] - vf * k, y2 = p[1] + vy * k; A.setXYZ(i++, p[0] * ch + z2 * sh, y2, -p[0] * sh + z2 * ch); } } A.needsUpdate = true; }
    this.gl.render(this.scene, cam);
  }
}
function merge(list){ const p = [], n = [], u = [], ix = []; let b = 0; for (const g0 of list) { const g = g0.index ? g0 : g0, P = g.attributes.position; for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); u.push(0, 0); } if (g.index) for (let i = 0; i < g.index.count; i++) ix.push(g.index.getX(i) + b); else for (let i = 0; i < P.count; i++) ix.push(b + i); b += P.count; } const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); o.setIndex(ix); return o; }
function dispose(g){ g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); }

class Train { // 原創流線造型，只借用各線的代表色
  constructor(line, cars, dir){
    this.g = new T.Group(); this.len = cars * 25; this.cars = []; const W = 1.69;
    const sec = [[-1.45, .35], [-1.66, .8], [-W, 1.5], [-W, 2.6], [-1.52, 3.25], [-1.1, 3.55], [-.5, 3.68], [0, 3.7], [.5, 3.68], [1.1, 3.55], [1.52, 3.25], [W, 2.6], [W, 1.5], [1.66, .8], [1.45, .35]], N = sec.length;
    let acc = [0]; for (let i = 1; i < N; i++) acc.push(acc[i - 1] + Math.hypot(sec[i][0] - sec[i - 1][0], sec[i][1] - sec[i - 1][1])); acc = acc.map(a => a / acc[N - 1]); const vy = y => { for (let i = 1; i < N / 2 + 1; i++) if (y <= sec[i][1]) return lerp(acc[i - 1], acc[i], (y - sec[i - 1][1]) / (sec[i][1] - sec[i - 1][1])); return .5; };
    const paint = (win, nose) => canvasTex(1024, 512, (c, w, h) => { const Y = y => vy(y) * h; for (const m of [0, 1]) { c.save(); if (m) { c.translate(0, h); c.scale(1, -1); } const band = (a, b, k) => { c.fillStyle = k; c.fillRect(0, Y(a), w, Y(b) - Y(a) + 1); }; band(.35, .75, '#7d858b'); band(.75, 3.7, line.c2); band(1.12, 1.42, line.c); band(1.5, 1.56, line.c); if (line.id === 'tohoku' || line.id === 'hokkaido') band(2.55, 3.7, line.c); band(3.62, 3.7, '#d5d9db');
        if (win) { for (let i = 0; i < 17; i++) { c.fillStyle = '#1c2933'; c.beginPath(); c.roundRect(90 + i * 51, Y(1.95), 32, Y(2.5) - Y(1.95), 6); c.fill(); } for (const x of [34, 966]) { c.strokeStyle = '#8b959b'; c.lineWidth = 3; c.strokeRect(x, Y(.9), 34, Y(2.75) - Y(.9)); } c.fillStyle = '#4b5357'; c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h); }
        c.restore(); } if (nose) { c.fillStyle = '#10181f'; c.beginPath(); c.ellipse(w * .47, h / 2, w * .1, h * .17, 0, 0, 7); c.fill(); c.fillStyle = '#fffbe6'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(w * .84, h / 2 + s * h * .2, w * .035, h * .03, 0, 0, 7); c.fill(); } } });
    const glowTex = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe9b8'; for (const m of [0, 1]) for (let i = 0; i < 17; i++) { const y0 = vy(1.95) * h, y1 = vy(2.5) * h; c.fillRect(90 + i * 51, m ? h - y1 : y0, 32, y1 - y0); } });
    const lit = window.WORLD_GLOW ? 1 : 0, mb = new T.MeshPhongMaterial({ map: paint(1), emissiveMap: glowTex, emissive: '#fff', emissiveIntensity: lit, shininess: 60, specular: '#555', side: 2 }), mn = new T.MeshPhongMaterial({ map: paint(0, 1), shininess: 80, specular: '#666', side: 2 });
    const loft = (z0, z1, n, f) => { const p = [], u = [], ix = []; for (let i = 0; i <= n; i++) { const t = i / n, [kw, top, z] = f(t), Z = z ?? lerp(z0, z1, t); sec.forEach(([x, y], j) => { p.push(x * kw, .35 + (y - .35) * top, Z); u.push(t, acc[j]); }); if (i < n) for (let j = 0; j < N - 1; j++) { const a = i * N + j; ix.push(a, a + 1, a + N, a + 1, a + N + 1, a + N); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const mid = loft(12.3, -12.3, 1, () => [1, 1]), nose = loft(12.3, -12.4, 26, t => { const q = clamp((t - .42) / .58, 0, 1); return [Math.pow(1 - q ** 3.4, .55) * .999 + .001, clamp(1 - smooth(0, 1.05, q) * .8 - .1 * q ** 4, .1, 1)]; });
    const bog = new T.BoxGeometry(2.6, .5, 3.4), mg = new T.MeshLambertMaterial({ color: '#33383c' });
    for (let i = 0; i < cars; i++) { const e = i === 0 || i === cars - 1, m = new T.Mesh(e ? nose : mid, e ? mn : mb), k = new T.Group(); if (i === cars - 1) m.rotation.y = Math.PI; k.add(m); for (const z of [-8.5, 8.5]) { const b = new T.Mesh(bog, mg); b.position.set(0, .3, z); if (!(e && z * (i ? -1 : 1) < 0)) k.add(b); } this.g.add(k); this.cars.push(k); }
    this.g.traverse(o => o.frustumCulled = false);
  }
  place(r, s, lat, C, d){ const a = {}, b = {}; this.cars.forEach((k, i) => { const m = s - d * (12.5 + i * 25); if (m < 14 || m > r.end - 14) { k.visible = false; return; } k.visible = true; r.at(m + 8 * d, a); r.at(m - 8 * d, b); const ax = a.x + Math.cos(a.h) * lat, az = a.z + Math.sin(a.h) * lat, bx = b.x + Math.cos(b.h) * lat, bz = b.z + Math.sin(b.h) * lat; k.position.set((ax + bx) / 2 - C.x, (a.y + b.y) / 2 - C.y, (az + bz) / 2 - C.z); k.rotation.set(0, Math.atan2(-(ax - bx), -(az - bz)), 0); k.rotation.order = 'YXZ'; k.rotation.x = Math.atan2(a.y - b.y, 16); }); }
}
