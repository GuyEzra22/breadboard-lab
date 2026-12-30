import { ampsText, TYPICAL_LED_AMPS, voltsAcross, type Model } from '../model';

const VISIBLE_AMPS = 2e-5;
const DIM_AMPS = 0.002;
const STEADY_MAX_AMPS = 0.0205;
const BURN_AMPS = 0.03;
const MAX_LIGHT = 1.7;

/** Eyes notice changes in dim light more than in bright light, so brightness is not a straight line. */
const brightness = (amps: number) =>
  amps > VISIBLE_AMPS ? Math.min(MAX_LIGHT, (amps / TYPICAL_LED_AMPS) ** 0.45) : 0;

function describe(amps: number, light: number) {
  if (!light) return 'Dark.';
  return amps < DIM_AMPS ? 'Lit, but dim.' : 'Lit.';
}

const model: Model = {
  elements: part => [
    {
      id: 'diode',
      kind: 'diode',
      a: part.leg('+'),
      b: part.leg('-'),
      volts: part.props.volts as number,
      amps: TYPICAL_LED_AMPS,
      series: 6,
    },
  ],
  flows: [['+', '-', 'diode']],
  reading(part, answers) {
    const amps = answers.amps('diode');
    const light = brightness(amps);
    return {
      amps,
      volts: voltsAcross(part, answers, '+', '-'),
      light,
      text: describe(amps, light),
    };
  },
  warnings(_part, _answers, { amps, volts }) {
    if (volts !== null && volts < -0.5)
      return [
        {
          id: 'backwards',
          level: 'watch',
          title: 'This LED is backwards',
          text: 'The + side of the power reaches its short leg, so it stays dark. Turn it around: click it and press R twice.',
        },
      ];
    if (amps > BURN_AMPS)
      return [
        {
          id: 'burn',
          level: 'danger',
          title: 'Too much current for this LED',
          text: `${ampsText(amps)} flows through it. More than about 30 mA burns out a real LED. Use a bigger resistor.`,
        },
      ];
    if (amps > STEADY_MAX_AMPS)
      return [
        {
          id: 'strong',
          level: 'watch',
          title: 'This LED runs a bit too strong',
          text: `${ampsText(amps)} flows through it. About 20 mA is the most it should get for long. Use a bigger resistor.`,
        },
      ];
    return [];
  },
};
export default model;
