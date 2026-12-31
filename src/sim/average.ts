// What an eye or a meter makes of a circuit that changes many times within one frame.
import { mixedColor, realLight, seenLight } from './led-light';
import type { PinState, PinStates, Reading } from './model';
import type { Flow, Simulation } from './simulate';

/** A part of the time in which every dimmed pin stays as it is. */
export interface Phase {
  /** From 0 to 1: how far the switching has got. A pin is high until this reaches its share. */
  phase: number;
  /** How much of the time it takes. */
  share: number;
}

/** A pin that is switched very fast is high at the start of each round, and low for the rest. */
export const stateAt = (state: PinState | undefined, phase: number) => {
  if (typeof state !== 'number') return state;
  return phase < state ? 'high' : 'low';
};

export function phasesOf(pins?: ReadonlyMap<string, PinStates>): Phase[] {
  const shares = [...(pins?.values() ?? [])].flatMap(states =>
    Object.values(states).filter(state => typeof state === 'number'),
  );
  const starts = [0, ...new Set(shares)].sort((a, b) => a - b);
  return starts
    .map((phase, i) => ({ phase, share: (starts[i + 1] ?? 1) - phase }))
    .filter(({ share }) => share > 0);
}

const keyOf = (flow: Flow) =>
  'strip' in flow ? flow.strip.join() : [flow.item, flow.from, flow.to].join();

export class Average {
  private moments: { sim: Simulation; seconds: number }[] = [];
  private total = 0;

  add(sim: Simulation, seconds: number) {
    this.moments.push({ sim, seconds });
    this.total += seconds;
  }

  /** null when no time has passed. */
  result(): Simulation | null {
    const { moments } = this;
    const last = moments.at(-1)?.sim;
    if (!last || moments.length === 1) return last ?? null;
    const failed = moments.find(({ sim }) => !sim.ok);
    if (failed) return failed.sim;

    const readings = new Map(
      [...last.readings.keys()].map(id => [
        id,
        this.reading(moments.map(({ sim, seconds }) => [sim.readings.get(id)!, seconds])),
      ]),
    );
    return {
      ...last,
      readings,
      flows: this.flows(),
      isChanging: moments.some(({ sim }) => sim.isChanging),
      volts: loc => mean(moments.map(({ sim, seconds }) => [sim.volts(loc), seconds])),
    };
  }

  private reading(readings: [Reading, number][]): Reading {
    const part = (value: (reading: Reading) => number | null | undefined) =>
      mean(readings.map(([reading, seconds]) => [value(reading) ?? null, seconds]));
    const seen = (light: (reading: Reading) => number | undefined) =>
      seenLight(part(reading => realLight(light(reading) ?? 0))!);
    const [last] = readings.at(-1)!;
    const busiest = readings.reduce((a, b) => (isBusier(b[0], a[0]) ? b : a))[0];
    const average: Reading = {
      ...last,
      amps: part(({ amps }) => amps)!,
      volts: part(({ volts }) => volts),
      text: busiest.text,
      sound: readings.find(([{ sound }]) => sound)?.[0].sound,
    };
    if (last.light !== undefined) average.light = seen(({ light }) => light);
    if (last.colors) {
      const colors = last.colors.map((_, i) => seen(({ colors }) => colors![i]));
      average.colors = colors;
      average.light = Math.max(...colors);
      average.color = mixedColor(colors);
    }
    return average;
  }

  private flows(): Flow[] {
    const flows = new Map<string, Flow>();
    for (const { sim, seconds } of this.moments)
      for (const flow of sim.flows) {
        const key = keyOf(flow);
        const amps = (flows.get(key)?.amps ?? 0) + (flow.amps * seconds) / this.total;
        flows.set(key, { ...flow, amps });
      }
    return [...flows.values()];
  }
}

/** An eye or ear notices when a part is on, not the short breaks in between. */
function isBusier(a: Reading, b: Reading) {
  const light = (a.light ?? 0) - (b.light ?? 0);
  const sound = Number(!!a.sound) - Number(!!b.sound);
  return (light || sound || Math.abs(a.amps) - Math.abs(b.amps)) > 0;
}

/** Leaves out the moments in which there was nothing to measure. */
function mean(values: [value: number | null, seconds: number][]): number | null {
  let sum = 0;
  let total = 0;
  for (const [value, seconds] of values) {
    if (value === null) continue;
    sum += value * seconds;
    total += seconds;
  }
  return total ? sum / total : null;
}
