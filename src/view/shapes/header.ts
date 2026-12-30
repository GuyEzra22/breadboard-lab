import { box, mat } from '../build';
import type { Shape } from '../shape';

const shape: Shape = (group, { options }) => {
  const gold = mat('#d6a93a', { metalness: 0.9, roughness: 0.3 });
  const black = mat('#1b1f23', { roughness: 0.6 });
  for (let i = 0; i < (options.pins as number); i++) {
    box(group, 0.94, 0.95, 0.94, black, i, 0.5, 0);
    box(group, 0.24, 4.6, 0.24, gold, i, 1, 0);
  }
};
export default shape;
