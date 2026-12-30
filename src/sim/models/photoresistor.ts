import { sensor } from '../sensor';

// GL5528, Senba GL55 datasheet: 10K to 20K at 10 lux, gamma 0.6, 1M in the dark, 0.1 watt.
// Gamma was measured from 10 to 100 lux. Outside of that, this is an estimate.
const OHMS_AT_10_LUX = 15_000;
const GAMMA = 0.6;
const DARK_OHMS = 1e6;
const MAX_WATTS = 0.1;

export default sensor(({ light }) => {
  const lux = 10 ** (light as number);
  return Math.min(DARK_OHMS, OHMS_AT_10_LUX * (10 / lux) ** GAMMA);
}, MAX_WATTS);
