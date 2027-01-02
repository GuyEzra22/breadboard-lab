# Breadboard Lab

A local 3D breadboard simulator with the parts one person really owns. The user is a software developer and a complete beginner in electronics.

## Rules

- **App text** uses simple words, US spelling, and says what to do next. Explain an electronics word the first time it appears.
- **Electrical values** (pinouts, voltages, limits) come from a datasheet. When you can't confirm one, put it in the part's `info.check`, which the app shows as "Check your part".
- **Honesty**: a part without a model says it isn't simulated. When the solver finds no answer, the app says so and shows no numbers.
- **Layers**: `src/board` and `src/sim` are plain logic with unit tests. `src/code` compiles and runs sketches, and knows nothing of the UI. three.js stays in `src/view`, and the DOM in `src/ui`.
- **A new part** is new files only: see "Adding a part" in `README.md`. If core code has to change for it, that is a design question to raise first.
- **Comments** give the reason behind a line or explain electronics. Names carry the rest.

## Phases

Phases 1 (building), 2 (simulation), 3 (diode, transistor, potentiometer, sensors, buzzers, RGB LED) and 4 (capacitors, 4N35, 74HC595, a form for adding your own part) are done. Stop after each phase, so the user can try it.

- **Now**: code for the XIAO ESP32S3, in Arduino C++. Done: the board, upload, the code editor, inputs, dimming, the Serial Monitor, the MPU6050 over I2C, and the 2.0" screen over SPI. Next: the MAX98357A, then the INMP441 (I2S), one pull request each. After that: a button that saves the sketch as `.ino`, and the same sketch on the real board.
- **Later**: Raspberry Pi Pico, STM32. Keep room for them in the design.

A part that waits for its phase has `comingIn` in its file.

## Workflow

- One branch and one pull request per change. The user reviews before every commit. They also push, open and merge: give them the commands and the pull request text.
- Big work follows the mattpocock skills: grill, spec, tickets, then build with tests first. For a single part, a short grill is enough.
- `npm run check` passes before every commit. For anything visible, also try it in the running app.
- The repository is public. Keep personal details out of files and commits.

## Gotchas

- Lint with oxlint. typescript-eslint doesn't support TypeScript 7 yet.
- In code, "board" is the breadboard. A part that runs sketches is a `controller`. `src/code/core/` keeps the names and values of Espressif's Arduino core 3.
- `src/code/libraries/Adafruit_*` are copies. Leave them as they are, so that a sketch works the same on the real board. Skip them in code reviews: read them only to see how our code is called, and report nothing in them.
- `window.bblText` (dev only) is the open text editor.
- The production build differs from `npm run dev`: the compiler is packed and the libraries are compiled ahead (ADR 0016). After a change in `src/code` or `build/`, also try `npm run build` and `npx vite preview`.
- Every file in `src/parts/kit`, `src/view/shapes` and `src/sim/models` counts as a part, a shape or a model. What two of them share lives one folder up, like `module-board.ts`.
- Units in the code are hole pitches: 1 = 2.54 mm. x runs along the board, z points to the front.
- `window.bbl` (dev only) holds `app`, `scene` and `act` for browser checks. `bbl.scene.screenOf('a15')` gives a hole's place on the screen.

## Agent skills

### Issue tracker

Local files in `.scratch/`, which git ignores. Nothing goes to GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.
