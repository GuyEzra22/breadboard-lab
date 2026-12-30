import type { Model } from '../model';

/** Each pin is the same metal as the leg under it, so there is nothing to solve. */
const model: Model = {
  elements: () => [],
  reading: (part, answers) => ({ amps: 0, volts: answers.volts(part.leg('1')) }),
};
export default model;
