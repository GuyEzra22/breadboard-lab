# Breadboard Lab

A 3D breadboard you can build circuits on. Runs on your own computer.

**Start:** run `npm install` once (needs internet), then `npm run dev`. It opens the browser. After the install it works offline.

**Tests:** `npm test`

## Where things are

| Folder           | What it holds                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/parts/kit/` | One file per part. New files are found automatically.                                                                         |
| `src/board/`     | Holes, what is joined to what, placement rules, the first-build guide, undo, saving. No 3D code.                              |
| `src/sim/`       | The simulation: `solver.ts` does the math, `models/` has one file per kind of part, `warnings.ts` finds mistakes. No 3D code. |
| `src/view/`      | The 3D scene. Part shapes are in `src/view/shapes/`.                                                                          |
| `src/ui/`        | The parts tray, details panel, guide, search, mouse and keyboard.                                                             |
| `tests/`         | Unit tests.                                                                                                                   |

## Adding a part

Add a file to `src/parts/kit/`. The fields are explained in `src/parts/types.ts`. If it needs a new 3D shape, add that to `src/view/shapes/` and use its file name as `shape.kind`. To simulate it, set `sim.model` to the name of a file in `src/sim/models/`, or add a new file there. Without `sim`, the app says the part isn't simulated. Nothing else needs to change.

## What is simulated

Power module, 9V battery and adapter, wires, resistors, single-color LEDs, push buttons and pin headers.

Not yet: diodes, transistor, potentiometer, sensors, buzzers and RGB LED (phase 3). Capacitors, 74HC595, 4N35 and your own parts (phase 4).
