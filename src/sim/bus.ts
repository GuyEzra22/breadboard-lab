// Brings messages from running code to the chips that share two wires with it (I2C). A message arrives
// as a whole. The circuit says which chips are wired to it, and whether they can answer.
import type { FindPart, Item } from '../board/circuit';
import { trace } from '../board/connect';
import type { Memory } from './model';
import { nodeFinder, remind, simParts, voltsIn, type Conditions, type SimPart } from './simulate';

export interface WireMessage {
  /** The sender's legs. */
  sda: string;
  scl: string;
  address: number;
  bytes: Uint8Array;
  answerLength: number;
}
export interface Delivery {
  /** null when no chip answers. */
  answer: Uint8Array | null;
  /** Why no chip could answer, in simple words. */
  note?: string;
}

/** With less than this, in volts, on a wire that should rest at 3.3V, chips don't understand each other. */
const MIN_HIGH_VOLTS = 2.3;

export function deliver(
  items: Item[],
  find: FindPart,
  conditions: Conditions,
  from: string,
  { sda, scl, address, bytes, answerLength }: WireMessage,
): Delivery & { memory?: [item: string, memory: Memory] } {
  const { before, split = false } = conditions;
  const sender = items.find(({ id }) => id === from);
  if (!before || !sender) return { answer: null };

  const parts = remind(simParts(items, find, conditions), before.memories);
  const nodeOf = nodeFinder(parts, items, find, split);
  const answers = { volts: voltsIn(before.solution, nodeOf) };
  const senderPart = parts.find(({ item }) => item === sender)!;
  /** Everything joined to a leg of the sender by metal. */
  const wire = (leg: string) => {
    const hole = sender.holes[senderPart.def.pins.findIndex(({ id }) => id === leg)]!;
    return new Set(trace(items, find, hole, split).strips);
  };
  const wires = { sda: wire(sda), scl: wire(scl) };
  const isOn = (strips: Set<string>, part: SimPart, leg: string) =>
    strips.has(nodeOf(part.input.leg(leg)));

  const chips = parts.flatMap(part => (part.model.i2c ? [{ part, i2c: part.model.i2c }] : []));
  const wired = chips.filter(
    ({ part, i2c }) => isOn(wires.sda, part, i2c.sda) && isOn(wires.scl, part, i2c.scl),
  );
  const ground = answers.volts(senderPart.input.leg('GND')) ?? 0;
  /** A leg whose wire isn't at HIGH, although nobody talks. */
  const lowLeg = [sda, scl].find(
    leg => (answers.volts(senderPart.input.leg(leg)) ?? 0) - ground < MIN_HIGH_VOLTS,
  );
  const awake = wired.flatMap(({ part, i2c }) => {
    const own = i2c.address(part.input, answers);
    return own === undefined ? [] : [{ part, i2c, own }];
  });
  const receiver = lowLeg ? undefined : awake.find(({ own }) => own === address);
  if (receiver) {
    const { part, i2c } = receiver;
    const { answer, memory } = i2c.exchange(part.input, bytes, answerLength);
    return { answer, memory: [part.item.id, memory] };
  }
  // Some code tries all addresses to see what is there. That isn't a mistake.
  if (awake.length && !lowLeg) return { answer: null };

  const [chip] = wired.length ? wired : chips;
  if (!chip)
    return { answer: null, note: 'Your code uses Wire, but no part on the board can answer it.' };
  const { part, i2c } = chip;
  const { name } = part.input;
  if (!wired.length) {
    const isSwapped = isOn(wires.sda, part, i2c.scl) && isOn(wires.scl, part, i2c.sda);
    const start = isSwapped ? 'SDA and SCL are swapped.' : `The ${name} isn’t wired to these pins.`;
    return {
      answer: null,
      note: `${start} Your code talks to it over ${sda} and ${scl}. Connect its SDA to ${sda} and its SCL to ${scl}.`,
    };
  }
  const why = awake.length
    ? `something pulls ${lowLeg} down. While nobody talks, it has to be at 3.3V`
    : 'it has no power. Connect its VCC to 3V3 and its GND to GND';
  return { answer: null, note: `The ${name} can’t answer, because ${why}.` };
}
