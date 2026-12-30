// Mouse and keyboard on the 3D board: placing, moving, drawing wires, selecting.
import {
  centre,
  defaultOffsets,
  findPlacement,
  findSocket,
  isLoose,
  newId,
  offsetsOf,
  placementProblem,
  rotateItem,
  turned,
  type Item,
  type Placement,
} from '../board/circuit';
import { metalOf, stripName } from '../board/connect';
import { hole, holeAt, nearestHole, type Point } from '../board/holes';
import { locate, locName, parsePost, postOf, type Spot } from '../board/locate';
import { amount } from '../sim/model';
import { partDef } from '../parts';
import type { PartDef } from '../parts/types';
import type { App } from './app';
import { $, el } from './dom';

const WIRE = 'jumper-wires';
const SOCKET_WIRE = 'dupont-wires';
/** Something you can point at to plug into: a hole or a metal pin. */
interface Target extends Spot {
  id: string;
}
type Mode =
  | { type: 'idle' }
  /** A new part follows the mouse. held = the mouse button is down since the parts tray. */
  | { type: 'carry'; def: PartDef; offsets: Point[]; rot: number; held: boolean; spot?: Placement }
  | { type: 'wire'; from?: string }
  | {
      type: 'move';
      item: Item;
      leg: number | null;
      start: Point;
      downAt: [number, number];
      active: boolean;
      spot?: Placement;
    };

export class Interaction {
  private mode: Mode = { type: 'idle' };
  private down: [number, number] | null = null;
  private last: PointerEvent | null = null;
  private lit = '';
  private pressedAt = 0;
  private canvas: HTMLCanvasElement;

  constructor(private app: App) {
    const stage = $('stage');
    const canvas = (this.canvas = app.scene.renderer.domElement);
    // Capture phase: this must run before the camera controls see the click.
    stage.addEventListener(
      'pointerdown',
      e => {
        if (e.target === canvas) this.onDown(e);
      },
      { capture: true },
    );
    addEventListener('pointermove', e => this.onMove(e));
    addEventListener('pointerup', e => this.onUp(e, e.target === canvas));
    addEventListener('pointercancel', () => this.cancel());
    canvas.addEventListener('pointerleave', () => {
      this.tip(null);
      app.scene.setHover(null);
      if (this.mode.type === 'idle') this.rest();
    });
    // The view is about to move away from under the mouse.
    canvas.addEventListener('wheel', () => this.tip(null), { passive: true });
    addEventListener('keydown', () => this.tip(null));
    app.onChange(() => this.redraw());
    app.editor.onChange(() => {
      this.lit = '';
    });
  }

  get drawingWire() {
    return this.mode.type === 'wire';
  }
  /** True while something is in the hand. */
  get busy() {
    return (
      this.mode.type === 'carry' ||
      this.mode.type === 'wire' ||
      (this.mode.type === 'move' && this.mode.active)
    );
  }

  carry(def: PartDef, held: boolean, picture?: HTMLCanvasElement) {
    if (def.comingIn || !this.app.hasLeft(def)) return;
    if (def.legs === 'wire') {
      this.startWire();
      return;
    }
    if (def.legs === 'plug') {
      const s = findSocket(this.app.editor.circuit.items, partDef, def);
      if (!s.holes) {
        this.app.no(s.problem!, 6000);
        return;
      }
    }
    if (picture) {
      // One part, in the hand, until the mouse is over the bench.
      const c = el('canvas');
      this.app.studio.pile(def, 1, c, 300, 220);
      $<HTMLImageElement>('held').src = c.toDataURL();
    }
    this.app.sound.play('pick');
    this.setMode({ type: 'carry', def, offsets: defaultOffsets(def), rot: 0, held });
    if (this.last) this.onMove(this.last);
  }
  startWire() {
    if (this.app.left(partDef(SOCKET_WIRE)!) > 0 || this.app.hasLeft(partDef(WIRE)!)) {
      this.app.sound.play('tap');
      this.setMode({ type: 'wire' });
    }
  }
  toggleWire() {
    if (this.mode.type === 'wire') this.cancel();
    else this.startWire();
  }
  cancel() {
    this.setMode({ type: 'idle' });
  }

  private setMode(m: Mode) {
    this.mode = m;
    this.app.scene.setGhost(null);
    this.app.scene.setHover(null);
    this.app.scene.orbit.enabled = m.type !== 'move';
    if (m.type !== 'idle' && m.type !== 'move') this.app.selection = null;
    if (m.type !== 'carry') $('held').hidden = true;
    this.tip(null);
    this.light(null);
    this.app.changed();
  }

