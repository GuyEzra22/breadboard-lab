import type { PartDef, PinDef } from '../types';

const PINS_PER_SIDE = 8;

/** Numbers go along the front from left to right, then back along the other side. */
function leg(number: number, id: string, label: string, info: string): PinDef {
  const isFront = number <= PINS_PER_SIDE;
  const at: PinDef['at'] = isFront ? [number - 1, 0] : [2 * PINS_PER_SIDE - number, -3];
  return { id, name: `Leg ${number} (${label})`, short: String(number), info, at };
}
const output = (number: number, letter: string, place: string) =>
  leg(number, `Q${letter}`, `Q${letter}`, `Output for the ${place} bit.`);

// Legs and limits: TI SN74HC595 datasheet (SCLS041J).
export default {
  id: 'chip-74hc595',
  name: '74HC595 chip',
  category: 'Chips and transistors',
  quantity: 1,
  keywords: 'shift register sn74hc595 outputs bits',
  legs: 'rigid',
  pins: [
    output(1, 'B', '2nd'),
    output(2, 'C', '3rd'),
    output(3, 'D', '4th'),
    output(4, 'E', '5th'),
    output(5, 'F', '6th'),
    output(6, 'G', '7th'),
    output(7, 'H', '8th'),
    leg(8, 'GND', 'GND', 'Goes to −.'),
    leg(9, 'QH2', 'QH′', 'Passes bits on to SER of a second chip. Leave it empty if you have one.'),
    leg(10, 'SRCLR', 'SRCLR', 'Clear. At −, it empties the waiting bits. Normally it goes to +.'),
    leg(
      11,
      'SRCLK',
      'SRCLK',
      'Shift. Each time it goes from − to +, the chip takes in one bit from SER.',
    ),
    leg(
      12,
      'RCLK',
      'RCLK',
      'Show. When it goes from − to +, the waiting bits appear on the outputs.',
    ),
    leg(13, 'OE', 'OE', 'Outputs on or off. At −, they are on. At +, they are all off.'),
    leg(14, 'SER', 'SER', 'Data. The next bit: + is a 1 and − is a 0.'),
    output(15, 'A', 'newest'),
    leg(16, 'VCC', 'VCC', 'Power for the chip, 2V to 6V. Goes to +.'),
  ],
  body: { w: 7.7, d: 2.5, cx: 3.5, cz: -1.5 },
  info: {
    what: 'Controls 8 outputs using only 3 wires. You send it 8 bits (each one is a 1 or a 0), one after the other. Then you tell it to show them all at once. This kind of chip is called a shift register.',
    direction:
      'Yes, direction matters. Hold it with the notch on the left. Leg 1 is then at the front left, and leg 16 is behind it.',
    howTo:
      'Place it across the groove in the middle of the board. Connect VCC and SRCLR to +, and GND and OE to −. To send a bit, set SER to + for a 1 or − for a 0, then make SRCLK go to + once. When all bits are in, make RCLK go to + once. Put a 1K resistor in line with each LED.',
    check:
      'A real button bounces: one press can count as a few. Here, one press is always one. A real chip also shows random lights when you switch it on. This one starts with all of them off.',
  },
  shape: { kind: 'chip', perSide: PINS_PER_SIDE, print: '74HC595' },
  sim: { model: 'shift-register' },
} satisfies PartDef;
