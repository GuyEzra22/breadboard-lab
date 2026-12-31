import {
  ampsText,
  voltsAcross,
  voltsText,
  WIRE_OHMS,
  type Answers,
  type Model,
  type ModelWarning,
  type PartInput,
  type SteadyState,
} from '../model';
import type { Element } from '../solver';

// ESP32-S3 datasheet v2.2, tables 5-2, 5-4 and 5-9.
const MIN_CHIP_VOLTS = 3;
/** Also the most a pin may get: 0.3V more than the chip's own 3.3V. */
const MAX_CHIP_VOLTS = 3.6;
const MAX_HIGH_AMPS = 0.04;
const MAX_LOW_AMPS = 0.028;
/** A pin at HIGH still has 2.64V at 40 mA. One at LOW has 0.495V at 28 mA. */
const HIGH_OHMS = (3.3 - 2.64) / MAX_HIGH_AMPS;
const LOW_OHMS = 0.495 / MAX_LOW_AMPS;
/** Built-in, for a pin that is read. */
const PULL_OHMS = 45_000;
/** Running at 240 MHz, without Wi-Fi. */
const CHIP_AMPS = 0.036;

// Seeed's page for the board: the 3V3 pin gives up to 700 mA.
const MAX_3V3_AMPS = 0.7;
const REGULATOR_DROPOUT_VOLTS = 0.3;

const USB_VOLTS = 5;
const USB_OHMS = 0.1;
/** Any USB port gives at least this much. Many give more. */
const USB_PORT_AMPS = 0.5;
const SHORT_AMPS = 3;
const MAX_5V_VOLTS = 5.5;

/** The light on the board is tiny next to an LED. */
const SMALL_LIGHT = 0.04;

const legsOf = (part: PartInput) => part.options.legs as string[];

const wire = (id: string, a: string, b: string): Element => ({
  id,
  kind: 'resistor',
  a,
  b,
  ohms: WIRE_OHMS,
});

function pinElements(part: PartInput): Element[] {
  return legsOf(part).flatMap((id): Element[] => {
    const pin = part.leg(id);
    const up = (ohms: number): Element[] => [
      { id: `${id}-high`, kind: 'resistor', a: part.leg('#3V3'), b: pin, ohms },
    ];
    const down = (ohms: number): Element[] => [
      { id: `${id}-low`, kind: 'resistor', a: pin, b: part.leg('#GND'), ohms },
    ];
    switch (part.pins[id]) {
      case 'high':
        return up(HIGH_OHMS);
      case 'low':
        return down(LOW_OHMS);
      case 'pullup':
        return up(PULL_OHMS);
      case 'pulldown':
        return down(PULL_OHMS);
      default:
        return [];
    }
  });
}

const chipVolts = (part: PartInput, answers: Answers) =>
  voltsAcross(part, answers, '#3V3', '#GND') ?? 0;

const hasPower = (part: PartInput, answers: Answers) => chipVolts(part, answers) >= MIN_CHIP_VOLTS;

function describe(part: PartInput, isPowered: boolean): string {
  if (!isPowered)
    return part.props.usb ? 'Not enough power to run.' : 'Off. Plug in its USB cable.';
  const pinsAt = (...states: SteadyState[]) =>
    legsOf(part).filter(id => states.some(state => part.signals[id] === state));
  const dimmed = legsOf(part).flatMap(id => {
    const state = part.signals[id];
    return typeof state === 'number' ? [`${id} (${Math.round(state * 100)}%)`] : [];
  });
  const groups: [name: string, ids: string[]][] = [
    ['HIGH', pinsAt('high')],
    ['LOW', pinsAt('low')],
    ['Dimmed', dimmed],
    ['Reads', pinsAt('input', 'pullup', 'pulldown')],
  ];
  const parts = groups.flatMap(([name, ids]) =>
    ids.length ? [`${name}: ${ids.join(', ')}.`] : [],
  );
  return ['On.', ...parts].join(' ');
}

