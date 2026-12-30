// Ready-made circuits to open and play with.
import type { Item } from './circuit';

export interface Example {
  name: string;
  about: string;
  items: Item[];
}
const item = (id: string, part: string, holes: string[], props: Item['props'] = {}): Item => ({
  id,
  part,
  holes,
  rot: 0,
  props,
});
export const MODULE_HOLES = ['F+1', 'F+2', 'F-1', 'F-2', 'B-1', 'B-2', 'B+1', 'B+2'];
const power = [
  item('module', 'power-module', MODULE_HOLES, { on: true, front: '5', back: '5' }),
  item('battery', 'battery-9v', ['@module.in+', '@module.in-'], { volts: 9 }),
];
const RED = { color: '#d92b2b' };
const BLACK = { color: '#17191b' };

export const EXAMPLES: Example[] = [
  // The circuit from breadboard-reference.html.
  {
    name: 'LED with a button',
    about: 'Hold the button and the red LED lights up. About 13.6 mA flows.',
    items: [
      ...power,
      item('red', 'jumper-wires', ['F+11', 'a15'], RED),
      item('button', 'push-button', ['e15', 'f15', 'e17', 'f17']),
      item('resistor', 'resistor-220', ['c17', 'c23']),
      item('led', 'led-red', ['d23', 'd24'], { volts: 2 }),
      item('black', 'jumper-wires', ['a24', 'F-19'], BLACK),
    ],
  },
  {
    name: 'Bright and dim',
    about: 'Three red LEDs with 220, 1K and 10K resistors. A bigger number means less light.',
    items: [
      ...power,
      ...(
        [
          ['resistor-220', 12],
          ['resistor-1000', 24],
          ['resistor-10000', 36],
        ] as const
      ).flatMap(([r, c], i) => [
        item(`in${i}`, 'jumper-wires', [`F+${[8, 18, 28][i]}`, `a${c}`], RED),
        item(`r${i}`, r, [`c${c}`, `c${c + 6}`]),
        item(`led${i}`, 'led-red', [`d${c + 6}`, `d${c + 7}`], { volts: 2 }),
        item(`out${i}`, 'jumper-wires', [`a${c + 7}`, `F-${[14, 24, 34][i]}`], BLACK),
      ]),
    ],
  },
];
