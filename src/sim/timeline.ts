// Remembers what happened a moment ago, so that the simulation can go on from there.
import type { FindPart, Item } from '../board/circuit';
import type { Warning } from './model';
import { dangerFirst, simulate, type Conditions, type Moment, type Simulation } from './simulate';

/** How far a change moves time ahead, in seconds. Too short to notice. */
const MOMENT = 0.004;
/**
 * An empty capacitor takes a short burst of current, and code can't switch two pins at the very same
 * time. That's normal and harms nothing, so while things change or code runs, a problem only counts
 * once it has lasted this many seconds.
 */
const BURST_SECONDS = 0.25;
/**
 * In a blinking circuit, a problem comes and goes. Its time adds up over the blinks, and fades this
 * many times slower while the problem is away.
 */
const FADING = 5;

interface Problem {
  warning: Warning;
  /** How long it has been true, up to BURST_SECONDS. */
  seconds: number;
  /** Once shown, it stays until it has faded away, so that it doesn't blink too. */
  isShown: boolean;
}

export class Timeline {
  private before?: Moment;
  private items: Item[] = [];
  private problems = new Map<string, Problem>();

  constructor(private find: FindPart) {}

  /** Empties every capacitor and chip. */
  reset() {
    this.before = undefined;
    this.problems.clear();
  }

  next(items: Item[], conditions: Conditions, seconds = MOMENT): Simulation {
    const { before } = this;
    const sim = simulate(items, this.find, { ...conditions, before, seconds });
    this.before = sim.moment;

    // After an edit, or once all is still, what isn't true now is solved. With code running, nothing is
    // still: a problem can come back with every blink.
    const isStill = !sim.isChanging && !conditions.pins?.size;
    if (items !== this.items || isStill) this.keepOnly(sim.warnings);
    else this.fade(sim.warnings, seconds);
    this.items = items;
    for (const warning of sim.warnings) {
      const age = (this.problems.get(warning.id)?.seconds ?? 0) + seconds;
      const total = isStill ? BURST_SECONDS : Math.min(age, BURST_SECONDS);
      const isShown = total >= BURST_SECONDS || !!this.problems.get(warning.id)?.isShown;
      this.problems.set(warning.id, { warning, seconds: total, isShown });
    }
    const shown = [...this.problems.values()].filter(({ isShown }) => isShown);
    return { ...sim, warnings: dangerFirst(shown.map(({ warning }) => warning)) };
  }

  /** Forgets the other problems, and takes over the order of these. */
  private keepOnly(warnings: Warning[]) {
    const kept = warnings.flatMap(({ id }) => {
      const problem = this.problems.get(id);
      return problem ? [[id, problem] as const] : [];
    });
    this.problems = new Map(kept);
  }

  private fade(warnings: Warning[], seconds: number) {
    const isTrue = new Set(warnings.map(({ id }) => id));
    for (const [id, problem] of this.problems) {
      if (isTrue.has(id)) continue;
      problem.seconds -= seconds / FADING;
      if (problem.seconds <= 0) this.problems.delete(id);
    }
  }
}
