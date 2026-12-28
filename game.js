/* 介面與主迴圈 */
{
const $ = i => document.getElementById(i), store = { get(k, d){ try { return JSON.parse(localStorage.getItem('skd_' + k)) ?? d; } catch (e) { return d; } }, set(k, v){ try { localStorage.setItem('skd_' + k, JSON.stringify(v)); } catch (e) {} } };
const small = Math.min(screen.width, screen.height) < 600;
const O = Object.assign({ line: 'tokaido', from: 0, to: 2, svc: 0, time: 'day', wx: 'clear', real: 0, evt: 1, q: small ? 1 : 2 }, store.get('opt', {}));
let L, sim, world, mode = 'menu', view = 0, paused = false, speed = 1, last = 0, acc = 0, drag = null, subT = 0, msgT = 0, cardT = 0; const snd = new Audio2();
const VIEWS = ['駕駛艙', '列車外觀', '沿線拍攝', '乘客車窗'], TIME0 = { day: 10 * 3600, sunset: 17.4 * 3600, night: 20 * 3600 };
const hms = t => { t = Math.max(0, Math.round(t)); return [t / 3600 % 24, t / 60 % 60, t % 60].map(x => String(x | 0).padStart(2, '0')).join(':'); };
const RATES = [1, 2, 5];

/* ---------- 選單 ---------- */
const chips = (id, key, list) => { $(id).innerHTML = list.map(([v, t]) => `<button data-v="${v}" aria-pressed="${String(O[key]) === String(v)}">${t}</button>`).join(''); $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v; O[key] = isNaN(v) ? v : +v; menu(key); }; };
function menu(changed){
  L = LINES.find(l => l.id === O.line) || LINES[0]; const n = L.st.length; if (!(O.from < n) || !(O.to < n) || O.from === O.to) { O.from = 0; O.to = Math.min(2, n - 1); } if (!L.svc[O.svc]) O.svc = 0;
  document.documentElement.style.setProperty('--line', L.c);
  $('lines').innerHTML = LINES.map(l => `<button data-l="${l.id}" style="--c:${l.c}" aria-pressed="${l === L}">${l.name.replace('新幹線', '')}<small>${l.vmax} km/h</small></button>`).join('');
  const op = k => L.st.map((s, i) => `<option value="${i}" ${O[k] === i ? 'selected' : ''}>${s.n}</option>`).join(''); $('fFrom').innerHTML = op('from'); $('fTo').innerHTML = op('to'); const A = L.st[O.from], B = L.st[O.to]; $('kFrom').textContent = A.k; $('kTo').textContent = B.k;
  const S = L.svc[O.svc], a = Math.min(O.from, O.to), b = Math.max(O.from, O.to), stops = L.st.filter((s, i) => i >= a && i <= b && (i === a || i === b || !S[2] || S[2].includes(s.n))).length - 1;
  $('tkSvc').textContent = `${S[0]}　${S[1]}`; $('tkLine').textContent = `${L.name}　${L.cars} 節編成`;
  const r = new Route(L, O.from, O.to, O.svc, !!O.real), t = new Sim(r); let sec = 0; for (;;) { sec += t.arrT - t.depT; if (t.next >= r.st.length - 1) break; sec += 25; t.from = t.next; t.plan(); }
  $('tkInfo').textContent = `${Math.abs(B.km - A.km).toFixed(1)} 公里，停 ${stops} 站，開完約 ${Math.max(1, Math.round(sec / 60))} 分鐘`;
  chips('oSvc', 'svc', L.svc.map((s, i) => [i, s[1]])); chips('oTime', 'time', [['day', '白天'], ['sunset', '黃昏'], ['night', '夜晚']]); chips('oWx', 'wx', [['clear', '晴'], ['rain', '雨'], ['snow', '雪']]); chips('oReal', 'real', [[0, '精華'], [1, '實際里程']]); chips('oEvt', 'evt', [[1, '開啟'], [0, '關閉']]); chips('oQ', 'q', [[0, '低'], [1, '中'], [2, '高']]);
  const bs = store.get('best', {})[key()]; $('best').textContent = bs ? `最佳 ${bs.g} 級　${bs.s} 分` : ''; store.set('opt', O);
  if (!changed || ['line', 'time', 'wx', 'q', 'from', 'to'].includes(changed)) attract(changed === 'q');
}
const key = () => `${O.line}-${O.from}-${O.to}-${O.svc}-${O.real}`;
$('lines').onclick = e => { const b = e.target.closest('button'); if (b) { O.line = b.dataset.l; O.from = 0; O.to = Math.min(2, LINES.find(l => l.id === O.line).st.length - 1); O.svc = 0; menu('line'); } };
$('fFrom').onchange = e => { O.from = +e.target.value; if (O.from === O.to) O.to = O.from ? O.from - 1 : 1; menu('from'); }; $('fTo').onchange = e => { O.to = +e.target.value; if (O.from === O.to) O.from = O.to ? O.to - 1 : 1; menu('to'); }; $('swap').onclick = () => { [O.from, O.to] = [O.to, O.from]; menu('from'); };
function newWorld(){ let c = $('gl'); if (world) { const n = document.createElement('canvas'); n.id = 'gl'; world.gl.dispose(); world.gl.forceContextLoss(); c.replaceWith(n); c = n; } world = new World(c, O.q); bindView(c); size(); }
function setup(route, s){ window.WORLD_GLOW = O.time !== 'day'; world.setEnv(O.time, O.wx); world.load(route); sim = s; }
function attract(re){ if (re || !world) newWorld();
  let i = O.from, dir = O.to > O.from ? 1 : -1; if (L.id === 'tokaido') { i = 5; dir = 1; } const r = new Route(L, i, i + dir, 0, false), s = new Sim(r, { auto: true }); s.state = 'run'; s.depT = s.t; let q = r.st[0].s + 2300; while (r.inTunnel(q) || r.inTunnel(q + 300)) q += CH; if (q > r.st[1].s - 2500) q = r.st[0].s + 900; s.s = q; s.v = Math.min(70, r.patAt(q, s.target) * .96); s.P = 6; setup(r, s); view = 4; world.look = { yaw: 0, pitch: 0 }; if (world.fuji) { const p = r.at(q), a = p.h; world.fujiP = { x: p.x + Math.cos(a) * 2300 - Math.sin(a) * 10000, y: -40, z: p.z + Math.sin(a) * 2300 + Math.cos(a) * 10000 }; } }

