import { amount, type Model } from '../model';

const model: Model = {
  elements: p => [
    { id: 'r', kind: 'resistor', a: p.leg('1'), b: p.leg('2'), ohms: p.options.ohms as number },
  ],
  flows: [['1', '2', 'r']],
  reading(p, a) {
    const v1 = a.volts(p.leg('1'));
    const v2 = a.volts(p.leg('2'));
    return { amps: a.amps('r'), volts: v1 === null || v2 === null ? null : v1 - v2 };
  },
  warnings(p, _, r) {
    const watts = Math.abs(r.amps * (r.volts ?? 0));
    // Small through-hole resistors in kits are normally rated for a quarter of a watt.
    return watts > 0.25
      ? [
          {
            id: 'hot',
            level: 'danger',
            title: 'This resistor gets too hot',
            text: `${amount(r.amps, 'A')} flows through the ${p.name.toLowerCase()}. That’s ${watts.toFixed(1)} watts of heat, and a small resistor can take about 0.25. Use a bigger number of ohms.`,
          },
        ]
      : [];
  },
};
export default model;
