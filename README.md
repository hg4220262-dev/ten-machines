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
| 8 | mechanic | swaps broken parts |
| 9 | walker | stairs and doors |
| 10 | small one | no weapon |

The base has 34 sensors, a river with a barred culvert, 160 mines, a gun tower, a wall, and a control building with stairs and a console, held by 14 guards: two sentries on the wall, four in the guardhouse, four in the building and a squad of four that comes out after the alarm, with four drones. The night is won when the small one reaches the console. After the alarm the base is reinforced in 10 minutes; dawn is at 30. Click a name in the key to leave that robot out.

## The combat

Every round is aimed and scattered. Hit chance comes from a circular normal spread (Rayleigh), with the spread set by each gun's accuracy in milliradians, the range, whether the shooter is under fire and how fast the target moves; cover shrinks how much of the target shows. Rounds are fired as a Poisson process. A hit lands on the body, the legs or the tool, and the mechanic swaps broken parts from four spares. The shield's plate stops rounds aimed past it with a probability from the normal distribution, and turns most that strike it square on. Watchers pick robots out at a hazard rate that falls off with distance, and the climber waits for the sentries until its integrated risk of being seen is under 5%. No two bodies stand closer than 6 m: robots, guards and the fallen all take up room, robots in the column step round a fallen one, and drones keep apart from each other. The derivations are in [MATH.md](MATH.md), along with a check of the firefights against Lanchester's square law.

## Running it

No build step and no dependencies. Browsers will not load ES modules from `file://`, so serve the folder:

```
python3 -m http.server
```

and open <http://localhost:8000>.

`node ten.mjs` runs 200 nights with all ten, with each one left out, with each pair left out, and with each one alone, then the Lanchester check (about fifteen minutes):

```
all ten                 117  59%
without the scout        15   8%
without the diver        10   5%
without the sapper       28  14%
without the shield      104  52%
without the lurker       38  19%
without the climber      19  10%
without the gunner       78  39%
without the mechanic    116  58%
without the walker       47  24%
without the small one     0   0%
```

Any one alone: 0 of 2000. Walker and climber left out together: 0. Walker and gunner together: 0. Full output in [ten.txt](ten.txt).

## Files

- `sim.js`: the simulation. No drawing; runs in Node or a browser. Night *n* uses seed *n* (mulberry32), so results are reproducible. `firefight()` and `lanchester()` are the check.
- `draw.js`: draws the plan. Strokes are jittered to look hand-drawn, seeded by position so they don't change between frames.
- `main.js`: the page.
- `ten.mjs`: the table above.
- `MATH.md`: the models and their derivations.

The parameters (gun spreads, sight ranges, hit points, the deadlines) are constants at the top of `sim.js` and in `ROSTER`. They are made up.

## Licence

Code: MIT (`LICENSE`). Fonts: EB Garamond and Courier Prime, SIL Open Font Licence (`fonts/`).
