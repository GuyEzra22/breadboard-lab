# Each moment continues from the last one

Capacitors made time matter, so the app keeps the last solution and solves the next moment from there, in steps of at most 4 ms. Solving every moment from scratch would be simpler, but a circuit with transistors can have more than one valid answer. The blinking lights then fell back to the same side every time. If going on from the last solution leads nowhere, the solver tries a fresh start with the same charges.

Time only runs while a capacitor's charge changes, and it isn't saved: every circuit opens with empty capacitors. Events much faster than 4 ms are not shown exactly.
