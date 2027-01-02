import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PARTS, partDef } from '../src/parts';
import { hasModel } from '../src/sim/simulate';
import { bandColors } from '../src/parts/resistor';

const shapes = new Set(readdirSync('src/view/shapes').map(f => f.replace('.ts', '')));

describe('part files', () => {
  it('have a name of their own, legs, text and an existing shape', () => {
    expect(new Set(PARTS.map(({ id }) => id)).size).toBe(PARTS.length);
    for (const def of PARTS.filter(p => !p.comingIn)) {
      expect(def.pins.length, def.id).toBeGreaterThanOrEqual(2);
      expect(new Set(def.pins.map(x => x.id)).size, def.id).toBe(def.pins.length);
      expect(def.pins[0]!.at, def.id).toEqual([0, 0]);
      expect(shapes.has(def.shape!.kind), def.id).toBe(true);
      expect(hasModel(def.sim!.model), def.id).toBe(true);
      expect(def.info.what && def.info.direction && def.info.howTo, def.id).toBeTruthy();
    }
  });
  it('give the right resistor colors', () => {
    expect(bandColors(220, 2)).toEqual(['red', 'red', 'brown', 'gold']);
    expect(bandColors(10, 2)).toEqual(['brown', 'black', 'black', 'gold']);
    expect(bandColors(5100, 2)).toEqual(['green', 'brown', 'red', 'gold']);
    expect(bandColors(1000000, 2)).toEqual(['brown', 'black', 'green', 'gold']);
    expect(bandColors(220, 3)).toEqual(['red', 'red', 'black', 'black', 'brown']);
    expect(bandColors(10, 3)).toEqual(['brown', 'black', 'black', 'gold', 'brown']);
    expect(bandColors(5100, 3)).toEqual(['green', 'brown', 'black', 'brown', 'brown']);
  });
  it('mark direction only on parts that have one', () => {
    expect(partDef('led-red')!.pins.map(pin => pin.polarity)).toEqual(['+', '-']);
    expect(partDef('push-button')!.pins.some(pin => pin.polarity)).toBe(false);
  });
});
