// The step-by-step first build. Pure logic, so it can be tested without a screen.
import { BLACK_WIRE, RED_WIRE } from '../parts/wire-colors';
import type { Item } from './circuit';
import { MODULE_HOLES } from './examples';
import { hole, stripOf } from './holes';

export interface Step {
  title: string;
  text: string;
  /** Place this part at these holes. */
  part?: string;
  holes?: string[];
  color?: string;
  /** The part only works one way round. */
  fixed?: boolean;
  /** Or do something else. */
  action?: 'plug' | 'switch' | 'press';
}

export const FIRST_LIGHT: Step[] = [
  {
    part: 'push-button',
    holes: ['e15', 'f15', 'e17', 'f17'],
    title: 'Place the push button',
    text: 'Drag it from the tray to the glowing outline. It sits across the groove, so its two sides stay apart until you press it.',
  },
  {
    part: 'resistor-220',
    holes: ['c17', 'c23'],
    title: 'Add a 220 ohm resistor',
    text: 'It goes from the button’s column to column 23. It slows the electricity down so the LED doesn’t burn out.',
  },
  {
    part: 'led-red',
    holes: ['b23', 'b24'],
    fixed: true,
    title: 'Add the red LED',
    text: 'The long leg (+) goes in column 23, next to the resistor. The short leg goes in column 24. This one has to be the right way round.',
  },
  {
    part: 'jumper-wires',
    holes: ['F+10', 'a15'],
    color: RED_WIRE,
    title: 'Connect the + side',
    text: 'Click the glowing hole on the front + rail, then the glowing hole in column 15.',
  },
  {
    part: 'jumper-wires',
    holes: ['a24', 'F-20'],
    color: BLACK_WIRE,
    title: 'Connect the − side',
    text: 'Click the glowing hole in column 24, then the one on the front − rail. Electricity needs a way back, or nothing flows.',
  },
  {
    part: 'power-module',
    holes: MODULE_HOLES,
    fixed: true,
    title: 'Add the power supply module',
    text: 'Drag it to the left end of the board. Its legs go into the + and − rails on both sides.',
  },
  {
    part: 'battery-9v',
    action: 'plug',
    title: 'Plug in the 9V battery',
    text: 'Drag it onto the board. It plugs itself into the module’s round socket.',
  },
  {
    action: 'switch',
    title: 'Switch on the power',
    text: 'Click the white button on the module. The small green light shows that it’s on.',
  },
  {
    action: 'press',
    title: 'Press the button',
    text: 'Click the push button on the board and hold it down. Watch the LED.',
  },
];

const POWER_SOURCES = ['battery-9v', 'adapter-9v'];
export type StepState = 'todo' | 'done' | 'backwards';

/**
 * Finds out if a step is done. `lit` is true once an LED has lit up.
 * Any hole on the right strip counts, because they are the same piece of metal.
 */
export function stepState(step: Step, items: Item[], splitRails = false, lit = false): StepState {
  const doneWhen = (isDone: boolean): StepState => (isDone ? 'done' : 'todo');
  if (step.action === 'plug')
    return doneWhen(items.some(item => POWER_SOURCES.includes(item.part)));
  if (step.action === 'switch') return doneWhen(items.some(item => item.props.on === true));
  if (step.action === 'press') return doneWhen(lit);

  const stripsOf = (holes: string[]) =>
    holes.map(loc => (hole(loc) ? stripOf(loc, splitRails) : loc));
  const wanted = stripsOf(step.holes!);
  const placed = items
    .filter(item => item.part === step.part)
    .map(item => stripsOf(item.holes))
    .filter(strips => sorted(strips) === sorted(wanted));
  if (!placed.length) return 'todo';
  const isRightWay = !step.fixed || placed.some(strips => strips.join() === wanted.join());
  return isRightWay ? 'done' : 'backwards';
}
const sorted = (strips: string[]) => [...strips].sort().join();
