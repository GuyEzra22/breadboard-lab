// Shared recipes for the two kinds of capacitors.
import type { PartDef } from './types';

/** The round can. `ohms` is the resistance inside, a usual value for this size. */
export function electrolytic(
  microfarads: number,
  {
    ohms,
    diameter,
    height,
    volts = 50,
  }: { ohms: number; diameter: number; height: number; volts?: number },
): PartDef {
  return {
    id: `capacitor-${microfarads}uf`,
    name: `Electrolytic capacitor ${microfarads}uF ${volts}V`,
    category: 'Capacitors',
    quantity: 5,
    order: microfarads * 1e-6,
    keywords: 'capacitor cap polarized can store',
    legs: 'bendy',
    reach: { min: 1, max: 5 },
    pins: [
      {
        id: '1',
        name: 'Long leg (+)',
        polarity: '+',
        info: 'Goes toward the + side of the power.',
        at: [0, 0],
      },
      {
        id: '2',
        name: 'Short leg (−)',
        polarity: '-',
        info: 'Goes toward the − side. The can has a light stripe on this side.',
        at: [2, 0],
      },
    ],
    info: {
      what: 'Stores a little electricity and gives it back, like a tiny battery that fills up in a moment. uF (microfarad) says how much fits in it.',
      direction:
        'Yes, direction matters. The long leg is + and the short leg is −. Backwards, a real one can get hot, leak or burst.',
      howTo:
        'Put it next to an LED and its resistor, between + and −. When the power stops, the LED fades out slowly instead of going dark at once.',
      check: `The number on the can must say ${volts}V, or at least more than the voltage you use. The amount it stores can really be 20% more or less.`,
    },
    shape: { kind: 'capacitor-can', diameter, height },
    sim: { model: 'capacitor', farads: microfarads * 1e-6, ohms, polarized: true, maxVolts: volts },
  };
}

/** The small flat disc. */
export function ceramic(
  value: string,
  { print, farads, quantity }: { print: string; farads: number; quantity: number },
): PartDef {
  return {
    id: `capacitor-${value.toLowerCase()}`,
    name: `Ceramic capacitor ${value} (${print})`,
    category: 'Capacitors',
    quantity,
    order: farads,
    keywords: 'capacitor cap disc store',
    legs: 'bendy',
    reach: { min: 1, max: 5 },
    pins: [
      { id: '1', name: 'Leg 1', info: 'Either end. Both legs are the same.', at: [0, 0] },
      { id: '2', name: 'Leg 2', info: 'The other end.', at: [2, 0] },
    ],
    info: {
      what: 'Stores a tiny amount of electricity. It fills up and empties much too fast to see.',
      direction: 'No + or −. It works the same both ways round.',
      howTo:
        farads > 1e-9
          ? 'Put it between + and − right next to a chip. It keeps the chip’s power steady. An LED won’t show a difference.'
          : 'It’s used with very fast signals, like the clock of a chip. In a circuit with LEDs and buttons, you won’t see it do anything.',
      check: `Look for the number ${print} on it. The print is small, and the two kinds look alike.`,
    },
    shape: { kind: 'capacitor-disc', print },
    // The resistance inside is far below 1 ohm for this kind. It makes no difference here.
    sim: { model: 'capacitor', farads, ohms: 0.1 },
  };
}
