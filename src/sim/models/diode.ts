import { ampsText, voltsAcross, voltsText, type Model } from '../model';

// 1N4007, Vishay datasheet 88503. The graph of typical values gives 0.62V at 10 mA and 0.90V at 1 A.
const DROP_VOLTS = 0.62;
const DROP_AMPS = 0.01;
const SERIES_OHMS = 0.04;
const MAX_AMPS = 1;

const FLOWING_AMPS = 1e-5;
const BLOCKING_VOLTS = -0.1;

function describe(amps: number, volts: number | null) {
  if (amps > FLOWING_AMPS) return `Letting current through. It uses up ${voltsText(volts ?? 0)}.`;
  if (volts !== null && volts < BLOCKING_VOLTS)
    return 'Blocking. The + side of the power reaches the end with the stripe.';
  return 'No current flows through it.';
}

const model: Model = {
  elements: part => [
    {
      id: 'diode',
      kind: 'diode',
      a: part.leg('+'),
      b: part.leg('-'),
      volts: DROP_VOLTS,
      amps: DROP_AMPS,
      series: SERIES_OHMS,
    },
  ],
  flows: [['+', '-', 'diode']],
  reading(part, answers) {
    const amps = answers.amps('diode');
    const volts = voltsAcross(part, answers, '+', '-');
    return { amps, volts, text: describe(amps, volts) };
  },
  warnings(_part, _answers, { amps }) {
    if (amps <= MAX_AMPS) return [];
    return [
      {
        id: 'burn',
        level: 'danger',
        title: 'Too much current for this diode',
        text: `${ampsText(amps)} flows through it. A 1N4007 can take 1 A at most. A diode doesn’t limit the current, so put a resistor in line with it.`,
      },
    ];
  },
};
export default model;
