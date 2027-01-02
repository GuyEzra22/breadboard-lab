import {
  ampsText,
  voltsAcross,
  voltsText,
  type Answers,
  type Memory,
  type Model,
  type ModelWarning,
  type PartInput,
} from '../model';
import type { Element } from '../solver';

// SN74HC595 datasheet (TI, SCLS041J).
const MIN_VOLTS = 2;
const MAX_VOLTS = 6;
const MAX_OUTPUT_AMPS = 0.035;
const MAX_TOTAL_AMPS = 0.07;
/** Shares of the supply voltage: above the first, an input counts as 1. Below the second, as 0. */
const HIGH = 0.7;
const LOW = 0.3;
/** From the output voltages at 6 mA and 4.5V. At 3.3V, a real one is a bit weaker. */
const HIGH_OHMS = 33;
const LOW_OHMS = 28;
const CHIP_OHMS = 1e6;

/**
 * An input lets almost nothing through. These two pull a loose one to a voltage that a connected one
 * hardly ever has. That's how the app notices it.
 */
const LOOSE_OHMS = { up: 1e8, down: 1.5e8 };
const LOOSE_SHARE = LOOSE_OHMS.down / (LOOSE_OHMS.up + LOOSE_OHMS.down);
const LOOSE_MARGIN = 0.02;

const OUTPUTS = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH'];
/** Passes the last bit on to a next chip. */
const PASS_ON = 'QH2';
const INPUTS = { SRCLR: 10, SRCLK: 11, RCLK: 12, OE: 13, SER: 14 };
type Input = keyof typeof INPUTS;
const INPUT_NAMES = Object.keys(INPUTS) as Input[];

const NO_BITS = '0'.repeat(OUTPUTS.length);
const ALL_BITS = '1'.repeat(OUTPUTS.length);
/**
 * For trying out what would happen with other bits. The inputs' last values are left out, so nothing
 * counts as a step from − to +.
 */
export const outputsOn: Memory = { waiting: NO_BITS, shown: ALL_BITS };
export const outputsOff: Memory = { waiting: NO_BITS, shown: NO_BITS };
export const bitsOnly = ({ waiting, shown }: Memory): Memory =>
  shown === undefined ? {} : { waiting: waiting!, shown };

const supplyVolts = (part: PartInput, answers: Pick<Answers, 'volts'>) =>
  voltsAcross(part, answers, 'VCC', 'GND') ?? 0;
/** The voltage on an input, as a share of the supply. */
const shareAt = (part: PartInput, answers: Pick<Answers, 'volts'>, input: Input) =>
  (voltsAcross(part, answers, input, 'GND') ?? 0) / supplyVolts(part, answers);
const isOn = ({ memory }: PartInput) => 'waiting' in memory;

function output(part: PartInput, id: string, bit: string): Element {
  return bit === '1'
    ? { id: `${id}-high`, kind: 'resistor', a: part.leg('VCC'), b: part.leg(id), ohms: HIGH_OHMS }
    : { id: `${id}-low`, kind: 'resistor', a: part.leg(id), b: part.leg('GND'), ohms: LOW_OHMS };
}

const sum = (amps: number[]) => amps.reduce((total, one) => total + one, 0);
const listed = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Problems with the power. Nothing else matters until they are solved. */
function powerWarning(part: PartInput, answers: Answers): ModelWarning | undefined {
  const volts = supplyVolts(part, answers);
  if (volts > MAX_VOLTS)
    return {
      id: 'too-high',
      level: 'danger',
      title: 'Too much voltage for the 74HC595',
      text: `It gets ${voltsText(volts)}. It is made for 2V to 6V. Use the 5V of the power module.`,
    };
  if (volts < -0.5)
    return {
      id: 'swapped',
      level: 'danger',
      title: 'The power of the 74HC595 is backwards',
      text: 'A real one gets hot and breaks. Leg 16 (VCC) goes to + and leg 8 (GND) goes to −.',
    };
  const legs = ['VCC', 'GND', ...INPUT_NAMES].flatMap(id => answers.volts(part.leg(id)) ?? []);
  const powerIsNear = Math.max(...legs) - Math.min(...legs) >= MIN_VOLTS;
  if (volts < MIN_VOLTS && powerIsNear)
    return {
      id: 'no-power',
      level: 'watch',
      title: 'The 74HC595 has no power',
      text: 'Connect leg 16 (VCC) to + and leg 8 (GND) to −. It needs both to work.',
    };
}