function powerWarning(part: PartInput, answers: Answers): ModelWarning | undefined {
  const usbAmps = answers.amps('usb');
  const isShorted = answers.state('regulator') === 'limit' && chipVolts(part, answers) < 1;
  if (usbAmps > SHORT_AMPS || isShorted)
    return {
      id: 'short',
      level: 'danger',
      title: 'Short circuit',
      text: `The + and − sides of the ${part.name} are joined with almost nothing in between, so far too much current flows. Unplug the USB cable and take out the wire outlined in red.`,
      blamesConductors: true,
    };
  if ((voltsAcross(part, answers, '5V', 'GND') ?? 0) > MAX_5V_VOLTS)
    return {
      id: 'high-5v',
      level: 'danger',
      title: 'Too much voltage on the 5V pin',
      text: `It gets ${voltsText(voltsAcross(part, answers, '5V', 'GND')!)}. More than about 5V can break the board.`,
    };
  if (chipVolts(part, answers) > MAX_CHIP_VOLTS)
    return {
      id: 'high-3v3',
      level: 'danger',
      title: 'Too much voltage on the 3V3 pin',
      text: `It gets ${voltsText(chipVolts(part, answers))}. More than 3.6V can break the chip.`,
    };
  if (answers.state('regulator') === 'limit')
    return {
      id: 'overload',
      level: 'danger',
      title: 'Too much current from the 3V3 pin',
      text: 'Your circuit wants more than 700 mA. That is all this pin can give, so the voltage drops and the chip can restart.',
    };
  if (usbAmps > USB_PORT_AMPS)
    return {
      id: 'usb',
      level: 'watch',
      title: 'A lot of current from USB',
      text: `Your circuit takes ${ampsText(usbAmps)}. Some USB ports give only 500 mA and then switch off.`,
    };
}

function pinWarnings(part: PartInput, answers: Answers): ModelWarning[] {
  return legsOf(part).flatMap((id): ModelWarning[] => {
    const volts = voltsAcross(part, answers, id, 'GND') ?? 0;
    if (volts > MAX_CHIP_VOLTS)
      return [
        {
          id: `${id}-volts`,
          level: 'danger',
          title: `Too much voltage on ${id}`,
          text: `It gets ${voltsText(volts)}. The pins are made for 3.3V, and more than 3.6V can break the chip.`,
        },
      ];
    const isHigh = part.pins[id] === 'high';
    const amps = Math.abs(answers.amps(`${id}-${isHigh ? 'high' : 'low'}`));
    const most = isHigh ? MAX_HIGH_AMPS : MAX_LOW_AMPS;
    if (amps <= most) return [];
    return [
      {
        id: `${id}-amps`,
        level: 'danger',
        title: `Too much current through ${id}`,
        text: `${ampsText(amps)} flows through it. A pin at ${isHigh ? 'HIGH' : 'LOW'} is made for about ${ampsText(most)}. Put a 220 ohm resistor in line with an LED, and never join a pin straight to + or −.`,
      },
    ];
  });
}

const model: Model = {
  elements: part => [
    ...(part.props.usb
      ? [
          {
            id: 'usb',
            kind: 'battery',
            plus: part.leg('#5V'),
            minus: part.leg('#GND'),
            volts: USB_VOLTS,
            ohms: USB_OHMS,
          } as const,
        ]
      : []),
    {
      id: 'regulator',
      kind: 'regulator',
      input: part.leg('#5V'),
      output: part.leg('#3V3'),
      ground: part.leg('#GND'),
      volts: 3.3,
      dropout: REGULATOR_DROPOUT_VOLTS,
      limit: MAX_3V3_AMPS,
      idle: CHIP_AMPS,
    },
    wire('5V', part.leg('#5V'), part.leg('5V')),
    wire('3V3', part.leg('#3V3'), part.leg('3V3')),
    wire('GND', part.leg('GND'), part.leg('#GND')),
    ...pinElements(part),
  ],
  // The legs' names are the same on every board this model is for, but not every board has them all.
  flows: [
    ['GND', '5V', '5V'],
    ['GND', '3V3', '3V3'],
    ...Array.from({ length: 11 }, (_, i) => `D${i}`).flatMap((id): [string, string, string][] => [
      ['GND', id, `${id}-high`],
      [id, 'GND', `${id}-low`],
    ]),
  ],
  reading(part, answers) {
    const isPowered = hasPower(part, answers);
    return {
      amps: answers.amps('usb'),
      volts: voltsAcross(part, answers, '#3V3', '#GND'),
      isPowered,
      light: isPowered && part.pins.LED === 'high' ? SMALL_LIGHT : 0,
      text: describe(part, isPowered),
    };
  },
  warnings(part, answers) {
    const power = powerWarning(part, answers);
    return [...(power ? [power] : []), ...pinWarnings(part, answers)];
  },
};
export default model;
