// Lets the buzzers on the board be heard.
import type { App } from './app';

export function buzzers(app: App) {
  let clicked = new Set<string>();

  function update() {
    const readings = [...app.sim.readings];
    const idsWith = (sound: string) =>
      new Set(readings.filter(([, reading]) => reading.sound === sound).map(([id]) => id));

    // A tab in the background must not keep beeping.
    app.sound.beep(idsWith('beep').size > 0 && !document.hidden);

    const clicking = idsWith('click');
    const isSame = clicking.size === clicked.size && [...clicking].every(id => clicked.has(id));
    if (!isSame) app.sound.play('click');
    clicked = clicking;
  }
  app.onReadings(update);
  document.addEventListener('visibilitychange', update);
  // Browsers allow no sound before the first click or key, so a saved circuit starts beeping then.
  addEventListener('pointerdown', update, { once: true });
  addEventListener('keydown', update, { once: true });
}
