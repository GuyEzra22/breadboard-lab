// The light on the board: everything joined to a hole, or the holes a part is about to use.
import type { Item } from '../board/circuit';
import { metalOf } from '../board/connect';
import { partDef } from '../parts';
import type { App } from './app';

/** Counts as already lit, so the light doesn't spread out from the start again. */
const ALREADY_LIT = -40;

export class Highlight {
  // What is lit now, to skip work while the mouse moves inside one hole.
  private key = '';
  private metal: string | null = null;
  private items: Item[] = [];

  constructor(private app: App) {}

  /** Lights up everything joined to a hole or pin. null turns the light off. */
  joined(loc: string | null) {
    const { items, settings, scene } = this.app;
    const metal = loc && metalOf(loc, items, partDef, settings.splitRails);
    const key = loc ? `${metal}|${loc}` : '';
    const sameCircuit = items === this.items;
    if (sameCircuit && key === this.key) return;

    const sameMetal = sameCircuit && !!metal && metal === this.metal;
    this.remember(key, metal);
    const holes = loc ? this.app.trace(loc).holes : new Map<string, number>();
    if (sameMetal) for (const id of holes.keys()) holes.set(id, ALREADY_LIT);
    scene.board.highlight(holes, 'joined', loc ?? undefined);
    scene.wake();
  }

  /** Marks the holes a part's legs would go into. */
  targets(holes: string[], fits: boolean) {
    const key = `${fits ? 'fits' : 'blocked'} ${holes.join()}`;
    if (this.app.items === this.items && key === this.key) return;
    this.remember(key, null);
    this.app.scene.board.highlight(holes, fits ? 'target' : 'blocked');
    this.app.scene.wake();
  }

  /** With nothing under the mouse, the light stays on the selected hole. */
  rest() {
    const { selection } = this.app;
    this.joined(selection?.type === 'hole' ? selection.id : null);
  }

  private remember(key: string, metal: string | null) {
    this.key = key;
    this.metal = metal;
    this.items = this.app.items;
  }
}
