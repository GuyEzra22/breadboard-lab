import type { FindPart, Item } from '../board/circuit';
import type { Memory, PinState, PinStates, SteadyState } from './model';
import { bitsOnly, outputsOff, outputsOn } from './models/shift-register';
import { simulate, type Conditions, type Simulation } from './simulate';
import type { Solution } from './solver';

/** Too short for a capacitor to fill up, in seconds. */
const FIRST_INSTANT = 1e-9;
const FRESH_START: Solution = {
  ok: true,
  volts: new Map(),
  amps: new Map(),
  states: new Map(),
  charges: new Map(),
};

/** Says in plain words why an LED is dark. */
export function whyDark(
  items: Item[],
  find: FindPart,
  ledId: string,
  sim: Simulation,
  conditions: Conditions,
): string {
  const withModel = (model: string) => items.filter(item => find(item.part)?.sim?.model === model);

  const controllers = withModel('microcontroller');
  const running = controllers.filter(({ id }) => sim.readings.get(id)?.isPowered);
  const modules = withModel('power-module');
  if (!running.length && !modules.length)
    return controllers.length
      ? `The ${find(controllers[0]!.part)!.name} has no power. Plug in its USB cable.`
      : 'There’s no power on the board. Add the power supply module.';
  const isUnplugged = ({ id }: Item) => sim.readings.get(id)?.volts == null;
  const moduleReason = () => {
    if (modules.every(isUnplugged))
      return 'The power module has nothing plugged in. Add the 9V battery.';
    return modules.every(item => !item.props.on) ? 'The power module is switched off.' : null;
  };
  const withoutModule = modules.length ? moduleReason() : null;
  if (withoutModule && !running.length) return withoutModule;
  if ((sim.readings.get(ledId)?.volts ?? 0) < -0.5) return 'It’s backwards.';

  const chips = withModel('shift-register');
  const chipsWith = (memoryOf: (id: string) => Memory) =>
    new Map(chips.map(({ id }) => [id, memoryOf(id)]));
  const bitsNow = chipsWith(id => bitsOnly(sim.moment.memories.get(id) ?? {}));
  const allOn = chipsWith(() => outputsOn);
  const allOff = chipsWith(() => outputsOff);

  // Everything below is tried out on a fresh start. Only the chips keep their bits.
  const isLit = (changes: Conditions = {}, memories = bitsNow, tried = items) => {
    const before = { solution: FRESH_START, memories };
    const { readings } = simulate(tried, find, { ...conditions, before, ...changes });
    return !!readings.get(ledId)?.light;
  };
  const hasCapacitor = withModel('capacitor').length > 0;
  if (isLit())
    return hasCapacitor
      ? 'It lights up once the capacitor is full enough.'
      : 'A transistor in its path is switched off.';

  for (const { id, part } of running) {
    const { controller } = find(part)!;
    const now = conditions.pins?.get(id) ?? {};
    const legs = Object.keys(controller!.gpio);
    const isLitWith = (states: PinStates) =>
      isLit({ pins: new Map([...(conditions.pins ?? []), [id, { ...now, ...states }]]) });
    for (const state of ['high', 'low'] as const) {
      // One try with all pins first: most of the time, the code has nothing to do with it.
      if (!isLitWith(Object.fromEntries(legs.map(leg => [leg, state])))) continue;
      const leg = legs.find(leg => isLitWith({ [leg]: state }));
      if (leg) return pinText(leg, state, now[leg]);
    }
  }

  if (chips.some(({ id }) => sim.moment.memories.get(id)?.OE)) {
    const enabled = items.map(item =>
      chips.includes(item) ? withOutputsEnabled(item, find) : item,
    );
    if ([bitsNow, allOn, allOff].some(memories => isLit({}, memories, enabled)))
      return 'The outputs of the 74HC595 are switched off, because OE (leg 13) is at +. Connect it to −.';
  }
  if (chips.length && isLit({}, allOn)) return sendBit(1);
  if (chips.length && isLit({}, allOff)) return sendBit(0);

  // Would it light up if every button were pressed?
  const pressed = new Set(withModel('button').map(item => item.id));
  if (pressed.size && isLit({ pressed })) return 'Press the button to light it.';
  // And if every capacitor were empty?
  if (hasCapacitor && isLit({ pressed, seconds: FIRST_INSTANT }))
    return 'A full capacitor lets no current through, so the LED only flashes while the capacitor fills up. For a steady light, take the capacitor out of the LED’s path.';
  // With a running board next to it, the module only matters when it's what feeds this LED.
  if (withoutModule) {
    const powered = items.flatMap(item => {
      if (!modules.includes(item)) return [item];
      const on = { ...item, props: { ...item.props, on: true } };
      return isUnplugged(item) ? [on, batteryFor(item)] : [on];
    });
    if (isLit({ pressed }, bitsNow, powered)) return withoutModule;
  }
  return 'There isn’t a complete path from +, through the LED, to −.';
}

const batteryFor = ({ id }: Item): Item => ({
  id: `battery for ${id}`,
  part: 'battery-9v',
  holes: [`@${id}.in+`, `@${id}.in-`],
  rot: 0,
  props: { volts: 9 },
});

function pinText(leg: string, needed: SteadyState, now?: PinState): string {
  const value = needed.toUpperCase();
  if (typeof now === 'number')
    return `Your code switches ${leg} on and off very fast. The LED lights up while it’s ${value}.`;
  if (now === 'high' || now === 'low')
    return `Your code has ${leg} at ${now.toUpperCase()} now. The LED lights up at ${value}.`;
  return `Your code doesn’t switch ${leg} yet. Write pinMode(${leg}, OUTPUT); in setup() and digitalWrite(${leg}, ${value}); in loop(), then press Upload.`;
}

const sendBit = (bit: 0 | 1) =>
  `The 74HC595 keeps it off. Send it a ${bit} for this LED, then make RCLK (leg 12) go to +.`;

/** The same chip, as if its OE leg were joined to its GND leg. */
function withOutputsEnabled(chip: Item, find: FindPart): Item {
  const { pins } = find(chip.part)!;
  const ground = chip.holes[pins.findIndex(({ id }) => id === 'GND')]!;
  return { ...chip, holes: chip.holes.map((hole, i) => (pins[i]!.id === 'OE' ? ground : hole)) };
}
