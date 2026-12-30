import { ampsText, voltsAcross, type Answers, type Model, type PartInput } from '../model';

// PN2222 datasheets (onsemi and Fairchild): gain about 200 and 0.62V at 1 mA, 600 mA and 0.625 watt.
const GAIN = 200;
const BASE_VOLTS = 0.62;
const BASE_AMPS = 0.001 / GAIN;
const MAX_AMPS = 0.6;
const MAX_WATTS = 0.625;
// Not in the datasheet. These are usual values for a small transistor.
const REVERSE_GAIN = 5;
const BASE_OHMS = 10;

const OFF_AMPS = 1e-5;
const FULLY_ON_VOLTS = 0.2;
const BACKWARDS_VOLTS = -0.5;

function measure(part: PartInput, answers: Answers) {
  const amps = answers.amps('switch');
  const baseAmps = answers.amps('switch/base');
  const volts = voltsAcross(part, answers, 'C', 'E');
  const baseWatts = Math.abs(baseAmps * (voltsAcross(part, answers, 'B', 'E') ?? 0));
  return { amps, baseAmps, volts, baseWatts, watts: baseWatts + Math.abs(amps * (volts ?? 0)) };
}

function describe({ amps, baseAmps, volts }: ReturnType<typeof measure>) {
  if (baseAmps < OFF_AMPS && amps < OFF_AMPS) return 'Off. No current goes into leg B.';
  if (amps < OFF_AMPS) return 'Leg B gets current, but nothing flows from C to E.';
  const control = `${ampsText(baseAmps)} into leg B controls ${ampsText(amps)} from C to E.`;
  return volts !== null && volts < FULLY_ON_VOLTS ? `On. ${control}` : `Partly on. ${control}`;
}

const model: Model = {
  elements: part => [
    {
      id: 'switch',
      kind: 'transistor',
      base: part.leg('B'),
      collector: part.leg('C'),
      emitter: part.leg('E'),
      gain: GAIN,
      reverseGain: REVERSE_GAIN,
      volts: BASE_VOLTS,
      amps: BASE_AMPS,
      series: BASE_OHMS,
    },
  ],
  flows: [
    ['C', 'E', 'switch'],
    ['B', 'E', 'switch/base'],
  ],
  reading(part, answers) {
    const found = measure(part, answers);
    return { amps: found.amps, volts: found.volts, text: describe(found) };
  },
  warnings(part, answers) {
    const { amps, volts, baseWatts, watts } = measure(part, answers);
    if (watts > MAX_WATTS || Math.abs(amps) > MAX_AMPS)
      return [
        {
          id: 'burn',
          level: 'danger',
          title: 'Too much current for the transistor',
          text:
            baseWatts > watts / 2
              ? 'Leg B has no resistor, so far too much current flows into it. Put a 1K resistor in line with leg B.'
              : `${ampsText(Math.abs(amps))} flows from C to E, and it gets too hot. Put a resistor in line with the thing it switches.`,
        },
      ];
    if (volts !== null && volts < BACKWARDS_VOLTS)
      return [
        {
          id: 'backwards',
          level: 'watch',
          title: 'This transistor is turned around',
          text: 'The + side of the power reaches leg E, so it hardly works. Leg E goes to −. Swap the wires on E and C.',
        },
      ];
    return [];
  },
};
export default model;
