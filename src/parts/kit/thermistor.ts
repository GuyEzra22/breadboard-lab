import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'thermistor',
  name: 'Thermistor',
  category: 'Sensors',
  quantity: 1,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: { what: 'A resistor that changes with temperature.', direction: '', howTo: '' },
} satisfies PartDef;
