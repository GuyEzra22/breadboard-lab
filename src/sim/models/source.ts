import type { Model } from '../model';

/** A battery or wall adapter: a steady voltage with a little resistance inside. */
const model: Model = {
  elements: p => [
    {
      id: 'v',
      kind: 'battery',
      plus: p.leg('+'),
      minus: p.leg('-'),
      volts: (p.props.volts ?? p.options.volts) as number,
      ohms: p.options.ohms as number,
    },
  ],
  flows: [['-', '+', 'v']],
  reading(p, a) {
    const v = a.volts(p.leg('+'));
    const w = a.volts(p.leg('-'));
    return { amps: a.amps('v'), volts: v === null || w === null ? null : v - w };
  },
};
export default model;
