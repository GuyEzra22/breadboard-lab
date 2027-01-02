// What a part definition file contains. Nothing here knows about 3D or math:
// `shape.kind` names a file in src/view/shapes, `sim.model` names one in src/sim/models.

import type { Turn } from '../board/turn';
import type { OwnPart } from './own';

export type Props = Record<string, string | number | boolean>;

export interface PinDef {
  id: string;
  name: string;
  /** Used on the close-up picture when the legs are too close for full names. */
  short?: string;
  /** What this leg is for, in simple words. */
  info: string;
  polarity?: '+' | '-';
  /** Position in hole pitches, measured from the first leg. */
  at: [x: number, z: number];
  /** What this end goes into. A hole unless it says otherwise. */
  fits?: 'hole' | 'post' | 'jack';
}

/** A place on a part where something else can plug in, like a metal pin or a power socket. */
export interface PostDef {
  /** The same id as a leg means it's the same piece of metal as that leg. */
  id: string;
  name: string;
  kind: 'post' | 'jack';
  /** x and z from the first leg, y above the board's surface. */
  at: [x: number, y: number, z: number];
}

/** A setting the person can change on a placed part. */
export type OptionDef = ChoiceOption | SliderOption;

export interface ChoiceOption {
  prop: string;
  label: string;
  choices: { value: string | number | boolean; label: string }[];
}
export interface SliderOption {
  prop: string;
  label: string;
  slider: { min: number; max: number; step: number };
  /** The value in words, like "25°C". */
  text(value: number): string;
}

export type Category =
  | 'Wires'
  | 'Resistors'
  | 'Lights'
  | 'Buttons and knobs'
  | 'Power'
  | 'Sound'
  | 'Sensors'
  | 'Capacitors'
  | 'Chips and transistors'
  | 'Boards and connectors'
  | 'Other parts';

/** What the app must know about a part that runs the person's code. */
export interface ControllerDef {
  /** The short name for texts. */
  name: string;
  /** The number the chip uses for each leg that code can control. */
  gpio: Record<string, number>;
  /** The little light on the board that code can switch. */
  led: { gpio: number; litWhen: 'high' | 'low' };
  /** What the chip takes for HIGH when it reads a leg, in volts. */
  highFrom: number;
  /** The legs that can measure a voltage, and the voltage at which the number stops growing. */
  analog: { legs: string[]; fullVolts: number };
  /** The names a sketch can use, on top of the legs' own names. */
  pinNames: Record<string, number>;
  /** Says which board this is, for code that asks. */
  defines: string[];
}

export interface PartDef {
  id: string;
  name: string;
  category: Category;
  quantity: number;
  /** Position inside its category, smallest first. */
  order?: number;
  /** Extra words that should find this part in search. */
  keywords?: string;
  pins: PinDef[];
  /**
   * rigid: legs keep their spacing. bendy: each leg can go to its own hole.
   * wire: like bendy, but drawn by clicking two holes.
   * plug: goes into a socket on another part and turns with it.
   */
  legs: 'rigid' | 'bendy' | 'wire' | 'plug';
  posts?: PostDef[];
  options?: OptionDef[];
  /** For parts cut from a longer strip: which part's quantity it uses, and how much of it. */
  cutFrom?: { part: string; pieces: number; perWhole: number };
  /** False for parts on the wish list. */
  owned?: boolean;
  /** Shortest and longest distance between bendy legs, in hole pitches. */
  reach?: { min: number; max: number };
  /** Space a rigid part takes on the board. cx, cz: its middle, from the first leg. */
  body?: { w: number; d: number; cx: number; cz: number };
  props?: Props;
  /** Legs and posts that are joined by metal inside the part, as pairs of ids. May depend on the part's settings. */
  joins?: [string, string][] | ((props: Props) => [string, string][]);
  info: {
    what: string;
    /** Does it matter which way round it goes? */
    direction: string;
    howTo: string;
    /** Something that differs between products and must be checked on the real part. */
    check?: string;
  };
  shape?: { kind: string; [key: string]: unknown };
  sim?: { model: string; [key: string]: unknown };
  controller?: ControllerDef;
  /** For parts that feel how the board is held: where their own X, Y and Z point. */
  axes?: Turn;
  /** For parts the person added: what they filled in. */
  own?: OwnPart;
  /** Set while the part can't be placed yet: the build phase that adds it. */
  comingIn?: number;
}
