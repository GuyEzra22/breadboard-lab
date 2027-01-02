// Turns the parts on the board into a circuit, solves it, and explains the answer.
import type { FindPart, Item } from '../board/circuit';
import { metalOf } from '../board/connect';
import { stripOf } from '../board/holes';
import { holeUnder, locate, postLoc } from '../board/locate';
import { axesOf, combine, FLAT, inverse, type Turn } from '../board/turn';
import type { PartDef } from '../parts/types';
import { stateAt } from './average';
import type { Answers, Memory, Model, PartInput, PinStates, Reading, Warning } from './model';
import { solve, type Element, type Solution } from './solver';
import { boardWarnings } from './warnings';

const files = import.meta.glob<{ default: Model }>('./models/*.ts', { eager: true });
const models = new Map(
  Object.entries(files).map(([path, file]) => [/([^/]+)\.ts$/.exec(path)![1]!, file.default]),
);
export const hasModel = (name: string) => models.has(name);

const SMALLEST_SHOWN_AMPS = 1e-7;
const SHORT_CIRCUIT_AMPS = 0.5;
/** Time is cut into steps this long, in seconds. Shorter is more exact, and more work. */
const LONGEST_STEP = 0.004;
/** Capacitors that change slower than this, in volts per second, have settled. */
const SETTLED_SPEED = 5e-4;
/** With less current than this, in amps, a capacitor has settled too. Small ones never get slow. */
const SETTLED_AMPS = 1e-8;

/** In the board's numbers y points up, and for a part that feels motion it's Z. */
const UPRIGHT = inverse([-0.5, 0.5, 0.5, 0.5]);

/** Chips that switch each other settle in a few rounds. After this many, they never will. */
const MAX_CHIP_ROUNDS = 40;

/** Current moving along something you can see: through a part, or along a strip between two holes. */
export type Flow = { amps: number } & (
  { item: string; from: string; to: string } | { strip: [from: string, to: string] }
);

/** All that carries over from one moment to the next. */
export interface Moment {
  solution: Solution;
  /** What each chip knows, by item. */
  memories: ReadonlyMap<string, Memory>;
}

interface PhaseVolts {
  /** From 0 to 1: when in the round it starts. */
  phase: number;
  volts(loc: string): number | null;
}

export interface Simulation {
  /** False when no stable answer was found. */
  ok: boolean;
  /** Voltage at a hole or post, compared with the − side. null = not connected to power. */
  volts(loc: string): number | null;
  /** The voltages in each part of the round of a dimmed pin. `volts` is their average. */
  phases: PhaseVolts[];
  readings: Map<string, Reading>;
  flows: Flow[];
  warnings: Warning[];
  /** To go on from here, a moment later. */
  moment: Moment;
  /** True while a capacitor is filling up or emptying. */
  isChanging: boolean;
}

export interface Conditions {
  split?: boolean;
  pressed?: ReadonlySet<string>;
  /** How the board is held. */
  turn?: Turn;
  /** The circuit a moment ago. Without it, all capacitors and chips start empty. */
  before?: Moment;
  /** What running code does with the legs of its board, by item. */
  pins?: ReadonlyMap<string, PinStates>;
  /** From 0 to 1: where the legs that are switched very fast are in their round. */
  phase?: number;
  /** How much time passes. Without it, everything has had the time to settle. */
  seconds?: number;
}

/** A placed part together with its model. */
export interface SimPart {
  item: Item;
  def: PartDef;
  model: Model;
  input: PartInput;
}

export function simulate(
  items: Item[],
  find: FindPart,
  {
    split = false,
    pressed = new Set(),
    turn,
    pins,
    phase = 0,
    seconds = Infinity,
    before,
  }: Conditions = {},
): Simulation {
  const placed = simParts(items, find, { pressed, turn, phase, pins });
  const nodeOf = nodeFinder(placed, items, find, split);
  const { moment, isChanging } = passTime(placed, nodeOf, seconds, before);
  const { solution } = moment;
  const parts = remind(placed, moment.memories);
  const elements = elementsOf(parts);
  const volts = voltsIn(solution, nodeOf);
  const settled = () => ({ volts: voltsIn(solve(elements, nodeOf), nodeOf) });

  const readings = new Map<string, Reading>();
  const partWarnings: Warning[] = [];
  const flows: Flow[] = [];
  if (solution.ok) {
    const conductors = new Set(parts.filter(part => part.model.conductor).map(p => p.item.id));
    const shortPath = () =>
      [...readings]
        .filter(([id, { amps }]) => conductors.has(id) && Math.abs(amps) > SHORT_CIRCUIT_AMPS)
        .map(([id]) => id);

    const answersFor = (part: SimPart): Answers => ({
      volts,
      amps: id => solution.amps.get(`${part.item.id}/${id}`) ?? 0,
      state: id => solution.states.get(`${part.item.id}/${id}`),
      settled,
    });
    for (const part of parts)
      readings.set(part.item.id, part.model.reading(part.input, answersFor(part)));

    for (const part of parts) {
      const answers = answersFor(part);
      const { id } = part.item;
      const found = part.model.warnings?.(part.input, answers, readings.get(id)!) ?? [];
      for (const { blamesConductors, ...warning } of found) {
        const blamed = blamesConductors ? shortPath() : [];
        partWarnings.push({
          ...warning,
          id: `${id}/${warning.id}`,
          items: blamed.length ? blamed : [id],
        });
      }
      flows.push(...partFlows(part, answers));
    }
    flows.push(...stripFlows(parts, elements, solution, items, find, split));
  }

  // What really happens now, like a short circuit, comes before what is only connected in a wrong way.
  const warnings = tidyWarnings([...partWarnings, ...boardWarnings(items, find, split)]);
  const phases = [{ phase, volts }];
  return { ok: solution.ok, volts, phases, readings, flows, warnings, moment, isChanging };
}

