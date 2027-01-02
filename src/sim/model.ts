// What a simulation model for a part looks like. Models live in ./models and are found on their own.
import type { Turn } from '../board/turn';
import type { Props } from '../parts/types';
import type { Element, RegulatorState } from './solver';

/** The placed part a model works on. */
export interface PartInput {
  item: string;
  name: string;
  /** The end of a leg or post, for use in elements. */
  leg(id: string): string;
  props: Props;
  /** The `sim` settings from the part file. */
  options: Record<string, unknown>;
  /** True while someone holds this part down. */
  pressed: boolean;
  /** How the part lies in the room. With no turn, its Z points up. */
  turn: Turn;
  /** What a chip knows from a moment ago. Empty when it was just switched on. */
  memory: Memory;
  /** What the person's code does with each leg right now. */
  pins: Readonly<Record<string, SteadyState | undefined>>;
  /** The same, but it says when a leg is switched too fast to see. */
  signals: PinStates;
}

/**
 * high: joined to the chip's 3.3V. low: joined to its GND. pullup and pulldown: the same, but so weakly
 * that anything else on the leg wins. input: the code only reads it. A leg that isn't listed isn't used.
 */
export type SteadyState = 'high' | 'low' | 'pullup' | 'pulldown' | 'input';
/** A number is a leg that is switched very fast: from 0 to 1, how much of the time it is high. */
export type PinState = SteadyState | number;
/** By leg. The light on the board is under LED. */
export type PinStates = Readonly<Record<string, PinState | undefined>>;

/**
 * What a chip keeps from one moment to the next. Something big, like a picture, may change in place. Then
 * its toJSON gives something short that is different after each change.
 */
export type Memory = Readonly<
  Record<string, string | boolean | number | readonly number[] | { toJSON(): number }>
>;

/** What the solver found, as seen by one part. */
export interface Answers {
  volts(leg: string): number | null;
  /** Current through one of this part's elements. */
  amps(element: string): number;
  state(element: string): RegulatorState | undefined;
  /** The voltages once every capacitor has had all the time it needs. */
  settled(): Pick<Answers, 'volts'>;
}

/** What a screen shows. */
export interface Picture {
  /** Different after each change. */
  readonly version: number;
  /** Writes red, green, blue and 255 for each pixel, line by line. */
  draw(into: Uint8Array): void;
}

export interface Reading {
  /** Current through the part, in amps. */
  amps: number;
  /** Voltage across the part. null when it isn't connected to power. */
  volts: number | null;
  /** 0 = dark, 1 = normal brightness. Only for parts that light up. */
  light?: number;
  /** The color of that light, for parts that can change it. */
  color?: string;
  /** For parts with several lights in one: how strong each is. */
  colors?: number[];
  /** beep: a steady tone. click: one click each time this starts or ends. */
  sound?: 'beep' | 'click';
  /** For screens, while they show something. */
  picture?: Picture;
  /** What it's doing, in simple words. */
  text?: string;
  /** For parts that run code: true while they have enough power to run. */
  isPowered?: boolean;
}

export interface Warning {
  id: string;
  /** danger: something would break or get hot. watch: it won't work as you expect. */
  level: 'danger' | 'watch';
  title: string;
  text: string;
  /** The parts it is about. */
  items: string[];
  /** Ids of warnings this one already explains, so they aren't shown too. */
  explains?: string[];
}

export type ModelWarning = Omit<Warning, 'items' | 'explains'> & {
  /** Points at the wires and buttons that carry the most current, not at this part. */
  blamesConductors?: boolean;
};

/** For a chip that code can talk to over two wires: SDA carries the bits, and SCL says when to look. */
export interface I2cChip {
  /** Its legs for these wires. */
  sda: string;
  scl: string;
  /** Undefined while it can't answer, like without power. */
  address(part: PartInput, answers: Pick<Answers, 'volts'>): number | undefined;
  /** Takes the bytes, and gives back as many as the program wants. */
  exchange(
    part: PartInput,
    bytes: Uint8Array,
    answerLength: number,
  ): { answer: Uint8Array; memory: Memory };
}

/** For a chip that code can send bytes to over a clock and a data wire (SPI). */
export interface SpiChip {
  /** Its legs for these wires. */
  clock: string;
  data: string;
  /** It only listens while this leg is LOW. */
  select: string;
  /** Other legs that tell it what the bytes are for. */
  others: string[];
  /** Starts it again while LOW. */
  reset: string;
  /** What takes in the bits. Undefined while it can't. Another one after a loss of power. */
  listener(part: PartInput): object | undefined;
  /** Gives back what goes wrong, in simple words. */
  receive(part: PartInput, bytes: Uint8Array, isHigh: (leg: string) => boolean): string | undefined;
}

export interface Model {
  elements(part: PartInput): Element[];
  /** For chips: what it knows after this moment. This can change its elements, like switching an output on. */
  remember?(part: PartInput, answers: Pick<Answers, 'volts'>): Memory;
  /** For parts that notice how time passes: what they know this many seconds later. */
  later?(part: PartInput, seconds: number): Memory;
  i2c?: I2cChip;
  spi?: SpiChip;
  /** The legs on which a real one hears SPI, when the app can't do that yet. */
  spiNotYet?: { clock: string; data: string };
  reading(part: PartInput, answers: Answers): Reading;
  warnings?(part: PartInput, answers: Answers, reading: Reading): ModelWarning[];
  /** Where current runs through the part, for the moving dots: from one leg to another, and which element carries it. */
  flows?: [from: string, to: string, element: string][];
  /** True for things that only pass current on, like wires. They get the blame in a short circuit. */
  conductor?: boolean;
}

/** The resistance of a jumper wire or a closed switch. Small, but not zero. */
export const WIRE_OHMS = 0.02;
/** A typical LED current. Brightness and dot speed are measured against it. */
export const TYPICAL_LED_AMPS = 0.0136;

/** Voltage from one leg to another, or null when either isn't connected to power. */
export function voltsAcross(
  part: PartInput,
  answers: Pick<Answers, 'volts'>,
  from: string,
  to: string,
) {
  const fromVolts = answers.volts(part.leg(from));
  const toVolts = answers.volts(part.leg(to));
  return fromVolts === null || toVolts === null ? null : fromVolts - toVolts;
}

export function voltsText(volts: number): string {
  return `${(Math.abs(volts) < 0.005 ? 0 : volts).toFixed(2)}V`;
}
/** Rounded, because parts like sensors are never exact. */
export function ohmsText(ohms: number): string {
  const rounded = Number(ohms.toPrecision(2));
  if (rounded >= 1e6) return `${rounded / 1e6}M ohm`;
  if (rounded >= 1e3) return `${rounded / 1e3}K ohm`;
  return `${rounded} ohm`;
}
export function ampsText(amps: number): string {
  if (Math.abs(amps) >= 1) return `${amps.toFixed(2)} A`;
  const milliamps = amps * 1000;
  const size = Math.abs(milliamps);
  if (size < 0.001) return '0 mA';
  if (size < 0.1) return `${milliamps.toFixed(3)} mA`;
  return `${milliamps.toFixed(size < 1 ? 2 : 1)} mA`;
}
