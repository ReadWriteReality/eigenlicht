// pane_lib.wgsl: the glass as numbers. Shared by the sheet itself, by the light in its edges and by the strip the lit air is fed with. No bindings here.
// Order of things along z: hand | 75 = the lamps, on the back of the glass | 4 mm of glass | 79 = front face | the eye at 750.7
export const IOR: f32 = 1.52;                                   // float glass. 1 - 1/n^2 = 57 % of what a lamp sends into it cannot leave through the faces and runs to the edges
export const SIGMA = vec3f(0.0048, 0.0023, 0.0030);             // absorption per mm of clear float (iron): 4 mm look clear, 100 mm look green
export const ARRIS: f32 = 0.4;                                  // the ground bevel along every edge, mm
export const GRID = vec2f(432.0, 540.0);                        // lamps of the pane: 0.4412 mm apart
export const RASTER: f32 = 1.00205;                             // the lamps stand 0.2 % closer together than the picture on z = 75, so that seen THROUGH the glass from the eye's place each one is where it should be (error < 0.006 mm)
export const FILL: f32 = 0.2;                                   // share of the layer the lamps' dies take up. A ray caught in the glass gets the picture's light at every crossing and loses this share of what comes from further on
export const LEAK: f32 = 0.3;                                   // CHOSEN, the one free number: how much of the lamps' bright side is in touch with the glass and stays in it. 0 = only what the picture side sends in (edges 3 x dimmer), 1 = all
export const STAMP = vec4f(74.8, -108.6, 12.5, 2.5);             // the sandblasted equation: middle (mm on the pane), half size. Lower right corner seen from the eye, 8 mm in
export struct PaneU { coincide: f32, behind: f32, mirrorOn: f32, stamp: f32, mirror: mat4x4f }   // coincide: 1 = the camera stands where the eye is, where the picture and the hand are the same rays. mirror: the camera's twin on the other side of the glass

export fn layerUv(q: vec2f, pane: vec4f) -> vec2f { return vec2f(q.x / pane.x, -q.y / pane.y) * (0.5 * RASTER) + 0.5; }
export fn mmToUv(d: vec2f, pane: vec4f) -> vec2f { return vec2f(d.x / pane.x, -d.y / pane.y) * (0.5 * RASTER); }
// share of unpolarised light turned back at an air/glass surface. ci: cosine outside, ct: cosine inside
export fn turnedBack(ci: f32, ct: f32) -> f32 { let a = (ci - IOR * ct) / (ci + IOR * ct); let b = (IOR * ci - ct) / (IOR * ci + ct); return 0.5 * (a * a + b * b); }
// what a trapped ray meets at a crossing, per unit of the picture: the picture side, and the share of the bright side that is coupled in. mul = lamp[181].rgb
export fn trapped(mul: vec3f) -> vec3f { return vec3f(1.0) + LEAK * mul; }
// light collected over n crossings of an even part of the picture, per unit of its light; and what is left of the light behind them
export fn crossings(n: f32) -> vec2f { let t = pow(1.0 - FILL, n); return vec2f((1.0 - t) / FILL, t); }
// looking straight through: a burning lamp is opaque (a dimming film behind it, out of reach of the trapped rays), a dark one is clear. x: its light as the screen would show it (1 = white)
export fn solid(c: vec3f, gain: vec3f) -> f32 { let x = dot(c / max(gain, vec3f(1e-9)), vec3f(0.2126, 0.6151, 0.0520)); return 1.0 - exp(-max(x, 0.0) * 40.0); }
// how much of [a, b] a pixel of width w centred at x covers: a line keeps its energy however thin it gets
export fn band(x: f32, a: f32, b: f32, w: f32) -> f32 { let k = 1.0 / max(w, 1e-5); return clamp((x - a) * k + 0.5, 0.0, 1.0) - clamp((x - b) * k + 0.5, 0.0, 1.0); }
// one row of bars (one per unit, width w, centre c) averaged over a pixel of width f. Its mean is 1 whatever f is
fn upTo(u: f32, c: f32, w: f32) -> f32 { let s = u - c + 0.5; return floor(s) * w + clamp(fract(s) - 0.5 + 0.5 * w, 0.0, w); }
export fn bars(u: f32, c: f32, w: f32, f: f32) -> f32 { let h = 0.5 * max(f, 1e-3); return (upTo(u + h, c, w) - upTo(u - h, c, w)) / (2.0 * h * w); }
// 1 = a lamp is eight screen pixels or more, 0 = 3.6 or less: only its average is left. In between a wider filter (1.5 pixels) keeps the bars' overtones from beating with the screen
export fn seen(f: vec2f) -> vec2f { return vec2f(1.0) - smoothstep(vec2f(0.125), vec2f(0.28), f); }