/* ---------- 行駛 ---------- */
function start(){ snd.start(); const r = new Route(L, O.from, O.to, O.svc, !!O.real); setup(r, new Sim(r, { t0: TIME0[O.time], events: !!O.evt, emit })); mode = 'run'; view = 0; paused = false; speed = 1; world.look = { yaw: 0, pitch: 0 }; document.body.className = 'v0'; $('hSvc').textContent = L.svc[O.svc][0]; $('bAuto').classList.remove('on'); $('bSpeed').textContent = '1 倍速'; $('card').classList.remove('on'); size(); sync(true);
  const n = sim.r.st[sim.next]; setTimeout(() => say(`この電車は、${r.st.at(-1).n}行きです。次は、${n.n}に停まります。`, `本列車開往${r.st.at(-1).n}，下一站停靠${n.n}。`), 700); if (!store.get('seen', 0)) { store.set('seen', 1); how(true); } }
function toMenu(){ mode = 'menu'; paused = false; document.body.className = 'menu'; $('dlg').close(); $('card').classList.remove('on'); $('flash').classList.remove('on'); menu(); }
function say(jp, zh, quiet){ $('sub').innerHTML = ''; $('sub').append(jp); const m = document.createElement('small'); m.textContent = zh; $('sub').append(m); $('sub').classList.add('on'); subT = 8; if (!quiet) { snd.chime(); setTimeout(() => snd.say(jp), 1300); } }
function msg(t, bad){ $('msg').textContent = t; $('msg').className = 'on' + (bad ? ' bad' : ''); msgT = bad ? 7 : 4; }
function emit(e, x, x2){
  if (e === 'msg') msg(x); else if (e === 'melody') snd.melody(); else if (e === 'doorclose') { snd.door(); }
  else if (e === 'ready') { snd.ding(); msg('戶閉燈亮，可以發車：把右邊動力桿往上推'); }
  else if (e === 'cue') { const c = $('cue'); c.className = x ? 'on' : ''; if (x) { c.textContent = x.jp + '！'; const m = document.createElement('small'); m.textContent = x.zh + '　點一下確認'; c.append(m); } }
  else if (e === 'cuehit') { $('cue').className = ''; snd.ok(); }
  else if (e === 'atc') { snd.ding(2); if (!sim.evt) msg('超過 ATC 速限，自動煞車介入', true); } else if (e === 'atcoff') snd.ding();
  else if (e === 'approach') { speedTo(1); const last = sim.next === sim.r.st.length - 1; say(last ? `まもなく、終点、${x.n}です。` : `まもなく、${x.n}です。`, last ? `即將抵達終點站${x.n}。` : `即將抵達${x.n}。`); }
  else if (e === 'halt') snd.whoosh(.35, .12, 700);
  else if (e === 'event') { speedTo(1); if (x === 'quake') { snd.alarm(); $('flash').classList.add('on'); msg('地震早期警報！立刻拉緊急煞車', true); } else { snd.ding(2); msg('前方雨量超過規定，徐行 170 公里，注意 ATC 速限', true); } }
  else if (e === 'evtend') { $('flash').classList.remove('on'); snd.ding(); msg('路線安全確認完成，恢復行駛'); sync(true); }
  else if (e === 'arrive') { snd.door(); $('cue').className = ''; speedTo(1); const c = $('card'), cm = Math.abs(x.err) < 1 ? `${Math.round(Math.abs(x.err) * 100)} 公分` : `${Math.abs(x.err).toFixed(1)} 公尺`, w = x.over ? '衝過停車位置，由系統修正' : Math.abs(x.err) < .05 ? '完全對準' : `${x.err > 0 ? '超過' : '不足'} ${cm}`, lt = Math.round(x.late); c.innerHTML = `<h2>${x.st.n}　${x.total} 分</h2>` + [['停車', x.stop, 40, w], ['準點', x.time, 30, Math.abs(lt) <= 15 ? '準點' : lt > 0 ? `晚 ${lt} 秒` : `早 ${-lt} 秒`], ['舒適', x.ride, 30, x.atc ? `ATC 介入 ${x.atc} 次` : x.eb ? '用了緊急煞車' : x.ride >= 28 ? '平穩' : x.ride >= 15 ? '煞車稍急' : '煞車太猛']].map(q => `<div class="row"><b>${q[0]}</b><div class="bar"><i style="width:${q[1] / q[2] * 100}%"></i></div><span>${q[3]}</span></div>`).join(''); c.classList.add('on'); cardT = 6; if (x2) setTimeout(finish, 4200); else { setTimeout(() => { const q = sim.r.st[sim.next]; if (mode === 'run' && !sim.done) say(`次は、${q.n}に停まります。`, `下一站停靠${q.n}。`); }, 5200); } sync(true); }
}
function finish(){ if (mode !== 'run') return; const S = sim.summary(), B = store.get('best', {}), k = key(), rec = !S.auto && (!B[k] || S.score > B[k].s); if (rec) { B[k] = { s: S.score, g: S.grade }; store.set('best', B); } $('card').classList.remove('on'); mode = 'end';
  dlg(`<h2>${sim.r.st[0].n} → ${sim.r.st.at(-1).n}　運轉結束</h2><div style="display:flex;gap:20px;align-items:center"><div class="grade">${S.grade}</div><div><b style="font-size:26px">${S.score} 分</b><p>${S.auto ? '有使用自動駕駛，不列入最佳紀錄' : rec ? '這是你在這個區間的最佳紀錄' : `最佳紀錄 ${B[k].s} 分`}<br>指差確認 ${sim.bonus} 次</p></div></div><div class="scroll"><table><tr><th>車站</th><th>停車誤差</th><th>時間</th><th>得分</th></tr>${sim.results.map(x => `<tr><td>${x.st.n}</td><td>${x.over ? '衝過' : (x.err >= 0 ? '+' : '−') + Math.abs(x.err).toFixed(2) + ' m'}</td><td>${Math.abs(x.late) <= 15 ? '準點' : (x.late > 0 ? '+' : '−') + Math.round(Math.abs(x.late)) + ' 秒'}</td><td>${x.total}</td></tr>`).join('')}</table></div>`, [['再開一次', start], ['回選單', toMenu]], true); }
