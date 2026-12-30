// A slider for a setting that can be anything in a range.
import type { PartDef, SliderOption } from '../parts/types';
import type { App } from './app';
import { el } from './dom';

export function settingSlider(
  app: App,
  def: PartDef,
  itemId: string,
  { prop, label, slider, text }: SliderOption,
) {
  const words = el('output');
  const input = el('input', {
    type: 'range',
    min: String(slider.min),
    max: String(slider.max),
    step: String(slider.step),
  });
  input.setAttribute('aria-label', label);

  let isDragging = false;
  input.oninput = () => {
    app.slideProp(itemId, prop, Number(input.value), !isDragging);
    isDragging = true;
  };
  input.onchange = () => {
    isDragging = false;
  };

  function update() {
    const value = Number(app.editor.item(itemId)?.props[prop] ?? def.props?.[prop]);
    input.value = String(value);
    words.textContent = text(value);
    input.setAttribute('aria-valuetext', words.textContent);
  }
  update();
  const box = el('div', { className: 'choice' }, el('h3', { textContent: label }), input, words);
  return { box, update };
}
