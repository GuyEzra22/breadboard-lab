# Breadboard Lab

Build circuits on a 3D breadboard and see how they behave: voltages, current, lit LEDs, and warnings in plain words when something would burn out.

![A 9V battery and power module feeding three LEDs of different brightness](docs/screenshot.png)

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

The browser opens by itself. After the install, everything works offline. Circuits are saved in your browser, so export the ones you want to keep.

## What is simulated

Power module, 9V battery and adapter, wires, resistors, capacitors, LEDs, diodes, the potentiometer, light and heat sensors, buzzers, the transistor, the 4N35 optocoupler, the 74HC595 shift register, push buttons and pin headers.

You can add your own resistors, LEDs and capacitors in the app, and they are simulated too. Any other part you add can be placed and wired, but not simulated.

## Commands

| Command          | What it does                                  |
| ---------------- | --------------------------------------------- |
| `npm run dev`    | Starts the app at http://localhost:5183       |
| `npm test`       | Runs the unit tests                           |
| `npm run check`  | Checks formatting, lint and types, then tests |
| `npm run format` | Formats all files                             |
| `npm run build`  | Builds the app into `dist/`                   |

## Where things are

| Folder       | What it holds                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `src/parts/` | What each part is. One file per part in `kit/`.                                                    |
| `src/board/` | Holes, placement rules, what is joined to what, undo, saving.                                      |
| `src/sim/`   | The simulation. `solver.ts` does the math, and `models/` has one file per kind of part.            |
| `src/view/`  | The 3D scene. Part shapes are in `shapes/`.                                                        |
| `src/ui/`    | Everything around the 3D scene. `tools/` has what the mouse does: carry a part, draw a wire, move. |
| `tests/`     | Unit tests.                                                                                        |
| `docs/adr/`  | Why the big decisions were made. The project's words are explained in [GLOSSARY.md](GLOSSARY.md).  |

## Adding a part

For one more resistor value, LED color or capacitor, use "Add your own part" in the app. A new kind of part needs code:

1. Add a file to `src/parts/kit/`. The fields are explained in `src/parts/types.ts`.
2. Set `shape.kind` to the name of a file in `src/view/shapes/`, or add a new shape there.
3. Set `sim.model` to the name of a file in `src/sim/models/`, or add a new model there. Without `sim`, the app says that the part isn't simulated.

New files are found on their own. Nothing else needs to change.

## License

[MIT](LICENSE)
