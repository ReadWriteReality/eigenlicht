# sound: a chord that is the photograph

I cannot hear. Everything below was decided by arithmetic and checked by looking: spectrograms, loudness curves, filters one hertz wide. Where only an ear can judge, it says so (last section).

## 1 · Why a room alone will not do

The brief: pass a tone again and again through the same resonant room (Lucier) and the same chord remains, whatever you began with. True for speech, **false for a tone**. A room is linear and does not
change, so in frequencies it is a *diagonal* matrix: it can make a sine louder or softer, never turn it into another one. Every frequency is its own eigenvector. Start with E and you end with E.

The picture forgets its first pixel because its matrix is *not* diagonal: light sent from one place comes back to every place, all numbers positive, one dominant eigenvector (Perron, Frobenius). So the
sound does not get a room of its own. **It gets the picture's.**

- `tools/sound_room.mjs` lights each of the 180 places of the glass in the running engine, looks, and writes down what comes back to all 180. 3 colours x 180 x 180 numbers. (102 s, software renderer.)
- Second eigenvalue / first: **0.707** in all three colours. Of the difference between two pictures 71 % is left after a pass, half after two.
- A place of the glass is a tone. Its **row is a string** (15), its **column a tenth of a hertz of detuning** per sub-lamp, and its place in the stereo picture. **Light power is sound power.** So the chord is the
  photograph, read from the forearm (low, left) to the fingertips (high, right).

| pass | 0 | 1 | 2 | 4 | 8 | 16 |
| --- | --- | --- | --- | --- | --- | --- |
| picture, first pixel (−52, 26) against (60, 80) | 1 | .791 | .512 | .231 | .054 | .0033 |
| **sound**, the same two | 1 | .851 | .450 | .168 | .041 | .0051 |
| picture, against (−70, −100) | 1 | .736 | .505 | .268 | .073 | .0048 |
| **sound** | 1 | .760 | .431 | .170 | .045 | .0075 |
| second eigenvalue to the power k | 1 | .707 | .500 | .250 | .063 | .0039 |

1 = nothing in common, 0 = the same. Half the L1 distance; for the sound, of the power spectra of what is rendered (12 cent bands). `tools/sound_two.py`. *These numbers may be shown in the piece.*

How long may the first tone last? First I gave it 42 % of every pass (a microphone hears the loudspeaker too). That was my taste, dressed up. Now the second eigenvalue decides: the first tone keeps the share .707^k.
**The sound remembers its first tone exactly as long as the picture remembers its first pixel.**

## 2 · The strings

Just intonation on 440/36 = 12.222 Hz. Top row to bottom row, multiples 96 72 54 48 36 27 24 21 18 14 12 9 6 4.5 3:

`D6 A5 E5 D5 A4 E4 D4 C4 A3 F3 D3 A2 D2 A1 D1` (1173 … 36.7 Hz): D minor with a ninth, F and C a third of a semitone low (7/6, 7/4), without beats.

What the intervals mean, and the score keeps to it:

- **Fifths are directions.** E = the point, A = across, D = up, **G = depth**. The pixel is E. The threads know A, D, E. The flat pattern is A, D, E. "One more number" is one more fifth: G.
  *There is no G in the photograph.* It is flat. When the camera walks round, G comes in underneath: what was there all along.
- **The seventh harmonic (F, C) is skin.** Silent until 45 s, when the hand gets some.
- **The fifth harmonic (F sharp) is white light opened.** The three lamps stand 36.67 Hz apart at their widest: D, E, F sharp. That distance *is* D1, the root of the chord that comes later.

The first pixel's E is the ninth of the final chord, never its root: one can hear that it was swallowed, not harmonised. The dive ends on the row where the pearl's highlight lies, and that is D: the ninth resolves. Nobody planned it, `diveAt` did.

## 3 · Nothing moves, and the hand is drawn

The standing chord has no envelopes. 540 steady tones, 0.1 Hz apart along each row, with phases π u²/36. They beat, and the beats have the shape of the row: the Fresnel transform of a line of the picture
returns to the line. In a test the loudness of the strings follows the photograph with r = .96 (`shots/sound_scan_idea.webp`). It is a hologram.

- Several scan lines at once (phases x 3) = the chord *stands*, loudness steady to a few dB. One line = the chord *is drawn*, forearm to fingertips. LINES goes 3 → 1 between 66 and 76 s: it comes into focus.
- The spacing is multiplied by how wide the picture looks. So when the camera walks round (82 s) the drawing slows, **stands still at the edge (94.0 s)**, and from behind **runs backwards** (spacing negative), until 103.2.
  None of that is composed. It is what the rule does when the camera does that.
- Measured in the *finished WAV* (`tools/sound_holo.py`, `shots/sound_drawn_by_beats.webp`): r = .71 while it is drawn, .80 while it slows, .71 backwards.

## 4 · The form

