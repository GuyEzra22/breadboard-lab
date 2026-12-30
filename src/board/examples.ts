// Ready-made circuits to open and play with.
import { BLACK_WIRE, RED_WIRE } from '../parts/wire-colors';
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

const RED = { color: RED_WIRE };
const BLACK = { color: BLACK_WIRE };

/** One LED and resistor between the front rails, for comparing resistors side by side. */
const branch = (resistor: string, column: number, plusHole: number, minusHole: number): Item[] => [
  item(`in-${column}`, 'jumper-wires', [`F+${plusHole}`, `a${column}`], RED),
  item(`resistor-${column}`, resistor, [`c${column}`, `c${column + 6}`]),
  item(`led-${column}`, 'led-red', [`d${column + 6}`, `d${column + 7}`], { volts: 2 }),
  item(`out-${column}`, 'jumper-wires', [`a${column + 7}`, `F-${minusHole}`], BLACK),
];

export const EXAMPLES: Example[] = [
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
      ...branch('resistor-220', 12, 8, 14),
      ...branch('resistor-1000', 24, 18, 24),
      ...branch('resistor-10000', 36, 28, 34),
    ],
  },
];
