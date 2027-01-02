import type { PinDef } from './types';

/** A leg of a small board. Its name is printed next to it. */
export const modulePin = (
  position: number,
  id: string,
  info: string,
  polarity?: '+' | '-',
): PinDef => ({
  id,
  name: id,
  short: id,
  info,
  at: [position, 0],
  ...(polarity && { polarity }),
});
