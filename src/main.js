// main.js: the page. Starts the engine in the browser, runs the film, and hands the glass to the visitor.
import * as V from 'vgpu';
import { createEngine } from './engine.js'; import { film, LINES } from './film.js'; import { LENGTH } from './clock.js'; import { P, D } from './params.js';
import MATH from './math.json'; import MODULES from './modules/index.js'; import { createSound } from './modules/sound.js';
const $ = (id) => document.getElementById(id), stage = $('stage'), canvas = $('gl'), sat = (x) => Math.min(1, Math.max(0, x)), WARM = [1, 0.86, 0.72];
let E, gpu, surf, mode = 'start', start = [-52, 26], sound = null, soundOn = true, raf = 0, t0 = 0, last = 0, scale = 1;
// ---- layout: a 4:5 frame, words below it when there is room, over it when there is not
function layout() { const w = innerWidth, h = innerHeight, free = h - 148 - 60, over = Math.min(free, w * 1.25) < Math.min(h - 60, w * 1.25) * 0.72; $('room').classList.toggle('over', over); const H = Math.min(over ? h - 60 : free, w * 1.25), W = H * 0.8; stage.style.width = W + 'px'; stage.style.height = H + 'px'; return [W, H]; }
let css = layout(); addEventListener('resize', () => { css = layout(); fit(); });
function fit() { if (!E) return; const d = Math.min(devicePixelRatio || 1, 3) * scale, h = Math.round(Math.min(2700, Math.max(540, css[1] * d)) / 10) * 10, w = Math.round(h * 0.8); if (canvas.width !== w) { canvas.width = w; canvas.height = h; } E.resize(w, h); }
// ---- words
let shown = null; function say(l) { if (l === shown) return; shown = l; const m = $('math'), p = $('line'); m.classList.add('off'); p.classList.add('off'); setTimeout(() => { if (shown !== l) return; m.innerHTML = l?.math ? MATH[l.math].svg : l?.title ? '<h1 id="title">Eigenlicht</h1>' : ''; p.textContent = l?.text ?? ''; m.classList.toggle('off', !l); p.classList.toggle('off', !l); }, l && !p.textContent ? 0 : 430); }
const small = (s) => { if ($('small').textContent !== s) $('small').textContent = s; };
// ---- files, with honest progress: one lit pixel per 40 kB
let got = 0; const load = $('load'); const tick1 = (n) => { got += n; const k = Math.floor(got / 40000); while (load.childElementCount < k && k < 2000) { const i = document.createElement('i'); i.style.left = load.childElementCount * 2 + 'px'; load.append(i); } };
async function grab(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); if (!r.body) return new Uint8Array(await r.arrayBuffer()); const rd = r.body.getReader(), c = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; c.push(value); n += value.length; tick1(value.length); } const o = new Uint8Array(n); let a = 0; for (const x of c) { o.set(x, a); a += x.length; } return o; }
const json = async (n) => JSON.parse(new TextDecoder().decode(await grab(`data/${n}.json`)));
const image = async (n) => { const b = new Blob([await grab(`data/${n}`)], { type: 'image/webp' }), bitmap = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); return { width: bitmap.width, height: bitmap.height, bitmap }; };
async function boot() {
  if (!navigator.gpu) throw new Error('no WebGPU'); const shaders = await json('shaders'); const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  gpu = await V.init({ powerPreference: 'high-performance' }); gpu.onError?.((e) => { console.error(e); window.__err = String(e?.message ?? e); });
  const phone = Math.min(screen.width, screen.height) < 700, hq = !phone && (gpu.gpu.limits.maxTextureDimension2D ?? 0) >= 8192;
  E = await createEngine({ V, gpu, shader: async (n) => { if (!shaders[n]) throw new Error('shader ' + n); return freeze(shaders[n]); }, json, image, size: [864, 1080], quality: { eyeRes: phone ? [432, 540] : [648, 810], airN: phone ? 256 : 512, hq }, modules: MODULES });
  fit(); surf = V.surface(gpu, canvas, { size: [canvas.width, canvas.height] }); window.__E = E; E.dev.lost?.then?.((i) => { if (i?.reason !== 'destroyed') video('device lost: ' + i?.message); }); if (!location.search.includes('quick')) await rehearse(); fit(); load.remove();
}
/** every scene once, small and unseen, so that no shader has to be compiled in the middle of the film */
async function rehearse() { const tg = V.target(gpu, { size: [64, 80], format: surf.format ?? navigator.gpu.getPreferredCanvasFormat() }); E.resize(216, 270);
  for (const t of [12, 44.5, 50, 64, 90, 99, 112, 124]) { const { s, view } = film(t, { start, thread: E.thread }); delete s.speed; Object.assign(s, { rate: 1, grab: 1 }); E.view = view; E.turn(s, (f) => E.lens.present(f, tg)); await E.dev.queue.onSubmittedWorkDone(); }
  E.view = null; E.setLamp(new Float32Array(2240).fill(1e-6)); }
