// Brings the bytes that running code sends out (SPI) to the chips that are wired to its board. Each chip
// listens to a clock and a data wire, but only while its select leg is LOW.
import type { FindPart, Item } from '../board/circuit';
import { trace } from '../board/connect';
import type { PinStates, SpiChip } from './model';
import { nodeFinder, remind, simParts, voltsIn, type Moment, type SimPart } from './simulate';

/** What code does on the pins of its board. The states of the pins already have it in them. */
export type Signal =
  /** This leg has changed. Code can also send bit by bit, by switching two pins itself. */
  | { leg: string }
  /** Whole bytes, over these two legs. */
  | { clock: string; data: string; bytes: Uint8Array };

/** ST7789VW datasheet, table 2. Other chips at 3.3V are close to it. */
const HIGH_VOLTS = 0.7 * 3.3;

/** One chip, and how it is wired to the board. */
interface Line {
  part: SimPart;
  chip: SpiChip;
  /** By leg of the chip: the leg of the board that it is joined to. */
  wiredTo: Map<string, string>;
  /** The bits of a byte that is still coming in, with a 1 in front. */
  bits: number;
  wasHigh: boolean;
  /** Half a byte is lost when this changes. */
  listener?: object;
  /** True when its GND is joined to the GND of the board. */
  hasGround: boolean;
}

/** All chips that one board can send to. */
export class SpiBus {
  private lines: Line[] = [];
  /** Legs of the board that only such chips are joined to. */
  private quiet = new Set<string>();
  private parts: SimPart[];
  private board?: SimPart;
  private nodeOf: (end: string) => string;
  private moment?: Moment;
  /** What is always wrong with the wires, by the legs that code sends over. */
  private wrongWires = new Map<string, string>();

  constructor(
    private items: Item[],
    private find: FindPart,
    private split: boolean,
    from: string,
  ) {
    const parts = simParts(items, find, {});
    this.parts = parts;
    this.nodeOf = nodeFinder(parts, items, find, split);
    this.board = parts.find(({ item }) => item.id === from);
    const chips = parts.flatMap(part => (part.model.spi ? [{ part, chip: part.model.spi }] : []));
    if (!this.board || !chips.length) return;
    const isOnGround = this.wireOf('GND');
    this.lines = chips.map(({ part, chip }) => ({
      part,
      chip,
      wiredTo: new Map(),
      bits: 1,
      wasHigh: false,
      hasGround: isOnGround(part, 'GND'),
    }));
    for (const leg of Object.keys(this.board.def.controller?.gpio ?? {}))
      this.follow(leg, this.board, parts);
  }

  /** Tells which legs of other parts are joined to this leg of the board. */
  private wireOf(leg: string): (part: SimPart, id: string) => boolean {
    const { items, find, split, board } = this;
    const strips = new Set(board && trace(items, find, holeOf(board, leg), split).strips);
    return ({ input }, id) => strips.has(this.nodeOf(input.leg(id)));
  }

  /** Finds out what is on the wire of one leg. */
  private follow(leg: string, board: SimPart, parts: SimPart[]) {
    const isOnWire = this.wireOf(leg);
    for (const { part, chip, wiredTo } of this.lines)
      for (const id of [...legsOf(chip), chip.reset]) if (isOnWire(part, id)) wiredTo.set(id, leg);

    const others = parts.flatMap(part =>
      part.model.conductor
        ? []
        : part.def.pins
            .filter(({ id }) => isOnWire(part, id) && !(part === board && id === leg))
            .map(({ id }) => !!part.model.spi && legsOf(part.model.spi).includes(id)),
    );
    if (others.length && others.every(Boolean)) this.quiet.add(leg);
  }

  /** True when a change of this leg makes no difference to the rest of the circuit. */
  isQuiet(leg: string): boolean {
    return this.quiet.has(leg);
  }

  /** Gives back why nobody can hear it, in simple words. */
  hear(signal: Signal, pins: PinStates, moment?: Moment): string | undefined {
    if (!moment) return undefined;
    this.goTo(moment);
    return 'bytes' in signal ? this.hearBytes(signal, pins) : this.hearLeg(signal.leg, pins);
  }

  private goTo(moment: Moment) {
    if (moment === this.moment) return;
    this.moment = moment;
    for (const line of this.lines) {
      line.part = remind([line.part], moment.memories)[0]!;
      const listener = line.chip.listener(line.part.input);
      if (listener !== line.listener) line.bits = 1;
      line.listener = listener;
    }
  }

  private hearBytes(
    { clock, data, bytes }: Extract<Signal, { bytes: unknown }>,
    pins: PinStates,
  ): string | undefined {
    const wired = this.lines.filter(
      ({ chip, wiredTo }) => wiredTo.get(chip.clock) === clock && wiredTo.get(chip.data) === data,
    );
    if (!wired.length) return this.wrongWire(clock, data);
    const selected = wired.filter(line => this.isHigh(line, line.chip.select, pins) === false);
    if (!selected.length) return this.whyNotSelected(wired[0]!, pins);
    return selected.map(line => this.pass(line, bytes, pins)).find(Boolean);
  }

