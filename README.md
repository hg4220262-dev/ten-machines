# Ten Machines

A simulation of ten robots, each with one job, breaking into a guarded base. Based on "AI Army Robots Explained" by Aegis Prime on YouTube (December 2026). The code, the machines and the drawing are original.

Live: <https://hg4220262-dev.github.io/ten-machines/>. Notes: <https://shotaronoda.com/writing/ten-machines/>.

## The robots

| | robot | job |
|---|---|---|
| 1 | scout | finds targets for the others |
| 2 | diver | drops the bridge from under water |
| 3 | sapper | ploughs through the mines |
| 4 | shield | takes the fire |
| 5 | lurker | ambushes the armoured cars |
| 6 | climber | carries a launcher up the wall |
| 7 | gunner | heavy gun, one belt |
| 8 | mechanic | swaps broken parts |
| 9 | walker | gates and doors |
| 10 | small one | no weapon |

They cross a minefield, a canal and 65 m of open ground to a walled base with a gun tower, two armoured cars, a mortar and about forty guards. The night is won when the small one has been at the console for four seconds. After 150 seconds the base is reinforced.

## The physics

There are no hit rolls. Every round is a body with mass, speed, drag and gravity, and it flies until it meets something.

- Rounds are swept through their exact path under drag, sixty steps a second, against every machine, guard, wall and barrier.
- On armour a round goes through, breaks up or glances off, by De Marre's formula and the angle it strikes at. One that goes through damages the parts along its line.
- Machines are rigid bodies. Rounds, recoil, blasts and collisions push and spin them; friction brings them to rest.
- Blasts follow Sadovsky's formulas for pressure and impulse, and throw fragments that fly as rounds of their own.
- Barriers can be shot to pieces or shoved aside. Craters are cover.

The formulas are in [MATH.md](MATH.md), with a comparison against exact answers.

## Running it

No build step and no dependencies. Browsers will not load ES modules from `file://`, so serve the folder:

```
python3 -m http.server
```

and open <http://localhost:8000>.

`node ten.mjs` plays 200 nights with all ten and with each one left out, then the physics checks. It uses up to eight cores and takes a few minutes. Full output in [ten.txt](ten.txt).

```
all ten                 122   61%
without the scout        89   45%
without the diver        63   32%
without the sapper        0    0%
without the shield       31   16%
without the lurker       18    9%
without the climber      64   32%
without the gunner       83   42%
without the mechanic     78   39%
without the walker      110   55%
without the small one     0    0%
walker and climber out    0    0%
```

## Files

- `physics.js`: rounds, armour, blasts, rigid bodies.
- `sim.js`: the battle. No drawing; runs in Node or a browser. Night *n* uses seed *n* (mulberry32), so results are reproducible.
- `draw.js`: the picture. It has its own random numbers, so drawing never changes a battle.
- `main.js`: the page.
- `ten.mjs`: the table and the checks.
- `MATH.md`: the formulas.

The machines' numbers (armour, weight, what it takes to wreck one) are at the top of `sim.js`. They are made up.

## Licence

Code: MIT (`LICENSE`). Fonts: EB Garamond and Courier Prime, SIL Open Font Licence (`fonts/`).
