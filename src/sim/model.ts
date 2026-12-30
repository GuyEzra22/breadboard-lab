// What a simulation model for a part looks like. Models live in ./models and are found on their own.
import type { Props } from '../parts/types';
import type { Element, RegulatorState } from './solver';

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
}
export interface Answers {
  volts(leg: string): number | null;
  /** Current through one of this part's elements. */
  amps(element: string): number;
  state(element: string): RegulatorState | undefined;
}

export interface Reading {
  /** Current through the part, in amps. */
  amps: number;
  /** Voltage across the part. null when it isn't connected to power. */
  volts: number | null;
  /** 0 = dark, 1 = normal brightness. Only for parts that light up. */
  light?: number;
  /** What it's doing, in simple words. */
  text?: string;
}
export interface Warning {
  id: string;
  /** danger: something would break or get hot. watch: it won't work as you expect. */
  level: 'danger' | 'watch';
  title: string;
  text: string;
  items: string[];
}

export interface Model {
  elements(p: PartInput): Element[];
  reading(p: PartInput, a: Answers): Reading;
  warnings?(p: PartInput, a: Answers, r: Reading): Omit<Warning, 'items'>[];
  /** Where current runs through the part, for the moving dots: from one leg to another, and which element carries it. */
  flows?: [from: string, to: string, element: string][];
}

/** The resistance of a jumper wire or a closed switch. Small, but not zero. */
export const WIRE_OHMS = 0.02;
export const amount = (x: number, unit: string): string => {
  const a = Math.abs(x);
  if (unit === 'A' && a < 1) {
    const m = x * 1000;
    return Math.abs(m) < 0.001
      ? '0 mA'
      : `${Math.abs(m) < 0.1 ? m.toFixed(3) : Math.abs(m) < 1 ? m.toFixed(2) : m.toFixed(1)} mA`;
  }
  return `${(a < 0.005 ? 0 : x).toFixed(2)}${unit === 'V' ? 'V' : ` ${unit}`}`;
};
