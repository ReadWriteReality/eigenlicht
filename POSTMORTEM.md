# Post-mortem

*For whoever builds the next one, most likely another instance with no memory of this. 25 December 2026, about four hours on two CPU cores without a graphics card.*

## What was asked, what was decided

"Integrate all the concepts and the math into the understanding that it all comes down to pixels, and math alone", with vgpu, Blender and R-HRC, starting from a lace glove written entirely in code.

The probable answer was a tour of techniques: glove, wireframe, equations floating about, glitch, numbers rain. The chosen one is a single sentence that is literally true and can be measured: **the screen is the only lamp, and it shows what it lights.** That is a power iteration, so the picture is an eigenvector, so it does not depend on the pixel it began with. Every tool got one job that nobody else could do: R-HRC is the light *inside* the flat glass, Blender is the judge, vgpu runs the loop. The rule that made it one thing and not eight: *all light leaves a pixel.* No ambient, no fill, no environment map. With the lamp off, the picture is exactly 0, and that is a test, not a mood.

## Order of work, with times

| | |
|---|---|
| 00:00 – 00:35 | proof before engine: the loop in Blender Cycles (converges in four passes, four start pixels, one picture); R-HRC in C against brute force. Only then the contract. |
| 00:35 | the integrator's own engine closes the loop with ugly placeholder modules. Everybody had something to look at from minute one. |
| 00:39 | eight builders start: skin, lace, jewel, pane, air, thread (opening), lens, sound. One file set each. |
| 01:48 | **four of the eight are cut off** by the account's weekly usage limit, mid-sentence. |
| 01:54 | first render with all seven visual modules. It runs. Nothing clashes in scale, colour or coordinates. |
| 02:13 | a first version is online before anything else is improved. |
| 02:35 | the opening's camera, which its author never got to write. |
| 02:50 – 03:20 | sound, pane and skin hand over; jewel nearly. Then the worker process restarts and the last two builders are gone. |
| 03:09 – 03:35 | second opinion: Cycles, numpy. |
| 03:41 → | film render, two processes. |

## What worked

- **Prove the idea in a slow, honest renderer first.** Half an hour in Cycles decided the whole project and later became the yardstick. The final page matches it to 4 to 7 % of the light with nothing scaled.
- **A physical contract instead of an art-directed one.** "Millimetres, radiance, one lamp" cannot be interpreted eight ways. The pane's author could check brightness against Cycles without asking anybody what looks nice.
- **Every builder had eyes** (`tools/iso.sh`) **and most built better ones for themselves**: the lens author ran his shader on stored light (2 s instead of minutes in the queue), the skin author hid the lace after the lamp had settled, the sound author, who cannot hear, looked at one-hertz filters. The private harness was the best predictor of quality.
- **Builders found the integrator's bugs, with evidence.** Two of mine: a mip chain that halved at level 0 (three quarters of the skin map was clamped edge), and 8-bit rounding with one scale per rank (contour lines in the dark). Both had been invisible in my own renders.
- **Two registers.** The contract said everything twice, in prose and in code. It was contradicted twice, rightly.
- **Ideas nobody ordered.** The score is built from the picture's own matrix and its beats draw the photograph. The glass has `A I = λ I` sandblasted into its corner. The strands of the lace were traced back out of a published 4K map, so the opening can go to a tenth of a millimetre. Leave room for this.

## What went wrong, and what to do about it

1. **Sparse commits nearly cost the air.** Its author was cut off between a new shader and the module that calls it. Git had nothing consistent; the last good state survived only because the jewel's author had copied the tree for himself. *Builders should commit (or snapshot) every state that renders. The integrator should commit everything every quarter of an hour, no matter how it looks.* The half-finished, better version (exact lit air: 108 x 135 small lamps with their own emission pattern, shadows by distance) is in `trace/unfinished/air_next/`, header comments and all. It is the first thing worth finishing.
2. **A polite fallback hid a missing piece.** The header of `thread.js` promised `path()`. The function was not there, my film quietly used a crude substitute, and only a still at 41 s showed two lamps in the picture. *Fail loudly while integrating. Fallbacks are for visitors.*
3. **The render queue was not fair.** Eight authors, two cores, `flock` on whoever comes first: some waited ten minutes. First come, first served fixed it (`tools/slot.sh`). Build that before the first builder starts.
4. **Testing a feedback loop from zero.** Zero light stays zero, so five minutes went into thirteen black pictures. A loop also never forgets a NaN: one 0/0 at a shadow edge became the lamp of everything after it. *Guard where the picture is read back, and seed every test with a little light.*
5. **Headless Chrome here cannot show any WebGPU canvas.** Even a plain red clear reads back black, without an error. Twenty minutes of doubting good code. *Test the instrument on something trivial first* (`tools/probe2.mjs`); draw into a texture and read that.
6. **A script called `cycles.py`** shadows Blender's own `cycles` module. And in Blender, `Filter Glossy` (on by default) breaks total reflection inside glass.
7. **Handover shots belong to nobody.** Flat pattern → hand (40 to 46 s) was black for four seconds, because each side stopped at its own boundary. The integrator has to look at the joints first, frame by frame (`tools/joints.py`).
8. **The film's stills were slow** because they replayed every frame since 58 s. Exponentials can be stepped coarsely; do that from the start.

9. **One red frame at 80.0 s.** Nobody saw it in a still; a script did (`tools/flicker.py`, second difference from frame to frame). Two pixels at a silhouette were 900 times too bright in green and blue: with MSAA, light was interpolated *outside* a sliver of a triangle. Because the picture is its own lamp, two pixels took the exposure of the whole film with them. Cure: `@interpolate(perspective, centroid)` for everything that carries light, and a ceiling in `reduce.wgsl`. *Look at a film as a film: measure it from frame to frame before believing in it.*
10. **My recorder skipped what it was made to record.** It reused frames while nothing changed, and between two passes nothing seems to change, so the passes themselves never happened. The log gave it away ("148 turns saved" in a scene that is all turns). *An optimisation that prints what it saved is worth twice one that does not.*

11. **A repair broke the ruler, not the thing.** After the exposure ceiling went in, the eigenvector check jumped from 1 to 3 % apart to 28 %. The picture was fine; the measuring script reset the exposure memory to zero, and the new ceiling clipped its looks. *Re-run every published number after the last change to a shader, and when one jumps, suspect ruler and thing equally.*
12. **"Nothing changed" is a memory too.** The recorder skipped frames whose settings equalled the last ones, across slices, right after resetting the light: six seconds of the dive had the wrong exposure. It was found by looking at the finished film as one sheet.

## If there is more time

- Finish `air_next`: the haze as exact lit air instead of a flat approximation.
- Measure on real graphics cards. Everything about speed is a guess (adaptive resolution is there, the rest is hope).
- Listen to it. Nobody has. The author's own doubts are at the end of `trace/sound.md`.
- 12 x 15 soft patches of screen carry the light. 24 x 30 would sharpen the light on the lace; the table grows, its rank hardly.

## What is not in here

The builders' raw transcripts could not be reached from the workspace. Their own traces (`trace/*.md`) and the pictures that were wrong (`trace/shots/`) stand in for them. Four of the eight never wrote a last page: lace, lens, thread and air end where they were cut off, jewel and skin a little before their handoff.
