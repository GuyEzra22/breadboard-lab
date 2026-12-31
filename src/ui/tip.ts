// The small label next to the mouse.
import type { Item } from '../board/circuit';
import { metalOf, stripName } from '../board/connect';
import { isRail } from '../board/holes';
import { locName, parsePost } from '../board/locate';
import { partDef } from '../parts';
import { ampsText, voltsText } from '../sim/model';
import type { App } from './app';
import { $, capitalized, el } from './dom';

const MAX_NAMES = 3;
const SMALLEST_SHOWN_AMPS = 1e-6;
/** Near the right edge the label goes to the left of the mouse. */
const ROOM_FOR_LABEL = 320;

export class Tip {
  private box = $('tip');

  constructor(private app: App) {}

  hide() {
    this.box.hidden = true;
  }

  part(event: PointerEvent, item: Item, action?: string) {
    const amps = Math.abs(this.app.sim.readings.get(item.id)?.amps ?? 0);
    const lines = [];
    if (amps > SMALLEST_SHOWN_AMPS) lines.push(`${ampsText(amps)} flows through it`);
    if (action) lines.push(actionText(action, item));
    this.show(event, partDef(item.part)!.name, lines);
  }

  place(event: PointerEvent, loc: string) {
    const volts = this.app.sim.volts(loc);
    const name = locName(loc, this.app.items, partDef);
    const title = isRail(loc) ? capitalized(name) : name;
    this.show(
      event,
      volts === null ? title : `${title}: ${voltsText(volts)}`,
      this.joinedText(loc),
    );
  }

  private joinedText(loc: string): string[] {
    const { items, settings } = this.app;
    const metal = metalOf(loc, items, partDef, settings.splitRails);
    const others = this.app.trace(loc).strips.filter(strip => strip !== metal);
    if (others.length) {
      const names = others.slice(0, MAX_NAMES).map(strip => stripName(strip, items, partDef));
      const more = others.length - MAX_NAMES;
      return [
        'Your wires and parts join it to:',
        ...names,
        ...(more > 0 ? [`and ${more} more`] : []),
      ];
    }
    if (parsePost(metal)) return ['A metal pin'];
    return [isRail(loc) ? 'Joined along the whole rail' : `Joined to ${stripName(metal)}`];
  }

  private show(event: PointerEvent, title: string, lines: string[]) {
    this.box.hidden = false;
    this.box.replaceChildren(
      el('b', { textContent: title }),
      ...lines.map(line => el('div', { textContent: line })),
    );
    const onLeft = event.clientX > innerWidth - ROOM_FOR_LABEL;
    const x = event.clientX + (onLeft ? -18 : 18);
    this.box.style.transform = `translate(${x}px,${event.clientY + 20}px) translate(${onLeft ? '-100%' : '0'},0)`;
  }
}

function actionText(action: string, item: Item): string {
  switch (action) {
    case 'switch':
      return item.props.on ? 'Click to switch off' : 'Click to switch on';
    case 'press':
      return 'Click and hold to press';
    case 'usb':
      return item.props.usb ? 'Click to unplug the USB cable' : 'Click to plug in the USB cable';
    case 'reset':
      return 'Click to start your code again';
    default:
      return `Click to change the ${action} rails’ voltage`;
  }
}
