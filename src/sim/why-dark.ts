import type { FindPart, Item } from '../board/circuit';
import { simulate, type Conditions, type Simulation } from './simulate';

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

  // Try it out: would it light up if every button were pressed?
  const pressed = new Set(withModel('button').map(item => item.id));
  if (pressed.size && simulate(items, find, { ...conditions, pressed }).readings.get(ledId)?.light)
    return 'Press the button to light it.';
  return 'There isn’t a complete path from +, through the LED, to −.';
}