/** Solves the circuit in short steps. Each one goes on from the last. */
function passTime(
  parts: SimPart[],
  nodeOf: (end: string) => string,
  seconds: number,
  before?: Moment,
) {
  const hasCapacitors = elementsOf(parts).some(element => element.kind === 'capacitor');
  const steps = hasCapacitors && seconds < Infinity ? Math.ceil(seconds / LONGEST_STEP) : 1;
  const stepSeconds = seconds / steps;

  let last = before;
  let moment = nextMoment(parts, nodeOf, stepSeconds, last);
  for (let step = 1; step < steps && moment.solution.ok; step++) {
    last = moment;
    moment = nextMoment(parts, nodeOf, stepSeconds, last);
  }
  const { solution } = moment;
  const isChanging = [...solution.charges].some(([id, volts]) => {
    const change = Math.abs(volts - (last?.solution.charges.get(id) ?? 0));
    const amps = Math.abs(solution.amps.get(id)!);
    return change > SETTLED_SPEED * stepSeconds && amps > SETTLED_AMPS;
  });
  return { moment, isChanging: solution.ok && isChanging };
}

/**
 * Solves one step. When that makes a chip switch, its outputs are different, so the same step is
 * solved again until every chip stays as it is. All chips switch at once, like on a shared clock.
 */
function nextMoment(
  parts: SimPart[],
  nodeOf: (end: string) => string,
  seconds: number,
  before?: Moment,
): Moment {
  let memories = laterMemories(parts, seconds, before?.memories ?? new Map<string, Memory>());
  for (let round = 0; ; round++) {
    const reminded = remind(parts, memories);
    const solution = solve(elementsOf(reminded), nodeOf, seconds, before?.solution);
    if (!solution.ok) return { solution, memories };

    const volts = voltsIn(solution, nodeOf);
    const next = new Map(
      reminded.flatMap(({ item, model, input }) =>
        model.remember ? [[item.id, model.remember(input, { volts })] as const] : [],
      ),
    );
    const isStill = [...next].every(([id, memory]) => isSame(memory, memories.get(id)));
    memories = next;
    if (isStill) return { solution, memories };
    if (round === MAX_CHIP_ROUNDS) return { solution: { ...solution, ok: false }, memories };
  }
}

/** What the parts know once this time has passed, before any of them has looked at the circuit. */
function laterMemories(
  parts: SimPart[],
  seconds: number,
  memories: Moment['memories'],
): Moment['memories'] {
  const later = remind(parts, memories).flatMap(({ item, model, input }) =>
    model.later ? [[item.id, model.later(input, seconds)] as const] : [],
  );
  return later.length ? new Map([...memories, ...later]) : memories;
}

const isSame = (a: Memory, b: Memory = {}) => JSON.stringify(a) === JSON.stringify(b);

export const voltsIn =
  ({ ok, volts }: Solution, nodeOf: (end: string) => string) =>
  (loc: string) =>
    ok ? (volts.get(nodeOf(loc)) ?? null) : null;

export const remind = (parts: SimPart[], memories: Moment['memories']): SimPart[] =>
  parts.map(part => ({
    ...part,
    input: { ...part.input, memory: memories.get(part.item.id) ?? {} },
  }));

/** The elements of all parts. Each id starts with its item's id. */
const elementsOf = (parts: SimPart[]) =>
  parts.flatMap(({ item, model, input }) =>
    model.elements(input).map((element): Element => {
      const id = `${item.id}/${element.id}`;
      return element.kind === 'light'
        ? { ...element, id, lamp: `${item.id}/${element.lamp}` }
        : { ...element, id };
    }),
  );

export const simParts = (
  items: Item[],
  find: FindPart,
  {
    pressed,
    turn = FLAT,
    phase = 0,
    pins,
  }: Pick<Conditions, 'pressed' | 'turn' | 'phase' | 'pins'>,
) =>
  items.flatMap(
    item => simPart(item, find, !!pressed?.has(item.id), turn, phase, pins?.get(item.id)) ?? [],
  );

