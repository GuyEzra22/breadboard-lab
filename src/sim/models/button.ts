import { ampsText, voltsAcross, WIRE_OHMS, type Model, type PartInput } from '../model';
import type { Element } from '../solver';

const MAX_AMPS = 0.05;

const joined = (part: PartInput, id: string, a: string, b: string): Element => ({
  id,
  kind: 'resistor',
  a: part.leg(a),
  b: part.leg(b),
  ohms: WIRE_OHMS,
});

const model: Model = {
  conductor: true,
  elements: part => [
    joined(part, 'sideA', 'A1', 'A2'),
    joined(part, 'sideB', 'B1', 'B2'),
    ...(part.pressed ? [joined(part, 'press', 'A1', 'B1')] : []),
  ],
  flows: [
    ['A1', 'A2', 'sideA'],
    ['B1', 'B2', 'sideB'],
    ['A1', 'B1', 'press'],
  ],
  reading: (part, answers) => ({
    amps: answers.amps('press'),
    volts: voltsAcross(part, answers, 'A1', 'B1'),
    text: part.pressed
      ? 'Pressed. Its two sides are joined.'
      : 'Not pressed. Its two sides are apart.',
  }),
  warnings(_part, _answers, { amps }) {
    if (Math.abs(amps) <= MAX_AMPS) return [];
    return [
      {
        id: 'button',
        level: 'danger',
        title: 'Too much current for the button',
        text: `${ampsText(Math.abs(amps))} flows through it. Small push buttons are made for about 50 mA.`,
      },
    ];
  },
};
export default model;
