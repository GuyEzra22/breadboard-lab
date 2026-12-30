// How bright an LED looks, and how much current it can take. Shared by all LEDs.
import { TYPICAL_LED_AMPS } from './model';

export const STEADY_MAX_AMPS = 0.0205;
export const BURN_AMPS = 0.03;
const VISIBLE_AMPS = 2e-5;
const MAX_LIGHT = 1.7;

/** Eyes notice changes in dim light more than in bright light, so brightness is not a straight line. */
export const brightness = (amps: number) =>
  amps > VISIBLE_AMPS ? Math.min(MAX_LIGHT, (amps / TYPICAL_LED_AMPS) ** 0.45) : 0;
