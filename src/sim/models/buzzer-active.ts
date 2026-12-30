import { voltsAcross, voltsText, type Model } from '../model';

// TMB12A05 datasheet: works from 3V to 7V. Its graph gives about 13 mA at 3V and 22 mA at 5V.
const RATED_VOLTS = 5;
const RATED_AMPS = 0.0225;
const SERIES_OHMS = 195;
const MIN_VOLTS = 3;
const BACKWARDS_VOLTS = -0.5;

function describe(volts: number | null) {
  if (volts === null || Math.abs(volts) < 0.1) return 'Silent.';
  if (volts >= MIN_VOLTS) return 'Beeping.';
  if (volts > 0) return `Silent. It gets ${voltsText(volts)}, and it needs at least 3V.`;
  return 'Silent, because it’s backwards.';
}

const model: Model = {
  // The datasheet doesn't say what happens backwards. Here it blocks, like the chip inside would.
  elements: part => [
    {
      id: 'buzzer',
      kind: 'diode',
      a: part.leg('+'),
      b: part.leg('-'),
      volts: RATED_VOLTS,
      amps: RATED_AMPS,
      series: SERIES_OHMS,
    },
  ],
  flows: [['+', '-', 'buzzer']],
  reading(part, answers) {
    const volts = voltsAcross(part, answers, '+', '-');
    return {
      amps: answers.amps('buzzer'),
      volts,
      text: describe(volts),
      ...(volts !== null && volts >= MIN_VOLTS && { sound: 'beep' as const }),
    };
  },
  warnings(_part, _answers, { volts }) {
    if (volts === null || volts > BACKWARDS_VOLTS) return [];
    return [
      {
        id: 'backwards',
        level: 'watch',
        title: 'The buzzer is backwards',
        text: 'The + side of the power reaches its − leg, so it stays silent. Swap the two wires that go to it.',
      },
    ];
  },
};
export default model;
