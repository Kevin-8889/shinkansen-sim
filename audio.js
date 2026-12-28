/* 所有聲音都即時合成，不使用任何錄音；發車旋律為自創 */
class Audio2 {
  constructor(){ this.on = true; this.voice = true; }
  start(){ if (this.c) return this.c.resume(); const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(), g = this.m = c.createGain(); g.gain.value = this.on ? .8 : 0; const cp = c.createDynamicsCompressor(); g.connect(cp); cp.connect(c.destination);
    const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .96 + (Math.random() * 2 - 1) * .3; d[i] = l; } this.noise = b;
    const ns = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const v = c.createGain(); v.gain.value = 0; s.connect(fl); fl.connect(v); v.connect(g); s.start(0, Math.random() * 2); return { f: fl, g: v }; };
    this.wind = ns('bandpass', 700, .5); this.roll = ns('lowpass', 140, .8); this.tun = ns('bandpass', 260, .9); this.brk = ns('bandpass', 2600, 4); this.rain = ns('highpass', 3000, .3);
    this.mot = [1, 2.01, 3.02].map((k, i) => { const o = c.createOscillator(), v = c.createGain(); o.type = i ? 'triangle' : 'sawtooth'; v.gain.value = 0; o.connect(v); v.connect(g); o.start(); return { o, v, k }; }); }
  set(k, v){ this[k] = v; if (k === 'on' && this.m) this.m.gain.value = v ? .8 : 0; if (!v && k === 'voice' && window.speechSynthesis) speechSynthesis.cancel(); }
  update(sim, ext, rain, paused){ if (!this.c) return; const t = this.c.currentTime, S = (p, v) => p.setTargetAtTime(v, t, .12), v = paused ? 0 : sim.v, x = v / 85, tn = sim.r.inTunnel(sim.s) ? 1 : 0;
    S(this.wind.g.gain, x * x * (ext ? .5 : .3)); S(this.wind.f.frequency, 400 + x * 900); S(this.roll.g.gain, Math.min(1, x * 1.6) * .75); S(this.roll.f.frequency, 90 + x * 160); S(this.tun.g.gain, tn * x * .95); S(this.brk.g.gain, v > .3 && v < 12 && sim.B > 0 ? .1 * sim.B / 7 : 0); S(this.rain.g.gain, rain && !tn && !paused ? .16 : 0);
    const load = v < .2 ? 0 : sim.atc || sim.B ? .5 : sim.P / 13 * .8 + .12, f = v < 14 ? 220 + v * 28 : v < 35 ? 330 + (v - 14) * 17 : 420 + (v - 35) * 9; for (const m of this.mot) { S(m.o.frequency, f * m.k * .5); S(m.v.gain, load * (m.k === 1 ? .02 : .028) * (1 - x * .45)); } }
  tone(f, t0, d, vol = .2, type = 'sine'){ if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(this.m); o.start(t); o.stop(t + d + .05); }
  ding(n = 1){ for (let i = 0; i < n; i++) { this.tone(1568, i * .22, .7, .22); this.tone(3136, i * .22, .3, .06); } }
  chime(){ [784, 988, 1175, 1568].forEach((f, i) => { this.tone(f, i * .26, 1.3, .15, 'triangle'); }); }
  melody(){ const n = [659, 784, 880, 1047, 988, 784, 880, 1175, 1047]; n.forEach((f, i) => { this.tone(f, i * .3, .8, .13, 'triangle'); this.tone(f / 2, i * .3, .7, .05); }); }
  door(){ [1319, 1047].forEach((f, i) => this.tone(f, i * .3, .7, .16)); setTimeout(() => this.whoosh(.7, .16, 900), 500); }
  horn(){ for (const f of [370, 466, 554]) { this.tone(f, 0, 1.1, .16, 'sawtooth'); } }
  alarm(){ for (let i = 0; i < 6; i++) { this.tone(i % 2 ? 880 : 1175, i * .28, .26, .24, 'square'); } }
  click(){ this.tone(2100, 0, .035, .06, 'square'); }
  ok(){ this.tone(1047, 0, .2, .13); this.tone(1568, .09, .3, .13); }
  whoosh(d = .6, vol = .8, f = 500){ if (!this.c) return; const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; s.loop = true; fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 3, t); fl.frequency.linearRampToValueAtTime(f, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .06); g.gain.setValueAtTime(vol, t + d); g.gain.linearRampToValueAtTime(0, t + d + .4); s.connect(fl); fl.connect(g); g.connect(this.m); s.start(t); s.stop(t + d + .5); }
  say(text){ if (!this.on || !this.voice) return; try { if (window.NativeTTS) return window.NativeTTS.speak(text); if (window.speechSynthesis) { const vs = speechSynthesis.getVoices(), jp = vs.find(v => /^ja/i.test(v.lang)); if (vs.length && !jp) return; const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; if (jp) u.voice = jp; u.rate = .95; speechSynthesis.cancel(); speechSynthesis.speak(u); } } catch (e) {} }
}
