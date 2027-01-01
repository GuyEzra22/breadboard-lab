import { FLAT } from '../../board/turn';
import type { Grip } from '../../view/hand';
import type { Tool, ToolContext } from './tool';

/** The whole board is in the hand. Dragging turns it, and nothing on it can be moved. */
export class HoldTool implements Tool {
  readonly hint = 'Drag a ring or the board to turn it. Esc puts it down.';
  readonly cursor = '';
  readonly started = true;
  private grip: Grip | null = null;
  private last = { x: 0, y: 0 };

  constructor(private context: ToolContext) {
    context.app.hold(FLAT);
  }

  press(event: PointerEvent) {
    const { scene } = this.context.app;
    this.grip = scene.gripAt(event);
    this.last = { x: event.clientX, y: event.clientY };
    // Next to the board, the mouse still turns the camera.
    scene.orbit.enabled = !this.grip;
    this.showGrip(this.grip);
  }
  move(event: PointerEvent) {
    const { app, canvas } = this.context;
    if (this.grip) {
      const { clientX: x, clientY: y } = event;
      app.hold(app.scene.pullBoard(this.grip, x - this.last.x, y - this.last.y));
      this.last = { x, y };
    } else if (!event.buttons)
      this.showGrip(event.target === canvas ? app.scene.gripAt(event) : null);
  }
  release() {
    this.grip = null;
    this.context.app.scene.orbit.enabled = true;
    this.showGrip(null);
  }

  private showGrip(grip: Grip | null) {
    const { app, canvas } = this.context;
    app.scene.lightRing(grip);
    if (this.grip) canvas.style.cursor = 'grabbing';
    else canvas.style.cursor = grip ? 'grab' : '';
  }
}
