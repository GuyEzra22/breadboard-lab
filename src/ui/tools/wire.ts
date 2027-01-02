import { newId } from '../../board/circuit';
import { distance } from '../../board/geometry';
import { locate, parsePost } from '../../board/locate';
import { placementProblem } from '../../board/placement';
import { partDef } from '../../parts';
import type { PartDef } from '../../parts/types';
import type { Tool, ToolContext } from './tool';

const PIN_WIRE = 'jumper-wires';
const SOCKET_WIRE = 'dupont-wires';
/** Any hole will do: it only stands for "not a metal pin" while the wire's end is in the air. */
const SOME_HOLE = 'a1';
const SHORTEST_PREVIEW = 0.5;

export const wireParts = () => [partDef(SOCKET_WIRE)!, partDef(PIN_WIRE)!] as const;

/** Picks the wire that fits both ends, and puts its ends in the order of its legs. */
function wireBetween(from: string, to: string): { def: PartDef; ends: string[] } {
  const [socketWire, pinWire] = wireParts();
  if (parsePost(from)) return { def: socketWire, ends: [to, from] };
  return { def: parsePost(to) ? socketWire : pinWire, ends: [from, to] };
}

/** Draws wires: click where one starts, then where it ends. */
export class WireTool implements Tool {
  readonly cursor = 'crosshair';
  readonly started = true;
  private from: string | null = null;

  constructor(private context: ToolContext) {}

  get hint() {
    return this.from
      ? 'Click the hole or metal pin where the wire ends. Esc starts over.'
      : 'Click the hole or metal pin where the wire starts. Esc stops.';
  }

  move(event: PointerEvent) {
    const { app, canvas, highlight, tip, targetUnder } = this.context;
    const onBoard = event.target === canvas;
    const target = onBoard ? targetUnder(event) : undefined;
    highlight.joined(target?.id ?? this.from);
    if (target) tip.place(event, target.id);
    else tip.hide();
    if (!this.from) return;

    const start = locate(this.from, app.items, partDef)!;
    const end = target ?? app.scene.picker.surface(event);
    if (!onBoard || !end || distance(start, end) < SHORTEST_PREVIEW) {
      app.scene.setGhost(null);
      return;
    }
    const { def, ends } = wireBetween(this.from, target?.id ?? SOME_HOLE);
    const fits = !target || !placementProblem(app.items, partDef, def, ends, 0);
    const points = ends[0] === this.from ? [start, end] : [end, start];
    app.scene.setGhost(def, points, 0, { color: app.wireColor }, fits ? 'ok' : 'bad');
  }

  release(event: PointerEvent, clicked: boolean) {
    if (!clicked) return;
    const target = this.context.targetUnder(event);
    if (!target) this.context.app.refuse('Click right on a hole.');
    else if (this.from) this.end(this.from, target.id);
    else this.start(target.id);
  }

  private start(loc: string) {
    const { app } = this.context;
    if (app.items.some(item => item.holes.includes(loc))) {
      app.refuse(
        parsePost(loc)
          ? 'There is already a wire on that pin.'
          : 'There is already a leg in that hole. Use another hole in the same lit-up group. They’re joined.',
        6000,
      );
      return;
    }
    app.sound.play('wire');
    this.from = loc;
    app.changed();
  }

  private end(from: string, to: string) {
    const { app, finish } = this.context;
    if (from === to) {
      app.refuse('Pick a different hole for the other end.');
      return;
    }
    if (parsePost(from) && parsePost(to)) {
      app.refuse('Your wires have a socket on one end only, so one end must go in a hole.', 6000);
      return;
    }
    const { def, ends } = wireBetween(from, to);
    const problem = placementProblem(app.items, partDef, def, ends, 0);
    if (problem) {
      app.refuse(problem);
      return;
    }
    if (!app.checkLeft(def)) return;
    app.sound.play('place');
    finish(app.countLeft(def) > 1 ? new WireTool(this.context) : undefined);
    app.editor.add({
      id: newId(),
      part: def.id,
      holes: ends,
      rot: 0,
      props: { color: app.wireColor },
    });
  }

  stepBack() {
    if (!this.from) return false;
    this.context.finish(new WireTool(this.context));
    return true;
  }
}
