import { BURN_AMPS, brightness, STEADY_MAX_AMPS } from '../led-light';
import {
  ampsText,
  voltsAcross,
  type Answers,
  type Model,
  type ModelWarning,
  type PartInput,
} from '../model';

// YSL-R596CR3G4B5C-C10 datasheet, a common RGB LED: typical volts at 20 mA.
const COLORS = [
  { id: 'red', volts: 2 },
  { id: 'green', volts: 3.2 },
  { id: 'blue', volts: 3.2 },
];
const RATED_AMPS = 0.02;
const SERIES_OHMS = 6;
const BACKWARDS_VOLTS = -0.5;

const isSharedPlus = (part: PartInput) => part.props.shared === '+';
/** The name says which way the current goes, so the moving dots follow it. */
const elementId = (color: string, part: PartInput) => color + (isSharedPlus(part) ? '+' : '-');

/** What each color gets. Positive volts are in the direction that lights it. */
const lights = (part: PartInput, answers: Answers) =>
  COLORS.map(({ id }) => {
    const amps = answers.amps(elementId(id, part));
    const [from, to] = isSharedPlus(part) ? ['shared', id] : [id, 'shared'];
    return { id, amps, volts: voltsAcross(part, answers, from!, to!), light: brightness(amps) };
  });

/** One color for all three lights. Mixes are dimmed, or white would drown out the whole board. */
function mixed(strengths: number[]): string {
  const strongest = Math.max(...strengths);
  const total = strengths.reduce((sum, strength) => sum + strength, 0);
  const dimming = (strongest / total) ** 0.6;
  const channels = strengths.map(strength => Math.round((255 * dimming * strength) / strongest));
  return `rgb(${channels.join(', ')})`;
}

const model: Model = {
  elements: part =>
    COLORS.map(({ id, volts }) => {
      const [a, b] = isSharedPlus(part) ? ['shared', id] : [id, 'shared'];
      return {
        id: elementId(id, part),
        kind: 'diode',
        a: part.leg(a!),
        b: part.leg(b!),
        volts,
        amps: RATED_AMPS,
        series: SERIES_OHMS,
      };
    }),
  flows: COLORS.flatMap(({ id }): [string, string, string][] => [
    [id, 'shared', `${id}-`],
    ['shared', id, `${id}+`],
  ]),
  reading(part, answers) {
    const all = lights(part, answers);
    const lit = all.filter(({ light }) => light > 0);
    const volts = all.flatMap(light => light.volts ?? []);
    return {
      amps: all.reduce((sum, { amps }) => sum + amps, 0),
      volts: volts.length ? Math.max(...volts) : null,
      light: Math.max(...all.map(({ light }) => light)),
      ...(lit.length && { color: mixed(all.map(({ light }) => light)) }),
      text: lit.length
        ? `Lit: ${lit.map(({ id }) => id).join(' + ')}.`
        : `Dark. The shared leg goes to ${isSharedPlus(part) ? '+' : '−'}, and each color to the other side through a resistor.`,
    };
  },
  warnings(part, answers) {
    const all = lights(part, answers);
    const warnings: ModelWarning[] = [];
    if (all.some(({ volts }) => volts !== null && volts < BACKWARDS_VOLTS)) {
      const [wanted, found] = isSharedPlus(part) ? ['+', '−'] : ['−', '+'];
      warnings.push({
        id: 'backwards',
        level: 'watch',
        title: 'This RGB LED is backwards',
        text: `Its shared leg should go to ${wanted}, but the ${found} side of the power reaches it. Swap the wires. If your real LED has a shared ${found}, pick that kind in its details.`,
      });
    }
    for (const { id, amps } of all)
      if (amps > STEADY_MAX_AMPS)
        warnings.push({
          id: `${id}-strong`,
          level: amps > BURN_AMPS ? 'danger' : 'watch',
          title: `Too much current for the ${id} light`,
          text: `${ampsText(amps)} flows through that part of the RGB LED. About 20 mA is the most it should get. Put a 220 ohm resistor in line with its leg.`,
        });
    return warnings;
  },
};
export default model;
