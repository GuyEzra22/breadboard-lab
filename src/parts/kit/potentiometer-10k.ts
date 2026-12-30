import type { PartDef } from '../types';

export default {
  id: 'potentiometer-10k',
  name: '10K potentiometer',
  category: 'Buttons and knobs',
  quantity: 1,
  keywords: 'trimmer variable resistor knob screw dimmer 103',
  legs: 'rigid',
  pins: [
    { id: '1', name: 'Leg 1', info: 'One end, on the side of the screw.', at: [0, 0] },
    {
      id: '2',
      name: 'Leg 2',
      info: 'The middle leg. Turning the screw slides it between the two ends.',
      at: [1, 0],
    },
    { id: '3', name: 'Leg 3', info: 'The other end.', at: [2, 0] },
  ],
  body: { w: 3.75, d: 1.9, cx: 1, cz: 0 },
  info: {
    what: 'A resistor that you change by turning the small screw on top. There are always 10K ohm between the two outer legs, and the middle leg slides between them.',
    direction: 'No + or −. Swapping the outer legs only changes which way you turn it.',
    howTo:
      'To dim an LED, use the middle leg and one outer leg, in line with the LED and its resistor. To make a voltage you can change, connect the outer legs to + and −, and take the voltage from the middle leg. On the real part, use a small screwdriver. It takes about 25 turns from end to end.',
    check:
      'The values are for the common blue kind called 3296W. The number 103 on it means 10K ohm.',
  },
  props: { turned: 50 },
  options: [
    {
      prop: 'turned',
      label: 'Turn the screw',
      slider: { min: 0, max: 100, step: 1 },
      text: value => `${value}% of the way from leg 1 to leg 3`,
    },
  ],
  shape: { kind: 'potentiometer' },
  sim: { model: 'potentiometer', ohms: 10000 },
} satisfies PartDef;
