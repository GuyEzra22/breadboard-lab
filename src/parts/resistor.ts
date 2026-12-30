// Shared recipe for all resistors: each value in ./kit only gives its ohms and quantity.
import type { PartDef } from './types';

/** Band colors for the digits 0 to 9. */
const DIGIT_COLORS = [
  'black',
  'brown',
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
  'gray',
  'white',
];

/** Color names of the bands. digits = 2 for four-band parts, 3 for five-band parts. */
export function bandColors(ohms: number, digits: 2 | 3): string[] {
  const power = Math.floor(Math.log10(ohms)) - (digits - 1);
  const number = String(Math.round(ohms / 10 ** power)).padStart(digits, '0');
  const multipliers: Record<number, string> = { [-1]: 'gold', [-2]: 'silver', ...DIGIT_COLORS };
  const tolerance = digits === 2 ? 'gold' : 'brown';
  return [...[...number].map(digit => DIGIT_COLORS[+digit]!), multipliers[power]!, tolerance];
}

export function ohmsText(ohms: number): string {
  if (ohms >= 1e6) return `${ohms / 1e6}M`;
  if (ohms >= 1e3) return `${ohms / 1e3}K`;
  return `${ohms} ohm`;
}

export function resistor(ohms: number, quantity: number, use: string): PartDef {
  const label = ohmsText(ohms);
  const four = bandColors(ohms, 2);
  const five = bandColors(ohms, 3);
  return {
    id: `resistor-${ohms}`,
    name: `Resistor ${label}`,
    category: 'Resistors',
    quantity,
    order: ohms,
    keywords: `${ohms} ohms Ω ${four.join(' ')} ${ohms >= 1000 ? `${ohms / 1000}k` : `${ohms}r`}`,
    legs: 'bendy',
    reach: { min: 4, max: 16 },
    pins: [
      { id: '1', name: 'Leg 1', info: 'Either end. Both legs are the same.', at: [0, 0] },
      { id: '2', name: 'Leg 2', info: 'The other end.', at: [6, 0] },
    ],
    info: {
      what: `Slows down electricity. A bigger number lets less through. ${use}`,
      direction: 'No + or −. It works the same both ways round.',
      howTo:
        'Put the two legs in different columns, so the electricity has to go through the resistor. You can drag each leg to its own hole.',
      check: `Resistors have no number printed on them, only color bands. With 4 bands, this value is ${four.join(', ')}. With 5 bands, it is ${five.join(', ')}. The model here shows the 4-band version.`,
    },
    shape: { kind: 'resistor', bands: four },
    sim: { model: 'resistor', ohms },
  };
}
