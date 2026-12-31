# Clang runs in the browser

The app compiles a sketch with Clang, a real C++ compiler, which runs in the browser as WebAssembly (`@yowasp/clang`). The result is WebAssembly too. It runs in a worker of its own, and `src/code/core/` gives it Arduino's functions with the names and values of Espressif's core.

An interpreter for a part of C++ would be much smaller, but it would refuse code that works on the real board. A compiler on a server is what most online simulators use, but this app works offline and has no server. Running the real ESP32-S3 machine code would need a simulator of the whole chip, and Espressif's own tools on every computer.

The price:

- The compiler is about 100 MB. It's only loaded when someone opens a board that has code.
- Programs run at the speed of the computer, not of the chip. `delay()`, `millis()` and `micros()` follow the bench's clock, and each call to the board counts as 1 microsecond.
- A program stops and waits inside its worker, so it shares memory with the app. Browsers only allow that with the two `Cross-Origin` headers in `vite.config.ts`. A server that hosts the built app must send them too.
- Libraries that talk to the chip itself won't work. The app needs its own version of each one.