| s | beat | sound |
| --- | --- | --- |
| 0 – 2 | dark | nothing |
| 2 | pixel | one tick, exactly one sample. Then E 330 Hz, a sine, dry, where the pixel is |
| 6 – 16 | closer | three tones part (0.1 → 36.7 Hz): slow beats, tremolo, hum, then D E F♯ left, middle, right |
| 9 – 37 | threads | the walls of the net round the lamp, from `data/thread.json`, along the lamp's own path. Direction = note (A D E), length = a few cents, light = loudness. 7 strings at 14 s (one cell fills the frame), 65 at 28 s, 593 in all. A thread over the lamps darkens red, green, blue in turn |
| 30.9 – 38.7 | pattern | the frame opens over the rows of the glass: D4/A3, A4/D3, D5/A2, E5/D2, A5/A1, D6/D1. Outwards, faster, dry, mono |
| 40 – 54 | depth | A3, D3, G2, G1, one after another, bowed. The copies of each string move apart: that is the width. F and C at 45.5 |
| 54 – 57.9 | alone | E, now in a room. Almost nothing |
| 58 … 71 | rule | 16 pushes at PASS. Each multiplies by the matrix. Pass 1 rolls outwards from E: light reaches the far rows later. The crescendo is only that the pushes come faster than they fade |
| 71 – 82 | alive | the chord stands, then is drawn once. The hand moves: the top notes come and go with the fingers (up to 12 dB) |
| 82 – 94 | side | the drawing slows, narrows and freezes. G from 86 s |
| 94 – 103 | behind | backwards, muffled (lace), G on top of its loudness at 99 |
| 106.6 – 116.6 | pearl | the same chord four times smaller (two octaves up, four times faster) and mirrored, dry, in the middle. Rows that leave the frame fall silent |
| 116.6 – 121 | dive | rows leave, E last but one. What is left is held at 32, 16, 8, 4 samples per period of D: octaves of D, so even the aliases are in tune |
| 121 | squares | 2 samples a period = a square wave, when the picture turns to squares. Then an octave down for every doubling |
| 124 – 126.9 | | its edges, one by one, left, middle, right: 16, 8, 4, 2, **1**. The last is one sample |
| 127 – 130 | end | nothing |

Mastered: −20.0 LUFS, LRA 11.9, true peak −3.4 dBTP (mp3 −4.0). Last/first 50 ms: −121/−122 dB. Jumps above 9 kHz: only the 32 ticks that are meant.

## 5 · What went wrong, in order

1. **v1** (`sound_v1.png`): passes at −40 LUFS in the middle of a crescendo; the scan crossed the middle at 82 s instead of 77 (phase reference).
2. **Everything was a wash and I could not see it** until I drew the loudness of every voice alone (`sound_v3_room_too_loud.png`): the room was 6–10 dB *above* the instruments. I had normalised its impulse response over 0–24 kHz, its energy is below 2 kHz. *Meter every voice, not the mix.*
3. Three times I judged an old picture, because the renderer had crashed and the drawing script had not noticed. `set -euo pipefail`, and delete the picture first.
4. Passes drowned in the chord's own beating. The film had the answer: the hand stands still until 66 s, so the scan does too.
5. `depth` had 11 ms between the ears. In mono that cancels G1 almost completely. Width now comes from copies that drift apart.
6. An open fifth where a minor third should be: every string here is a multiple of D1, so all overtones of the low strings fall on A and D. An overtone now steps back (−13 dB) where another string has that very note. This also raised the hologram from .5 to .7.
7. Pitch from a thread's *length* gave one single note: under the lamp the net is regular. Direction gives three.
8. Live oscillators cannot be phased by starting them a little later (Chrome: a quarter turn off, beats at double speed). The phase now sits in the PeriodicWave. Browser against score: 0.07 dB median.
9. The context opened at 44.1 kHz, so the prepared room was computed again inside the click (130 ms). It asks for 48 kHz now.

## 6 · Files

`tools/sound_build.sh` makes everything again (four minutes); `--room` measures the matrix again first. Order: `sound_room.mjs` → `sound_pack.py` → `sound_film.mjs` (samples film.js 20 x a second, starts a small engine for the lamp's path) → `sound_render.py` (with `sound_threads.py`) → `sound_pack.py`.
Look: `sound_look.py`, `sound_holo.py`, `sound_two.py`; the browser: `sound_test.mjs`, then `sound_test.py`.

**`data/score.mp3` has no first tone in it.** The page plays that live, from the score's own curves, at the pitch of the pixel that was touched: another pixel, another first tone, the same chord (distance to the E version: .999 at 55 s, .75 at 58, .25 at 64, .05 at 70, .002 at 73). For a video use **`work/score.wav`** (or `work/score_full.mp3`), which has it.

## 7 · What I could not determine

Whether it is beautiful. More precisely: whether the hum at 12–17 s (three sines 36.7 Hz apart, near the worst roughness there is) is dangerous or merely unpleasant; whether the low septimal F and C sound dark or out of tune to someone who does not expect them;
whether the bow noise reads as breath or as hiss; whether 4 s of true silence at the end feels like an ending or like a fault. If one thing has to be turned down, it is the first: `sound_render.py`, `pixel()`, the `.28+.55*` in the line that sets the side lamps.
