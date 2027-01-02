// Runs the compiler next to the app, so that the app doesn't stand still.
import { run, type ClangJob } from './run-clang';

// One at a time.
let last = Promise.resolve();
onmessage = ({ data }: MessageEvent<ClangJob & { number: number }>) => {
  last = last.then(async () => {
    postMessage({ number: data.number, ...(await run(data)) });
  });
};