function dlg(html, btns, lock){ const d = $('dlg'); d.innerHTML = html + '<div class="dl"></div>'; btns.forEach(([t, f], i) => { const b = document.createElement('button'); b.textContent = t; b.className = i ? 'ghost' : 'pri'; b.onclick = () => { d.close(); f && f(); }; d.lastChild.append(b); }); d.oncancel = e => { if (lock) e.preventDefault(); }; d.onclose = () => { if (mode === 'run') paused = false; }; if (mode === 'run') paused = true; if (!d.open) d.showModal(); }
function how(first){ dlg(`<h2>怎麼開新幹線</h2><ul>
<li><b>右邊動力桿</b>往上推加速，共 13 段。推動力時煞車會自動鬆開。</li>
<li><b>左邊煞車桿</b>往下拉減速，共 7 段，最底是緊急煞車。</li>
<li><b>滑鼠滾輪</b>也能開：往上滾加速，往下滾減速。</li>
<li><b>定速</b>保持目前速度，遇到較低速限會自己降速。</li></ul>
<h3>看懂儀表</h3><ul><li>速度表外圈的綠色弧線是 ATC 目前允許的速度，超過就會自動煞車並扣分。</li><li>右邊圖表畫出前方速限（綠線）和你照現在操作的預測速度（黃線）。進站前讓黃線貼著綠線下方，就能順順停下。</li><li>最後 400 公尺圖表會換成月台放大圖，把車頭停在黃色標記上。</li></ul>
<h3>評分</h3><p>每站 100 分：停車位置 40、準點 30、舒適 30。一口氣拉到 6 段以上會讓乘客不舒服，逐段加煞車比較好。跳出紅色指差確認按鈕時點一下可以加分。拖曳畫面能轉頭看風景。</p>`, [[first ? '開始駕駛' : '知道了']]); }
function pauseMenu(){ dlg('<h2>暫停中</h2><p>列車會停在原地等你。</p>', [['繼續駕駛'], ['重新開始', start], ['操作說明', () => how()], ['回選單', toMenu]]); }