// ---- one frame
let lastPass = -1, stats = { change: 1, dist: 0 }, reading = false;
function draw(s, dt) { const o = { ...s }; if (o.speed !== undefined) { o.rate = o.speed >= 200 ? 1 : 1 - Math.exp(-o.speed * dt); delete o.speed; }
  if (surf.size[0] !== canvas.width) surf.resize?.([canvas.width, canvas.height]);
  E.turn(o, (f) => E.lens.present(f, surf)); window.__frames = (window.__frames ?? 0) + 1; if (!reading) { reading = true; E.readLamp().then((l) => { stats = { change: Math.max(l[728], l[729], l[730]), dist: l[731], gain: [...l.slice(720, 723)] }; reading = false; }, () => { reading = false; }); } }
// ---- film
const hit = () => [start[0] / D.hw, start[1] / D.hh]; let filmT = 0, lock = null; const awake = async (on) => { try { if (on) lock ??= await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { lock = null; } };      // a film nobody touches must not send the phone to sleep
function playFilm(at = 0) { mode = 'film'; awake(true); t0 = performance.now() - at * 1000; lastPass = -1; ui(); if (soundOn) sound?.playFilm?.(at, hit()); }
function filmFrame(now, dt) { const t = window.__at ?? (now - t0) / 1000; if (t >= LENGTH) return end(); filmT = t; const { s, view, passes } = film(t, { start, thread: E.thread }); s.grab = passes !== lastPass || passes === 0 || s.speed >= 200 ? 1 : 0; lastPass = passes; E.view = view; draw(s, dt); say(LINES.find((l) => t >= l.t[0] && t < l.t[1]) ?? null);
  small(t > 58 && t < 69.2 ? `pass ${passes}` : t >= 69.4 && t < 74 ? `pass ${passes}, change ${(stats.change * 100).toFixed(2)} %` : t >= 78.2 && t < 82.4 ? `pixel ${Math.floor((start[0] / D.hw * 0.5 + 0.5) * (E.quality.eyeRes[0] - 1))}, ${Math.floor((0.5 - start[1] / D.hh * 0.5) * (E.quality.eyeRes[1] - 1))}` : ''); }
function end() { mode = 'start'; awake(false); $('px').style.opacity = 1; sound?.stopFilm?.(0.1); say({ title: 1, text: 'Touch any pixel.' }); small(''); idle = performance.now(); ui(); }
let idle = performance.now();
// ---- the toy: your finger is the only lamp. Let go, and the picture makes itself again
const toy = { on: 0, key: [-52, 26, 0.3, 0], hand: 0, run: 1, k: 0, next: 0, settled: true, msg: '', walk: 0, dive: 0, at: [0.755, 0.41], keep: 0, wake: 0 };
function toyFrame(now, dt) {
  const s = { time: 0, morph: 1, skinOn: 1, glassOn: 0, closed: toy.on ? 0 : 1, picOn: toy.on ? 0 : 1, seed: 0, keep: toy.keep, grab: 1, speed: 1e3, key: [toy.key[0], toy.key[1], toy.key[2], Math.min(1, toy.key[3])], keyCol: [...WARM.map((c) => c * 900), 0.35], exposure: 0.92, haze: 0.9, macro: 0, onPane: 0, inGlass: 0, dive: toy.dive, diveAt: toy.at, fade: 1, grain: toy.dive > 1 ? 0 : 1, focus: null, aperture: 0, numbers: sat((toy.dive - 7) * 1.5) * sat((10.2 - toy.dive) * 1.5), alone: 0, warm: 0 }; toy.keep = 0;
  if (toy.on) { toy.run = 0; toy.settled = false; toy.k = 0; toy.next = now + 120; toy.key[3] = Math.min(1, toy.key[3] + dt * 8); }
  else if (!toy.settled) { toy.key[3] = Math.max(0, toy.key[3] - dt * 2.2); if (now >= toy.next) { toy.k++; toy.gap = toy.k === 1 ? 700 : Math.max(16, 520 * 0.78 ** toy.k); toy.next = now + toy.gap; sound?.toy?.pass?.(toy.k, stats.change); } else s.grab = toy.gap <= 17 ? 1 : 0; s.speed = toy.gap <= 17 ? 1e3 : 4600 / (toy.gap ?? 500); s.picOn = sat(toy.k); if (toy.k === 0) s.closed = 0, s.grab = 1; if (toy.k === 1) { const T = toy.gap / 1000, w = Math.exp(-6 * sat((toy.next - now) / toy.gap)); s.speed = Math.min(60, 6 / T * w / (1 - w + 1e-3)); s.picOn = w; }
    if (toy.k > 24 && stats.change < 0.0015) { toy.settled = true; toy.wake = now + 2600; sound?.toy?.settled?.(); small(toy.had ? `The same picture again, within ${(stats.dist * 100).toFixed(2)} %.` : `After ${toy.k} passes nothing changes any more.`); } else if (toy.k) small(stats.change < 1 ? `pass ${toy.k}, change ${(stats.change * 100).toFixed(stats.change < 0.01 ? 2 : 1)} %` : `pass ${toy.k}`); }
  else { toy.key[3] = 0; if (now > toy.wake) { toy.run = Math.min(1, toy.run + dt * 0.7); if (toy.wake && now > toy.wake + 3000) { small(''); toy.wake = 0; } } }
  toy.hand = (toy.hand + dt * toy.run * toy.run * (3 - 2 * toy.run)) % P.LOOP; s.time = toy.hand;
  const az = toy.walk; if (Math.abs(az) > 0.4) { const { s: q, view } = film(82 + 0.001, {}), a = az * Math.PI / 180, el = 6 * sat(Math.abs(az) / 40) * Math.PI / 180, d = 730.7 + 130 * sat(Math.abs(az) / 50), at = [0, 0, 20]; E.view = { eye: [Math.sin(a) * Math.cos(el) * d, Math.sin(el) * d, 20 + Math.cos(a) * Math.cos(el) * d], at, fov: 20, near: 20 }; s.glassOn = sat(Math.abs(az) / 4); const b = sat((Math.abs(az) - 88) / 38); s.warm = b * b * (3 - 2 * b); s.exposure = 0.92 - 0.20 * s.warm; } else E.view = null;
  sound?.toy?.view?.(toy.walk, toy.dive); draw(s, dt);
}
const place = (e) => { const r = canvas.getBoundingClientRect(), u = sat((e.clientX - r.left) / r.width), v = sat((e.clientY - r.top) / r.height); if (!E?.view) return [(u * 2 - 1) * D.hw, (1 - v * 2) * D.hh]; const c = E.viewCam, tf = Math.tan(c.fovy / 2), x = (u * 2 - 1) * tf * c.aspect, y = (1 - v * 2) * tf, d = [0, 1, 2].map((i) => c.fwd[i] + c.right[i] * x + c.up[i] * y), t = (P.Z0 - c.eye[2]) / d[2]; return [Math.max(-D.hw, Math.min(D.hw, c.eye[0] + d[0] * t)), Math.max(-D.hh, Math.min(D.hh, c.eye[1] + d[1] * t))]; };
stage.addEventListener('pointerdown', async (e) => { e.preventDefault(); const p = place(e); if (soundOn) { sound?.unlock?.(); }
  if (mode === 'start') { start = p; $('px').style.left = (p[0] / D.hw * 0.5 + 0.5) * 100 + '%'; $('px').style.top = (0.5 - p[1] / D.hh * 0.5) * 100 + '%'; if (!E) { mode = 'wait'; say({ text: 'One moment.' }); return; } $('px').style.opacity = 0; playFilm(1.9); }
  else if (mode === 'play') { try { stage.setPointerCapture(e.pointerId); } catch {} if (toy.settled) { toy.keep = 1; toy.had = true; } toy.on = e.pointerId; toy.key = [...p, 0.3, 0.2]; toy.at = [p[0] / D.hw * 0.5 + 0.5, 0.5 - p[1] / D.hh * 0.5]; say(null); small(''); sound?.toy?.touch?.(p[0] / D.hw, p[1] / D.hh, true); } });
stage.addEventListener('pointermove', (e) => { if (mode === 'play' && toy.on === e.pointerId) { const p = place(e); toy.key[0] = p[0]; toy.key[1] = p[1]; toy.at = [p[0] / D.hw * 0.5 + 0.5, 0.5 - p[1] / D.hh * 0.5]; sound?.toy?.moveTo?.(p[0] / D.hw, p[1] / D.hh); } });
for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, (e) => { if (toy.on === e.pointerId) { toy.on = 0; toy.k = 0; toy.gap = 500; toy.next = (window.__now ?? performance.now()) + 380; sound?.toy?.touch?.(0, 0, false); } });
stage.addEventListener('contextmenu', (e) => e.preventDefault());
// ---- buttons
function ui() { $('bPlay').hidden = !E || mode === 'play'; $('bFilm').hidden = !E || mode === 'film'; $('knobs').hidden = mode !== 'play'; $('room').classList.toggle('toy', mode === 'play'); }
$('bFilm').onclick = () => { if (soundOn) sound?.unlock?.(); $('px').style.opacity = 0; playFilm(1.9); };
$('bPlay').onclick = () => { if (soundOn) sound?.unlock?.(); sound?.stopFilm?.(0.4); $('px').style.opacity = 0; mode = 'play'; Object.assign(toy, { on: 0, settled: false, had: false, k: 0, next: performance.now() + 900, gap: 500, walk: 0, dive: 0, run: 0, hand: E.state.time ?? 0, key: [...start, 0.3, 1.8] }); $('kWalk').value = $('kDive').value = 0; say({ text: 'Touch the glass: you are the only lamp. Let go.' }); small(''); ui(); };
$('kWalk').oninput = (e) => { toy.walk = +e.target.value; }; $('kDive').oninput = (e) => { toy.dive = +e.target.value; };
$('bSound').onclick = (e) => { soundOn = !soundOn; e.target.setAttribute('aria-pressed', soundOn); if (soundOn) { sound?.unlock?.(); if (mode === 'film') sound?.playFilm?.(filmT, hit()); } sound?.setMuted?.(!soundOn); };
const notes = (on) => { $('notes').classList.toggle('on', on); $('notes').setAttribute('aria-hidden', !on); }; $('bNotes').onclick = () => notes(true); $('bClose').onclick = () => notes(false); addEventListener('keydown', (e) => { if (e.key === 'Escape') notes(false); });
document.querySelectorAll('[data-math]').forEach((n) => { n.innerHTML = MATH[n.dataset.math]?.svg ?? ''; });
// for tests: the film's clock set by hand, a few turns, then the same picture once more into a texture that can be read back
window.__shot = async (t, n = 3) => { cancelAnimationFrame(raf); mode = 'film'; ui(); for (let i = n - 1; i >= 0; i--) { window.__at = Math.max(0, t - i / 30); filmFrame(performance.now(), 1 / 30); await E.dev.queue.onSubmittedWorkDone(); } return window.__copy(); };
window.__toy = async (n = 1, dt = 1 / 30) => { cancelAnimationFrame(raf); for (let i = 0; i < n; i++) { window.__now = (window.__now ?? performance.now()) + dt * 1000; toyFrame(window.__now, dt); await E.dev.queue.onSubmittedWorkDone(); } return window.__copy(); };
window.__copy = async () => { const w = canvas.width, h = canvas.height, tg = V.target(gpu, { size: [w, h], format: 'rgba8unorm' }); V.frame(gpu, (f) => E.lens.present(f, tg)); const px = await tg.color.read({ mipLevel: 0, region: 'all' }), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0); return c.toDataURL('image/png'); };
// ---- the clock, and a picture as large as the machine can carry
let slow = 0, fast = 0, frames = 0; function loop(now) { raf = requestAnimationFrame(loop); const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now; if (document.hidden) return;
  try { if (mode === 'film') filmFrame(now, dt); else if (mode === 'play') toyFrame(now, dt); else if (mode === 'start' && now - idle > 45000) { idle = now; } } catch (err) { console.error(err); window.__err = String(err?.stack ?? err); }
  frames++; if (mode !== 'start' && frames > 40) { if (dt > 0.0265) slow++; else slow = Math.max(0, slow - 1); if (dt < 0.0125) fast++; else fast = 0; if (slow > 24 && scale > 0.42) { scale *= 0.84; slow = 0; frames = 0; fit(); } if (fast > 240 && scale < 1) { scale = Math.min(1, scale * 1.1); fast = 0; fit(); } } }