function inputWarnings(part: PartInput, answers: Answers): ModelWarning[] {
  const legsWhere = (test: (share: number) => boolean) =>
    INPUT_NAMES.filter(id => test(shareAt(part, answers, id))).map(id => `${INPUTS[id]} (${id})`);
  const isLoose = (share: number) => Math.abs(share - LOOSE_SHARE) < LOOSE_MARGIN;
  const loose = legsWhere(isLoose);
  const unclear = legsWhere(share => share > LOW && share < HIGH && !isLoose(share));
  const warnings: ModelWarning[] = [];
  if (loose.length)
    warnings.push({
      id: 'loose',
      level: 'watch',
      title: 'Legs of the 74HC595 hang loose',
      text: `Nothing holds ${listed(loose)} at + or −, so a real chip acts at random. OE goes to − and SRCLR goes to +. A leg with a button also needs a 10K resistor to −.`,
    });
  if (unclear.length)
    warnings.push({
      id: 'unclear',
      level: 'watch',
      title: 'The 74HC595 can’t tell if an input is on',
      text: `The voltage on ${listed(unclear)} is halfway between + and −. Bring it close to one of them.`,
    });
  return warnings;
}

function currentWarnings(answers: Answers): ModelWarning[] {
  const all = [...OUTPUTS, PASS_ON];
  const sources = all.map(id => answers.amps(`${id}-high`));
  const sinks = all.map(id => answers.amps(`${id}-low`));
  const biggest = Math.max(...[...sources, ...sinks].map(Math.abs));
  const total = Math.max(Math.abs(sum(sources)), Math.abs(sum(sinks)));
  if (biggest > MAX_OUTPUT_AMPS)
    return [
      {
        id: 'output',
        level: 'danger',
        title: 'Too much current for one output of the 74HC595',
        text: `${ampsText(biggest)} flows through one leg. The most it can take is 35 mA. Put a 1K resistor in line with each LED.`,
      },
    ];
  if (total > MAX_TOTAL_AMPS)
    return [
      {
        id: 'total',
        level: 'danger',
        title: 'Too much current for the whole 74HC595',
        text: `All outputs together carry ${ampsText(total)}. The most it can take is 70 mA. Use bigger resistors, like 1K for each LED.`,
      },
    ];
  return [];
}

const model: Model = {
  spiNotYet: { clock: 'SRCLK', data: 'SER' },
  elements(part) {
    const { waiting, shown, OE } = part.memory;
    const pulls = INPUT_NAMES.flatMap((id): Element[] => [
      {
        id: `${id}-up`,
        kind: 'resistor',
        a: part.leg('VCC'),
        b: part.leg(id),
        ohms: LOOSE_OHMS.up,
      },
      {
        id: `${id}-down`,
        kind: 'resistor',
        a: part.leg(id),
        b: part.leg('GND'),
        ohms: LOOSE_OHMS.down,
      },
    ]);
    return [
      { id: 'chip', kind: 'resistor', a: part.leg('VCC'), b: part.leg('GND'), ohms: CHIP_OHMS },
      ...pulls,
      ...(isOn(part) && !OE ? OUTPUTS.map((id, i) => output(part, id, (shown as string)[i]!)) : []),
      ...(isOn(part) ? [output(part, PASS_ON, (waiting as string).at(-1)!)] : []),
    ];
  },
  flows: [...OUTPUTS, PASS_ON].flatMap((id): [string, string, string][] => [
    ['VCC', id, `${id}-high`],
    [id, 'GND', `${id}-low`],
  ]),
  remember(part, answers) {
    if (supplyVolts(part, answers) < MIN_VOLTS) return {};
    const { memory } = part;
    // In between, an input keeps its last value.
    const level = (id: Input) => {
      const share = shareAt(part, answers, id);
      return share >= HIGH || (share > LOW && memory[id] === true);
    };
    const levels = Object.fromEntries(INPUT_NAMES.map(id => [id, level(id)])) as Record<
      Input,
      boolean
    >;
    const rises = (id: Input) => memory[id] === false && levels[id];

    // A real one wakes up with random bits. Here it starts empty.
    const before = (memory.waiting as string | undefined) ?? NO_BITS;
    let waiting = before;
    if (rises('SRCLK')) waiting = (levels.SER ? '1' : '0') + before.slice(0, -1);
    if (!levels.SRCLR) waiting = NO_BITS;
    // With both clocks joined, the outputs show the bits from before the shift.
    const shown = rises('RCLK') ? before : ((memory.shown as string | undefined) ?? NO_BITS);
    return { waiting, shown, ...levels };
  },
  reading(part, answers) {
    const { waiting, shown, OE } = part.memory;
    const outputs = OE
      ? 'Its outputs are off, because OE (leg 13) is at +.'
      : `Its outputs QA to QH show ${shown}.`;
    return {
      amps: sum([...OUTPUTS, PASS_ON].map(id => answers.amps(`${id}-high`))),
      volts: voltsAcross(part, answers, 'VCC', 'GND'),
      text: isOn(part) ? `${outputs} Waiting inside: ${waiting}.` : 'It has no power.',
    };
  },
  warnings(part, answers) {
    const power = powerWarning(part, answers);
    if (power) return [power];
    return isOn(part) ? [...inputWarnings(part, answers), ...currentWarnings(answers)] : [];
  },
};
export default model;