const speedTo = n => { speed = n; $('bSpeed').textContent = n + ' 倍速'; $('bSpeed').classList.toggle('on', n > 1); };
function act(a){ if (mode !== 'run') return; snd.start(); snd.click();
  if (a === 'view') { view = (view + 1) % 4; world.look = { yaw: 0, pitch: 0 }; world.fly = null; document.body.className = 'v' + view; size(); msg(VIEWS[view]); }
  else if (a === 'speed') { const d = sim.dist < Math.max(2500, sim.v ** 2 / (2 * sim.r.ap) + 900); if (d && speed === 1 && sim.state === 'run') return msg('接近車站，維持 1 倍速'); speedTo(RATES[(RATES.indexOf(speed) + 1) % 3]); }
  else if (a === 'auto') { sim.auto = !sim.auto; if (sim.auto) sim.usedAuto = true; sim.cruise = null; msg(sim.auto ? '自動駕駛示範中，再按一次換你開' : '換你駕駛'); }
  else if (a === 'sound') { const s = snd.on ? (snd.voice ? 1 : 2) : 0; if (s === 1) snd.set('voice', false); else if (s === 2) snd.set('on', false); else { snd.set('on', true); snd.set('voice', true); } msg(['', '聲音開啟，廣播語音關閉', '全部靜音'][s] || '聲音與廣播開啟'); }
  else if (a === 'full') { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else { const p = d.documentElement.requestFullscreen?.(); p?.then(() => window.screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => msg('這個瀏覽器不允許全螢幕')); if (!d.documentElement.requestFullscreen) msg('這個瀏覽器不支援全螢幕'); } }
  else if (a === 'pause') pauseMenu(); else if (a === 'cruise') { if (sim.v < 8) msg('時速 30 公里以上才能使用定速'); else sim.toggleCruise(); } else if (a === 'horn') snd.horn(); else if (a === 'eb') { if (sim.eb && sim.v > .1) return; sim.setEB(!sim.eb); } sync(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); }); $('cue').onclick = () => sim.hitCue(); $('go').onclick = start; $('howBtn').onclick = () => how();

