# Parts, shapes and models are found by folder

Every file in `src/parts/kit/`, `src/view/shapes/` and `src/sim/models/` is picked up on its own, and a part names its shape and model with a string. Adding a part doesn't touch core code, unless it needs a kind of element the solver doesn't have yet. This matters because the kit keeps growing (and the user will add parts from a form later). The cost is that a wrong name is not a compile error, so `tests/parts.test.ts` checks that every name exists.
