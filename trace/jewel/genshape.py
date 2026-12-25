import json
C=json.load(open('/home/claude/jw/consts.json')); OLD=[g for i,g in enumerate(C['g']) if i in (8,14,25,29,13,26)]; C['g']=[g for i,g in enumerate(C['g']) if i not in (8,14,25,29,13,26)]; NG=len(C['g']); f=lambda x: (('%.4f'%x).rstrip('0').rstrip('.') or '0') if abs(x)<1e4 else str(x)
def num(x): s=f(x); s='0' if s in('-0',) else s; return s if '.' in s or 'e' in s else s+'.0'
v4=lambda a: 'vec4f('+','.join(num(x) for x in a)+')'
chain=C['rim']+sum(C['prongs'],[])+sum(C['sup'],[])
w=[]
w.append("""// jewel_shape.wgsl: the ring and the pearl as formulas, no mesh. Local millimetres: x across the finger, y along it, z away from it.
// The formulas and numbers are those of tools/ring.py in the MIT-licensed lace-glove scene (Copyright (c) 2026 Maxim Esipov), from which the meshes were cut; splines resampled to short chains of capsules.
export const PC: vec3f = vec3f(0.0, 0.0, 12.35);            // middle of the pearl
export const PS: vec3f = vec3f(6.7, 8.25, 5.6);             // its half axes
const ZC: f32 = -1.2; const RS: f32 = 9.75; const ZR: f32 = 10.25; const RX: f32 = 7.25;      // axis of the finger, radius of the shank, height of the rim, half width across
""")
w.append(f'var<private> bump: array<vec4f, {NG}> = array<vec4f, {NG}>('+','.join(v4(g[:4]) for g in C['g'])+');     // swellings and dimples: direction, width')
w.append(f'var<private> high: array<f32, {NG}> = array<f32, {NG}>('+','.join(num(g[4]) for g in C['g'])+');')
w.append(f'var<private> bar: array<vec4f, {len(chain)}> = array<vec4f, {len(chain)}>('+','.join(v4(p) for p in chain)+f');     // points and radii: rim (49), six prongs (14 each), two supports (3 each)')
w.append('var<private> shank: array<vec3f, 33> = array<vec3f, 33>('+','.join('vec3f('+','.join(num(C[k][i]) for k in('hw','ht','rk'))+')' for i in range(33))+');     // half width, half height, extra radius over the angle')
w.append("""
export struct Shape { r: f32, g: vec3f }
// radius of the pearl over the direction d (length 1), and its gradient with d taken as free
export fn pearlRadius(d: vec3f) -> Shape {
  let x = d.x; let y = d.y; let z = d.z; var r = 1.0; var g = vec3f(0.0);
  // the waist. On the side of the lamp (x < 0) it is lifted, levelled and a little shallower than in the original, so that the swelling below it is one whole mirror
  let s0 = clamp((x + 0.80) / 0.62, 0.0, 1.0); let k0 = s0 * s0 * (3.0 - 2.0 * s0); let k1 = 6.0 * s0 * (1.0 - s0) / 0.62;
  let u = (y - 0.20 - 0.16 * x + 0.10 * sin(4.0 * x) - 0.26 * (1.0 - k0)) / 0.15; let q0 = -0.150 * exp(-u * u); let h = 0.45 + 0.55 * z; let m = 0.80 + 0.20 * k0; let e = q0 * m;
  r += e * h; g += e * h * (-2.0 * u / 0.15) * vec3f(-0.16 + 0.40 * cos(4.0 * x) + 0.26 * k1, 1.0, 0.0) + vec3f(q0 * h * 0.20 * k1, 0.0, e * 0.55);
  for (var i = 0; i < NB; i++) { let q = d - bump[i].xyz; let w = bump[i].w * bump[i].w; let a = high[i] * exp(-dot(q, q) / w); r += a; g += a * (-2.0 / w) * q; }
  let k = (y - 0.38) / 0.34; let a = 0.006 * exp(-k * k); let p = 17.0 * y + 7.0 * x + 2.0 * sin(5.0 * x);                          // growth ripples
  r += a * sin(p); g += a * cos(p) * vec3f(7.0 + 10.0 * cos(5.0 * x), 17.0, 0.0) + vec3f(0.0, a * sin(p) * (-2.0 * k / 0.34), 0.0);
  let s = 6.0 * x + 1.0; let c = 7.0 * y - 2.0 * z; r += 0.012 * sin(s) * sin(c); g += 0.012 * vec3f(6.0 * cos(s) * sin(c), 7.0 * sin(s) * cos(c), -2.0 * sin(s) * cos(c));
  let v = max(-z, 0.0); let c0 = 1.0 - 0.30 * v * v / (v + 0.12); g = g * c0 + vec3f(0.0, 0.0, 0.30 * r * v * (v + 0.24) / ((v + 0.12) * (v + 0.12))); r *= c0;      // flat underneath
  return Shape(r, g);
}
// how far (mm) the shared mesh of the pearl, which throws the shadows, stands out over this one
export fn pearlLift(d: vec3f) -> f32 {
  let s0 = clamp((d.x + 0.80) / 0.62, 0.0, 1.0); let k0 = s0 * s0 * (3.0 - 2.0 * s0); let c = d.y - 0.20 - 0.16 * d.x + 0.10 * sin(4.0 * d.x); let u = c / 0.15; let w = (c - 0.26 * (1.0 - k0)) / 0.15;
  var r = -0.150 * (exp(-u * u) - (0.80 + 0.20 * k0) * exp(-w * w)) * (0.45 + 0.55 * d.z);
OLDBUMPS
  return r * length(d * PS);
}
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * h * k / 6.0; }
fn chain(p: vec3f, i0: i32, n: i32) -> f32 {
  var d = 1e3; for (var i = i0; i < i0 + n - 1; i++) { let a = bar[i]; let b = bar[i + 1]; let ba = b.xyz - a.xyz; let h = clamp(dot(p - a.xyz, ba) / dot(ba, ba), 0.0, 1.0); d = min(d, length(p - a.xyz - ba * h) - mix(a.w, b.w, h)); } return d;
}
// signed distance to the gold
export fn goldDistance(p: vec3f) -> f32 {
  let q0 = clamp((ZR - 2.0 - p.z) / 9.0, 0.0, 1.0); let x = p.x * (1.0 + (RS / RX - 1.0) * q0 * q0 * (3.0 - 2.0 * q0)); let zz = p.z - ZC; let ang = atan2(abs(x), zz); let rr = length(vec2f(x, zz));
  var s = clamp((1.291544 - ang) / 0.872665, 0.0, 1.0); s = 0.35 * s * s * (3.0 - 2.0 * s) + 0.65 * s; let c = 3.55 * s;             // the shank splits into two arms
  let f = clamp(ang / 3.14159265 * 32.0, 0.0, 31.999); let i = i32(f); let t = mix(shank[i], shank[i + 1], f - f32(i));
  let a = (rr - RS - t.z) / t.y; var b = abs(abs(p.y) - c) / t.x; if (c < t.x * 0.8) { b = min(b, abs(p.y) / (t.x + c)); }
  var d = (pow(pow(abs(a), 2.9) + pow(b, 2.9), 1.0 / 2.9) - 1.0) * min(t.x, t.y) * 0.85; if (ang < 0.42) { d = max(d, (0.42 - ang) * rr); }
  d = smin(d, chain(p, 0, 49), 1.1);
  for (var k = 0; k < 6; k++) { let j = 49 + 14 * k; if (distance(p, bar[j + 6].xyz) - 5.0 > d + 0.8) { continue; } d = smin(d, chain(p, j, 14), 0.8); d = smin(d, length(p - bar[j + 13].xyz) - 0.72, 0.25); }
  for (var k = 0; k < 2; k++) { d = smin(d, chain(p, 133 + 3 * k, 3), 0.8); }
  return d;
}
// the pearl, as a distance good enough to march through
export fn pearlDistance(p: vec3f) -> f32 { let q = (p - PC) / PS; let l = length(q); return (l - pearlRadius(q / max(l, 1e-4)).r) * 5.6; }
""")
t='\n'.join(w).replace('NB',str(NG)).replace('OLDBUMPS',''.join(f'  {{ let q = d - vec3f({num(o[0])}, {num(o[1])}, {num(o[2])}); r += {num(o[4])} * exp(-dot(q, q) * {num(1/o[3]**2)}); }}'+chr(10) for o in OLD).rstrip()); open('/home/claude/eigen/src/wgsl/jewel_shape.wgsl','w').write(t); print(len(t))