/* 操縱桿 */
const lv = { B: { el: $('lvB'), n: 9, lab: ['0', 1, 2, 3, 4, 5, 6, 7, 'EB'] }, P: { el: $('lvP'), n: 14, lab: [...Array(14).keys()].reverse() } };
for (const k in lv) { const v = lv[k]; v.tr = v.el.querySelector('.tr'); v.kn = v.el.querySelector('.kn'); v.el.querySelector('.ticks').innerHTML = v.lab.map((t, i) => `<span class="${t === 'EB' ? 'eb' : ''}" style="top:${i / (v.n - 1) * 100}%">${t}</span>`).join(''); v.t = [...v.el.querySelectorAll('.ticks span')];
  const mv = e => { const r = v.tr.getBoundingClientRect(), i = Math.round(clamp((e.clientY - r.top) / r.height, 0, 1) * (v.n - 1)); if (i === v.cur) return; manual(); if (k === 'P') sim.setP(13 - i); else if (i === 8) sim.setEB(true); else { if (sim.eb) sim.setEB(false); if (!sim.eb) sim.setB(i); } snd.click(); sync(); };
  v.el.onpointerdown = e => { if (mode !== 'run') return; snd.start(); v.el.setPointerCapture(e.pointerId); v.on = 1; mv(e); }; v.el.onpointermove = e => v.on && mv(e); v.el.onpointerup = v.el.onpointercancel = () => v.on = 0; }
function manual(){ if (sim.auto) { sim.auto = false; msg('換你駕駛'); } }
function notch(d){ if (mode !== 'run' || paused) return; manual(); if (d > 0) { if (sim.eb) sim.setEB(false); else if (sim.B > 0) sim.setB(sim.B - 1); else sim.setP(sim.P + 1); } else { if (sim.P > 0) sim.setP(sim.P - 1); else sim.setB(sim.B + 1); } snd.click(); sync(); }
let wAcc = 0; addEventListener('wheel', e => { if (mode !== 'run' || paused) return; wAcc += e.deltaY; if (Math.abs(wAcc) > 40) { notch(wAcc < 0 ? 1 : -1); wAcc = 0; } }, { passive: true });
addEventListener('keydown', e => { if (mode !== 'run' || paused) return; const k = e.key; if (k === 'ArrowUp') notch(1); else if (k === 'ArrowDown') notch(-1); else if (k === 'c') act('view'); else if (k === 'h') act('horn'); else if (k === 'Enter' && e.target.tagName !== 'BUTTON') sim.hitCue(); else if (k === 'Escape') { pauseMenu(); } else return; e.preventDefault(); });
function sync(){ const s = sim; for (const k in lv) { const v = lv[k], i = k === 'P' ? 13 - s.P : s.eb ? 8 : s.B; if (v.cur !== i) { v.t[v.cur]?.classList.remove('on'); v.t[i].classList.add('on'); v.cur = i; v.kn.style.top = i / (v.n - 1) * 100 + '%'; v.kn.firstChild.textContent = k === 'P' ? 'P' + s.P : s.eb ? 'EB' : 'B' + s.B; } } $('bCruise').classList.toggle('on', s.cruise != null); $('bAuto').classList.toggle('on', s.auto); $('bEB').classList.toggle('on', s.eb); }

/* 視線拖曳 */
function bindView(c){ c.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, a: world.look.yaw, b: world.look.pitch }; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (!drag || mode !== 'run') return; world.look.yaw = clamp(drag.a - (e.clientX - drag.x) * .004, -2.6, 2.6); world.look.pitch = clamp(drag.b + (e.clientY - drag.y) * .003, -.5, .6); }; c.onpointerup = c.onpointercancel = () => drag = null; c.ondblclick = () => world.look = { yaw: 0, pitch: 0 }; }

