import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'buzzer-passive',
  name: 'Passive buzzer',
  category: 'Sound',
  quantity: 1,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: {
    what: 'A tiny speaker. It needs a fast on and off signal to make a tone.',
    direction: '',
    howTo: '',
  },
} satisfies PartDef;
