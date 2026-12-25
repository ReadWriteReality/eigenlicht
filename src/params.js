// params.js: the datum chain. Millimetres everywhere. One frame of reference, used by every module and by the Blender audit:
//   origin = middle of the hand, +x right, +y up, +z towards the viewer, exactly as in the MIT-licensed lace-glove scene the hand comes from.
//   The EYE sits on +z and looks down -z. The PANE is a sheet of glass at z = Z0, between the eye and the hand.
//   A picture pixel IS a point of the pane: the point where the eye's ray through that pixel crosses z = Z0. That one identity makes the picture a lamp.
const rad = Math.PI / 180;
export const P = {
  EYE: { dist: 750.7, fov: 20 },        // HIGH  the glove's own hero camera
  ASPECT: 0.8,                          // HIGH  the picture is 4:5
  Z0: 75,                               // HIGH  lamp side of the glass. The hand reaches z = 57, so 18 mm of air stays between the two
  GLASS: 4,                             // MED   thickness of the pane, towards the eye
  GX: 12, GY: 15,                       // HIGH  the light bake knows the screen as 12 x 15 tents (15.9 mm). data/light.json is made for these
  RANK: 32,                             // HIGH  numbers per vertex side that the bake keeps
  LOOP: 10,                             // HIGH  seconds in one cycle of the hand's movement
  LAMP: 8,                              // MED   how much brighter the pane burns than the picture it shows, so that the loop gain is about 1
  WHITE: [1, 0.86, 0.72],               // HIGH  the white the exposure aims at (linear), one value per colour loop
  EYE_RES: [432, 540],                  // MED   size of the picture that feeds the loop
};
export const D = {};
D.hh = Math.tan(P.EYE.fov / 2 * rad) * (P.EYE.dist - P.Z0);   // half height of the pane: 119.14
D.hw = D.hh * P.ASPECT;                                        // half width: 95.31
D.tent = 2 * D.hw / P.GX;                                      // spacing of the tents: 15.89
D.zFlat = P.Z0 - 0.4;                                          // where the flat glove lies: just under the lamp face
D.paneFront = P.Z0 + P.GLASS;
export const PAL = {                                           // linear light. Nothing outside this family
  eigengrau: [0.0080, 0.0080, 0.0123],                         // #16161d, what an eye sees in total darkness
  thread: [0.93, 0.90, 0.86], skin: [0.80, 0.50, 0.38], nail: [0.86, 0.60, 0.54], gold: [1.0, 0.70, 0.29], pearl: [0.93, 0.88, 0.82],
};
