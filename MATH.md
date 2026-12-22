## The mathematics

Nobody rolls to hit. A gun scatters its rounds a little, and after that each round flies until it meets something. What follows is what the rounds and the machines obey, as it is in `physics.js`. The laws are standard ones. The numbers for the machines (armour, weight, what it takes to wreck one) are guesses.

### Flight

Air slows a round by an amount proportional to the square of its speed,

$$\frac{dv}{dt} = -k v^2, \qquad k = \frac{\rho\, C_d\, A}{2m},$$

with $\rho$ the density of air, $A$ the round's cross-section and $m$ its mass. This has an exact solution. After a time $t$ the round is going at $v/(1 + kvt)$ and has covered $\ln(1 + kvt)/k$ metres, so speed falls off with distance as $v = v_0 e^{-kx}$. The program uses these formulas directly at each step, sixty a second, and a round lands where the true path does however far it goes in one step. A rifle round crosses 14 m in a step, so everything along that stretch is tested, not only its end. Water is 800 times as dense as air, and $k$ grows with it, which is why the diver is safe under the canal.

### Scatter and aim

Each round leaves with its direction off by two independent normal angles of standard deviation $s$, one sideways and one up and down. At a range $d$ the share that strike a flat panel of half-width $a$ and half-height $b$ is

$$P = \operatorname{erf}\left(\frac{a}{\sqrt 2\, s d}\right)\operatorname{erf}\left(\frac{b}{\sqrt 2\, s d}\right).$$

The program never uses this formula to decide a hit. It is there to be checked against. The gun is pointed where the target will be when the round arrives, found by iterating on the time of flight, and raised by the $\tfrac12 g t^2$ the round will fall.

### Armour

De Marre's formula gives the speed a round of mass $m$ and calibre $D$ needs to get through a thickness $T$ of steel, struck at an angle $\theta$ from square on:

$$v_\ell = \frac{K D^{0.75}\, T^{0.7}}{\sqrt m\, \cos\theta}, \qquad K = 2400,$$

in kilograms and decimetres. A faster round goes through and comes out at $\sqrt{v^2 - v_\ell^2}$ (Recht and Ipson), and then spends its energy on whatever parts of the machine lie along its line. A slower one breaks up, or, past 55°, glances off with its speed along the plate mostly kept and its speed into the plate reversed and cut to about a third. The shield's two leaves are 27 mm thick and swept back so that fire from ahead meets them at 56°. At that angle a cannon round at 50 m gets through 17 mm.

### Pushing

A round that stops, or turns, gives up momentum. The impulse $\mathbf J = m(\mathbf v - \mathbf v')$ at a point $\mathbf r$ from the middle of a machine changes its velocity by $\mathbf J/M$ and its spin by $(\mathbf r \times \mathbf J)/I$. Two machines that touch exchange

$$J = \frac{-(1+e)\, v_n}{\dfrac1{M_1} + \dfrac1{M_2} + \dfrac{(\mathbf r_1 \times \mathbf n)^2}{I_1} + \dfrac{(\mathbf r_2 \times \mathbf n)^2}{I_2}}$$

along the line $\mathbf n$ between them, with $v_n$ the speed they close at and $e = 0.15$. A machine's tracks can hold it against a sideways shove only up to $\mu g$, so a hard enough one makes it slide.

### Blasts

Sadovsky's formulas give the peak pressure, in megapascals, and the impulse, in pascal-seconds, of $w$ kg of TNT at $r$ metres,

$$p = \frac{0.085}{z} + \frac{0.3}{z^2} + \frac{0.8}{z^3}, \qquad i = \frac{200\, w^{1/3}}{z}, \qquad z = \frac{r}{w^{1/3}},$$

and depend on distance only through $z$, which is Hopkinson's scaling. The impulse shoves each machine in proportion to the side it shows. Walls and barriers in the way cut both to a fifth. A shell also throws 26 fragments whose masses are drawn from an exponential distribution, as in Mott's theory, and each of them flies on as a round of its own.

### Against the exact answers

`ten.mjs` prints the comparison. A round stepped sixty times a second agrees with $v_0 e^{-kx}$ to the last digit printed at 400 m. Of 200,000 rounds flown one by one at a panel a metre square, the share that strike it agrees with the integral above to about a tenth of a percentage point from 25 to 200 m. In 20,000 collisions between random bodies the total momentum changes by no more than the rounding of the arithmetic, and none of them gains energy.
