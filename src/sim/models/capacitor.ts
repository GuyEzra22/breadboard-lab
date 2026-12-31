import { voltsAcross, voltsText, type Model } from '../model';

/** TDK's guide for electrolytic capacitors allows up to 1.5V backwards, and only for a short time. */
const MAX_BACKWARDS_VOLTS = 1.5;
const EMPTY_VOLTS = 0.01;
const FLOWING_AMPS = 1e-6;

function describe(amps: number, volts: number | null) {
  const held = Math.abs(volts ?? 0);
  if (Math.abs(amps) > FLOWING_AMPS)
    return amps * (volts ?? 0) > 0 ? 'Filling up.' : 'Emptying. It gives back what it stored.';
  return held < EMPTY_VOLTS ? 'Empty.' : `It holds ${voltsText(held)}. No current flows now.`;
}

const model: Model = {
  elements: part => [
    {
      id: 'plates',
      kind: 'capacitor',
      a: part.leg('1'),
      b: part.leg('2'),
      farads: part.options.farads as number,
      ohms: part.options.ohms as number,
    },
  ],
  flows: [['1', '2', 'plates']],
  reading(part, answers) {
    const amps = answers.amps('plates');
    const volts = voltsAcross(part, answers, '1', '2');
    return { amps, volts, text: describe(amps, volts) };
  },
  warnings(part, answers, { amps, volts }) {
    const maxVolts = part.options.maxVolts as number | undefined;
    if (maxVolts && (volts ?? 0) > maxVolts + EMPTY_VOLTS)
      return [
        {
          id: 'too-high',
          level: 'danger',
          title: 'Too much voltage for this capacitor',
          text: `It gets ${voltsText(volts!)}, but it is made for at most ${maxVolts}V. A real one can get hot, leak or burst. Use one with a higher voltage printed on it.`,
        },
      ];
    if (!part.options.polarized || (volts ?? 0) > -MAX_BACKWARDS_VOLTS) return [];
    // It can also still hold a charge from before, with nothing pushing it backwards anymore.
    const settledVolts = () => voltsAcross(part, answers.settled(), '1', '2') ?? 0;
    const isPushed = amps < -FLOWING_AMPS || settledVolts() < -MAX_BACKWARDS_VOLTS;
    if (!isPushed) return [];
    return [
      {
        id: 'backwards',
        level: 'danger',
        title: 'This capacitor is backwards',
        text: 'The + side of the power reaches its − leg. A real one can get hot, leak or burst. Turn off the power, then turn the capacitor around.',
      },
    ];
  },
};
export default model;
