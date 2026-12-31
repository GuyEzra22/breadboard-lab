import type { FindPart, Item } from '../board/circuit';
import { simulate, type Conditions, type Simulation } from './simulate';

/** Too short for a capacitor to fill up, in seconds. */
const FIRST_INSTANT = 1e-9;

/** Says in plain words why an LED is dark. */
export function whyDark(
  items: Item[],
  find: FindPart,
  ledId: string,
  sim: Simulation,
  conditions: Conditions,
): string {
  const withModel = (model: string) => items.filter(item => find(item.part)?.sim?.model === model);

  const modules = withModel('power-module');
  if (!modules.length) return 'There’s no power on the board. Add the power supply module.';
  if (modules.every(item => sim.readings.get(item.id)?.volts == null))
    return 'The power module has nothing plugged in. Add the 9V battery.';
  if (modules.every(item => !item.props.on)) return 'The power module is switched off.';
  if ((sim.readings.get(ledId)?.volts ?? 0) < -0.5) return 'It’s backwards.';

  const isLit = (changes: Conditions = {}) =>
    !!simulate(items, find, { ...conditions, ...changes }).readings.get(ledId)?.light;
  const hasCapacitor = withModel('capacitor').length > 0;
  if (isLit())
    return hasCapacitor
      ? 'It lights up once the capacitor is full enough.'
      : 'A transistor in its path is switched off.';

  // Try it out: would it light up if every button were pressed?
  const pressed = new Set(withModel('button').map(item => item.id));
  if (pressed.size && isLit({ pressed })) return 'Press the button to light it.';
  // And if every capacitor were empty?
  if (hasCapacitor && isLit({ pressed, seconds: FIRST_INSTANT }))
    return 'A full capacitor lets no current through, so the LED only flashes while the capacitor fills up. For a steady light, take the capacitor out of the LED’s path.';
  return 'There isn’t a complete path from +, through the LED, to −.';
}