let filmed = false; function video(why) { if (filmed) return; filmed = true; console.warn('film instead of live:', why); cancelAnimationFrame(raf); sound?.stopFilm?.(0.1); mode = 'video'; $('room').classList.remove('toy'); $('room').classList.add('video'); canvas.style.display = 'none'; $('px')?.remove(); load.remove(); for (const id of ['bFilm', 'bPlay', 'bSound', 'knobs']) $(id).hidden = true; $('why').hidden = false;
  const v = document.createElement('video'); v.id = 'film'; v.src = 'film.mp4'; v.playsInline = true; v.controls = true; v.preload = 'metadata'; v.poster = 'poster.webp'; v.setAttribute('aria-label', 'Eigenlicht, a film of 130 seconds'); v.onerror = () => { v.remove(); $('room').classList.remove('video'); $('why').hidden = true; say({ title: 1, text: 'This needs a browser with WebGPU: Safari 26, Chrome or Edge.' }); }; stage.append(v); }
try { sound = createSound({ base: '' }); } catch (e) { console.warn(e); }
boot().then(() => { ui(); window.__ready = true; raf = requestAnimationFrame(loop); if (mode === 'wait') { $('px').style.opacity = 0; playFilm(1.9); } }, (e) => { window.__err = String(e?.stack ?? e); video(e); });
document.addEventListener('visibilitychange', () => { lock = null; if (mode === 'film') { if (!document.hidden) awake(true); if (document.hidden) sound?.stopFilm?.(0.1); else { t0 = performance.now() - filmT * 1000; if (soundOn) sound?.playFilm?.(filmT, hit()); } } });
