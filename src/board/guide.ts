// The step-by-step first build. Pure logic, so it can be tested without a screen.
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
    color: '#d92b2b',
    title: 'Connect the + side',
    text: 'Click the glowing hole on the front + rail, then the glowing hole in column 15.',
  },
  {
    part: 'jumper-wires',
    holes: ['a24', 'F-20'],
    color: '#17191b',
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

export type StepState = 'todo' | 'done' | 'backwards';

/** `lit` is true once an LED has lit up. Any hole on the right strip counts, because they are the same piece of metal. */
export function stepState(step: Step, items: Item[], split = false, lit = false): StepState {
  if (step.action === 'plug')
    return items.some(i => i.part === 'battery-9v' || i.part === 'adapter-9v') ? 'done' : 'todo';
  if (step.action === 'switch') return items.some(i => i.props.on === true) ? 'done' : 'todo';
  if (step.action === 'press') return lit ? 'done' : 'todo';
  const strips = (holes: string[]) => holes.map(h => (hole(h) ? stripOf(h, split) : h));
  const want = strips(step.holes!);
  let state: StepState = 'todo';
  for (const i of items) {
    if (i.part !== step.part) continue;
    const got = strips(i.holes);
    if (got.join() === want.join()) return 'done';
    if ([...got].sort().join() === [...want].sort().join()) {
      if (!step.fixed) return 'done';
      state = 'backwards';
    }
  }
  return state;
}