  private hint() {
    const m = this.mode;
    $('hint').textContent =
      m.type === 'carry'
        ? m.def.legs === 'plug'
          ? `${m.held ? 'Let go' : 'Click'} to plug it into the power module. Esc puts it back.`
          : `${m.held ? 'Let go' : 'Click'} on the board to place it. R turns it, Esc puts it back.`
        : m.type === 'wire'
          ? m.from
            ? 'Click the hole or metal pin where the wire ends. Esc starts over.'
            : 'Click the hole or metal pin where the wire starts. Esc stops.'
          : m.type === 'move' && m.active
            ? 'Let go to drop it here. Esc cancels.'
            : this.app.xray
              ? 'Same color means the same piece of metal.'
              : 'Drag the bench to turn it, right-drag to slide, scroll to zoom.';
  }

  private redraw() {
    const m = this.mode;
    const moving = m.type === 'move' && m.active ? m.item.id : null;
    this.app.scene.sync(this.app.editor.circuit.items, this.app.selectedItem?.id ?? null, moving);
    if (m.type === 'idle') this.rest();
    this.hint();
    this.canvas.style.cursor =
      m.type === 'wire'
        ? 'crosshair'
        : m.type === 'carry' || (m.type === 'move' && m.active)
          ? 'grabbing'
          : '';
  }

  /** Lights up everything joined to a hole. */
  private light(id: string | null) {
    const strip = id
      ? `${metalOf(id, this.app.editor.circuit.items, partDef, this.app.settings.splitRails)}|${id}`
      : '';
    if (strip === this.lit) return;
    const sameMetal = id && this.lit.split('|')[0] === strip.split('|')[0];
    this.lit = strip;
    const t = id ? this.app.trace(id) : null;
    // Moving along the same strip only moves the marker. The light doesn't start again.
    if (t && sameMetal) for (const k of t.holes.keys()) t.holes.set(k, -40);
    this.app.scene.board.highlight(t?.holes ?? [], 'joined', id ?? undefined);
    this.app.scene.wake();
  }
  private targets(holes: string[], ok: boolean) {
    const k = `target ${ok} ${holes.join()}`;
    if (k === this.lit) return;
    this.lit = k;
    this.app.scene.board.highlight(holes, ok ? 'target' : 'blocked');
    this.app.scene.wake();
  }
  /** With nothing under the mouse: the light stays on the selected hole. */
  private rest() {
    this.light(this.app.selection?.type === 'hole' ? this.app.selection.id : null);
  }
  pointAt(id: string | null) {
    if (this.mode.type === 'idle') {
      if (id) this.light(id);
      else this.rest();
    }
  }

  private tip(id: string | null, e?: PointerEvent, part?: { id: string; action?: string } | null) {
    const tip = $('tip');
    const item = part && this.app.editor.item(part.id);
    tip.hidden = !(id || item) || !e;
    if (!e) return;
    if (item) {
      const r = this.app.sim.readings.get(item.id);
      const does = {
        switch: item.props.on ? 'Click to switch off' : 'Click to switch on',
        press: 'Click and hold to press',
        front: 'Click to change the front rails’ voltage',
        back: 'Click to change the back rails’ voltage',
      }[part.action ?? ''];
      tip.replaceChildren(
        el('b', { textContent: partDef(item.part)!.name }),
        ...[
          r && Math.abs(r.amps) > 1e-6 ? `${amount(Math.abs(r.amps), 'A')} flows through it` : '',
          does ?? '',
        ]
          .filter(Boolean)
          .map(t => el('div', { textContent: t })),
      );
      this.moveTip(tip, e);
      return;
    }
    if (!id) return;
    const items = this.app.editor.circuit.items;
    const own = metalOf(id, items, partDef, this.app.settings.splitRails);
    const rest = this.app.trace(id).strips.filter(s => s !== own);
    const name = locName(id, items, partDef);
    const v = this.app.sim.volts(id);
    const lines = rest.length
      ? [
          'Your wires and parts join it to:',
          ...rest.slice(0, 3).map(s => stripName(s, items, partDef)),
          ...(rest.length > 3 ? [`and ${rest.length - 3} more`] : []),
        ]
      : [
          own[0] === '@'
            ? 'A metal pin'
            : /^[FB]/.test(id)
              ? 'Joined along the whole rail'
              : `Joined to ${stripName(own)}`,
        ];
    tip.replaceChildren(
      el('b', {
        textContent:
          (name.includes('rail') ? name[0]!.toUpperCase() + name.slice(1) : name) +
          (v === null ? '' : `: ${amount(v, 'V')}`),
      }),
      ...lines.map(t => el('div', { textContent: t })),
    );
    this.moveTip(tip, e);
  }
  private moveTip(tip: HTMLElement, e: PointerEvent) {
    const flip = e.clientX > innerWidth - 320;
    tip.style.transform = `translate(${e.clientX + (flip ? -18 : 18)}px,${e.clientY + 20}px) translate(${flip ? '-100%' : '0'},0)`;
  }

