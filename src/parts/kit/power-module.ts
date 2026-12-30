import type { PartDef, PinDef } from '../types';
const leg = (id: string, x: number, z: number): PinDef => ({
  id,
  at: [x, z],
  name: `${id[0] === 'F' ? 'Front' : 'Back'} ${id[1] === '+' ? '+' : '−'} leg ${id[2]}`,
  polarity: id[1] as '+' | '-',
  info:
    id[1] === '+'
      ? 'Gives the voltage you picked with the yellow jumper on this side.'
      : 'The − side. All the − legs are joined.',
});
const volts = [
  { value: '5', label: '5V' },
  { value: '3.3', label: '3.3V' },
  { value: 'off', label: 'Off' },
];

export default {
  id: 'power-module',
  name: 'Power supply module',
  category: 'Power',
  quantity: 1,
  keywords: 'mb102 5v 3.3v supply jack usb',
  legs: 'rigid',
  pins: [
    leg('F+1', 0, 0),
    leg('F+2', 1, 0),
    leg('F-1', 0, 1),
    leg('F-2', 1, 1),
    leg('B-1', 0, -17),
    leg('B-2', 1, -17),
    leg('B+1', 0, -18),
    leg('B+2', 1, -18),
  ],
  body: { w: 13, d: 21.2, cx: -3.5, cz: -8.5 },
  posts: [
    { id: 'in+', name: 'Round power socket', kind: 'jack', at: [-11.7, 4.45, -15] },
    { id: 'in-', name: 'Round power socket', kind: 'jack', at: [-11.7, 4.45, -15] },
    ...(['5V-1', '5V-2', 'G1', 'G2'] as const).map((id, i) => ({
      id,
      name: id[0] === 'G' ? 'GND pin (−)' : '5V pin',
      kind: 'post' as const,
      at: [1.4, 3.3, -10 + i] as [number, number, number],
    })),
    ...(['3V-1', '3V-2', 'G3', 'G4'] as const).map((id, i) => ({
      id,
      name: id[0] === 'G' ? 'GND pin (−)' : '3.3V pin',
      kind: 'post' as const,
      at: [0.4, 3.3, -10 + i] as [number, number, number],
    })),
  ],
  props: { on: false, front: '5', back: '5' },
  options: [
    {
      prop: 'on',
      label: 'Power button',
      choices: [
        { value: true, label: 'On' },
        { value: false, label: 'Off' },
      ],
    },
    { prop: 'front', label: 'Front jumper', choices: volts },
    { prop: 'back', label: 'Back jumper', choices: volts },
  ],
  joins: props => [
    ['F+1', 'F+2'],
    ['B+1', 'B+2'],
    ['F-1', 'F-2'],
    ['F-2', 'B-1'],
    ['B-1', 'B-2'],
    ['B-2', 'in-'],
    ['in-', 'G1'],
    ['G1', 'G2'],
    ['G2', 'G3'],
    ['G3', 'G4'],
    ['5V-1', '5V-2'],
    ['3V-1', '3V-2'],
    ...(['front', 'back'] as const).flatMap((s): [string, string][] =>
      props[s] === 'off'
        ? []
        : [[s === 'front' ? 'F+1' : 'B+1', props[s] === '5' ? '5V-1' : '3V-1']],
    ),
  ],
  info: {
    what: 'Takes 9V from a battery or adapter and gives the breadboard a steady 5V or 3.3V.',
    direction:
      'Yes. Its + legs must go in the + rails and its − legs in the − rails. At the left end of the board, they line up.',
    howTo:
      'Push it onto the left end of the board. Plug the power into the round socket, pick the voltage with the yellow jumpers, then click the white button. The green light shows it’s on. The big USB socket only gives power out. Don’t feed power into it.',
    check:
      'The order of the small pins in the middle (5V, 3.3V, GND) differs between makers. Read the letters printed next to them. Its makers say 6.5V to 12V in, and at most 700 mA out.',
  },
  shape: { kind: 'power-module' },
  sim: { model: 'power-module' },
} satisfies PartDef;
