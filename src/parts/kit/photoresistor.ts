import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'photoresistor',
  name: 'Photoresistor',
  category: 'Sensors',
  quantity: 2,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: { what: 'A resistor that changes with light.', direction: '', howTo: '' },
} satisfies PartDef;
