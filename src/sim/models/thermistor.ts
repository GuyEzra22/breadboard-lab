import { sensor } from '../sensor';

// MF52 type, as listed for MF52A103: 10K at 25°C, B value 3950, 0.05 watt.
const OHMS_AT_25 = 10_000;
const B_VALUE = 3950;
const MAX_WATTS = 0.05;
const KELVIN = 273.15;

export default sensor(({ celsius }) => {
  const kelvin = (celsius as number) + KELVIN;
  return OHMS_AT_25 * Math.exp(B_VALUE * (1 / kelvin - 1 / (25 + KELVIN)));
}, MAX_WATTS);
