// The details panel for a hole: its voltage and what it is joined to.
import { stripName } from '../board/connect';
import { holeName, isRail, stripOf } from '../board/holes';
import { partDef } from '../parts';
import { voltsText } from '../sim/model';
import type { App } from './app';
import { capitalized, el, paragraph } from './dom';
import type { PanelContent } from './part-panel';

export function holePanel(app: App, id: string): PanelContent {
  const { splitRails } = app.settings;
  const strip = stripOf(id, splitRails);
  const trace = app.trace(id);
  const otherStrips = trace.strips
    .filter(other => other !== strip)
    .map(other => capitalized(stripName(other, app.items, partDef)));
  const touching = app.items
    .filter(item => item.holes.some(loc => trace.holes.has(loc)))
    .map(item => partDef(item.part)!.name);

  const number = el('b');
  const text = el('span');
  function update() {
    const volts = app.sim.volts(id);
    if (!app.sim.ok) {
      number.textContent = '?';
      text.textContent = 'The simulation didn’t find an answer.';
    } else if (volts === null) {
      number.textContent = 'None';
      text.textContent = 'Not connected to power';
    } else {
      number.textContent = voltsText(volts);
      text.textContent = 'Voltage here, compared with −';
    }
  }

  const rail = `Every hole in this ${splitRails ? 'half of the ' : ''}rail. Rails carry power along the board.`;
  const column = `The 5 holes in ${stripName(strip)}. They’re one piece of metal.`;
  return {
    elements: [
      el('h2', { textContent: isRail(id) ? capitalized(holeName(id)) : `Hole ${id}` }),
      el('div', { className: 'now single' }, number, text),
      paragraph('Joined inside the board', isRail(id) ? rail : column),
      paragraph(
        'Joined by your wires and parts',
        otherStrips.length ? `${otherStrips.join('. ')}.` : 'Nothing else yet.',
      ),
      paragraph(
        'Touching this metal',
        touching.length ? `${[...new Set(touching)].join(', ')}.` : 'No parts yet.',
      ),
      el('p', {
        className: 'note',
        textContent:
          'The orange light shows what’s connected. The moving yellow dots show electricity flowing.',
      }),
    ],
    update,
  };
}
