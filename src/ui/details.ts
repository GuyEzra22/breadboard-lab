// The panel on the right: a part up close, or what a hole is joined to. Also the keys that float over a selected part.
import type { Item } from '../board/circuit';
import { stripName } from '../board/connect';
import { holeName, stripOf } from '../board/holes';
import { locName } from '../board/locate';
import { amount } from '../sim/model';
import { whyDark } from '../sim/simulate';
import { partDef } from '../parts';
import type { PartDef } from '../parts/types';
import type { App } from './app';
import { $, closeKey, el, key, swatches, toast } from './dom';
import type { Interaction } from './interaction';

const para = (title: string, text: string) =>
  el('div', {}, el('h3', { textContent: title }), el('p', { textContent: text }));
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function details(app: App, act: Interaction) {
  const root = $('info');
  const bar = $('context');
  let showing = '';
  let yaw = 0.5;
  let tilt = 0.3;
  let live: (() => void) | null = null;

  function turntable(def: PartDef, item?: Item) {
    const box = el('div', { className: 'turn', title: 'Drag to turn it' });
    const canvas = el('canvas');
    const tags =
      def.pins.length > 8 || def.legs === 'plug'
        ? []
        : def.pins.map(p =>
            el('span', {
              textContent: p.name.replace(/^Leg /, '').replace(/^(Front|Back) (.) leg/, '$2'),
            }),
          );
    box.append(canvas, ...tags);
    const props = item?.props ?? def.props ?? {};
    const draw = () => {
      if (!box.clientWidth) return; // the panel was closed in the meantime
      const w = box.clientWidth;
      const h = box.clientHeight;
      const ends = app.studio.show(def, props, canvas, w * 2, h * 2, yaw, tilt);
      // Labels lean away from the middle, so close legs don't cover each other's names.
      const middle = ends.reduce((s, p) => s + p.x, 0) / ends.length;
      ends.slice(0, tags.length).forEach((p, i) => {
        const tw = tags[i]!.offsetWidth;
        const side = p.x < middle - 0.002 ? -1 : p.x > middle + 0.002 ? 1 : i % 2 ? 1 : -1;
        const x = Math.min(w - tw - 6, Math.max(6, p.x * w + (side < 0 ? 6 - tw : -6)));
        tags[i]!.style.transform = `translate(${x}px,${Math.min(h - 26, p.y * h + 4)}px)`;
      });
    };
    let last: PointerEvent | null = null;
    box.onpointerdown = e => {
      last = e;
      box.setPointerCapture(e.pointerId);
    };
    box.onpointermove = e => {
      if (!last) return;
      yaw -= (e.clientX - last.clientX) * 0.012;
      tilt = Math.min(1.45, Math.max(-0.1, tilt + (e.clientY - last.clientY) * 0.01));
      last = e;
      draw();
    };
    box.onpointerup = box.onpointercancel = () => {
      last = null;
    };
    return { box, tags, draw };
  }

  /** The numbers right now. They update without rebuilding the panel. */
  function readings(def: PartDef, item: Item) {
    const amps = el('b');
    const volts = el('b');
    const text = el('p');
    const box = el(
      'div',
      { className: 'now' },
      amps,
      volts,
      el('span', { textContent: 'Current through it' }),
      el('span', {
        textContent:
          def.legs === 'wire'
            ? 'Voltage on it'
            : def.sim!.model === 'power-module'
              ? 'Voltage going in'
              : 'Voltage across it',
      }),
      text,
    );
    live = () => {
      const r = app.sim.readings.get(item.id);
      const now = app.editor.circuit.items;
      amps.textContent = r ? amount(Math.abs(r.amps), 'A') : '?';
      volts.textContent = !r
        ? '?'
        : r.volts === null
          ? 'None'
          : amount(def.legs === 'wire' ? r.volts : Math.abs(r.volts), 'V');
      const why =
        r && def.sim!.model === 'led' && !r.light
          ? whyDark(now, partDef, item.id, app.sim, app.conditions)
          : '';
      text.textContent = [
        !app.sim.ok ? 'The simulation didn’t find an answer.' : r?.text,
        why,
        r?.volts === null && def.sim!.model !== 'power-module' && !why
          ? 'Not connected to power.'
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      text.hidden = !text.textContent;
    };
    live();
    return box;
  }
  function options(def: PartDef, item: Item) {
    return (def.options ?? []).map(o =>
      el(
        'div',
        { className: 'choice' },
        el('h3', { textContent: o.label }),
        el(
          'div',
          { className: 'row' },
          ...o.choices.map(c => {
            const b = el('button', {
              textContent: c.label,
              onclick: () => app.setProp(item.id, o.prop, c.value),
            });
            b.setAttribute(
              'aria-pressed',
              String((item.props[o.prop] ?? def.props?.[o.prop]) === c.value),
            );
            return b;
          }),
        ),
      ),
    );
  }

  function aboutPart(def: PartDef, item?: Item): HTMLElement[] {
    const out: HTMLElement[] = [el('h2', { textContent: def.name })];
    if (def.comingIn) {
      out.push(
        para('What it does', def.info.what),
        el('p', {
          className: 'note',
          textContent: `You can’t place this one yet. It’s coming in phase ${def.comingIn}.`,
        }),
      );
      return out;
    }
    const model = turntable(def, item);
    if (item && def.sim && def.sim.model !== 'header') out.push(readings(def, item));
    if (item) out.push(...options(def, item));
    out.push(model.box);
    requestAnimationFrame(model.draw);
    if (!item)
      out.push(
        el(
          'div',
          { className: 'row' },
          el('button', {
            className: 'primary',
            textContent: def.legs === 'wire' ? 'Draw a wire' : 'Place it on the board',
            onclick: () => act.carry(def, false),
          }),
        ),
      );
    out.push(
      el('p', { textContent: def.info.what }),
      para('Does direction matter?', def.info.direction),
      para('How to use it', def.info.howTo),
    );
    const legs = el('dl', { className: 'legs' });
    if (def.pins.length > 8)
      legs.append(
        el(
          'div',
          {},
          el('dt', { textContent: `Pins 1 to ${def.pins.length}` }),
          el('dd', { textContent: def.pins[0]!.info }),
        ),
      );
    else
      def.pins.forEach((p, i) => {
        const row = el(
          'div',
          {},
          el('dt', {
            textContent: item
              ? `${p.name} is in ${locName(item.holes[i]!, app.editor.circuit.items, partDef)}`
              : p.name,
          }),
          el('dd', { textContent: p.info }),
        );
        row.onpointerenter = () => {
          model.tags[i]?.classList.add('on');
          if (item) act.pointAt(item.holes[i]!);
        };
        row.onpointerleave = () => {
          model.tags[i]?.classList.remove('on');
          if (item) act.pointAt(null);
        };
        legs.append(row);
      });
    out.push(el('div', {}, el('h3', { textContent: 'Its legs' }), legs));
    if (def.info.check)
      out.push(el('div', { className: 'note check' }, para('Check your part', def.info.check)));
    if (!def.sim)
      out.push(
        el('p', {
          className: 'note',
          textContent: 'Not simulated. You can build with it, but it does nothing here.',
        }),
      );
    if (!item) {
      const n = el('input', {
        type: 'number',
        min: '0',
        max: '999',
        value: String(app.quantity(def)),
      });
      n.setAttribute('aria-label', 'How many you own');
      n.onchange = () => {
        const v = Math.round(Number(n.value));
        if (n.value.trim() === '' || !(v >= 0 && v <= 999)) {
          toast('Type a number from 0 to 999.');
          n.value = String(app.quantity(def));
          return;
        }
        app.setQuantity(def, v);
      };
      out.push(
        el(
          'div',
          {},
          el('h3', {
            textContent: def.cutFrom
              ? `How many ${def.cutFrom.perWhole}-pin strips you own`
              : 'How many you own',
          }),
          n,
        ),
      );
    }
    return out;
  }

  function aboutHole(id: string): HTMLElement[] {
    const split = app.settings.splitRails;
    const t = app.trace(id);
    const own = stripOf(id, split);
    const others = t.strips.filter(s => s !== own);
    const inHoles = app.editor.circuit.items.filter(i => i.holes.some(h => t.holes.has(h)));
    const isRail = /^[FB]/.test(id);
    const items = app.editor.circuit.items;
    const number = el('b');
    const text = el('span');
    live = () => {
      const v = app.sim.volts(id);
      number.textContent = !app.sim.ok ? '?' : v === null ? 'None' : amount(v, 'V');
      text.textContent = !app.sim.ok
        ? 'The simulation didn’t find an answer.'
        : v === null
          ? 'Not connected to power'
          : 'Voltage here, compared with −';
    };
    live();
    return [
      el('h2', { textContent: isRail ? capital(holeName(id)) : `Hole ${id}` }),
      el('div', { className: 'now', style: 'grid-template-columns:1fr' } as object, number, text),
      para(
        'Joined inside the board',
        isRail
          ? `Every hole in this ${split ? 'half of the ' : ''}rail. Rails carry power along the board.`
          : `The 5 holes in ${stripName(own)}. They’re one piece of metal.`,
      ),
      para(
        'Joined by your wires and parts',
        others.length
          ? others.map(s => capital(stripName(s, items, partDef))).join('. ') + '.'
          : 'Nothing else yet.',
      ),
      para(
        'Touching this metal',
        inHoles.length
          ? [...new Set(inHoles.map(i => partDef(i.part)!.name))].join(', ') + '.'
          : 'No parts yet.',
      ),
      el('p', {
        className: 'note',
        textContent:
          'The orange light shows what’s connected. The moving yellow dots show electricity flowing.',
      }),
    ];
  }

  function draw() {
    const s = app.selection;
    const item = app.selectedItem;
    const open = !!s && !app.guiding && !act.busy;
    const state = open
      ? JSON.stringify([
          s,
          item,
          s.type === 'part' ? app.quantity(partDef(s.id)!) : 0,
          app.settings.splitRails,
          s.type === 'hole' ? app.editor.circuit.items : 0,
        ])
      : '';
    if (state !== showing) {
      showing = state;
      live = null;
      if (root.hidden === open) root.scrollTop = 0;
      root.hidden = !open;
      if (open)
        root.replaceChildren(
          closeKey(() => app.select(null)),
          ...(item
            ? aboutPart(partDef(item.part)!, item)
            : s.type === 'part'
              ? aboutPart(partDef(s.id)!)
              : aboutHole(s.id)),
        );
    }
    live?.();
    document.documentElement.style.setProperty(
      '--right',
      open && innerWidth > 820 ? '342px' : '0px',
    );

    bar.hidden = !item || act.busy;
    if (item && !act.busy) {
      const def = partDef(item.part)!;
      const zoom = key('zoom', 'Zoom', () => app.scene.view('fit'), '', 'F');
      const del = key('bin', 'Delete', () => act.removeSelected(), 'danger', 'Delete key');
      if (def.legs === 'wire')
        bar.replaceChildren(
          el(
            'div',
            { className: 'swatches' },
            ...swatches(item.props.color as string, color => {
              app.wireColor = color;
              app.editor.replace({ ...item, props: { ...item.props, color } });
            }),
          ),
          del,
        );
      else if (def.legs === 'plug')
        bar.replaceChildren(
          key('bin', 'Unplug', () => act.removeSelected(), 'danger', 'Delete key'),
        );
      else if (def.sim?.model === 'power-module')
        bar.replaceChildren(
          key('power', item.props.on ? 'Switch off' : 'Switch on', () =>
            app.setProp(item.id, 'on', !item.props.on),
          ),
          zoom,
          del,
        );
      else if (def.sim?.model === 'button') {
        const hold = key(
          'hold',
          app.heldDown.has(item.id) ? 'Let go' : 'Hold down',
          () => app.toggleHeld(item.id),
          '',
          'Space presses it',
        );
        hold.setAttribute('aria-pressed', String(app.heldDown.has(item.id)));
        bar.replaceChildren(
          hold,
          key('turn', 'Turn', () => act.rotate(), '', 'R'),
          key('copy', 'Copy', () => act.copySelected(), '', 'Ctrl+D'),
          del,
        );
      } else
        bar.replaceChildren(
          key('turn', 'Turn', () => act.rotate(), '', 'R'),
          key('copy', 'Copy', () => act.copySelected(), '', 'Ctrl+D'),
          zoom,
          del,
        );
      follow();
    }
  }
  function follow() {
    const item = app.selectedItem;
    if (!item || bar.hidden) return;
    const p = app.scene.topOf(item.id);
    if (!p) return;
    const w = bar.offsetWidth;
    const right =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--right')) || 0;
    const x = Math.min(innerWidth - right - w / 2 - 14, Math.max(w / 2 + 130, p.x));
    const y = Math.min(innerHeight - 270, Math.max(118, p.y - 16));
    bar.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
  }
  app.onChange(draw);
  return { follow };
}
