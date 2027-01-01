// The parts on the board, in 3D. Keeps them in step with the circuit and animates what changes.
import * as THREE from 'three';
import type { Item } from '../board/circuit';
import { locate, postOf, type Spot } from '../board/locate';
import { partDef } from '../parts';
import type { PartDef } from '../parts/types';
import { dispose, H } from './build';
import { bounce, type Animations } from './motion';
import { buildPart } from './shape';

export interface DrawnPart {
  item: Item;
  def: PartDef;
  /** Where its legs are. */
  spots: Spot[];
  group: THREE.Group;
  /** The name shown above it when labels are on. */
  tag: HTMLElement;
  /** Everything its looks depend on. When this changes, the part is built again. */
  key: string;
}

const DROP_HEIGHT = { opening: 12, added: 3.4, moved: 1.6 };

export class PlacedParts {
  readonly drawn = new Map<string, DrawnPart>();
  private items: Item[] = [];
  /** The part being moved: a preview takes its place. */
  private hiddenId: string | null = null;
  private isFirstTime = true;

  constructor(
    private board: THREE.Object3D,
    private stage: HTMLElement,
    private animations: Animations,
  ) {}

  /** Where the part's first leg is when it's not falling in or being lifted out. */
  restingHeight = ({ spots }: DrawnPart) => H + spots[0]!.y;
  isHidden = (id: string) => id === this.hiddenId;

  /** Position on the board of a hole or post, or null when it doesn't exist. */
  locate(loc: string): THREE.Vector3 | null {
    const spot = locate(loc, this.items, partDef);
    return spot && new THREE.Vector3(spot.x, H + spot.y, spot.z);
  }
  /** Every metal pin that a wire can go on. */
  posts(): string[] {
    return this.items.flatMap(({ id, part }) =>
      (partDef(part)?.posts ?? [])
        .filter(post => post.kind === 'post')
        .map(post => `@${id}.${post.id}`),
    );
  }

  sync(items: Item[], hiddenId: string | null) {
    this.items = items;
    this.hiddenId = hiddenId;
    const kept = new Set(items.map(item => item.id));
    for (const [id, part] of this.drawn) if (!kept.has(id)) this.remove(id, part);

    let delay = 0;
    for (const item of items) {
      const old = this.drawn.get(item.id);
      const part = this.draw(item, old);
      if (part === old) continue;
      const hasMoved = JSON.stringify(old?.spots) !== JSON.stringify(part.spots);
      if (!hasMoved || this.isHidden(item.id)) continue;
      this.dropIn(part, !!old, delay);
      if (this.isFirstTime) delay += 0.07;
    }
    this.isFirstTime = false;
    for (const [id, { group }] of this.drawn)
      group.visible = !this.isHidden(id) && !group.userData.isWaiting;
  }

  private draw(item: Item, old?: DrawnPart): DrawnPart {
    const def = partDef(item.part)!;
    const spots = item.holes.map(loc => locate(loc, this.items, partDef)!);
    // A plug turns with the part it's in, and moves when that part moves.
    const rot =
      def.legs === 'plug' ? postOf(item.holes[0]!, this.items, partDef)!.item.rot : item.rot;
    const key = JSON.stringify([item.part, spots, rot, item.props]);
    if (old?.key === key) {
      old.item = item;
      return old;
    }

    if (old) dispose(old.group);
    const group = buildPart(def, spots, rot, item.props);
    group.userData.itemId = item.id;
    this.board.add(group);
    const part = { item, def, spots, group, key, tag: old?.tag ?? this.makeTag(def.name) };
    this.drawn.set(item.id, part);
    return part;
  }
  private makeTag(text: string) {
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = text;
    return this.stage.appendChild(tag);
  }

  private dropIn(part: DrawnPart, wasThere: boolean, wait: number) {
    const { group, item } = part;
    const isOpening = this.isFirstTime;
    let height = wasThere ? DROP_HEIGHT.moved : DROP_HEIGHT.added;
    if (isOpening) height = DROP_HEIGHT.opening;
    this.animations.play({
      length: isOpening ? 0.8 : 0.6,
      wait,
      run: progress => {
        group.position.y = this.restingHeight(part) + height * bounce(progress);
        group.userData.isWaiting = isOpening && progress === 0;
        group.visible = progress > 0 && !this.isHidden(item.id);
      },
    });
  }

  private remove(id: string, { group, tag }: DrawnPart) {
    this.drawn.delete(id);
    tag.remove();
    const startHeight = group.position.y;
    this.animations.play({
      length: 0.24,
      run: progress => {
        group.position.y = startHeight + 5 * progress ** 2;
        group.scale.setScalar(Math.max(0.001, 1 - progress ** 2));
      },
      done: () => dispose(group),
    });
  }
}
