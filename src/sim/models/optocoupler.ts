import { ampsText, voltsAcross, WIRE_OHMS, type Model } from '../model';

// 4N35 datasheets (Vishay and onsemi): 1.2V at 10 mA, and at least as much current comes out as goes
// into the light. At most 60 mA and 6V backwards for the light, 50 mA and 150 mW for the transistor.
const LIGHT_VOLTS = 1.2;
const LIGHT_AMPS = 0.01;
const TRANSFER = 1;
const MAX_LIGHT_AMPS = 0.06;
const MAX_BACKWARDS_VOLTS = 6;
const MAX_OUTPUT_AMPS = 0.05;
const MAX_OUTPUT_WATTS = 0.15;
// Not in the datasheets. These are usual values.
const LIGHT_OHMS = 3;
const GAIN = 200;
const REVERSE_GAIN = 5;
const BASE_VOLTS = 0.62;
const BASE_OHMS = 10;

const DARK_AMPS = 1e-5;
const BACKWARDS_VOLTS = -0.5;

/** Where the light's current and the current from leg 6 meet, inside the chip. */
const INSIDE = 'inside';

const model: Model = {
  elements: part => [
    { id: 'base', kind: 'resistor', a: part.leg('B'), b: part.leg(INSIDE), ohms: WIRE_OHMS },
    {
      id: 'lamp',
      kind: 'diode',
      a: part.leg('A'),
      b: part.leg('K'),
      volts: LIGHT_VOLTS,
      amps: LIGHT_AMPS,
      series: LIGHT_OHMS,
    },
    // The light makes a tiny current into the transistor's base. The transistor makes it bigger.
    {
      id: 'light',
      kind: 'light',
      a: part.leg('C'),
      b: part.leg(INSIDE),
      lamp: 'lamp',
      share: TRANSFER / (GAIN + 1),
    },
    {
      id: 'switch',
      kind: 'transistor',
      base: part.leg(INSIDE),
      collector: part.leg('C'),
      emitter: part.leg('E'),
      gain: GAIN,
      reverseGain: REVERSE_GAIN,
      volts: BASE_VOLTS,
      amps: 0.001 / GAIN,
      series: BASE_OHMS,
    },
  ],
  flows: [
    ['A', 'K', 'lamp'],
    ['C', 'E', 'switch'],
    ['B', 'E', 'base'],
  ],
  reading(part, answers) {
    const amps = answers.amps('lamp');
    const out = answers.amps('switch') + answers.amps('light');
    return {
      amps,
      volts: voltsAcross(part, answers, 'A', 'K'),
      text:
        amps < DARK_AMPS
          ? 'The light inside is off, so nothing flows from leg 5 to leg 4.'
          : `The light inside is on. It lets ${ampsText(Math.max(0, out))} flow from leg 5 to leg 4.`,
    };
  },
  warnings(part, answers, { amps, volts }) {
    const outAmps = answers.amps('switch') + answers.amps('light');
    const outVolts = voltsAcross(part, answers, 'C', 'E') ?? 0;
    const lightBackwards = volts !== null && volts < BACKWARDS_VOLTS;
    const isTooFarBackwards = lightBackwards && volts < -MAX_BACKWARDS_VOLTS;
    return [
      ...(amps > MAX_LIGHT_AMPS
        ? [
            {
              id: 'light-burn',
              level: 'danger' as const,
              title: 'Too much current for the light in the 4N35',
              text: `${ampsText(amps)} flows through legs 1 and 2. More than 60 mA breaks it. Put a 330 ohm resistor in line with leg 1.`,
            },
          ]
        : []),
      ...(lightBackwards
        ? [
            {
              id: 'light-backwards',
              level: isTooFarBackwards ? ('danger' as const) : ('watch' as const),
              title: 'The light side of the 4N35 is backwards',
              text: `The + side of the power reaches leg 2, so the light stays off.${isTooFarBackwards ? ' More than 6V this way can break it.' : ''} Swap the wires on legs 1 and 2.`,
            },
          ]
        : []),
      ...(Math.abs(outAmps) > MAX_OUTPUT_AMPS || Math.abs(outAmps * outVolts) > MAX_OUTPUT_WATTS
        ? [
            {
              id: 'output-burn',
              level: 'danger' as const,
              title: 'Too much current for the output of the 4N35',
              text: `${ampsText(Math.abs(outAmps))} flows through legs 5 and 4, and it gets too hot. Put a resistor in line with the thing it switches.`,
            },
          ]
        : []),
      ...(outVolts < BACKWARDS_VOLTS
        ? [
            {
              id: 'output-backwards',
              level: 'watch' as const,
              title: 'The output side of the 4N35 is backwards',
              text: 'The + side of the power reaches leg 4, so it hardly works. Swap the wires on legs 4 and 5.',
            },
          ]
        : []),
    ];
  },
};
export default model;