/* ---------- 儀表 ---------- */
const cv = ['meter', 'graph'].map(i => { const c = $(i); return { c, g: c.getContext('2d') }; });
function size(){ if (world) world.resize(innerWidth, innerHeight); const d = Math.min(2, devicePixelRatio || 1); for (const q of cv) { const r = q.c.getBoundingClientRect(); q.w = r.width; q.h = r.height; q.c.width = r.width * d; q.c.height = r.height * d; q.d = d; } } addEventListener('resize', size);
const FT = (z, w = 700) => `${w} ${z}px "Noto Sans JP","Microsoft JhengHei","Noto Sans CJK TC",system-ui,sans-serif`;
function meter(){ const { g, w, h, d } = cv[0]; if (!w) return; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const max = L.vmax > 300 ? 360 : 320, R = Math.min(h * .62, w * .43), cx = w / 2, cy = h * .5 + R * .36, A = v => Math.PI * (.9 + 1.2 * clamp(v / max, 0, 1)), kv = sim.v * KMH, lim = sim.limit * KMH;
  const arc = (a, b, r, lw, c) => { g.beginPath(); g.arc(cx, cy, r, A(a), A(b)); g.lineWidth = lw; g.strokeStyle = c; g.stroke(); }; const lw = Math.max(6, R * .1);
  arc(0, max, R, lw, '#253038'); arc(0, lim, R, lw, sim.atc ? '#ff4b3e' : '#37d67a'); arc(0, kv, R - lw * 1.15, lw * .8, '#e8eef1'); g.fillStyle = '#9fb0ba'; g.textAlign = 'center'; g.textBaseline = 'middle'; const f = clamp(R * .125, 9, 14); g.font = FT(f, 500);
  if (h > 150) for (let v = 0; v <= max; v += 40) { const a = A(v), r = R - lw * 2.7; g.fillText(v, cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.fillStyle = sim.atc ? '#ff7a70' : '#fff'; g.font = FT(R * .52, 900); g.fillText(Math.round(kv), cx, cy - R * .06); g.fillStyle = '#9fb0ba'; g.font = FT(clamp(R * .15, 11, 16), 500); g.fillText('km/h', cx, cy + R * .27);
  g.textBaseline = 'alphabetic'; const z = clamp(h * .085, 11, 15); g.font = FT(z, 700); const lamp = (x, t, on, c) => { g.fillStyle = on ? c : '#2a343b'; const tw = g.measureText(t).width + 12; g.beginPath(); g.roundRect(x < 0 ? w + x - tw : x, h - z - 13, tw, z + 8, 3); g.fill(); g.fillStyle = on ? '#08130c' : '#71818b'; g.textAlign = 'left'; g.fillText(t, (x < 0 ? w + x - tw : x) + 6, h - 9.5); }; lamp(7, '戶閉', sim.state === 'run', '#37d67a'); lamp(-7, sim.evt ? '停電' : sim.atc ? 'ATC 煞車' : `ATC ${Math.round(lim)}`, true, sim.atc || sim.evt ? '#ff6b5f' : '#37d67a'); }
function graph(){ const { g, w, h, d } = cv[1]; if (!w) return; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const r = sim.r, s = sim.s, fz = clamp(h * .08, 11, 14); g.textBaseline = 'alphabetic';
  if (sim.state === 'run' && sim.dist < 400 && sim.dist > -61) { // 月台放大
    const D = sim.dist, span = D > 120 ? 440 : D > 25 ? 140 : 32, x0 = w * .84, sc = (w * .76) / span, X = q => x0 + q * sc, y = h * .72; g.fillStyle = '#59656d'; const pl = Math.max(0, X(-r.trainLen - 12)); g.fillRect(pl, y - h * .26, X(12) - pl, h * .07); g.fillStyle = '#f2c230'; g.fillRect(pl, y - h * .19, X(12) - pl, 3); g.fillStyle = '#8b98a0'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(55,214,122,.22)'; g.fillRect(X(-8), y - h * .3, 16 * sc, h * .3); g.fillStyle = '#ffd400'; g.fillRect(x0 - 2, h * .24, 4, y - h * .24 + 6);
    const fx = X(-D); g.fillStyle = L.c2; g.beginPath(); g.moveTo(-5, y - 2); g.lineTo(fx, y - 2); g.quadraticCurveTo(fx - 4, y - h * .13, fx - Math.min(60, w * .16), y - h * .16); g.lineTo(-5, y - h * .16); g.fill(); g.fillStyle = L.c; g.fillRect(0, y - h * .075, Math.max(0, fx - 16), 4);
    g.fillStyle = Math.abs(D) < 8 ? '#37d67a' : '#fff'; g.font = FT(h * .19, 900); g.textAlign = 'left'; g.fillText(`${D < 0 ? '超過 ' : ''}${Math.abs(D).toFixed(Math.abs(D) < 100 ? 1 : 0)} m`, 10, h * .2 + 3); const sd = sim.v > .3 && sim.a < -.03 ? sim.v ** 2 / (-2 * sim.a) - D : null; g.font = FT(fz, 500); g.fillStyle = '#c6d2d9'; g.fillText(sd == null ? '對準黃線停車' : Math.abs(sd) < 3 ? '照這樣就會停準' : sd > 0 ? `會超過 ${sd.toFixed(0)} m，再多煞一點` : `會差 ${(-sd).toFixed(0)} m，放鬆一點`, 10, h - 9); return; }
  const span = r.real ? 9000 : 6000, mx = L.vmax * 1.12, X = q => 32 + (q - s) / span * (w - 40), Y = v => h - 21 - v / mx * (h - 42), n = 120; g.fillStyle = 'rgba(150,140,125,.24)'; for (let q = Math.floor(s / CH) * CH; q < s + span; q += CH) if (r.inTunnel(q)) g.fillRect(Math.max(32, X(q)), 14, Math.min(X(q + CH), w - 8) - Math.max(32, X(q)) + .5, h - 35);
  g.strokeStyle = '#26323a'; g.fillStyle = '#8c9ca6'; g.font = FT(Math.min(12, fz), 500); g.lineWidth = 1; g.textAlign = 'right'; for (let v = 100; v < mx; v += 100) { g.beginPath(); g.moveTo(32, Y(v)); g.lineTo(w - 8, Y(v)); g.stroke(); g.fillText(v, 28, Y(v) + 4); } g.textAlign = 'center'; const st = span / 3; for (let k = 1; k <= 3; k++) g.fillText(k * st / 1000 + (k === 3 ? ' km' : ''), Math.min(X(s + k * st), w - 22), h - 6);
  g.beginPath(); for (let i = 0; i <= n; i++) { const q = s + i / n * span, v = Math.min(r.patAt(q, sim.target)) * KMH; i ? g.lineTo(X(q), Y(v)) : g.moveTo(X(q), Y(v)); } g.strokeStyle = '#37d67a'; g.lineWidth = 2.5; g.stroke(); g.lineTo(w - 8, h - 21); g.lineTo(32, h - 21); g.fillStyle = 'rgba(55,214,122,.13)'; g.fill();
  { let v = sim.v, q = s; g.beginPath(); g.moveTo(X(q), Y(v * KMH)); const br = sim.eb ? 1.8 : (sim.effB || 0) / 7 * r.bmax; for (let i = 0; i < 400 && q < s + span && v > .1; i++) { const a = (sim.P && !sim.B ? sim.accelMax(v, sim.P) : 0) - br - sim.drag(v); if (sim.cruise == null) v += a * .5; v = Math.min(v, 100); q += v * .5; g.lineTo(X(Math.min(q, s + span)), Y(Math.max(0, v * KMH))); } g.strokeStyle = '#ffcf4a'; g.lineWidth = 2; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]); }
  for (const a of r.st) { const x = X(a.s); if (a.s < s || x > w - 8) continue; g.fillStyle = a.stop ? '#fff' : '#8c9ca6'; g.fillRect(x - 1, 20, 2, h - 41); g.font = FT(fz, 700); g.textAlign = x > w - 60 ? 'right' : 'center'; g.fillText(a.n + (a.stop ? '' : ' 通過'), clamp(x, 60, w - 8), 15); } g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(X(s), Y(sim.v * KMH), 4.5, 0, 7); g.fill(); }
