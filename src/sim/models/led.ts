import { amount, type Model } from '../model';

const model: Model = {
  elements: p => [
    {
      id: 'd',
      kind: 'diode',
      a: p.leg('+'),
      b: p.leg('-'),
      volts: p.props.volts as number,
      amps: 0.0136,
      series: 6,
    },
  ],
  flows: [['+', '-', 'd']],
  reading(p, a) {
    const v1 = a.volts(p.leg('+'));
    const v2 = a.volts(p.leg('-'));
    const amps = a.amps('d');
    const light = amps > 2e-5 ? Math.min(1.7, (amps / 0.0136) ** 0.45) : 0;
    return {
      amps,
      volts: v1 === null || v2 === null ? null : v1 - v2,
      light,
      text: !light ? 'Dark.' : amps < 0.002 ? 'Lit, but dim.' : 'Lit.',
    };
  },
  warnings(_, __, r) {
    if (r.volts !== null && r.volts < -0.5)
      return [
        {
          id: 'backwards',
          level: 'watch',
          title: 'This LED is backwards',
          text: 'The + side of the power reaches its short leg, so it stays dark. Turn it around: click it and press R twice.',
        },
      ];
    if (r.amps > 0.03)
      return [
        {
          id: 'burn',
          level: 'danger',
          title: 'Too much current for this LED',
          text: `${amount(r.amps, 'A')} flows through it. More than about 30 mA burns out a real LED. Use a bigger resistor.`,
        },
      ];
    if (r.amps > 0.0205)
      return [
        {
          id: 'strong',
          level: 'watch',
          title: 'This LED runs a bit too strong',
          text: `${amount(r.amps, 'A')} flows through it. About 20 mA is the most it should get for long. Use a bigger resistor.`,
        },
      ];
    return [];
  },
};
export default model;