  private hearLeg(leg: string, pins: PinStates): string | undefined {
    let note: string | undefined;
    for (const line of this.lines) {
      const { chip, wiredTo } = line;
      if (wiredTo.get(chip.select) === leg) line.bits = 1;
      if (wiredTo.get(chip.clock) !== leg) continue;
      const isHigh = pins[leg] === 'high';
      const isRising = isHigh && !line.wasHigh;
      line.wasHigh = isHigh;
      // Chips look at the data each time the clock goes up.
      if (!isRising || this.isHigh(line, chip.select, pins) !== false) continue;
      line.bits = (line.bits << 1) | Number(!!this.isHigh(line, chip.data, pins));
      if (line.bits < 256) continue;
      const byte = Uint8Array.of(line.bits);
      line.bits = 1;
      note = this.pass(line, byte, pins) ?? note;
    }
    return note;
  }

  private pass(line: Line, bytes: Uint8Array, pins: PinStates): string | undefined {
    const { chip, part } = line;
    const loose = chip.others.find(leg => this.isHigh(line, leg, pins) === undefined);
    if (loose) return looseLeg(line, loose);
    const problem = chip.receive(part.input, bytes, leg => !!this.isHigh(line, leg, pins));
    return problem ?? this.whyNotForReal(line, pins);
  }

  /** What the app lets pass, but a real chip may not. */
  private whyNotForReal(line: Line, pins: PinStates): string | undefined {
    const { name } = line.part.input;
    const onlyHere = 'It works here, but a real one may stay dark.';
    if (!line.hasGround)
      return `The GND of the ${name} isn’t joined to the GND of the ${this.board!.input.name}. ${onlyHere} Connect the two with a wire.`;
    const { reset } = line.chip;
    if (this.isHigh(line, reset, pins) === undefined) return `${looseLeg(line, reset)} ${onlyHere}`;
  }

  /** Undefined when nothing holds this leg of the chip at HIGH or LOW. */
  private isHigh({ part, wiredTo }: Line, leg: string, pins: PinStates): boolean | undefined {
    const state = pins[wiredTo.get(leg) ?? ''];
    if (state === 'high' || state === 'low') return state === 'high';
    const volts = voltsIn(this.moment!.solution, this.nodeOf);
    const [own, ground] = [volts(part.input.leg(leg)), volts(part.input.leg('GND'))];
    return own === null || ground === null ? undefined : own - ground > HIGH_VOLTS;
  }

  private whyNotSelected(line: Line, pins: PinStates): string {
    const { select } = line.chip;
    if (this.isHigh(line, select, pins) === undefined) return looseLeg(line, select);
    const leg = line.wiredTo.get(select);
    return `The ${line.part.input.name} doesn’t listen, because its ${select}${leg ? `, on ${leg},` : ''} is at HIGH. Your code has to set it to LOW while it sends. Check that your code uses the right pin for ${select}.`;
  }

  private wrongWire(clock: string, data: string): string {
    const key = `${clock} ${data}`;
    const known = this.wrongWires.get(key);
    if (known) return known;
    const note = this.describeWrongWire(clock, data);
    this.wrongWires.set(key, note);
    return note;
  }
  private describeWrongWire(clock: string, data: string): string {
    const [isOnClock, isOnData] = [this.wireOf(clock), this.wireOf(data)];
    const other = this.parts.find(part => {
      const legs = part.model.spiNotYet;
      return legs && isOnClock(part, legs.clock) && isOnData(part, legs.data);
    });
    if (other)
      return `The ${other.input.name} can’t get SPI in this app yet, so nothing happens here. A real one can. To see it work here, send the bits with shiftOut.`;
    const [line] = this.lines;
    if (!line) return 'Your code uses SPI, but no part on the board can listen to it.';
    const { chip, wiredTo, part } = line;
    const isSwapped = wiredTo.get(chip.clock) === data && wiredTo.get(chip.data) === clock;
    const start = isSwapped
      ? `${chip.clock} and ${chip.data} are swapped.`
      : `The ${part.input.name} isn’t wired to these pins.`;
    return `${start} Your code sends over ${clock} and ${data}. Connect its ${chip.clock} to ${clock} and its ${chip.data} to ${data}.`;
  }
}

const legsOf = ({ clock, data, select, others }: SpiChip) => [clock, data, select, ...others];
const holeOf = ({ item, def }: SimPart, leg: string) =>
  item.holes[def.pins.findIndex(({ id }) => id === leg)]!;

function looseLeg({ part, wiredTo }: Line, leg: string): string {
  const { name } = part.input;
  const pin = wiredTo.get(leg);
  return pin
    ? `The ${leg} of the ${name} is wired to ${pin}, but your code doesn’t switch ${pin}. Use the same pin for ${leg} in your code.`
    : `The ${leg} of the ${name} isn’t connected. Connect it to the pin that your code uses for ${leg}.`;
}