  /** The metal pin or hole under the mouse. Pins stand above the holes, so they win. */
  private targetUnder(e: PointerEvent): Target | undefined {
    const post = this.app.scene.pickPost(e);
    if (post) return { id: post, ...locate(post, this.app.editor.circuit.items, partDef)! };
    const p = this.app.scene.pickSurface(e);
    const h = p && nearestHole(p);
    return h ? { ...h, y: 0 } : undefined;
  }
  /** Picks the wire that fits both ends, and puts its ends in the right order. */
  private wireFor(a: string, b: string): { def: PartDef; ends: string[] } {
    const pin = [a, b].find(x => !!parsePost(x));
    return pin
      ? { def: partDef(SOCKET_WIRE)!, ends: [a === pin ? b : a, pin] }
      : { def: partDef(WIRE)!, ends: [a, b] };
  }

  private onDown(e: PointerEvent) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (e.button !== 0) return;
    this.down = [e.clientX, e.clientY];
    if (this.mode.type !== 'idle') return;
    const { scene, editor } = this.app;
    const start = scene.pickSurface(e);
    const leg = scene.pickLeg(e);
    const sel = this.app.selectedItem;
    const hit = leg !== null && sel ? { id: sel.id } : scene.pick(e);
    const item = editor.item(hit?.id ?? null);
    if (!item || !start) return;
    if (hit && 'action' in hit && hit.action === 'press') {
      this.pressedAt = performance.now();
      this.app.press(item.id);
    }
    // Not setMode: nothing should change on screen until the mouse really moves.
    this.mode = { type: 'move', item, leg, start, downAt: this.down, active: false };
    scene.orbit.enabled = false;
  }

  private onMove(e: PointerEvent) {
    this.last = e;
    const m = this.mode;
    const { scene, editor } = this.app;
    const items = editor.circuit.items;
    const over = e.target === this.canvas;
    if (m.type === 'idle') {
      if (!over || e.buttons) {
        if (e.buttons) this.tip(null);
        return;
      }
      const hit = scene.pick(e);
      const h = hit && !scene.pickPost(e) ? undefined : this.targetUnder(e);
      scene.setHover(h ? null : (hit?.id ?? null));
      if (h) this.light(h.id);
      else this.rest();
      this.tip(h?.id ?? null, e, h ? null : hit);
      this.canvas.style.cursor = hit?.action ? 'pointer' : hit ? 'grab' : '';
      return;
    }
    if (m.type === 'wire') {
      const h = over ? this.targetUnder(e) : undefined;
      this.light(h?.id ?? m.from ?? null);
      this.tip(h?.id ?? null, e);
      if (!m.from) return;
      const a = locate(m.from, items, partDef)!;
      const b = h ?? scene.pickSurface(e);
      if (!over || !b || Math.hypot(b.x - a.x, b.z - a.z) < 0.5) {
        scene.setGhost(null);
        return;
      }
      const { def, ends } = this.wireFor(m.from, h?.id ?? 'a1');
      const ok = !h || !placementProblem(items, partDef, def, ends, 0);
      // The socket wire is drawn from its pin end, so it may need turning around.
      const spots = [a, b];
      if (parsePost(m.from)) spots.reverse();
      scene.setGhost(def, spots, 0, { color: this.app.wireColor }, ok ? 'ok' : 'bad');
      return;
    }
    if (m.type === 'carry') {
      const p =
        over || (m.held && !$('tray').contains(document.elementFromPoint(e.clientX, e.clientY)))
          ? scene.pickSurface(e)
          : null;
      const held = $('held');
      held.hidden = !!p || !m.held;
      if (!p) {
        held.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-55%)`;
        m.spot = undefined;
        scene.setGhost(null);
        this.light(null);
        return;
      }
      if (m.def.legs === 'plug') {
        const s = findSocket(items, partDef, m.def);
        const spots = s.holes?.map(h => locate(h, items, partDef)!) ?? [];
        m.spot = { points: spots, holes: s.holes, problem: s.problem };
        scene.setGhost(
          s.holes ? m.def : null,
          spots,
          s.holes ? postOf(s.holes[0]!, items, partDef)!.item.rot : 0,
          m.def.props,
        );
        return;
      }
      const c = centre(m.offsets);
      const first = { x: p.x - c.x, z: p.z - c.z };
      m.spot = findPlacement(items, partDef, m.def, m.offsets, m.rot, first);
      this.preview(
        m.def,
        m.spot,
        m.offsets.map(o => ({ x: first.x + o.x, z: first.z + o.z })),
        m.rot,
        m.def.props,
      );
      return;
    }
    // Moving a placed part, or one of its legs.
    if (!m.active) {
      if (Math.hypot(e.clientX - m.downAt[0], e.clientY - m.downAt[1]) < 5) return;
      // Plugs and wires on pins stay put as a whole. Their free ends can still be dragged.
      if (m.leg === null && !isLoose(m.item)) return;
      m.active = true;
      this.app.press(null);
      this.app.sound.play('pick');
      this.tip(null);
      scene.setHover(null);
      this.app.selection = { type: 'item', id: m.item.id };
      this.app.changed();
    }
    const p = scene.pickSurface(e);
    const def = partDef(m.item.part)!;
    if (!p) return;
    if (m.leg !== null) {
      const h =
        def.pins[m.leg]!.fits === 'post'
          ? (t => (t && parsePost(t.id) ? t : undefined))(this.targetUnder(e))
          : nearestHole(p);
      const pts: (Point & { y?: number })[] = m.item.holes.map(x => locate(x, items, partDef)!);
      const ids: (string | undefined)[] = [...m.item.holes];
      pts[m.leg] = h ?? p;
      ids[m.leg] = h?.id;
      const problem = placementProblem(items, partDef, def, ids, m.item.rot, m.item.id);
      m.spot = { points: pts, holes: problem ? null : (ids as string[]), problem };
      if (Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.z - pts[0]!.z) < 0.5) {
        scene.setGhost(null);
        return;
      }
      this.targets(m.spot.holes ?? [], true);
      scene.setGhost(def, pts, m.item.rot, m.item.props, m.spot.holes ? 'ok' : 'bad');
    } else {
      const f = hole(m.item.holes[0]!)!;
      const first = { x: f.x + p.x - m.start.x, z: f.z + p.z - m.start.z };
      const offs = offsetsOf(m.item);
      m.spot = findPlacement(items, partDef, def, offs, m.item.rot, first, m.item.id);
      this.preview(
        def,
        m.spot,
        offs.map(o => ({ x: first.x + o.x, z: first.z + o.z })),
        m.item.rot,
        m.item.props,
      );
    }
  }

  private preview(
    def: PartDef,
    spot: Placement,
    free: Point[],
    rot: number,
    props: Item['props'] = {},
  ) {
    const over = spot.points.map(p => holeAt(p.x, p.z)?.id).filter(h => !!h) as string[];
    const state = spot.holes ? 'ok' : over.length ? 'bad' : 'float';
    this.targets(state === 'float' ? [] : over, state === 'ok');
    this.app.scene.setGhost(def, state === 'float' ? free : spot.points, rot, props, state);
  }

  private onUp(e: PointerEvent, onCanvas: boolean) {
    if (e.button !== 0) return;
    const m = this.mode;
    const { app } = this;
    const still = !!this.down && Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) < 5;
    this.down = null;

    if (m.type === 'move') {
      this.setMode({ type: 'idle' });
      const wasPressed = app.pressed.has(m.item.id) && this.pressedAt > 0;
      const long = performance.now() - this.pressedAt > 260;
      this.pressedAt = 0;
      app.press(null);
      if (!m.active) {
        const hit = app.scene.pick(e);
        const action = hit?.id === m.item.id ? hit.action : undefined;
        if (action === 'switch') {
          app.setProp(m.item.id, 'on', !m.item.props.on);
          return;
        }
        if (action === 'front' || action === 'back') {
          app.setProp(
            m.item.id,
            action,
            { '5': '3.3', '3.3': 'off', off: '5' }[m.item.props[action] as string] ?? '5',
          );
          return;
        }
        // Holding a button only presses it. A quick click also selects it.
        if (wasPressed && long) return;
        app.sound.play('tap');
        app.select({ type: 'item', id: m.item.id });
        return;
      }
      if (m.spot?.holes) {
        app.sound.play('place');
        if (m.spot.holes.join() !== m.item.holes.join())
          app.editor.replace({ ...m.item, holes: m.spot.holes });
      } else if (m.spot?.problem) app.no(m.spot.problem);
      return;
    }
    if (m.type === 'carry') {
      if (m.held) {
        this.onMove(e);
        if ($('tray').contains(e.target as Node)) {
          this.cancel();
          return;
        }
      } else if (!onCanvas || !still) return;
      if (!m.spot?.holes) {
        app.no(m.spot?.problem ?? 'Drop it on the breadboard.');
        if (m.held) this.cancel();
        return;
      }
      const item: Item = {
        id: newId(),
        part: m.def.id,
        holes: m.spot.holes,
        rot: m.rot,
        props: { ...m.def.props },
      };
      this.mode = { type: 'idle' };
      this.setMode(this.mode);
      app.sound.play('place');
      app.selection = app.guiding ? null : { type: 'item', id: item.id };
      app.editor.add(item);
      if (m.def.category === 'Power') app.scene.reveal(item.id);
      return;
    }
    if (!onCanvas || !still) return;
    const h = this.targetUnder(e);
    if (m.type === 'wire') {
      if (!h) {
        app.no('Click right on a hole.');
        return;
      }
      if (!m.from) {
        if (app.editor.circuit.items.some(i => i.holes.includes(h.id))) {
          app.no(
            parsePost(h.id)
              ? 'There is already a wire on that pin.'
              : 'There is already a leg in that hole. Use another hole in the same lit-up group. They’re joined.',
            6000,
          );
          return;
        }
        app.sound.play('wire');
        m.from = h.id;
        this.hint();
        return;
      }
      if (parsePost(m.from) && parsePost(h.id) && m.from !== h.id) {
        app.no('Your wires have a socket on one end only, so one end must go in a hole.', 6000);
        return;
      }
      const { def, ends } = this.wireFor(m.from, h.id);
      const problem = placementProblem(app.editor.circuit.items, partDef, def, ends, 0);
      if (problem) {
        app.no(m.from === h.id ? 'Pick a different hole for the other end.' : problem);
        return;
      }
      if (!app.hasLeft(def)) return;
      const item: Item = {
        id: newId(),
        part: def.id,
        holes: ends,
        rot: 0,
        props: { color: app.wireColor },
      };
      app.sound.play('place');
      this.setMode(app.left(def) > 1 ? { type: 'wire' } : { type: 'idle' });
      app.editor.add(item);
      return;
    }
    if (h) app.sound.play('tap');
    app.select(h && !parsePost(h.id) ? { type: 'hole', id: h.id } : null);
  }

  rotate() {
    const m = this.mode;
    if (m.type === 'carry') {
      m.offsets = m.offsets.map(o => turned(o, 1));
      m.rot = (m.rot + 1) % 4;
      this.app.sound.play('tap');
      if (this.last) this.onMove(this.last);
      return;
    }
    const item = this.app.selectedItem;
    if (!item || m.type !== 'idle') return;
    if (!isLoose(item)) {
      this.app.no('This one can’t turn. It follows the part it’s plugged into.');
      return;
    }
    const r = rotateItem(this.app.editor.circuit.items, partDef, item);
    if (r) {
      this.app.sound.play('place');
      this.app.editor.replace(r);
    } else this.app.no('There is no room to turn it here. Move it first.');
  }
  removeSelected() {
    const i = this.app.selectedItem;
    if (i && this.mode.type === 'idle') {
      this.app.sound.play('remove');
      this.app.editor.remove(i.id);
    }
  }
  /** Places another one like it in the nearest free spot. */
  copySelected() {
    const i = this.app.selectedItem;
    const def = i && partDef(i.part)!;
    if (!i || !def || this.mode.type !== 'idle' || !isLoose(i) || !this.app.hasLeft(def)) return;
    const f = hole(i.holes[0]!)!;
    const p = findPlacement(
      this.app.editor.circuit.items,
      partDef,
      def,
      offsetsOf(i),
      i.rot,
      { x: f.x + 4, z: f.z },
      undefined,
      14,
    );
    if (!p.holes) {
      this.app.no('There is no free spot nearby for a copy.');
      return;
    }
    const copy: Item = { ...i, id: newId(), holes: p.holes, props: { ...i.props } };
    this.app.sound.play('place');
    this.app.selection = { type: 'item', id: copy.id };
    this.app.editor.add(copy);
  }
  undo() {
    this.cancel();
    if (this.app.editor.canUndo) this.app.sound.play('tap');
    this.app.editor.undo();
  }
  redo() {
    this.cancel();
    if (this.app.editor.canRedo) this.app.sound.play('tap');
    this.app.editor.redo();
  }
  escape() {
    if (this.mode.type === 'wire' && this.mode.from) this.setMode({ type: 'wire' });
    else if (this.mode.type !== 'idle') this.cancel();
    else this.app.select(null);
  }
}