let hudT = 0; function hud(dt){ if ((hudT -= dt) > 0) return; hudT = .1; const n = sim.r.st[sim.next], D = Math.max(0, sim.dist); $('hNext').textContent = n.n; $('hKana').textContent = n.k; $('hDist').textContent = D > 1000 ? (D / 1000).toFixed(1) + ' km' : Math.round(D) + ' m'; $('hArr').textContent = hms(sim.arrT + sim.delayAllow); $('hNow').textContent = hms(sim.t);
  if (sim.state === 'dwell') { $('hLateL').textContent = '發車'; $('hLate').textContent = `${Math.max(0, Math.ceil(Math.max(sim.timer, sim.depT - 3 - sim.t)))} 秒`; $('hLate').style.color = ''; } else { const e = Math.round((eta() - sim.arrT - sim.delayAllow) / 5) * 5; $('hLateL').textContent = '預估'; $('hLate').textContent = Math.abs(e) <= 15 ? '準點' : e > 0 ? `晚 ${e} 秒` : `早 ${-e} 秒`; $('hLate').style.color = e > 15 ? '#c41d12' : '#0a7d3c'; } }
function eta(){ const r = sim.r; let s = sim.s, v = Math.max(sim.v, 1), t = sim.t; const ds = Math.max(20, sim.dist / 260); while (s < sim.target - 1) { const vt = Math.max(1.5, Math.min(r.patAt(s) * .98, Math.sqrt(2 * r.ap * .78 * Math.max(1, sim.target - s)))); const a = sim.accelMax(v) * .92 - sim.drag(v); v = v < vt ? Math.min(vt, Math.sqrt(v * v + 2 * ds * Math.max(.03, a))) : vt; t += ds / v; s += ds; } return t + 5; }

