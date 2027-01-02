// What the mouse does right now: carry a part, draw a wire, or move a placed part.
import type { Point } from '../../board/geometry';
import { holeAt } from '../../board/holes';
import type { Spot } from '../../board/locate';
import type { Placement } from '../../board/placement';
import type { PartDef, Props } from '../../parts/types';
import type { App } from '../app';
import type { Highlight } from '../highlight';
import type { Tip } from '../tip';

/** Something you can point at to plug into: a hole or a metal pin. */
export interface Target extends Spot {
  id: string;
}

/** What a tool gets to work with. */
export interface ToolContext {
  app: App;
  canvas: HTMLCanvasElement;
  highlight: Highlight;
  tip: Tip;
  targetUnder(event: PointerEvent): Target | undefined;
  /** Ends this tool, and starts another one if given. */
  finish(next?: Tool): void;
}

export interface Tool {
  /** The line of help at the bottom of the screen. */
  readonly hint: string;
  readonly cursor: string;
  /** False while a mouse press could still turn out to be a click. */
  readonly started: boolean;
  /** For a tool that stays in the hand: the mouse goes down on the bench. */
  press?(event: PointerEvent): void;
  move(event: PointerEvent): void;
  /** `clicked`: the mouse button went down and up at the same place on the board. */
  release(event: PointerEvent, clicked: boolean): void;
  rotate?(): void;
  /** Goes back one step. Returns false when there is none. */
  stepBack?(): boolean;
}

/** How far the mouse may move, in pixels, for a press to count as a click. */
export const CLICK_DISTANCE = 5;

/** Shows a part where it would go. Away from the board it floats at the mouse. */
export function previewPlacement(
  { app, highlight }: ToolContext,
  def: PartDef,
  { points, holes, floating, rot, props }: Placement & PreviewInput,
) {
  const holesBelow = points.flatMap(({ x, z }) => holeAt(x, z)?.id ?? []);
  if (!holes && !holesBelow.length) {
    highlight.targets([], false);
    app.scene.setGhost(def, floating, rot, props, 'float');
    return;
  }
  highlight.targets(holesBelow, !!holes);
  app.scene.setGhost(def, points, rot, props, holes ? 'ok' : 'bad');
}
interface PreviewInput {
  /** Where the legs are when nothing snaps. */
  floating: Point[];
  rot: number;
  props?: Props;
}
