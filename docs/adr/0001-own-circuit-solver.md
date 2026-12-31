# Our own circuit solver

The simulation solves circuits with our own nodal analysis and Newton steps (`src/sim/solver.ts`) instead of a library or a SPICE build. Circuits here have a handful of parts, and we need things SPICE does not give: a clear "no stable answer", regulator states we can explain in simple words, and no large download. The cost is that every new kind of element is ours to write and test, as the transistor and the capacitor were.
