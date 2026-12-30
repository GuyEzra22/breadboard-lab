// Shared recipe for the single-color LEDs.
import type { PartDef } from './types';

/** `volts`: what the LED uses up when lit. More than one choice means the kit could have either kind. */
export function led(
  color: string,
  lens: string,
  volts: { value: number; label: string }[],
): PartDef {
  return {
    id: `led-${color}`,
    name: `${color[0]!.toUpperCase()}${color.slice(1)} LED`,
    category: 'Lights',
    quantity: 10,
    keywords: 'light lamp diode',
    legs: 'bendy',
    reach: { min: 1, max: 5 },
    pins: [
      {
        id: '+',
        name: 'Long leg (+)',
        polarity: '+',
        info: 'Goes toward the + side of the power.',
        at: [0, 0],
      },
      {
        id: '-',
        name: 'Short leg (−)',
        polarity: '-',
        info: 'Goes toward the − side of the power. The plastic rim is flat on this side.',
        at: [1, 0],
      },
    ],
    info: {
      what: `A small ${color} light. It only works in one direction.`,
      direction:
        'Yes, direction matters. The long leg is + and the short leg is −. Backwards, it stays dark.',
      howTo:
        'Always put a resistor in line with it (220 ohm is a good start). Without one, too much electricity flows and the LED burns out. Put the two legs in different columns.',
      check:
        volts.length > 1
          ? 'Green LEDs come in two kinds. Older ones use about 2.1V and bright modern ones about 3.1V. We can’t tell which is in your kit. If yours is clearly dimmer than the red one at 3.3V, pick the bright kind.'
          : `The simulation assumes this LED uses about ${volts[0]!.value}V, which is typical for this color. Yours can differ a little.`,
    },
    props: { volts: volts[0]!.value },
    ...(volts.length > 1
      ? { options: [{ prop: 'volts', label: 'Kind of LED', choices: volts }] }
      : {}),
    shape: { kind: 'led', lens },
    sim: { model: 'led' },
  };
}
