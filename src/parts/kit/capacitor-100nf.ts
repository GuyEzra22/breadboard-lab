import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 4, after checking the datasheet.
export default {
  id: 'capacitor-100nf',
  name: 'Ceramic capacitor 100nF (104)',
  category: 'Capacitors',
  quantity: 10,
  comingIn: 4,
  legs: 'rigid',
  pins: [],
  info: {
    what: 'Stores a tiny amount of electricity. Often placed next to a chip to keep its power steady.',
    direction: '',
    howTo: '',
  },
} satisfies PartDef;
