// Lets time pass on the board while a capacitor fills up or empties, or code runs. Otherwise it stands still.
import type { App } from './app';

/** The browser stops calling while the tab is hidden. Time must not jump ahead after that. */
const LONGEST_FRAME = 0.05;

export function clock(app: App) {
  let frame = 0;
  let last = 0;

  function tick(now: number) {
    frame = 0;
    // A frame's time can be a little earlier than the click that came before it.
    const seconds = Math.min((now - last) / 1000, LONGEST_FRAME);
    if (seconds > 0) {
      app.passTime(seconds);
      last = now;
    }
    run();
  }
  function run() {
    if (frame || !(app.sim.isChanging || app.programs.isRunning)) return;
    frame = requestAnimationFrame(tick);
  }
  app.onChange(() => {
    if (!frame) last = performance.now();
    run();
  });
}
