// Turns the parts on the board into a circuit, solves it, and explains the answer.
import { postLoc } from '../board/locate';
import { isLoose, type FindPart, type Item } from '../board/circuit';
import { metalOf } from '../board/connect';
import { hole, stripOf } from '../board/holes';
import { locate } from '../board/locate';
import type { Answers, Model, PartInput, Reading, Warning } from './model';
import { solve, type Element } from './solver';
import { boardWarnings } from './warnings';

const files = import.meta.glob<{ default: Model }>('./models/*.ts', { eager: true });
const models = new Map(
  Object.entries(files).map(([path, f]) => [/([^/]+)\.ts$/.exec(path)![1]!, f.default]),
);
export const hasModel = (name: string) => models.has(name);

/** Current moving along something you can see: through a part, or along a strip between two holes. */
export type Flow = { amps: number } & (
  { item: string; from: string; to: string } | { strip: [from: string, to: string] }
);

export interface Simulation {
  /** False when no stable answer was found. */
  ok: boolean;
  /** Voltage at a hole or post, compared with the − side. null = not connected to power. */
  volts(loc: string): number | null;
  readings: Map<string, Reading>;
  flows: Flow[];
  warnings: Warning[];
}
export interface Conditions {
  split?: boolean;
  pressed?: ReadonlySet<string>;
}

export function simulate(
  items: Item[],
  find: FindPart,
  { split = false, pressed = new Set() }: Conditions = {},
): Simulation {
  const legAt = new Map<string, string>(); // the end of a leg -> where it is plugged in
  const parts = items.flatMap(item => {
    const def = find(item.part);
    const model = def?.sim && models.get(def.sim.model);
    if (!def || !model) return [];
    def.pins.forEach((p, i) => legAt.set(postLoc(item.id, p.id), item.holes[i]!));
    const input: PartInput = {
      item: item.id,
      name: def.name,
      leg: id => postLoc(item.id, id),
      props: { ...def.props, ...item.props },
      options: def.sim!,
      pressed: pressed.has(item.id),
    };
    const elements = model
      .elements(input)
      .map((e): Element => ({ ...e, id: `${item.id}/${e.id}` }));
    return [{ item, def, model, input, elements }];
  });
  const known = new Map<string, string>();
  const nodeOf = (end: string) => {
    let n = known.get(end);
    if (!n) known.set(end, (n = metalOf(legAt.get(end) ?? end, items, find, split)));
    return n;
  };
  const answer = solve(
    parts.flatMap(p => p.elements),
    nodeOf,
  );
  const volts = (loc: string) => (answer.ok ? (answer.volts.get(nodeOf(loc)) ?? null) : null);

  const readings = new Map<string, Reading>();
  const warnings: Warning[] = [];
  const flows: Flow[] = [];
  const into = new Map<string, { hole: string; amps: number }[]>(); // strip -> current each leg brings into it
  if (answer.ok)
    for (const { item, def, model, input, elements } of parts) {
      const a: Answers = {
        volts,
        amps: id => answer.amps.get(`${item.id}/${id}`) ?? 0,
        state: id => answer.states.get(`${item.id}/${id}`),
      };
      const r = model.reading(input, a);
      readings.set(item.id, r);
      for (const w of model.warnings?.(input, a, r) ?? [])
        warnings.push({ ...w, id: `${item.id}/${w.id}`, items: [item.id] });
      for (const [from, to, id] of model.flows ?? []) {
        const amps = a.amps(id);
        if (Math.abs(amps) > 1e-9)
          flows.push(
            amps > 0
              ? { item: item.id, from, to, amps }
              : { item: item.id, from: to, to: from, amps: -amps },
          );
      }
      def.pins.forEach((p, i) => {
        const loc = item.holes[i]!;
        const end = input.leg(p.id);
        if (!hole(loc)) return;
        let out = 0; // current leaving the part through this leg
        for (const e of elements) {
          const amps = answer.amps.get(e.id) ?? 0;
          if (e.kind === 'resistor' || e.kind === 'diode')
            out += (e.b === end ? amps : 0) - (e.a === end ? amps : 0);
        }
        const strip = stripOf(loc, split);
        into.set(strip, [...(into.get(strip) ?? []), { hole: loc, amps: out }]);
      });
    }
  // Wires on a header pin bring their current down into the strip under it.
  if (answer.ok)
    for (const { item, def, elements, input } of parts)
      def.pins.forEach((p, i) => {
        const loc = item.holes[i]!;
        const below = postBase(loc, items, find);
        if (!below || hole(loc)) return;
        const end = input.leg(p.id);
        const out = elements.reduce((s, e) => {
          const amps = answer.amps.get(e.id) ?? 0;
          return e.kind === 'resistor'
            ? s + (e.b === end ? amps : 0) - (e.a === end ? amps : 0)
            : s;
        }, 0);
        const strip = stripOf(below, split);
        into.set(strip, [...(into.get(strip) ?? []), { hole: below, amps: out }]);
      });
  // Along a strip, the current between two neighbors is everything that came in before them.
  for (const legs of into.values()) {
    const at = (h: string) => {
      const p = locate(h, items, find)!;
      return p.x * 100 + p.z;
    };
    legs.sort((a, b) => at(a.hole) - at(b.hole));
    let sum = 0;
    for (let i = 0; i + 1 < legs.length; i++) {
      sum += legs[i]!.amps;
      const [a, b] = [legs[i]!.hole, legs[i + 1]!.hole];
      if (Math.abs(sum) > 1e-7 && a !== b)
        flows.push(sum > 0 ? { strip: [a, b], amps: sum } : { strip: [b, a], amps: -sum });
    }
  }
  const all = [...warnings, ...boardWarnings(items, find, split)];
  // One clear reason is enough: "no resistor" explains "too much current" on the same LED.
  const bare = new Set(all.filter(w => w.id.endsWith('/bare')).flatMap(w => w.items));
  return {
    ok: answer.ok,
    volts,
    readings,
    flows,
    warnings: all
      .filter(w => !(/\/(burn|strong)$/.test(w.id) && bare.has(w.items[0]!)))
      .map(w => (w.id.endsWith('/short') ? { ...w, items: hottest(items, readings, w.items) } : w))
      .sort((a, b) => Number(a.level === 'watch') - Number(b.level === 'watch')),
  };
}

