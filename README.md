# Breadboard Lab

Build circuits on a 3D breadboard and see how they behave: voltages, current, lit LEDs, and warnings in plain words when something would burn out.

![A 9V battery and power module feeding three LEDs of different brightness](docs/screenshot.png)

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

The browser opens by itself. After the install, everything works offline. The C++ compiler and the code editor make that install about 190 MB bigger. Circuits are saved in your browser, so export the ones you want to keep.

## What is simulated

Power module, 9V battery and adapter, wires, resistors, capacitors, LEDs, diodes, the potentiometer, light and heat sensors, the MPU6050 motion sensor, a 2.0" color screen (ST7789), buzzers, the transistor, the 4N35 optocoupler, the 74HC595 shift register, push buttons, pin headers and the XIAO ESP32S3.

The XIAO runs real C++, written the Arduino way. Your code can switch pins, read buttons, measure knobs and sensors, dim LEDs, and send text to the Serial Monitor and back. It can also read the motion sensor and draw on the screen, with Adafruit's own libraries. For what isn’t there yet, like `tone` and `attachInterrupt`, the app says so. Open the example "Blink with code" to start, and then the other ones with code.

The code editor is the one from VS Code. It sits next to the bench or fills the window, and it has files, completion, live error checking, a formatter and seven color themes.

You can add your own resistors, LEDs and capacitors in the app, and they are simulated too. Any other part you add can be placed and wired, but not simulated.

## Commands

| Command          | What it does                                  |
| ---------------- | --------------------------------------------- |
| `npm run dev`    | Starts the app at http://localhost:5183       |
| `npm test`       | Runs the unit tests                           |
| `npm run check`  | Checks formatting, lint and types, then tests |
| `npm run format` | Formats all files                             |
| `npm run build`  | Builds the app into `dist/`                   |

## Putting it online

The app is only files, with no server or database behind it. To put it on [Vercel](https://vercel.com), import this repository there and keep the settings it suggests. `vercel.json` holds the headers the app needs, and another host has to send the same ones. Circuits are saved per address, so the ones from your own computer have to be exported and imported.

## Where things are

| Folder       | What it holds                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/parts/` | What each part is. One file per part in `kit/`.                                                                                |
| `src/board/` | Holes, placement rules, what is joined to what, undo, saving.                                                                  |
| `src/sim/`   | The simulation. `solver.ts` does the math, and `models/` has one file per kind of part.                                        |
| `src/code/`  | Compiles and runs the code for the XIAO. `core/` holds the Arduino functions it can use, and `libraries/` what it can include. |
| `src/view/`  | The 3D scene. Part shapes are in `shapes/`.                                                                                    |
| `src/ui/`    | Everything around the 3D scene. `tools/` has what the mouse does, and `ide/` the code editor.                                  |
| `build/`     | What `npm run build` adds: the packed compiler, the compiled libraries and the licenses.                                       |
| `tests/`     | Unit tests.                                                                                                                    |
| `docs/adr/`  | Why the big decisions were made. The project's words are explained in [GLOSSARY.md](GLOSSARY.md).                              |

## Adding a part

For one more resistor value, LED color or capacitor, use "Add your own part" in the app. A new kind of part needs code:

1. Add a file to `src/parts/kit/`. The fields are explained in `src/parts/types.ts`.
2. Set `shape.kind` to the name of a file in `src/view/shapes/`, or add a new shape there.
3. Set `sim.model` to the name of a file in `src/sim/models/`, or add a new model there. Without `sim`, the app says that the part isn't simulated.

For a chip that code talks to over I2C, the model also has an `i2c` part, as in `mpu6050.ts`. For one that gets its bytes over SPI, it is an `spi` part, as in `st7789.ts`. A part that feels motion sets `axes`, and the app then lets you pick up the whole board. To add an Arduino library, put its folder in `src/code/libraries/`.

New files are found on their own. Nothing else needs to change.

## License

[MIT](LICENSE). The C++ compiler ([@yowasp/clang](https://www.npmjs.com/package/@yowasp/clang)), the editor ([Monaco](https://github.com/microsoft/monaco-editor)) and the formatter ([clang-format](https://www.npmjs.com/package/@wasm-fmt/clang-format)) are installed by npm and have their own licenses. Adafruit's libraries are in `src/code/libraries/`, each with its license.
