// views.mjs: the framings everything is judged by. az/el in degrees round a point (mm), d = distance. view null = the eye.
const orb = (az, el, d, at, o = {}) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return { eye: [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d], at, fov: 20, ...o }; };
export const VIEWS = {
  hero:   { view: null },                                                          // the picture that lights itself
  alive:  { view: null, time: 3.7 },
  pixel:  { view: null, key: [-52, 26, 0.35, 1], keyCol: [900, 774, 648, 0.35], closed: 0, picOn: 0, settle: 0 },   // one pixel lit, nothing else
  ring:   { view: orb(12, 2, 330, [44, 28, 30]) },
  lace:   { view: orb(20, 4, 230, [44, 8, 34]) },
  cuff:   { view: orb(0, 0, 420, [-28, -48, 0]) },
  side:   { view: orb(-62, 7, 900, [0, 0, 20]), glassOn: 1 },                      // the reveal: the picture is a sheet of light
  edge:   { view: orb(-88, 5, 860, [0, 0, 20]), glassOn: 1 },
  behind: { view: orb(-142, 9, 820, [0, 0, 10]), glassOn: 1 },                     // through the lace, towards the lamp
  flat:   { view: null, morph: 0, skinOn: 0, key: [-10, 20, 0.35, 1], keyCol: [900, 774, 648, 0.35], closed: 0, picOn: 0, settle: 0 },
  half:   { view: null, morph: 0.5 },
};
