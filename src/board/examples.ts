// Ready-made circuits to open and play with.
import { BLACK_WIRE, RED_WIRE } from '../parts/wire-colors';
import type { Item } from './circuit';
import {
  BLINK,
  BREATHE,
  BUBBLE,
  BUTTON,
  HELLO_SCREEN,
  KNOB,
  NIGHT_LIGHT,
  RAINBOW,
  TALK,
  TILT,
} from './sketches';

export interface Example {
  name: string;
  about: string;
  items: Item[];
  /** What is already uploaded to each board, by item. */
  code?: Record<string, string>;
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

/** The holes of one row, from one column to another. */
const holes = (row: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${row}${from + i}`);

const RED = { color: RED_WIRE };
const BLACK = { color: BLACK_WIRE };

/** One LED and resistor between the front rails, for comparing resistors side by side. */
const branch = (resistor: string, column: number, plusHole: number, minusHole: number): Item[] => [
  item(`in-${column}`, 'jumper-wires', [`F+${plusHole}`, `a${column}`], RED),
  item(`resistor-${column}`, resistor, [`c${column}`, `c${column + 6}`]),
  item(`led-${column}`, 'led-red', [`d${column + 6}`, `d${column + 7}`], { volts: 2 }),
  item(`out-${column}`, 'jumper-wires', [`a${column + 7}`, `F-${minusHole}`], BLACK),
];

/** The rail hole next to a column. Every sixth place on a rail has no hole. */
const railHole = (column: number) => column - 2 - Math.floor((column - 2) / 6);

const BLUE = { color: '#2456c8' };
const GREEN = { color: '#1f9a45' };
const YELLOW = { color: '#f2c21b' };
const ORANGE = { color: '#f07818' };
const WHITE = { color: '#f0f0ec' };

/** A button that joins `to` to + while pressed. Otherwise a 10K resistor holds it at −. */
const signalButton = (id: string, column: number, row: string, to: number): Item[] => [
  item(`${id}-plus`, 'jumper-wires', [`j${column}`, `B+${railHole(column)}`], RED),
  item(id, 'push-button', [`e${column}`, `f${column}`, `e${column + 2}`, `f${column + 2}`]),
  item(`${id}-down`, 'resistor-10000', [`i${column + 2}`, `B-${railHole(column + 2)}`]),
  item(`${id}-signal`, 'jumper-wires', [`${row}${column + 2}`, `${row}${to}`], GREEN),
];

/** The color screen, wired to the XIAO. Its first leg is in this column. */
const screen = (column: number): Item[] => [
  item('screen', 'screen-st7789', holes('j', column, column + 6)),
  item('screen-select', 'jumper-wires', ['a11', `f${column}`], ORANGE),
  item('screen-dc', 'jumper-wires', ['a12', `g${column + 1}`], YELLOW),
  item('screen-reset', 'jumper-wires', ['a13', `h${column + 2}`], WHITE),
  item('screen-data', 'jumper-wires', ['j13', `i${column + 3}`], GREEN),
  item('screen-clock', 'jumper-wires', ['j15', `h${column + 4}`], BLUE),
  item('screen-red', 'jumper-wires', ['i12', `g${column + 5}`], RED),
  item('screen-black', 'jumper-wires', ['j11', `f${column + 6}`], BLACK),
];

/** An LED for one output, with its own resistor. */
const outputLed = (letter: string, column: number, from: string): Item[] => [
  item(
    `signal-${letter}`,
    'jumper-wires',
    [from, `${from.startsWith('b') ? 'b' : 'a'}${column}`],
    BLUE,
  ),
  item(`led-${letter}`, 'led-red', [`d${column}`, `d${column + 1}`], { volts: 2 }),
  item(`resistor-${letter}`, 'resistor-1000', [`b${column + 1}`, `F-${railHole(column + 1)}`]),
];

/** The XIAO on USB, with its legs in columns 10 to 16. D0 is in column 10, GND in 11 and 3V3 in 12. */
const xiao = item('xiao', 'xiao-esp32s3', [...holes('c', 10, 16), ...holes('g', 10, 16)], {
  usb: true,
});

/** An LED and its resistor, from a pin of the XIAO back to its GND. */
const pinLed = (pinHole: string, column: number, groundHole: string): Item[] => [
  item('signal', 'jumper-wires', [pinHole, `a${column}`], GREEN),
  item('resistor', 'resistor-220', [`b${column}`, `b${column + 6}`]),
  item('led', 'led-red', [`c${column + 6}`, `c${column + 7}`], { volts: 2 }),
  item('black', 'jumper-wires', [`b${column + 7}`, groundHole], BLACK),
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
  {
    name: 'Dim an LED',
    about: 'Click the blue potentiometer and move its slider. The LED gets brighter or dimmer.',
    items: [
      ...power,
      item('red', 'jumper-wires', ['F+11', 'a17'], RED),
      item('potentiometer', 'potentiometer-10k', ['c15', 'c16', 'c17'], { turned: 80 }),
      item('resistor', 'resistor-220', ['e16', 'e22']),
      item('led', 'led-red', ['d22', 'd23'], { volts: 2 }),
      item('black', 'jumper-wires', ['a23', 'F-19'], BLACK),
    ],
  },
  {
    name: 'Light sensor',
    about: 'Click the photoresistor and make it darker. The LED fades out.',
    items: [
      ...power,
      item('red', 'jumper-wires', ['F+11', 'a15'], RED),
      item('sensor', 'photoresistor', ['b15', 'b17'], { light: 3 }),
      item('resistor', 'resistor-220', ['c17', 'c23']),
      item('led', 'led-red', ['d23', 'd24'], { volts: 2 }),
      item('black', 'jumper-wires', ['a24', 'F-19'], BLACK),
    ],
  },
  {
    name: 'Buzzer with a button',
    about: 'Hold the button and the active buzzer beeps.',
    items: [
      ...power,
      item('red', 'jumper-wires', ['F+11', 'a15'], RED),
      item('button', 'push-button', ['e15', 'f15', 'e17', 'f17']),
      item('to-buzzer', 'jumper-wires', ['a17', 'a21'], RED),
      item('buzzer', 'buzzer-active', ['e21', 'e24']),
      item('black', 'jumper-wires', ['a24', 'F-24'], BLACK),
    ],
  },
  {
    name: 'Night light',
    about: 'Click the photoresistor and make it dark. The transistor switches the LED on.',
    items: [
      ...power,
      item('transistor', 'transistor-pn2222', ['c20', 'c21', 'c22']),
      item('emitter-wire', 'jumper-wires', ['a20', 'F-20'], BLACK),
      item('sensor', 'photoresistor', ['e21', 'e17'], { light: 3 }),
      item('sensor-wire', 'jumper-wires', ['a17', 'F-16'], BLACK),
      item('base-resistor', 'resistor-10000', ['d21', 'd27']),
      item('base-wire', 'jumper-wires', ['a27', 'F+28'], RED),
      item('led', 'led-red', ['b23', 'b22'], { volts: 2 }),
      item('led-resistor', 'resistor-220', ['e23', 'e29']),
      item('led-wire', 'jumper-wires', ['a29', 'F+30'], RED),
    ],
  },
  {
    name: 'Fading light',
    about: 'Hold the button, then let go. The capacitor keeps the LED on for a moment.',
    items: [
      ...power,
      item('red', 'jumper-wires', ['F+11', 'a15'], RED),
      item('button', 'push-button', ['e15', 'f15', 'e17', 'f17']),
      item('to-capacitor', 'jumper-wires', ['a17', 'a20'], RED),
      item('capacitor', 'capacitor-100uf', ['c20', 'c22']),
      item('capacitor-minus', 'jumper-wires', ['a22', 'F-22'], BLACK),
      item('resistor', 'resistor-2000', ['e20', 'e26']),
      item('led', 'led-red', ['d26', 'd27'], { volts: 2 }),
      item('black', 'jumper-wires', ['a27', 'F-28'], BLACK),
    ],
  },
  {
    name: 'Blinking lights',
    about: 'Two capacitors and two transistors take turns. No button or chip needed.',
    items: [
      ...power,
      item('transistor-1', 'transistor-pn2222', ['c20', 'c21', 'c22']),
      item('minus-1', 'jumper-wires', ['a20', 'F-20'], BLACK),
      item('led-1', 'led-red', ['b23', 'b22'], { volts: 2 }),
      item('led-resistor-1', 'resistor-220', ['e23', 'e29']),
      item('plus-1', 'jumper-wires', ['a29', 'F+30'], RED),
      item('transistor-2', 'transistor-pn2222', ['c30', 'c31', 'c32']),
      item('minus-2', 'jumper-wires', ['a30', 'F-29'], BLACK),
      item('led-2', 'led-yellow', ['b33', 'b32'], { volts: 2 }),
      item('led-resistor-2', 'resistor-220', ['e33', 'e39']),
      item('plus-2', 'jumper-wires', ['a39', 'F+40'], RED),
      // Each capacitor goes from leg C of one transistor to leg B of the other.
      item('capacitor-1', 'capacitor-10uf', ['g22', 'g24']),
      item('from-c-1', 'jumper-wires', ['e22', 'i22'], { color: '#2456c8' }),
      item('to-b-2', 'jumper-wires', ['i24', 'e31'], { color: '#1f9a45' }),
      item('base-resistor-2', 'resistor-100000', ['j24', 'j18']),
      item('base-plus-2', 'jumper-wires', ['h18', 'B+19'], RED),
      item('capacitor-2', 'capacitor-10uf', ['g32', 'g30']),
      item('from-c-2', 'jumper-wires', ['e32', 'i32'], { color: '#2456c8' }),
      item('to-b-1', 'jumper-wires', ['i30', 'e21'], { color: '#1f9a45' }),
      item('base-resistor-1', 'resistor-100000', ['j30', 'j36']),
      item('base-plus-1', 'jumper-wires', ['h36', 'B+37'], RED),
    ],
  },
  {
    name: 'Switch with light',
    about: 'Hold the button. A light inside the 4N35 switches the LED on the other side.',
    items: [
      ...power,
      item('red', 'jumper-wires', ['F+8', 'a10'], RED),
      item('button', 'push-button', ['e10', 'f10', 'e12', 'f12']),
      item('limit', 'resistor-330', ['c12', 'c20']),
      item('chip', 'optocoupler-4n35', ['e20', 'e21', 'e22', 'f22', 'f21', 'f20']),
      item('light-minus', 'jumper-wires', ['a21', 'F-20'], BLACK),
      item('emitter', 'jumper-wires', ['j22', 'B-20'], BLACK),
      item('led', 'led-red', ['g25', 'g21'], { volts: 2 }),
      item('resistor', 'resistor-220', ['i25', 'i31']),
      item('plus', 'jumper-wires', ['j31', 'B+26'], RED),
    ],
  },
  {
    name: '8 lights, 3 buttons',
    about:
      'Press the middle button to send a bit, then the right one to show it. To send a 1, first click the left button and pick “Hold down”.',
    items: [
      ...power,
      item('chip', 'chip-74hc595', [
        'e30',
        'e31',
        'e32',
        'e33',
        'e34',
        'e35',
        'e36',
        'e37',
        'f37',
        'f36',
        'f35',
        'f34',
        'f33',
        'f32',
        'f31',
        'f30',
      ]),
      item('power-wire', 'jumper-wires', ['j30', `B+${railHole(30)}`], RED),
      item('ground-wire', 'jumper-wires', ['a37', `F-${railHole(37)}`], BLACK),
      item('clear-wire', 'jumper-wires', ['j36', `B+${railHole(36)}`], RED),
      item('enable-wire', 'jumper-wires', ['j33', `B-${railHole(33)}`], BLACK),
      ...signalButton('data', 42, 'g', 32),
      ...signalButton('shift', 48, 'h', 35),
      ...signalButton('show', 54, 'j', 34),
      ...outputLed('A', 7, 'g31'),
      ...['B', 'C', 'D', 'E', 'F', 'G', 'H'].flatMap((letter, i) =>
        outputLed(letter, 10 + 3 * i, `${i % 2 ? 'b' : 'a'}${30 + i}`),
      ),
    ],
  },
  {
    name: 'Mix colors',
    about: 'All three colors of the RGB LED are on. Delete a red wire to change the mix.',
    items: [
      ...power,
      item('led', 'led-rgb', ['e20', 'e21', 'e22', 'e23'], { shared: '-' }),
      item('resistor-red', 'resistor-220', ['d20', 'd14']),
      item('resistor-green', 'resistor-220', ['c22', 'c28']),
      item('resistor-blue', 'resistor-220', ['b23', 'b31']),
      item('wire-red', 'jumper-wires', ['F+11', 'a14'], RED),
      item('wire-green', 'jumper-wires', ['F+24', 'a28'], RED),
      item('wire-blue', 'jumper-wires', ['F+28', 'a31'], RED),
      item('black', 'jumper-wires', ['a21', 'F-19'], BLACK),
    ],
  },
  {
    name: 'Blink with code',
    about:
      'Your first program: it switches an LED on and off. Change delay(1000) and press Upload.',
    items: [xiao, ...pinLed('a10', 20, 'j11')],
    code: { xiao: BLINK },
  },
  {
    name: 'Button with code',
    about: 'Each press switches the LED on or off. The code reads the button and decides.',
    items: [
      xiao,
      item('button', 'push-button', ['e20', 'f20', 'e22', 'f22']),
      item('button-signal', 'jumper-wires', ['a11', 'a20'], BLUE),
      item('button-black', 'jumper-wires', ['j22', 'i11'], BLACK),
      ...pinLed('a10', 27, 'j11'),
    ],
    code: { xiao: BUTTON },
  },
  {
    name: 'Knob with code',
    about: 'Move the slider of the potentiometer. The code measures it and dims the LED.',
    items: [
      xiao,
      item('potentiometer', 'potentiometer-10k', ['c20', 'c21', 'c22'], { turned: 50 }),
      item('knob-black', 'jumper-wires', ['a20', 'i11'], BLACK),
      item('knob-signal', 'jumper-wires', ['a10', 'a21'], BLUE),
      item('knob-red', 'jumper-wires', ['a22', 'j12'], RED),
      ...pinLed('a11', 27, 'j11'),
    ],
    code: { xiao: KNOB },
  },
  {
    name: 'Breathing light',
    about: 'The LED slowly gets brighter and dimmer. This is how code dims a light.',
    items: [xiao, ...pinLed('a10', 20, 'j11')],
    code: { xiao: BREATHE },
  },
  {
    name: 'Mix colors with code',
    about: 'The code fades the RGB LED through all its colors, with three dimmed pins.',
    items: [
      xiao,
      item('led', 'led-rgb', ['e28', 'e29', 'e30', 'e31'], { shared: '-' }),
      item('resistor-red', 'resistor-220', ['d28', 'd22']),
      item('resistor-green', 'resistor-220', ['c30', 'c36']),
      item('resistor-blue', 'resistor-220', ['b31', 'b39']),
      item('wire-red', 'jumper-wires', ['a10', 'a22'], RED),
      item('wire-green', 'jumper-wires', ['a11', 'a36'], GREEN),
      item('wire-blue', 'jumper-wires', ['a12', 'a39'], BLUE),
      item('black', 'jumper-wires', ['a29', 'j11'], BLACK),
    ],
    code: { xiao: RAINBOW },
  },
  {
    name: 'Night light with code',
    about: 'Click the photoresistor and make it dark. The code switches the LED on.',
    items: [
      xiao,
      item('sensor-red', 'jumper-wires', ['a20', 'j12'], RED),
      item('sensor', 'photoresistor', ['b20', 'b22'], { light: 3 }),
      item('sensor-signal', 'jumper-wires', ['a10', 'a22'], BLUE),
      item('sensor-resistor', 'resistor-10000', ['c22', 'c28']),
      item('sensor-black', 'jumper-wires', ['a28', 'i11'], BLACK),
      ...pinLed('a11', 32, 'j11'),
    ],
    code: { xiao: NIGHT_LIGHT },
  },
  {
    name: 'Talk to the board',
    about: 'Type on or off in the Serial Monitor, and the LED does what you say.',
    items: [xiao, ...pinLed('a10', 20, 'j11')],
    code: { xiao: TALK },
  },
  {
    name: 'Tilt sensor',
    about: 'Pick up the board and tilt it. The code reads the blue sensor and lights the LED.',
    items: [
      xiao,
      item('sensor', 'mpu6050', holes('e', 22, 29), { celsius: 25 }),
      item('sensor-red', 'jumper-wires', ['j12', 'a22'], RED),
      item('sensor-black', 'jumper-wires', ['i11', 'a23'], BLACK),
      item('sensor-clock', 'jumper-wires', ['a15', 'b24'], BLUE),
      item('sensor-data', 'jumper-wires', ['a14', 'b25'], GREEN),
      ...pinLed('a10', 33, 'j11'),
    ],
    code: { xiao: TILT },
  },
  {
    name: 'Hello screen',
    about: 'The code draws text and shapes on the color screen. Change a text or a color.',
    items: [xiao, ...screen(24)],
    code: { xiao: HELLO_SCREEN },
  },
  {
    name: 'Bubble level',
    about:
      'Pick up the board and tilt it. The bubble on the screen moves, and it’s green when level.',
    items: [
      xiao,
      item('sensor', 'mpu6050', holes('e', 22, 29), { celsius: 25 }),
      item('sensor-red', 'jumper-wires', ['j12', 'a22'], RED),
      item('sensor-black', 'jumper-wires', ['i11', 'a23'], BLACK),
      item('sensor-clock', 'jumper-wires', ['a15', 'b24'], BLUE),
      item('sensor-data', 'jumper-wires', ['a14', 'b25'], GREEN),
      ...screen(38),
    ],
    code: { xiao: BUBBLE },
  },
];