function simPart(
  item: Item,
  find: FindPart,
  pressed: boolean,
  turn: Turn,
  phase: number,
  signals: PinStates = {},
): SimPart | null {
  const def = find(item.part);
  const model = def?.sim && models.get(def.sim.model);
  if (!def || !model) return null;
  const pins = Object.fromEntries(
    Object.entries(signals).map(([leg, state]) => [leg, stateAt(state, phase)]),
  );
  const input: PartInput = {
    item: item.id,
    name: def.name,
    leg: id => postLoc(item.id, id),
    props: { ...def.props, ...item.props },
    options: def.sim!,
    pressed,
    turn: combine(UPRIGHT, combine(turn, axesOf(item, def.axes))),
    memory: {},
    pins,
    signals,
  };
  return { item, def, model, input };
}

/** Says which piece of metal the end of a leg, a hole or a post belongs to. */
export function nodeFinder(parts: SimPart[], items: Item[], find: FindPart, split: boolean) {
  const locOfEnd = new Map<string, string>();
  for (const { item, def, input } of parts)
    def.pins.forEach((pin, i) => locOfEnd.set(input.leg(pin.id), item.holes[i]!));

  const known = new Map<string, string>();
  return (end: string) => {
    let node = known.get(end);
    if (!node) {
      node = metalOf(locOfEnd.get(end) ?? end, items, find, split);
      known.set(end, node);
    }
    return node;
  };
}

function partFlows({ item, model }: SimPart, answers: Answers): Flow[] {
  return (model.flows ?? []).flatMap(([from, to, element]): Flow[] => {
    const amps = answers.amps(element);
    if (Math.abs(amps) < SMALLEST_SHOWN_AMPS) return [];
    return amps > 0
      ? [{ item: item.id, from, to, amps }]
      : [{ item: item.id, from: to, to: from, amps: -amps }];
  });
}

/** The current that leaves a part through one of its legs. */
function currentOut(end: string, elements: Element[], solution: Solution): number {
  let total = 0;
  for (const element of elements) {
    const amps = solution.amps.get(element.id) ?? 0;
    if (element.kind === 'transistor') {
      const baseAmps = solution.amps.get(`${element.id}/base`) ?? 0;
      if (element.base === end) total -= baseAmps;
      if (element.collector === end) total -= amps;
      if (element.emitter === end) total += baseAmps + amps;
    }
    if (!('a' in element)) continue;
    if (element.b === end) total += amps;
    if (element.a === end) total -= amps;
  }
  return total;
}

/** Along a strip, the current between two neighboring legs is everything that came in before them. */
function stripFlows(
  parts: SimPart[],
  elements: Element[],
  solution: Solution,
  items: Item[],
  find: FindPart,
  split: boolean,
): Flow[] {
  const legsOnStrip = new Map<string, { hole: string; position: number; amps: number }[]>();
  for (const { item, def, input } of parts)
    def.pins.forEach((pin, i) => {
      const hole = holeUnder(item.holes[i]!, items, find);
      if (!hole) return;
      const { x, z } = locate(hole, items, find)!;
      // Strips run along x or along z. This puts the legs in order either way.
      const position = x * 100 + z;
      const strip = stripOf(hole, split);
      const legs = legsOnStrip.get(strip) ?? [];
      legs.push({ hole, position, amps: currentOut(input.leg(pin.id), elements, solution) });
      legsOnStrip.set(strip, legs);
    });

  const flows: Flow[] = [];
  for (const legs of legsOnStrip.values()) {
    legs.sort((a, b) => a.position - b.position);
    let amps = 0;
    legs.slice(0, -1).forEach((leg, i) => {
      amps += leg.amps;
      const next = legs[i + 1]!;
      if (Math.abs(amps) < SMALLEST_SHOWN_AMPS || leg.hole === next.hole) return;
      flows.push(
        amps > 0
          ? { strip: [leg.hole, next.hole], amps }
          : { strip: [next.hole, leg.hole], amps: -amps },
      );
    });
  }
  return flows;
}

/** Drops warnings that another one already explains, and puts danger first. */
function tidyWarnings(warnings: Warning[]): Warning[] {
  const explained = new Set(warnings.flatMap(warning => warning.explains ?? []));
  return dangerFirst(warnings.filter(warning => !explained.has(warning.id)));
}

export const dangerFirst = (warnings: Warning[]) =>
  [...warnings].sort((a, b) => Number(a.level === 'watch') - Number(b.level === 'watch'));

/** What a pin of a board gets, compared with the board's own GND. */
export function legVolts(
  { volts: voltsAt }: Pick<Simulation, 'volts'>,
  id: string,
  leg: string,
): number | null {
  const volts = voltsAt(postLoc(id, leg));
  const ground = voltsAt(postLoc(id, 'GND'));
  return volts === null || ground === null ? null : volts - ground;
}
