import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 4, after checking the datasheet.
export default {
  id: 'capacitor-10uf',
  name: 'Electrolytic capacitor 10uF 50V',
  category: 'Capacitors',
  quantity: 5,
  comingIn: 4,
  legs: 'rigid',
  pins: [],
  info: { what: 'Stores a little electricity and gives it back.', direction: '', howTo: '' },
} satisfies PartDef;