/** The hole under a header pin, when a post is just the top of a leg. */
function postBase(loc: string, items: Item[], find: FindPart): string | null {
  if (hole(loc)) return loc;
  const dot = loc.lastIndexOf('.');
  const target = items.find(i => i.id === loc.slice(1, dot));
  const leg =
    target && isLoose(target)
      ? find(target.part)!.pins.findIndex(p => p.id === loc.slice(dot + 1))
      : -1;
  return leg >= 0 ? target!.holes[leg]! : null;
}
/** In a short circuit, the wires and buttons that carry it. */
function hottest(items: Item[], readings: Map<string, Reading>, fallback: string[]) {
  const hot = items
    .filter(i => /wires|button/.test(i.part) && Math.abs(readings.get(i.id)?.amps ?? 0) > 0.5)
    .map(i => i.id);
  return hot.length ? hot : fallback;
}

/** Why an LED is dark, found by trying it out: would it light up if every button were pressed? */
export function whyDark(
  items: Item[],
  find: FindPart,
  id: string,
  sim: Simulation,
  conditions: Conditions,
): string {
  const powered = items.filter(i => find(i.part)?.sim?.model === 'power-module');
  if (!powered.length) return 'There’s no power on the board. Add the power supply module.';
  if (powered.every(m => sim.readings.get(m.id)?.volts == null))
    return 'The power module has nothing plugged in. Add the 9V battery.';
  if (powered.every(m => !m.props.on)) return 'The power module is switched off.';
  if ((sim.readings.get(id)?.volts ?? 0) < -0.5) return 'It’s backwards.';
  const buttons = items.filter(i => find(i.part)?.sim?.model === 'button').map(i => i.id);
  if (
    buttons.length &&
    simulate(items, find, { ...conditions, pressed: new Set(buttons) }).readings.get(id)?.light
  )
    return 'Press the button to light it.';
  return 'There isn’t a complete path from +, through the LED, to −.';
}
