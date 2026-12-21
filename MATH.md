## The mathematics

Everything that decides a night is one of five random processes, and each is written out here as it is in `sim.js`. The numbers fed into them (the spread of each gun, how far a watcher sees, how many hits a robot takes) are guesses; the processes are not.

### Aimed fire

A round is aimed at the middle of its target and lands off it by a random amount. The sideways and up-and-down errors are taken to be independent and normal with the same standard deviation $\sigma$, so the round's distance $\rho$ from the aim point satisfies $\rho^2 = X^2 + Y^2$ with $X, Y \sim N(0, \sigma^2)$. Then $\rho^2/\sigma^2$ is $\chi^2$ with two degrees of freedom, which is exponential with mean 2, and $\rho$ is Rayleigh:

$$P(\rho \le r) = 1 - e^{-r^2 / 2\sigma^2}.$$

A target is a disc of radius $r$ (0.25 m for the small one, 0.4 m for a guard, 0.9 m for the shield's plate). Cover leaves a fraction $f$ of it showing, a quarter in a crater and about a third behind the parapet, and a disc of the same area has radius $r\sqrt f$. So

$$P_{\text{hit}} = 1 - \exp\left(-\frac{f r^2}{2\sigma^2}\right), \qquad \sigma^2 = (\theta\, d\, m)^2 + (\kappa v)^2 .$$

$\theta$ is the gun's spread in radians, so at range $d$ the aim wanders by $\theta d$; $m$ is 2 when the shooter is itself under fire and 1 otherwise; and a target moving at $v$ m/s adds an error of $\kappa v$ from leading it, with $\kappa = 0.4$ s. The two sources are independent, so their variances add. A guard's rifle ($\theta = 6$ mrad) at 100 m against a standing robot of radius 0.5 m hits with $1 - e^{-0.25/0.72} = 0.29$; against the same robot down in a crater, with $0.08$.

### The shield's plate

A round aimed at a robot behind the shield passes the shield at distance $D$ from the gun, where its sideways error is normal with standard deviation $s = \theta m D$. The plate is $2w = 2.8$ m wide and its middle is offset $o$ from the line of fire, so it stops the round with probability

$$P_{\text{block}} = \Phi\left(\frac{w - o}{s}\right) - \Phi\left(\frac{-w - o}{s}\right),$$

with $\Phi$ the standard normal distribution function (computed from $\operatorname{erf}$, by Abramowitz and Stegun 7.1.26). A round that strikes the plate within 75° of square on is turned four times in five.

### Firing

A gun firing at rate $\lambda$ rounds a second puts $N \sim \mathrm{Poisson}(\lambda\,\Delta t)$ rounds into a step of $\Delta t = 0.2$ s. Each hits on its own with probability $p$, and a thinned Poisson process is Poisson, so the hits are $\mathrm{Poisson}(\lambda p\,\Delta t)$. One gun that keeps hitting with $p$ brings down a target that can take $h$ hits after a time with the $\mathrm{Gamma}(h, \lambda p)$ distribution, whose mean is $h / \lambda p$. A hit falls on the body, the legs or the tool with probabilities 0.62, 0.23 and 0.15; a broken tool stops the robot doing its job until the mechanic swaps it, from one of four spares, in 8 s.

### Being seen

A watcher picks a robot out at a hazard rate that falls off with distance,

$$\lambda(d) = \lambda_0\, e^{-(d/R)^2}\, c_{\text{cover}}\, c_{\text{still}},$$

with $\lambda_0 = 0.5$ a second, $R$ the watcher's sight (35 m for a guard at night, 60 m for the tower), $c_{\text{cover}} = 0.25$ in a crater and $c_{\text{still}} = 0.4$ for a robot that is not moving. A robot that is not yet seen is still unseen after time $T$ with probability $\exp(-\int_0^T \lambda\,dt)$, so in a step of length $\Delta t$ it is seen with $1 - e^{-\lambda \Delta t}$, which is exact while the hazard holds still over the step. After the alarm the base fires flares and every $R$ grows to 0.4 of the watcher's range. A robot that fires is seen for 3 s whatever the hazard says.

The climber uses the same formula before it goes up the wall. The sentries walk their rounds of the wall at 1.2 m/s, so their positions over the next minute are known, and the climber adds up

$$H = \sum_{\text{sentries}} \int_0^T \lambda\big(d_i(t)\big)\,dt$$

over its walk in and its 37 s on the wall, and sets off only when $1 - e^{-H} < 0.05$.

### Against Lanchester

In 1916 F. W. Lanchester wrote down what aimed fire does to two forces $A$ and $B$ that fire at each other, every survivor shooting and spreading its fire over the enemy's survivors:

$$\frac{dA}{dt} = -\beta B, \qquad \frac{dB}{dt} = -\alpha A, \qquad \alpha = \frac{\lambda_A\, p_A}{h_B}.$$

Here $\alpha$ is the rate at which one of $A$ kills $B$'s soldiers, and $\beta$ the same the other way. Then

$$\frac{d}{dt}\left(\alpha A^2 - \beta B^2\right) = 2\alpha A(-\beta B) - 2\beta B(-\alpha A) = 0,$$

so $\alpha A^2 - \beta B^2$ is fixed for the whole fight. If $\alpha A_0^2 > \beta B_0^2$ then $A$ wins with $A_f = \sqrt{A_0^2 - (\beta/\alpha) B_0^2}$ left. Solving the pair with $\gamma = \sqrt{\alpha\beta}$ gives $B(t) = B_0\cosh\gamma t - A_0\sqrt{\alpha/\beta}\,\sinh\gamma t$, which reaches zero at

$$T = \frac{1}{\gamma}\operatorname{artanh}\left(\frac{B_0}{A_0}\sqrt{\frac{\beta}{\alpha}}\right).$$

`firefight()` in `sim.js` plays exactly this fight with the shots above, and `ten.mjs` runs five of them 400 times each beside Lanchester's numbers, with one hit to kill. The simulation's fights last within about a second of the law's. Its winners come out a little worse off than the law says in four of the five, partly because two rounds in the same step can hit the same soldier, which the smooth law never allows. In the closest, thirty rifles against fifty guards, the law gives the guards the fight with 9.3 left; the simulation's guards end with 9.5 on average, but they lose the fight 46 times in 100, which is the difference between an average and a single fight. With robots that take forty hits the agreement is worse, because a wounded robot keeps firing at its full rate until it falls, where the law lets its fire fade.
