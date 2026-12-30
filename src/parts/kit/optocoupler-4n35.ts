import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 4, after checking the datasheet.
export default {
  id: 'optocoupler-4n35',
  name: '4N35 optocoupler',
  category: 'Chips and transistors',
  quantity: 1,
  comingIn: 4,
  legs: 'rigid',
  pins: [],
  info: {
    what: 'Passes a signal between two circuits using light, so they never touch.',
    direction: '',
    howTo: '',
  },
} satisfies PartDef;
