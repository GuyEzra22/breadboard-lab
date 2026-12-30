import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 4, after checking the datasheet.
export default {
  id: 'capacitor-22pf',
  name: 'Ceramic capacitor 22pF',
  category: 'Capacitors',
  quantity: 10,
  comingIn: 4,
  legs: 'rigid',
  pins: [],
  info: { what: 'Stores a very tiny amount of electricity.', direction: '', howTo: '' },
} satisfies PartDef;
