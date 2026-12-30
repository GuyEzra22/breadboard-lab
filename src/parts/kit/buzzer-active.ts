import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'buzzer-active',
  name: 'Active buzzer',
  category: 'Sound',
  quantity: 1,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: { what: 'Beeps by itself when it gets power.', direction: '', howTo: '' },
} satisfies PartDef;
