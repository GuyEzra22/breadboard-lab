import type { PartDef } from '../types';

const colorLeg = (id: string, name: string, x: number) => ({
  id,
  name,
  short: name[0]!,
  info: `Lights up the ${id} part. It needs its own resistor.`,
  at: [x, 0] as [number, number],
});

export default {
  id: 'led-rgb',
  name: 'RGB LED',
  category: 'Lights',
  quantity: 1,
  keywords: 'light lamp diode color red green blue',
  legs: 'rigid',
  pins: [
    colorLeg('red', 'Red', 0),
    {
      id: 'shared',
      name: 'Shared',
      short: 'S',
      info: 'The longest leg. All three colors use it. It goes to − or to +, depending on the kind you have.',
      at: [1, 0],
    },
    colorLeg('green', 'Green', 2),
    colorLeg('blue', 'Blue', 3),
  ],
  info: {
    what: 'Red, green and blue lights in one LED. Light more than one to mix colors: red and green make yellow, and all three make white.',
    direction:
      'Yes, direction matters. The longest leg is the shared one, and it is the second leg from one end.',
    howTo:
      'With a shared −, connect the longest leg to − and each color to + through its own resistor (220 ohm is a good start). With a shared +, do the opposite.',
    check:
      'These LEDs come in two kinds: shared − and shared +. Both look the same. If yours stays dark, pick the other kind here and swap + and − on the board. On some, green and blue are also swapped.',
  },
  props: { shared: '-' },
  options: [
    {
      prop: 'shared',
      label: 'Kind of LED',
      choices: [
        { value: '-', label: 'Shared −' },
        { value: '+', label: 'Shared +' },
      ],
    },
  ],
  shape: { kind: 'led-rgb' },
  sim: { model: 'led-rgb' },
} satisfies PartDef;
