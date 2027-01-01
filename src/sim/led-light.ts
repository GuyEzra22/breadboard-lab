// How bright an LED looks, and how much current it can take. Shared by all LEDs.
import { TYPICAL_LED_AMPS } from './model';

export const STEADY_MAX_AMPS = 0.0205;
export const BURN_AMPS = 0.03;
const VISIBLE_AMPS = 2e-5;
const MAX_LIGHT = 1.7;
/** The light on a controller is tiny next to an LED. */
export const CONTROLLER_LIGHT = 0.04;

/** Eyes notice changes in dim light more than in bright light, so brightness is not a straight line. */
const EYE = 0.45;
export const brightness = (amps: number) =>
  amps > VISIBLE_AMPS ? Math.min(MAX_LIGHT, (amps / TYPICAL_LED_AMPS) ** EYE) : 0;
/** The real light of a brightness. When a light blinks fast, the eye sees the average of this. */
export const realLight = (brightness: number) => brightness ** (1 / EYE);
export const seenLight = (light: number) => light ** EYE;

/**
 * One color for the red, green and blue light together. Mixes are dimmed, or white would drown out the
 * whole board. Undefined when all are dark.
 */
export function mixedColor(strengths: number[]): string | undefined {
  const strongest = Math.max(...strengths);
  if (!strongest) return undefined;
  const total = strengths.reduce((sum, strength) => sum + strength, 0);
  const dimming = (strongest / total) ** 0.6;
  const channels = strengths.map(strength => Math.round((255 * dimming * strength) / strongest));
  return `rgb(${channels.join(', ')})`;
}
