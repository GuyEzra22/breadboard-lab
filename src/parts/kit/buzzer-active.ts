import type { PartDef } from '../types';

export default {
  id: 'buzzer-active',
  name: 'Active buzzer',
  category: 'Sound',
  quantity: 1,
  keywords: 'beep alarm sound speaker',
  legs: 'rigid',
  pins: [
    {
      id: '+',
      name: 'Leg +',
      polarity: '+',
      info: 'The longer leg. Goes toward the + side of the power. The top is marked with a + on this side.',
      at: [0, 0],
    },
    {
      id: '-',
      name: 'Leg −',
      polarity: '-',
      info: 'The shorter leg. Goes toward the − side.',
      at: [3, 0],
    },
  ],
  body: { w: 4.7, d: 4.7, cx: 1.5, cz: 0 },
  info: {
    what: 'Beeps by itself as soon as it gets power. You hear it through your speakers, unless the app is muted.',
    direction: 'Yes, direction matters. The + leg has to go toward +.',
    howTo:
      'Connect it straight between + and −, without a resistor. It is wide, so put its legs in row e or f. Then there is still room for wires in the same columns.',
    check:
      'The values are for a TMB12A05, a common 5V kind that works from 3V to 7V. Some buzzers that look the same are made for 3V or 12V, so read the print on yours.',
  },
  shape: { kind: 'buzzer', sticker: true },
  sim: { model: 'buzzer-active' },
} satisfies PartDef;
