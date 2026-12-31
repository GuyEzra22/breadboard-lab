import {
  ampsText,
  voltsAcross,
  voltsText,
  WIRE_OHMS,
  type Model,
  type ModelWarning,
  type PartInput,
} from '../model';
import type { Element } from '../solver';

// Two AMS1117 regulators behind one switch.
// Datasheet: about 1.1V dropout, 5 mA for itself, current limit from 1.1A.
const DROPOUT_VOLTS = 1.1;
const LIMIT_AMPS = 1.1;
const IDLE_AMPS = 0.005;

// What the module's makers allow.
const MIN_INPUT_VOLTS = 6.5;
const MAX_INPUT_VOLTS = 12.2; // 12V, with a little room for rounding
const MAX_OUTPUT_AMPS = 0.7;
/** With nothing plugged in, a full capacitor on the board can still put a tiny voltage here. */
const UNPLUGGED_VOLTS = 0.01;

type Side = 'front' | 'back';
const PLUS_LEGS: Record<Side, [string, string]> = {
  front: ['F+1', 'F+2'],
  back: ['B+1', 'B+2'],
};
const MINUS_LEGS = ['F-1', 'F-2', 'B-1', 'B-2'];
const GROUND_PINS = ['G1', 'G2', 'G3', 'G4'];
const SOURCE_PIN: Record<string, string | undefined> = { '5': '5V-1', '3.3': '3V-1' };

const wire = (id: string, a: string, b: string): Element => ({
  id,
  kind: 'resistor',
  a,
  b,
  ohms: WIRE_OHMS,
});

const regulator = (id: string, part: PartInput, output: string, volts: number): Element => ({
  id,
  kind: 'regulator',
  input: part.leg('#switched'),
  output: part.leg(output),
  ground: part.leg('in-'),
  volts,
  dropout: DROPOUT_VOLTS,
  limit: LIMIT_AMPS,
  idle: IDLE_AMPS,
});

/** The + legs of one side, joined to the voltage picked with that side's jumper. */
function sideWires(part: PartInput, side: Side): Element[] {
  const [first, second] = PLUS_LEGS[side];
  const source = SOURCE_PIN[part.props[side] as string];
  if (!source) return [wire(`${side}-off`, part.leg(first), part.leg(second))];
  return [first, second].map(leg => wire(leg, part.leg(source), part.leg(leg)));
}

function describe(sideVolts: (side: Side) => string, live: boolean) {
  if (!live) return 'Switched off. Click its white button.';
  return `On. Front rails: ${sideVolts('front')}. Back rails: ${sideVolts('back')}.`;
}

const model: Model = {
  elements: part => [
    regulator('reg5', part, '5V-1', 5),
    regulator('reg3', part, '3V-1', 3.3),
    ...(part.props.on ? [wire('switch', part.leg('in+'), part.leg('#switched'))] : []),
    wire('5V', part.leg('5V-1'), part.leg('5V-2')),
    wire('3V', part.leg('3V-1'), part.leg('3V-2')),
    ...[...MINUS_LEGS, ...GROUND_PINS].map(id => wire(id, part.leg(id), part.leg('in-'))),
    ...sideWires(part, 'front'),
    ...sideWires(part, 'back'),
  ],
  flows: [
    ...[...PLUS_LEGS.front, ...PLUS_LEGS.back].map((leg): [string, string, string] => [
      'in+',
      leg,
      leg,
    ]),
    ...MINUS_LEGS.map((leg): [string, string, string] => [leg, 'in-', leg]),
  ],
  reading(part, answers) {
    const input = voltsAcross(part, answers, 'in+', 'in-') ?? 0;
    const volts = Math.abs(input) < UNPLUGGED_VOLTS ? null : input;
    const amps = answers.amps('reg5') + answers.amps('reg3');
    if (volts === null)
      return {
        amps,
        volts,
        light: 0,
        text: 'No power. Plug a 9V battery or the 9V adapter into the round socket.',
      };
    const live = !!part.props.on && volts > 3;
    const sideVolts = (side: Side) =>
      part.props[side] === 'off'
        ? 'off'
        : voltsText(voltsAcross(part, answers, PLUS_LEGS[side][0], 'in-') ?? 0);
    return { amps, volts, light: live ? 1 : 0, text: describe(sideVolts, live) };
  },
  warnings(part, answers, { amps, volts }) {
    if (!part.props.on || volts === null) return [];
    const warnings: ModelWarning[] = [];
    const isShorted = (id: string, output: string) =>
      answers.state(id) === 'limit' && (voltsAcross(part, answers, output, 'in-') ?? 0) < 1;
    const shorted = isShorted('reg5', '5V-1') || isShorted('reg3', '3V-1');

    if (shorted)
      warnings.push({
        id: 'short',
        level: 'danger',
        title: 'Short circuit',
        text: 'The + and − sides are joined with almost nothing in between, so far too much current flows. On a real board things get very hot. Switch the module off and take out the wire outlined in red.',
        blamesConductors: true,
      });
    else if (amps > MAX_OUTPUT_AMPS)
      warnings.push({
        id: 'overload',
        level: 'danger',
        title: 'Too much current for the power module',
        text: `Your circuit takes ${ampsText(amps)}. The module can give about 0.7 A.`,
      });

    if (volts < MIN_INPUT_VOLTS && !shorted)
      warnings.push({
        id: 'low',
        level: 'watch',
        title: 'The power source is too weak',
        text: `The module gets ${voltsText(volts)}, but it needs 6.5V to 12V to make a steady 5V. Use a new battery or the adapter.`,
      });
    if (volts > MAX_INPUT_VOLTS)
      warnings.push({
        id: 'high',
        level: 'danger',
        title: 'Wrong voltage into the module',
        text: `The module gets ${voltsText(volts)}. More than 12V can break it.`,
      });
    return warnings;
  },
};
export default model;
