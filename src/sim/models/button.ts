import { amount, WIRE_OHMS, type Model } from '../model';

const model: Model = {
  elements: p => [
    { id: 'a', kind: 'resistor', a: p.leg('A1'), b: p.leg('A2'), ohms: WIRE_OHMS },
    { id: 'b', kind: 'resistor', a: p.leg('B1'), b: p.leg('B2'), ohms: WIRE_OHMS },
    ...(p.pressed
      ? [
          {
            id: 'press',
            kind: 'resistor' as const,
            a: p.leg('A1'),
            b: p.leg('B1'),
            ohms: WIRE_OHMS,
          },
        ]
      : []),
  ],
  flows: [
    ['A1', 'A2', 'a'],
    ['B1', 'B2', 'b'],
    ['A1', 'B1', 'press'],
  ],
  reading(p, a) {
    const v = a.volts(p.leg('A1'));
    const w = a.volts(p.leg('B1'));
    return {
      amps: a.amps('press'),
      volts: v === null || w === null ? null : v - w,
      text: p.pressed
        ? 'Pressed. Its two sides are joined.'
        : 'Not pressed. Its two sides are apart.',
    };
  },
  warnings: (_, __, r) =>
    Math.abs(r.amps) > 0.05
      ? [
          {
            id: 'button',
            level: 'danger',
            title: 'Too much current for the button',
            text: `${amount(r.amps, 'A')} flows through it. Small push buttons are made for about 50 mA.`,
          },
        ]
      : [],
};
export default model;
