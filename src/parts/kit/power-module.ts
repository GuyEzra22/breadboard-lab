import type { PartDef, PinDef, PostDef, Props } from '../types';

/** Ids are the rail and a number: "F+1" is the first leg in the front + rail. */
function leg(id: string, x: number, z: number): PinDef {
  const side = id.startsWith('F') ? 'Front' : 'Back';
  const number = id[2];
  return id[1] === '+'
    ? {
        id,
        at: [x, z],
        name: `${side} + leg ${number}`,
        polarity: '+',
        info: 'Gives the voltage you picked with the yellow jumper on this side.',
      }
    : {
        id,
        at: [x, z],
        name: `${side} − leg ${number}`,
        polarity: '-',
        info: 'The − side. All the − legs are joined.',
      };
}

/** A row of four metal pins in the middle of the module: two with voltage, two GND. */
const pinRow = (ids: string[], voltage: string, x: number): PostDef[] =>
  ids.map((id, i) => ({
    id,
    name: id.startsWith('G') ? 'GND pin (−)' : `${voltage} pin`,
    kind: 'post',
    at: [x, 3.3, -10 + i],
  }));

/** A yellow jumper joins its rail to the 5V or the 3.3V output. */
function jumperJoin(rail: string, setting: Props[string] | undefined): [string, string][] {
  if (setting === 'off') return [];
  return [[rail, setting === '5' ? '5V-1' : '3V-1']];
}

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
    ...pinRow(['5V-1', '5V-2', 'G1', 'G2'], '5V', 1.4),
    ...pinRow(['3V-1', '3V-2', 'G3', 'G4'], '3.3V', 0.4),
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
    ...jumperJoin('F+1', props.front),
    ...jumperJoin('B+1', props.back),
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
