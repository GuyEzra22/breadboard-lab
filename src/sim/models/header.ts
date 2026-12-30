import type { Model } from '../model';
/** Pins that only carry current up from the board. Each pin is the same metal as its leg, so there is nothing to solve. */
const model: Model = {
  elements: () => [],
  reading: (p, a) => ({ amps: 0, volts: a.volts(p.leg('1')) }),
};
export default model;
