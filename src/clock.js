// clock.js: the film's clock in seconds. One turn of the film is LENGTH; its last frame is its first. Sound, picture and words all read this table.
export const LENGTH = 130;
export const BEATS = {
  dark:    [0, 2],        // black
  pixel:   [2, 6],        // one pixel, far away, in the middle of nothing
  closer:  [6, 14],       // we go to it; white opens into red, green, blue
  threads: [14, 30],      // light running through the glass among the threads; the lamp drifts
  pattern: [30, 40],      // pull back: a whole glove, lying flat
  depth:   [40, 54],      // one more number: it fills, curls, becomes a hand (skin from 46)
  alone:   [54, 58],      // the hand, lit by the one pixel. Hard shadows
  rule:    [58, 72],      // what the screen shows, lights. Passes at PASS below
  alive:   [66, 82],      // the hand moves; the picture holds
  side:    [82, 106],     // walk round: the photograph is a sheet of light. 94..98 from behind, against the lamp
  pearl:   [106, 116],    // the picture is in the pearl
  dive:    [116, 128],    // a digital zoom into that highlight: squares, one square, three lamps
  end:     [128, 130],    // one pixel, black. = 0
};
export const PASS = [58, 60.4, 62.4, 64, 65.3, 66.4, 67.3, 68, 68.6, 69.1, 69.5, 69.9, 70.2, 70.5, 70.8, 71];     // the moments at which the picture becomes the lamp, ever faster, then continuously
