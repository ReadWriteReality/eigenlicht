// sound.js: the score, and the strings of the glass.
//
// The picture is an eigenvector of "light it, look at it, show it". So is the chord: the same matrix, the same numbers (data/score.js, measured from this engine).
// A place of the glass is a tone: its row is a string (15 of them, just intonation on 440/36 Hz), its column a tenth of a hertz of detuning and a place between the ears.
// Touch: one plain tone. Let go: every pass of the picture sends the sound once more through the room. Whatever the first tone was, the same chord is left.
//
//   const sound = createSound({ base: '' });      // fetches base + data/score.mp3 quietly; makes no sound and no AudioContext
//   sound.unlock()                                // call it INSIDE a click or a touch. Safe to call every time
//   sound.playFilm(t, [x, y])  stopFilm(fade)  seek(t)  setMuted(b)  time()        x, y = the pixel the film begins with, -1..1, y up. It decides the first tone, and nothing else
//   sound.toy.touch(x, y, on)  moveTo(x, y)  pass(k, change)  settled()  stop()        x, y in -1..1 of the picture, y up
//   sound.toy.view(azimuth in degrees, dive)      // optional: the walk and the zoom of the toy are heard too
// data/score.mp3 holds everything EXCEPT the first tone, which is played here at the pitch of the pixel that was touched. The whole score, for a video, is work/score.wav.
// Plain nodes only: no worklets, no blobs, nothing from elsewhere. If anything here fails, the picture goes on in silence.
import ROOM from '../../data/score.js';
export const LENGTH = 130;
const F0 = 440 / 36, COLS = ROOM.cols, ROWS = ROOM.rows, N = COLS * ROWS, LIT = ROOM.lit, L = LIT.length, TAU = 2 * Math.PI;
export const STRINGS = [96, 72, 54, 48, 36, 27, 24, 21, 18, 14, 12, 9, 6, 4.5, 3].map((n) => n * F0);        // top row to bottom row: D6 A5 E5 D5 A4 E4 D4 C4 A3 F3 D3 A2 D2 A1 D1
const REG = [4, 5, 5, 3.5, 0.5, 3, 2.5, 2.5, -1, 3.5, 0, -1.5, 0, -2.5, -2].map((d) => 10 ** (d / 20)), tilt = (r) => (STRINGS[r] / 220) ** -0.55 * REG[r];
const sat = (x) => Math.min(1, Math.max(0, x)), ramp = (a, b, x) => { const q = sat((x - a) / (b - a)); return q * q * (3 - 2 * q); };
const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a; };
// ---- the room: light sent from any of 180 places that comes back to the 96 places that are ever lit
const M = (() => { const q = bytes(ROOM.room), m = new Float32Array(q.length); for (let i = 0; i < m.length; i++) m[i] = (q[i] / 255) ** 2 * ROOM.scale; return m; })();
export const KEEP = ROOM.second;                                              // the second eigenvalue: of the difference between two pictures this much is left after every pass. So long the first tone may last
/** one pass: x = 180 powers that add up to 1 */
export function pass(x) { const y = new Float32Array(N); let t = 0; for (let i = 0; i < L; i++) { let s = 0; const o = i * N; for (let j = 0; j < N; j++) s += M[o + j] * x[j]; y[LIT[i]] = s; t += s; } if (t < 1e-12) return x; for (let j = 0; j < N; j++) y[j] /= t; return y; }
/** the light of a finger at x, y (-1..1): one place, or two when it is between them. Leaning to the nearer one, so that it stays one plain tone */
export function place(x, y) { const gx = Math.min(COLS - 1, Math.max(0, (sat(x * 0.5 + 0.5)) * COLS - 0.5)), gy = Math.min(ROWS - 1, Math.max(0, (sat(0.5 - y * 0.5)) * ROWS - 0.5)), p = new Float32Array(N), cx = Math.floor(gx), cy = Math.floor(gy), fx = gx - cx, fy = ramp(0.36, 0.64, gy - cy); for (const [c, w] of [[cx, 1 - fx], [cx + 1, fx]]) for (const [r, v] of [[cy, 1 - fy], [cy + 1, fy]]) if (c < COLS && r < ROWS && w * v > 0) p[r * COLS + c] += w * v; return { p, gx, gy }; }
const WET = 0.42;                                                              // how much of the room
export const STAND = (() => { let x = new Float32Array(N).fill(1 / N); for (let k = 0; k < 60; k++) x = pass(x); return x; })();        // the photograph, as the room itself makes it
/** the raw tone of a string: a plain sine where a small speaker can carry one, and as many overtones as it needs to be heard where it cannot */
function plainWave(ctx, F, turn = 0) { const H = F > 250 ? 1 : Math.max(2, Math.min(16, Math.ceil(700 / F))), re = new Float32Array(H + 1), im = new Float32Array(H + 1); let p = 0; for (let h = 1; h <= H; h++) { im[h] = H === 1 ? 1 : h ** -0.4 / (1 + (h * F / 360) ** 4); p += im[h] ** 2; } for (let h = 1; h <= H; h++) { const b = im[h] / Math.sqrt(p); re[h] = b * Math.sin(TAU * h * turn); im[h] = b * Math.cos(TAU * h * turn); } return ctx.createPeriodicWave(re, im, { disableNormalization: true }); }
const plainLevel = (F) => Math.min(1.25, (F / 330) ** -0.3);
const FIRST = (() => { const f = ROOM.first; if (!f) return null; const n = f.n, l = bytes(f.level), sp = bytes(f.space), se = bytes(f.send), si = bytes(f.side), o = { rate: f.rate, at: f.at, n, level: [0, 1, 2].map((s) => Float32Array.from({ length: n }, (_, i) => l[s * n + i] ? 10 ** ((l[s * n + i] / 3 - 90) / 20) : 0)), space: Float32Array.from({ length: n }, (_, i) => 0.05 * 2 ** ((sp[2 * i] | sp[2 * i + 1] << 8) / 6000)), send: Float32Array.from(se, (v) => v ? 10 ** ((v / 2.5 - 90) / 20) : 0), side: Float32Array.from(si, (v) => v / 100) }; return o; })();
const rand = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };        // the same noise every time
const body = (f) => 10 ** ((3 * Math.exp(-((Math.log2(f / 118) / 0.28) ** 2)) + 2.5 * Math.exp(-((Math.log2(f / 235) / 0.25) ** 2)) - 2 * Math.exp(-((Math.log2(f / 330) / 0.2) ** 2)) + 2.5 * Math.exp(-((Math.log2(f / 470) / 0.3) ** 2)) - 3 * Math.exp(-((Math.log2(f / 780) / 0.3) ** 2)) + 1.5 * Math.exp(-((Math.log2(f / 1250) / 0.35) ** 2))) / 20);
/** the tail of the room, as numbers: noise that dies, and dies faster the higher it is */
function tail(rate) {
  const n = Math.floor(rate * 4.6), r = rand(77), out = [new Float32Array(n), new Float32Array(n)], lp = [0, 0], l2 = [0, 0], hp = [0, 0]; const g = () => r() + r() + r() - 1.5;
  for (let i = 0; i < n; i++) { const t = i / rate, a = 1 - Math.exp(-TAU * (420 + 3600 * Math.exp(-t / 0.55)) / rate), e = Math.exp(-t * 6.908 / 4.4) * (1 - Math.exp(-t / 0.045)), m = g(); for (let c = 0; c < 2; c++) { const x = m * 0.35 + g(); lp[c] += a * (x - lp[c]); l2[c] += a * (lp[c] - l2[c]); hp[c] += 0.006 * (l2[c] - hp[c]); out[c][i] = (l2[c] - hp[c]) * e; } }
  let p = 0; const F = STRINGS.slice(3, 12); for (const f of F) for (const o of out) { let a = 0, b = 0; const c = Math.cos(TAU * f / rate), s = Math.sin(TAU * f / rate); let u = 1, v = 0; for (let i = 0; i < n; i++) { a += o[i] * u; b += o[i] * v; const w = u * c - v * s; v = u * s + v * c; u = w; } p += a * a + b * b; }        // gain 1 where the strings are
  const k = 1 / Math.sqrt(p / (F.length * 2)); for (const o of out) for (let i = 0; i < n; i++) o[i] *= k; return out;
}
let IR = null; const stone = () => IR ??= tail(48000);                                  // computed in a quiet moment, so that the first touch does not wait for it
export function createSound({ base = '', load, context = null } = {}) {
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext, url = base + 'data/score.mp3', clock = () => (globalThis.performance ?? Date).now() / 1000;
  let first = { r: 5, x: -0.545 }, again = 0, ctx = context, master = null, muted = false, score = null, offset = 0, loading = null, wanted = null, film = null, room = null, wet = null, toyBus = null, V = null, explicit = false;
  // ---- the file. Fetched and decoded ahead of the first touch: an offline context may decode, it cannot sound
  const get = load ?? (async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); });
  function ready() { return loading ??= (async () => { const raw = await get(url), data = raw instanceof ArrayBuffer ? raw : raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), OC = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext, dec = ctx ?? new OC(2, 1, 48000), b = await new Promise((ok, no) => { const p = dec.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
    // some decoders leave the encoder's 1105 samples of silence in front, some do not. The first tick stands at exactly 2 s: where it is, tells
    const d = b.getChannelData(0), s = b.sampleRate; let at = 2 * s, top = 0; for (let i = Math.floor(1.9 * s); i < Math.min(d.length, 2.2 * s); i++) { const v = Math.abs(d[i]); if (v > top) { top = v; at = i; } } offset = top > 0.02 ? Math.max(0, at / s - 2) : 0; score = b; return b; })().catch((e) => { console.warn('score:', e?.message ?? e); loading = null; return null; }); }
  // ---- the context
  function make() {
    if (master) return true; if (!ctx) { if (!AC) return false; try { ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 }); } catch { ctx = new AC(); } }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    toyBus = ctx.createDynamicsCompressor(); toyBus.threshold.value = -9; toyBus.knee.value = 6; toyBus.ratio.value = 8; toyBus.attack.value = 0.004; toyBus.release.value = 0.3; toyBus.connect(master);
    ctx.onstatechange = () => { if (ctx.state === 'running' && wanted && !film) begin(); }; return true;
  }
  const wake = () => { if (ctx && !muted && ctx.state !== 'running' && ctx.state !== 'closed') return ctx.resume?.()?.catch?.(() => {}); };        // 'suspended', and 'interrupted' after a call on an iPhone
  const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* only Safari has it */ } };
  async function unlock() {
    try { const first = !master; if (!make()) return false; if (first && ctx.createBufferSource && !context) { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(master); s.start(0); }        // older iPhones want to be asked with a sound, even an empty one
      const p = wake(); ready(); await p; return ctx.state === 'running'; } catch (e) { console.warn('sound:', e?.message ?? e); return false; }
  }
  if (globalThis.addEventListener && !context) { for (const n of ['pointerup', 'touchend', 'keydown']) addEventListener(n, () => { if (master) wake(); }, { passive: true });        // an iPhone does not take a pointerdown for a gesture, only its end: whoever called unlock() on the way down is woken on the way up
    globalThis.document?.addEventListener?.('visibilitychange', () => { if (!master) return; if (document.hidden) { if (V && !wanted) ctx.suspend?.(); } else if (V || wanted) wake(); }); }
  // ---- the film
  const lag = () => { const l = ctx.outputLatency || ctx.baseLatency || 0; return l > 0 && l < 0.5 ? l : 0; };        // what is heard now was sent a little earlier (much earlier over Bluetooth)
  function begin() {
    if (!wanted || !score || !master || ctx.state !== 'running' && !context) return; const now = ctx.currentTime, t = ((wanted.t + clock() - wanted.at + lag()) % LENGTH + LENGTH) % LENGTH; cut(0.05);
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = score; src.loop = true; src.loopStart = offset; src.loopEnd = Math.min(score.duration, offset + LENGTH); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 0.04); src.connect(g).connect(master); src.start(now, offset + t); const nodes = []; film = { src, g, t, now, nodes }; const next = (c) => { try { firstTone(c, g, nodes); } catch (e) { console.warn('first tone:', e?.message ?? e); } if (!context) again = setTimeout(() => next(c + LENGTH), Math.max(1, (c + LENGTH - ctx.currentTime - 0.5) * 1000)); }; next(now - t);
  }
  function cut(fade) { if (!film) return; const { src, g, nodes } = film, now = ctx.currentTime, d = Math.max(0.02, fade); film = null; clearTimeout(again); nodes.over = true; for (const o of nodes) { try { if (o.stop) o.stop(now + d + 0.05); else setTimeout(() => o.disconnect(), d * 1000 + 100); } catch { /* it is over already */ } } g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + d); try { src.stop(now + d + 0.05); } catch { /* it had not begun */ } }
  function playFilm(t = 0, start = null) { try { if (start) first = { r: Math.round(place(start[0], start[1]).gy), x: start[0] }; wanted = { t, at: clock() }; if (!master) return; stopToy(0.5); wake(); if (score) begin(); else ready().then(() => { if (wanted && !film) begin(); }); } catch (e) { console.warn('sound:', e); } }
  function stopFilm(fade = 0.3) { wanted = null; if (master) cut(fade); }
  function walls() { if (room) return; const rate = ctx.sampleRate; room = ctx.createConvolver(); room.normalize = false; const h = rate === 48000 ? stone() : tail(rate), b = ctx.createBuffer(2, h[0].length, rate); h.forEach((d, c) => b.getChannelData(c).set(d)); room.buffer = b; wet = ctx.createGain(); wet.gain.value = WET; room.connect(wet).connect(toyBus); }
  /** the first tone of the film, by the curves of the score. c = when (context time) the film was at 0. One pixel, three lamps that part and close again, and then as much of it as the picture remembers of its first pixel */
  function firstTone(c, out, nodes) {
    if (!FIRST) return; const now = ctx.currentTime + 0.01, { rate, at, n } = FIRST, i0 = Math.max(0, Math.ceil((now - c - at) * rate)); if (i0 > n - 3) return; const t0 = Math.max(now, c + at + i0 / rate), d = (n - 1 - i0) / rate, F = STRINGS[first.r], loud = plainLevel(F);
    const send = ctx.createGain(); send.gain.value = 0; send.gain.setValueCurveAtTime(FIRST.send.slice(i0).map((v) => v / WET), t0, d); nodes.push(send); const enter = () => { if (!nodes.over) { walls(); send.connect(room); } }; if (!context && c + 36 > now + 6) setTimeout(enter, 2600); else enter();        // the room is needed from the 40th second on: it is built while the screen is black, not while a finger waits
    for (const s of [-1, 0, 1]) { let turn = 0.4 / TAU + 0.1 * at; for (let i = 0; i < i0; i++) turn += FIRST.space[i] / rate; const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner?.(); o.setPeriodicWave(plainWave(ctx, F, s * turn)); o.frequency.value = F; if (s) o.frequency.setValueCurveAtTime(FIRST.space.slice(i0).map((v) => Math.max(0, F + s * v)), t0, d); g.gain.value = 0; g.gain.setValueCurveAtTime(FIRST.level[s + 1].slice(i0).map((v) => v * loud), t0, d);
      let e = o.connect(g); if (p) { p.pan.setValueCurveAtTime(FIRST.side.slice(i0).map((v, i) => { const z = Math.log(FIRST.space[i0 + i] / 0.1) / Math.log(366.67); return Math.max(-1, Math.min(1, v * first.x * 0.82 + s * 0.78 * ramp(0.45, 1, z))); }), t0, d); e = g.connect(p); } e.connect(out); e.connect(send); o.start(t0); o.stop(t0 + d + 0.05); nodes.push(o); }        // the phase is in the wave, so that the lamps beat as they do in the score
  }
  // ---- the strings
  function build() {
    const now = ctx.currentTime; walls();
    const out = ctx.createGain(); out.gain.value = 1; out.connect(toyBus); out.connect(room);
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.4; tone.frequency.value = 380; const chord = ctx.createGain(); chord.gain.value = 0; tone.connect(chord).connect(out);
    const pan = (x) => { if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = x; return { node: p, set: (v, q) => p.pan.setTargetAtTime(v, ctx.currentTime, q) }; } const p = ctx.createGain(); return { node: p, set() {} }; };        // without panners: mono, and nothing else changes
    const cols = Array.from({ length: COLS }, (_, c) => { const p = pan(((c + 0.5) / COLS * 2 - 1) * 0.82); p.node.connect(tone); return p; }), stops = [], voices = [], r0 = rand(5);
    const start = (o, f, phase) => { o.start(now + 0.02 + ((-phase / TAU % 1) + 1) % 1 / f); stops.push(o); };
    for (let r = 0; r < ROWS; r++) {
      const F = STRINGS[r], H = Math.min(24, Math.floor(4800 / F)), re = new Float32Array(H + 1), im = new Float32Array(H + 1), p = 1.05 + 0.12 * sat((130 - F) / 60); for (let h = 1; h <= H; h++) { const f = h * F, b = h ** -p / (1 + (f / 1250) ** 2) ** 0.9 * body(f) * (h > 1 && STRINGS.some((g) => Math.abs(f / g - 1) < 0.004) ? 0.22 : 1), a = h === 1 ? 0 : r0() * TAU; re[h] = b * Math.sin(a); im[h] = b * Math.cos(a); }
      let s = 0, c = 0; for (let q = 0; q < COLS; q++) { const v = STAND[r * COLS + q]; s += v; c += v * (3 * q + 1); } if (s < 1e-4) continue; const mid = c / s, wave = ctx.createPeriodicWave(re, im, { disableNormalization: true });
      for (let q = 0; q < COLS; q++) { const i = r * COLS + q; if (STAND[i] < 0.0012) continue; const u = 3 * q + 1, o = ctx.createOscillator(), g = ctx.createGain(), off = (u - mid) * 0.08 + (r0() - 0.5) * 0.11; o.setPeriodicWave(wave); o.frequency.value = F + off; g.gain.value = 0; o.connect(g).connect(cols[q].node); start(o, F, r0() * TAU); voices.push({ i, r, q, o, g, F, off, last: 0 }); }        // spaced unevenly by a few hundredths of a hertz: a section of strings, not a tremolo (the score uses all 36 sub-lamps and exact phases, and there the beats draw the photograph)
    }
    const rp = pan(0), rawG = ctx.createGain(); rawG.gain.value = 0; rp.node.connect(rawG).connect(out); const raw = STRINGS.map((F) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.setPeriodicWave(plainWave(ctx, F)); o.frequency.value = F; g.gain.value = 0; o.connect(g).connect(rp.node); start(o, F, 0); return { o, g, F, last: 0 }; });
    // G: what stands behind the photograph and is not in it. Heard only when one walks round
    const bodyG = ctx.createGain(); bodyG.gain.value = 0; bodyG.connect(out); for (const [n, k, d] of [[4, 1, 0], [4, 0.8, 0.17], [8, 0.9, -0.21], [8, 0.7, 0.13]]) { const F = n * F0, H = 14, re = new Float32Array(H + 1), im = new Float32Array(H + 1); for (let h = 1; h <= H; h++) im[h] = k * h ** -0.95 / (1 + (h * F / 480) ** 2) ** 0.9 * body(h * F); const o = ctx.createOscillator(); o.setPeriodicWave(ctx.createPeriodicWave(re, im, { disableNormalization: true })); o.frequency.value = F + d; o.connect(bodyG); start(o, F, 0); }
    return { out, tone, chord, cols, voices, raw, rawG, rp, bodyG, stops, az: 0, dive: 0, at: [0.51, 0.18] };
  }
  const LEVEL = 0.088, RAW = 0.085;
  let x = null, raw0 = null, share = 0, on = false, k = 0, lastSet = 0, timer = 0;
  const strings = () => { if (!master && !make()) return null; if (V) { clearTimeout(timer); timer = 0; V.out.gain.setTargetAtTime(1, ctx.currentTime, 0.03); return V; } return V = build(); };
  function plain(p, amp, q) { const w = new Float32Array(ROWS); for (let j = 0; j < N; j++) w[Math.floor(j / COLS)] += p[j]; const now = ctx.currentTime; V.raw.forEach((s, r) => { const v = Math.sqrt(w[r]) * plainLevel(s.F); if (Math.abs(v - s.last) > 1e-4) { s.g.gain.setTargetAtTime(v, now, q); s.last = v; } }); V.rawG.gain.setTargetAtTime(amp * RAW, now, q); }
  function sing(q) {                                                              // the state of the picture to the strings: light power is sound power
    const now = ctx.currentTime, a = V.az * Math.PI / 180, wide = Math.cos(a), z = 2 ** V.dive; for (const v of V.voices) {
      let w = 1; if (V.dive > 0) { const dx = ((v.q + 0.5) / COLS * 2 - 1 - V.at[0]) * z, dy = (1 - (v.r + 0.5) / ROWS * 2 - V.at[1]) * z; w = (1 - ramp(1, 1.45, Math.abs(dx))) * (1 - ramp(1, 1.45, Math.abs(dy))); }
      const g = Math.sqrt(x ? x[v.i] * (1 - share) : 0) * tilt(v.r) * LEVEL * w; if (Math.abs(g - v.last) > 2e-5 + v.last * 0.01) { v.g.gain.setTargetAtTime(g, now, q); v.last = g; } }
    return wide;
  }
  const toy = {
    /** x, y: -1..1 of the picture. on = the finger is down: it is the only lamp, and the only tone */
    touch(tx, ty, down) { try { if (down) { if (!strings()) return; wake(); on = true; k = 0; const { p } = place(tx, ty), now = ctx.currentTime; raw0 = p; x = p; share = 1; V.at = [tx, ty]; V.chord.gain.setTargetAtTime(0, now, 0.16); V.rp.set(tx * 0.8, 0.02); plain(p, 1, 0.012);
        const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource(), g = ctx.createGain(); b.getChannelData(0)[0] = 1; g.gain.value = 0.16; s.buffer = b; s.connect(g).connect(master); s.start(); }        // one pixel is one sample
      else on = false; } catch (e) { console.warn('sound:', e); } },
    moveTo(tx, ty) { if (!V || !on) return; const { p } = place(tx, ty); raw0 = p; x = p; V.at = [tx, ty]; V.rp.set(tx * 0.8, 0.03); plain(p, 1, 0.035); },
    /** the picture has become the lamp once more */
    pass(n, change = 1) { try { if (!strings()) return; if (on) return; const now = ctx.currentTime; if (!x || n <= 1 && !raw0) { x = new Float32Array(N).fill(1 / N); share = 0; } if (n <= 1) { k = 0; lastSet = 0; V.tone.frequency.setTargetAtTime(420, now, 0.05); } k++; x = pass(x); share *= KEEP;
        if (k > 6 && now - lastSet < 0.09 && k < 40) return; const gap = Math.min(0.5, Math.max(0.05, now - lastSet)); lastSet = now; if (k > 90) return;
        const q = k === 1 ? 0.09 : Math.max(0.08, gap * 0.45); sing(k === 1 ? 0.02 : q); if (raw0) plain(raw0, Math.sqrt(share), 0.12); const grown = 1 - 0.72 ** k; V.tone.frequency.setTargetAtTime(420 + 2600 * grown ** 2, now, 0.3); level(q); } catch (e) { console.warn('sound:', e); } },
    settled() { if (!V || !ctx) return; const now = ctx.currentTime; if (raw0) plain(raw0, 0, 0.2); V.chord.gain.setTargetAtTime(grownLevel() * 0.55, now + 5, 7); },        // it stands. After a while it steps back a little, and stays
    /** walk: 0 = in front, 90 = the photograph is a line, 180 = from behind. dive: how many times the picture has doubled */
    view(az = 0, dive = 0) { if (!V || Math.abs(az - V.az) < 0.2 && Math.abs(dive - V.dive) < 0.02) return; V.az = az; V.dive = dive; const now = ctx.currentTime, c = Math.cos(az * Math.PI / 180), s = 2 ** Math.min(6, dive); for (const v of V.voices) v.o.frequency.setTargetAtTime(v.F + v.off * c * s, now, 0.08); V.cols.forEach((p, i) => p.set(((i + 0.5) / COLS * 2 - 1) * 0.82 * c, 0.06)); sing(0.08); level(0.08);
      V.bodyG.gain.setTargetAtTime(0.05 * ramp(35, 120, Math.abs(az)), now, 0.25); if (x && !on) plain(place(...V.at).p, 0.9 * ramp(3.2, 6.5, dive), 0.1); },
    stop(fade = 0.6) { stopToy(fade); },
  };
  const grownLevel = () => (0.55 + 0.45 * (1 - 0.8 ** k)) * Math.sqrt(Math.max(0.03, Math.abs(Math.cos(V.az * Math.PI / 180)))) * (1 - ramp(3.6, 6.4, V.dive));
  const level = (q) => V.chord.gain.setTargetAtTime(grownLevel(), ctx.currentTime, q);
  function stopToy(fade) { if (!V || timer) return; const v = V; on = false; x = raw0 = null; v.out.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); timer = setTimeout(() => { timer = 0; if (V !== v) return; V = null; for (const o of v.stops) { try { o.stop(); } catch { /* already */ } o.disconnect(); } v.out.disconnect(); }, fade * 1000 + 300); }
  function setMuted(b) { const was = muted; muted = !!b; if (!master) return; if (!muted) { explicit = true; session('playback'); wake(); if (was && wanted) playFilm(wanted.t + clock() - wanted.at); } master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04); }        // someone who presses the sound button wants to hear it, also when the phone's own switch is on silent
  if (!context && globalThis.fetch && globalThis.document) (globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 400)))(() => { ready(); setTimeout(stone, 900); });
  return { unlock, playFilm, stopFilm, seek: (t) => { if (wanted) playFilm(t); }, setMuted, toy, ready, LENGTH,
    /** where the ear is in the film, in seconds, or null: a page may take its clock from here */
    time: () => film ? ((film.t + ctx.currentTime - film.now - lag()) % LENGTH + LENGTH) % LENGTH : null,
    get state() { return { context: ctx?.state ?? 'none', loaded: !!score, offset, muted, playing: !!film, strings: V ? V.voices.length : 0, pass: k, explicit, first: STRINGS[first.r] }; } };
}
