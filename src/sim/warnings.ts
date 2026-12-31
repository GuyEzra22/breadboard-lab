// Problems you can see from how things are connected, even before current flows.
import type { FindPart, Item } from '../board/circuit';
import { links, metalOf } from '../board/connect';
import { legLoc, postLoc } from '../board/locate';
import { Groups } from './groups';
import type { Warning } from './model';

export function boardWarnings(items: Item[], find: FindPart, split: boolean): Warning[] {
  const metal = (loc: string) => metalOf(loc, items, find, split);
  const modelOf = (item: Item) => find(item.part)?.sim?.model;
  const leg = (item: Item, pinId: string) => legLoc(item, find(item.part)!, pinId)!;
  const modules = items.filter(item => modelOf(item) === 'power-module');

  const wired = new Groups();
  for (const link of links(items, find)) wired.join(metal(link.a), metal(link.b));
  const joined = (a: string, b: string) => wired.find(metal(a)) === wired.find(metal(b));

  /** Both legs in the same metal: the part does nothing. */
  function bypassed(): Warning[] {
    return items
      .filter(item => find(item.part)!.legs === 'bendy' && joined(item.holes[0]!, item.holes[1]!))
      .map(item => ({
        id: `${item.id}/bypass`,
        level: 'watch',
        title: `Both legs of the ${partName(item, find)} are joined`,
        text: 'They touch the same piece of metal, so electricity goes around the part and it does nothing. Move one leg to another column.',
        items: [item.id],
      }));
  }

  /** An LED straight between + and −, now or once a button is pressed. */
  function withoutResistor(): Warning[] {
    const pressed = new Groups();
    for (const link of links(items, find)) pressed.join(metal(link.a), metal(link.b));
    for (const item of items)
      if (modelOf(item) === 'button') pressed.join(metal(leg(item, 'A1')), metal(leg(item, 'B1')));
    const groupOf = (loc: string) => pressed.find(metal(loc));

    const plus = new Set<string>();
    const minus = new Set<string>();
    for (const module of modules) {
      plus.add(groupOf(postLoc(module.id, '5V-1')));
      plus.add(groupOf(postLoc(module.id, '3V-1')));
      minus.add(groupOf(postLoc(module.id, 'in-')));
    }

    return items
      .filter(item => {
        if (modelOf(item) !== 'led') return false;
        const [a, b] = [groupOf(leg(item, '+')), groupOf(leg(item, '-'))];
        return a !== b && ((plus.has(a) && minus.has(b)) || (plus.has(b) && minus.has(a)));
      })
      .map(item => ({
        id: `${item.id}/bare`,
        level: 'danger',
        title: 'LED without a resistor',
        text: 'Nothing limits the current through this LED, so a real one can burn out. Put a 220 ohm resistor in line with it.',
        items: [item.id],
        explains: [`${item.id}/burn`, `${item.id}/strong`],
      }));
  }

  function moduleReversed(): Warning[] {
    const isMinusRail = (strip: string) => /^[FB]-/.test(strip);
    return modules
      .filter(module => isMinusRail(metal(leg(module, 'F+1'))))
      .map(module => ({
        id: `${module.id}/swapped`,
        level: 'danger',
        title: 'The power module is the wrong way round',
        text: 'Its + legs are in the − rails, so + and − are swapped on the whole board. Move it to the other end of the board, or turn it.',
        items: [module.id],
      }));
  }

  function voltagesJoined(): Warning[] {
    return modules
      .filter(module => joined(postLoc(module.id, '5V-1'), postLoc(module.id, '3V-1')))
      .map(module => ({
        id: `${module.id}/mixed`,
        level: 'danger',
        title: 'Two different voltages are joined',
        text: 'A wire joins 5V to 3.3V. Parts made for 3.3V can break. Set both yellow jumpers to the same voltage, or take out the wire.',
        items: [module.id],
      }));
  }

  /** A power supply module and a USB cable that push into the same piece of metal. */
  function sourcesJoined(): Warning[] {
    const controllers = items.filter(item => modelOf(item) === 'microcontroller' && item.props.usb);
    return controllers.flatMap(controller =>
      modules
        .filter(module =>
          ['5V', '3V3'].some(output =>
            ['5V-1', '3V-1'].some(
              source =>
                module.props.on && joined(leg(controller, output), postLoc(module.id, source)),
            ),
          ),
        )
        .map(module => ({
          id: `${controller.id}/sources`,
          level: 'danger',
          title: 'Two power sources are joined',
          text: 'The power module and the USB cable both feed the same metal. They can push current into each other, and into your computer. Use one of them. Only their − sides may be joined.',
          items: [controller.id, module.id],
        })),
    );
  }

  return [
    ...bypassed(),
    ...withoutResistor(),
    ...moduleReversed(),
    ...voltagesJoined(),
    ...sourcesJoined(),
  ];
}

const partName = (item: Item, find: FindPart) =>
  find(item.part)!.name.toLowerCase().replace('led', 'LED');
