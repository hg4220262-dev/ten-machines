# Ten Machines

Ten machines, each built for one job, and one night to get the smallest of them, the one that carries nothing, to a console inside a guarded base. After "AI Army Robots Explained", a story by Aegis Prime on YouTube (2026).

Play it at <https://hg4220262-dev.github.io/ten-machines/>. The notes on it are at <https://shotaronoda.com/writing/ten-machines/>.

## The night

A treeline, 34 sensors in the grass, a river with a barred culvert under it, 160 mines, open ground with craters under a gun tower, a wall, and a building with stairs and a console at the top. The ten share one plan:

| | machine | job |
|---|---|---|
| 1 | scout | finds a way between the sensors |
| 2 | diver | cuts the bars of the culvert under water |
| 3 | sapper | lifts the mines out of one lane |
| 4 | shield | walks in front and takes the fire |
| 5 | lurker | waits in a crater for the patrol |
| 6 | climber | carries a launcher up the wall |
| 7 | gunner | has ninety seconds of ammunition |
| 8 | mechanic | mends the others |
| 9 | walker | can climb stairs and open doors |
| 10 | small one | carries nothing |

Once the alarm goes up, the base is reinforced in eight minutes. Dawn comes 25 minutes after dusk. On the page you can click any machine's name to leave it behind and play the night again.

## Running it

The page is plain HTML and ES modules with no build step and no dependencies. Browsers will not load modules from `file://`, so serve the folder:

```
python3 -m http.server
```

and open <http://localhost:8000>.

`node ten.mjs` plays 200 nights with the whole team, with each machine left out, with each pair left out, and with each machine alone. It takes about a minute and a half.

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

Any one of them alone wins 0 of 2,000. Some only show up in pairs. Without the walker and the climber together, or the climber and the gunner, the team wins none of the 200 nights. The full output is in [ten.txt](ten.txt).

## Files

- `sim.js`: the world, the plan and the dice. It does no drawing and runs the same in Node and in a browser. Night *n* is seed *n* (mulberry32), so a team's count never changes from run to run.
- `draw.js`: draws a night as a plan in pen and ink. Each stroke wobbles the way a hand does, and takes its wobble from where it is, so the drawing is the same every time.
- `main.js`: the page, with a caption saying what is happening, a key of the ten (click a name to leave that machine behind), and the 200-night tally.
- `ten.mjs`: the table above.

Every number that decides the outcome is a constant at the top of `sim.js` or in `ROSTER`: how far the tower sees, how often it hits, how long the alarm leaves, how many hits each machine can take. I made them up, and changing them changes the table.

## Licence

The code is under the MIT licence (see `LICENSE`). EB Garamond and Courier Prime are under the SIL Open Font Licence, with their licences in `fonts/`.
