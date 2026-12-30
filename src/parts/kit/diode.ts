import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'diode',
  name: 'Diode',
  category: 'Chips and transistors',
  quantity: 5,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: { what: 'Lets electricity flow in one direction only.', direction: '', howTo: '' },
} satisfies PartDef;