/* ---------- 主迴圈 ---------- */
function tick(now){ requestAnimationFrame(tick); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (!sim || document.hidden) return; frame(dt); }
function frame(dt){ const run = mode === 'menu' || (mode === 'run' && !paused); if (run) { acc += dt * speed; while (acc > 1 / 60) { sim.step(1 / 60); acc -= 1 / 60; } }
  if (mode === 'menu' && (sim.dist < 1500 || sim.done)) attract();
  const dh = mode === 'menu' ? 0 : parseFloat(getComputedStyle(document.body).getPropertyValue('--dh')) || 200; world.frame(sim, run ? dt * speed : 0, { mode: view, sx: mode === 'menu' && innerWidth > 900 ? .22 : 0, shift: mode === 'menu' ? (innerWidth < innerHeight ? .3 : 0) : (view === 0 || view === 3 ? dh / innerHeight * .5 : dh / innerHeight * .35), onPass: d => snd.whoosh(Math.min(1.5, d), .7, 420) });
  if (mode !== 'menu') { meter(); graph(); hud(dt); if (sim.auto || sim.cruise != null || sim.atc) sync(); if (sim.cruise == null) $('bCruise').classList.remove('on'); snd.update(sim, view === 1 || view === 2, O.wx === 'rain', !run); } else if (snd.c) snd.update(sim, true, false, true);
  if (subT > 0 && (subT -= dt) <= 0) $('sub').classList.remove('on'); if (msgT > 0 && (msgT -= dt) <= 0) $('msg').className = ''; if (cardT > 0 && (cardT -= dt) <= 0) $('card').classList.remove('on'); }
window.onBack = () => { if (mode === 'run' && !paused) { pauseMenu(); return true; } if (mode !== 'menu') { toMenu(); return true; } return false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (snd.c) snd.c.suspend(); } else if (snd.c) snd.c.resume(); });
window.GAME = { get sim(){ return sim; }, get world(){ return world; }, O, start, menu, frame, act, setView: v => { view = v; document.body.className = 'v' + v; size(); }, stop: () => { window.requestAnimationFrame = () => {}; } };
try { menu(); requestAnimationFrame(tick); } catch (e) { console.error(e); $('menu').insertAdjacentHTML('afterbegin', '<p style="background:#fff;padding:12px">無法啟動 3D 畫面。請更新瀏覽器，或確認已開啟硬體加速。</p>'); }
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
