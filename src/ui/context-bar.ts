// The buttons that float over the selected part.
import type { Item } from '../board/circuit';
import { partDef } from '../parts';
import type { App } from './app';
import { $, el, iconButton, swatches } from './dom';
import type { Interaction } from './interaction';
import { coveredRight } from './layout';

export function contextBar(app: App, act: Interaction) {
  const bar = $('context');

  const turn = () =>
    iconButton({ icon: 'turn', label: 'Turn', title: 'R', onclick: () => act.rotate() });
  const copy = () =>
    iconButton({ icon: 'copy', label: 'Copy', title: 'Ctrl+D', onclick: () => act.copySelected() });
  const zoom = () =>
    iconButton({ icon: 'zoom', label: 'Zoom', title: 'F', onclick: () => app.scene.view('fit') });
  const remove = (label = 'Delete') =>
    iconButton({
      icon: 'bin',
      label,
      title: 'Delete key',
      className: 'danger',
      onclick: () => act.removeSelected(),
    });

  function colors(item: Item) {
    const pick = (color: string) => {
      app.wireColor = color;
      app.editor.replace({ ...item, props: { ...item.props, color } });
    };
    return el('div', { className: 'swatches' }, ...swatches(String(item.props.color), pick));
  }

  function hold(item: Item) {
    const isHeld = app.heldDown.has(item.id);
    const button = iconButton({
      icon: 'hold',
      label: isHeld ? 'Let go' : 'Hold down',
      title: 'Space presses it',
      onclick: () => app.toggleHeld(item.id),
    });
    button.setAttribute('aria-pressed', String(isHeld));
    return button;
  }

  const power = (item: Item) =>
    iconButton({
      icon: 'power',
      label: item.props.on ? 'Switch off' : 'Switch on',
      onclick: () => app.setProp(item.id, 'on', !item.props.on),
    });

  const code = (item: Item) =>
    iconButton({ icon: 'code', label: 'Code', onclick: () => app.showCode(item.id) });
  const usb = (item: Item) =>
    iconButton({
      icon: 'usb',
      label: item.props.usb ? 'Unplug USB' : 'Plug in USB',
      onclick: () => app.setProp(item.id, 'usb', !item.props.usb),
    });

  function buttonsFor(item: Item): HTMLElement[] {
    const { legs, sim, controller } = partDef(item.part)!;
    if (controller) return [code(item), usb(item), turn(), remove()];
    if (legs === 'wire') return [colors(item), remove()];
    if (legs === 'plug') return [remove('Unplug')];
    if (sim?.model === 'power-module') return [power(item), zoom(), remove()];
    if (sim?.model === 'button') return [hold(item), turn(), copy(), remove()];
    return [turn(), copy(), zoom(), remove()];
  }

  /** Keeps the bar above its part while the camera moves. */
  function follow() {
    const item = app.selectedItem;
    const point = item && !bar.hidden && app.scene.topOf(item.id);
    if (!point) return;
    const half = bar.offsetWidth / 2;
    const x = Math.min(innerWidth - coveredRight() - half - 14, Math.max(half + 130, point.x));
    const y = Math.min(innerHeight - 270, Math.max(118, point.y - 16));
    bar.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
  }

  app.onChange(() => {
    const item = act.busy ? undefined : app.selectedItem;
    bar.hidden = !item;
    if (!item) return;
    bar.replaceChildren(...buttonsFor(item));
    follow();
  });
  return { follow };
}
