# The build does the slow work

The app is a folder of files on a web host. There is no server of our own: the compiler, the circuits and the saved sketches all stay in the browser. Two things made the first upload slow there. The compiler is 104 MB, and Adafruit's libraries had to be compiled on each visitor's computer.

Now `npm run build` does both once. It packs the compiler with Brotli, to about 20 MB. It also compiles the libraries and puts the results in `prebuilt/`. The name of each result comes from everything that went into it, so a changed file never gets an old result. If one is missing, the browser compiles the library itself, as it does under `npm run dev`.

A compile service on a server would load even less. It would also cost money, need protection from misuse, and end the promise that everything works offline.

The price:

- The host has to send the headers in `vercel.json`. Without the first two, a program can't share memory with the bench and no code runs. Without `Content-Encoding`, the browser can't read the packed compiler. Another host needs the same headers.
- A build takes about 20 seconds.
