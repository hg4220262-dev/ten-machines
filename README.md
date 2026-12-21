# Ten Machines

A simulation of ten robots, each with one job, breaking into a guarded base. Based on "AI Army Robots Explained" by Aegis Prime on YouTube (December 2026).

Live: <https://hg4220262-dev.github.io/ten-machines/>. Notes: <https://shotaronoda.com/writing/ten-machines/>.

## The robots

| | robot | job |
|---|---|---|
| 1 | scout | finds a way through the sensors |
| 2 | diver | cuts the bars under water |
| 3 | sapper | lifts mines |
| 4 | shield | takes the fire |
| 5 | lurker | ambushes the patrol |
| 6 | climber | carries a launcher up the wall |
| 7 | gunner | 90 seconds of ammunition |
| 8 | mechanic | repairs the others |
| 9 | walker | stairs and doors |
| 10 | small one | no weapon |

The base has 34 sensors, a river with a barred culvert, 160 mines, a gun tower, a wall, and a building with stairs and a console. The night is won when the small one reaches the console. After the alarm the base is reinforced in 8 minutes; dawn is at 25 minutes. Click a name in the key to leave that robot out.

## Running it

No build step and no dependencies. Browsers will not load ES modules from `file://`, so serve the folder:

```
python3 -m http.server
```

and open <http://localhost:8000>.

`node ten.mjs` runs 200 nights with all ten, with each one left out, with each pair left out, and with each one alone (about 90 seconds):

```
all ten                 178  89%
without the scout        20  10%
without the diver        16   8%
without the sapper       45  23%
without the shield      150  75%
without the lurker       64  32%
without the climber      65  33%
without the gunner      162  81%
without the mechanic    172  86%
without the walker      172  86%
without the small one     0   0%
```

Any one alone: 0 of 2000. Walker and climber left out together: 0. Climber and gunner together: 0. Full output in [ten.txt](ten.txt).

## Files

- `sim.js`: the simulation. No drawing; runs in Node or a browser. Night *n* uses seed *n* (mulberry32), so results are reproducible.
- `draw.js`: draws the plan. Strokes are jittered to look hand-drawn, seeded by position so they don't change between frames.
- `main.js`: the page.
- `ten.mjs`: the table above.

The parameters (tower range and accuracy, the 8-minute deadline, each robot's speed and hit points) are constants at the top of `sim.js` and in `ROSTER`. They are made up.

## Licence

Code: MIT (`LICENSE`). Fonts: EB Garamond and Courier Prime, SIL Open Font Licence (`fonts/`).
