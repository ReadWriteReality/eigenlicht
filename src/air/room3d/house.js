// house.js: four rooms, two doors, one flight of stairs. Units: 1/64 of the side. x right, y up, z towards you.
const B = [], own = (c) => [0, ...c], WALL = [1, 1, 1, 1], box = (x0, y0, z0, x1, y1, z1, [kind, ...col]) => B.push([x0, y0, z0, kind, x1, y1, z1, 0, ...col, 0]);
const OAK = own([0.42, 0.26, 0.14]), DARK = own([0.16, 0.10, 0.07]), LINEN = own([0.78, 0.74, 0.68]), PLUM = own([0.40, 0.11, 0.17]), INK = own([0.10, 0.17, 0.30]), MOSS = own([0.20, 0.30, 0.13]), GOLD = own([0.70, 0.48, 0.14]);
// shell. The left wall has a window upstairs
box(0, 0, 0, 64, 2, 64, WALL); box(0, 62, 0, 64, 64, 64, WALL); box(0, 2, 0, 64, 62, 2, WALL); box(62, 2, 2, 64, 62, 62, WALL); box(0, 2, 62, 64, 62, 64, [2, 1, 1, 1]);
box(0, 2, 2, 2, 43, 62, WALL); box(0, 55, 2, 2, 62, 62, WALL); box(0, 43, 2, 2, 55, 22, WALL); box(0, 43, 44, 2, 55, 62, WALL); box(0.5, 48.5, 22, 1.5, 49.5, 44, OAK); box(0.5, 43, 32.5, 1.5, 55, 33.5, OAK);
// the floor between, with the stairwell; the walls between, with a doorway each
box(2, 31, 2, 41, 33, 62, WALL); box(58, 31, 2, 62, 33, 62, WALL); box(41, 31, 2, 58, 33, 24, WALL); box(41, 31, 42, 58, 33, 62, WALL);
for (const [y0, y1] of [[2, 31], [33, 62]]) { box(31, y0, 2, 33, y1, 26, WALL); box(31, y0, 40, 33, y1, 62, WALL); box(31, y0 + 23, 26, 33, y1, 40, WALL); }
for (let i = 0; i < 9; i++) box(40 + 2 * i, 4 + 3 * i, 26, 42.2 + 2 * i, 5 + 3 * i, 40, OAK);                       // stairs
for (let i = 0; i < 7; i++) box(41 + 2.7 * i, 33, 42.4, 41.8 + 2.7 * i, 41, 43.2, LINEN); box(41, 41, 42, 58, 42, 43.6, LINEN); for (let i = 0; i < 6; i++) box(40, 33, 25 + 3 * i, 40.8, 41, 25.8 + 3 * i, LINEN); box(39.6, 41, 24, 41, 42, 43.6, LINEN);      // railing
// downstairs left: a table, a bench, a dresser      downstairs right: an armchair, a chest
box(9, 11, 26, 23, 12.4, 44, OAK); for (const x of [9.4, 21.4]) for (const z of [26.6, 42.2]) box(x, 2, z, x + 1.2, 11, z + 1.2, OAK); box(10, 2, 48, 22, 7, 52, DARK); box(6, 2, 2, 20, 17, 8, DARK); box(8, 17, 3, 11, 21, 6, LINEN); box(15, 17, 3, 17, 23, 5, GOLD);
box(47, 2, 46, 58, 8, 57, PLUM); box(56, 8, 46, 59, 17, 57, PLUM); box(47, 8, 46, 56, 11, 48, PLUM); box(47, 8, 55, 56, 11, 57, PLUM); box(37, 2, 3, 49, 9, 12, OAK);
// upstairs right: books      upstairs left: a bed, a wardrobe
box(43, 33, 2, 44, 57, 7, DARK); box(59, 33, 2, 60, 57, 7, DARK); for (const y of [33, 39, 45, 51, 56]) box(44, y, 2, 59, y + 1, 7, DARK);
{ let k = 7; const r = () => (k = (k * 16807) % 2147483647) / 2147483647, ink = [PLUM, INK, MOSS, GOLD, LINEN, OAK]; for (const y of [34, 40, 46, 52]) for (let x = 44.4; x < 57;) { const w = 0.9 + 1.3 * r(); if (r() > 0.16) box(x, y, 2.4, x + w, y + 2.4 + 2 * r() * (y < 52 ? 1 : 0.6), 5.6 + r(), ink[Math.floor(r() * 6)]); x += w + 0.12; } }
box(3, 33, 8, 14, 37, 32, OAK); box(3.4, 37, 8.4, 13.6, 39.4, 31.6, LINEN); box(3.2, 37.4, 17, 13.8, 39.9, 31.8, INK); box(3, 33, 6, 14, 46, 8, OAK); box(4.6, 39.4, 9.4, 12.4, 41, 14, LINEN); box(19, 33, 2, 30, 54, 9, OAK);
export const BOXES = B;
export const PAINT = [[0.13, 0.36, 0.29], [0.56, 0.13, 0.08], [0.13, 0.22, 0.50], [0.72, 0.44, 0.10]];          // downstairs left, right, upstairs left, right
/** Where the lantern can walk: room 0 - door - room 1 - stairs - room 3 - door - room 2, at the depth of the doors */
const GATES = [[32, 13], [50, 32], [32, 45]], CHAIN = [0, 1, 3, 2]; export const DEPTH = 33;
export const HINGES = [[32, 2, 1], [32, 33, -1]];                        // foot of each hinge x, y, and the side the door swings to
export const roomOf = ([x, y]) => (x > 32 ? 1 : 0) + (y > 32 ? 2 : 0);
export function route(from, to) { let a = CHAIN.indexOf(roomOf(from)); const b = CHAIN.indexOf(roomOf(to)), p = []; while (a !== b) { const up = b > a; p.push(GATES[up ? a : a - 1]); a += up ? 1 : -1; } p.push(to); return p; }
export const inside = ([x, y]) => { const c = (v, a, b) => Math.min(b, Math.max(a, v)); return [x < 32 ? c(x, 5, 28) : c(x, 36, 59), y < 32 ? c(y, 5.5, 27.5) : c(y, 36.5, 58.5)]; };
