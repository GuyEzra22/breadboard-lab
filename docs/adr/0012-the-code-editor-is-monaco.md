# The code editor is Monaco, and Clang is its language server

Code is written in Monaco, the editor inside VS Code. The person asked for the feel of a professional editor, and this is the real one: the same keys, search, folding, multiple cursors and command list. CodeMirror is much smaller (about 0.5 MB instead of 4 MB), but every one of those things would have to be rebuilt to match. Monaco loads only when someone opens the code, so the app starts as fast as before.

Monaco colors C++ but doesn't understand it. VS Code uses a separate language server for that, and none of them runs in a browser. The app already has Clang ([0011](0011-clang-runs-in-the-browser.md)), so it asks Clang itself: for mistakes while the person types, for completions and for parameters. The answers are always those of the compiler that builds the program. Reading `Arduino.h` takes more than a second, so the worker compiles it once and keeps it. After that, an answer takes about 0.1 seconds.

"Go to definition", the outline and the colors of functions use a simple search through the text (`src/code/symbols.ts`). Clang could do this better, but not in a form that is quick to read. Names inside a function aren't found this way.
