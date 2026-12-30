// The panel on the right. It shows the selected part or hole.
import { partDef } from '../parts';
import type { App, Selection } from './app';
import { $, closeButton } from './dom';
import { holePanel } from './hole-panel';
import type { Interaction } from './interaction';
import { isNarrow, PANEL_WIDTH } from './layout';
import { partPanel, type PanelContent } from './part-panel';

export function details(app: App, act: Interaction) {
  const panel = $('info');
  let shownState = '';
  let content: PanelContent | null = null;

  /** Everything the panel's text depends on. The numbers are refreshed separately. */
  const stateOf = (selection: NonNullable<Selection>) =>
    JSON.stringify([
      selection,
      app.selectedItem,
      app.settings.splitRails,
      selection.type === 'part' && app.quantity(partDef(selection.id)!),
      selection.type === 'hole' && app.items,
    ]);

  function contentFor(selection: NonNullable<Selection>): PanelContent {
    const item = app.selectedItem;
    if (item) return partPanel(app, act, partDef(item.part)!, item);
    if (selection.type === 'part') return partPanel(app, act, partDef(selection.id)!);
    return holePanel(app, selection.id);
  }

  app.onChange(() => {
    const selection = app.guiding || act.busy ? null : app.selection;
    const state = selection ? stateOf(selection) : '';
    if (state !== shownState) {
      shownState = state;
      if (!selection) panel.scrollTop = 0;
      panel.hidden = !selection;
      content = selection && contentFor(selection);
      if (content)
        panel.replaceChildren(
          closeButton(() => app.select(null)),
          ...content.elements,
        );
    }
    content?.update?.();
    const width = selection && !isNarrow() ? PANEL_WIDTH : 0;
    document.documentElement.style.setProperty('--right', `${width}px`);
  });
}
