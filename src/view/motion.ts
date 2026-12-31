// Movement over time, shared by everything in the 3D view.
import * as THREE from 'three';

const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
/** True when the person asked their computer for less movement. Then things jump into place. */
export const isStill = () => reducedMotion.matches;

/** Turns steady progress from 0 to 1 into one that starts and ends gently. */
export const smooth = (progress: number) => THREE.MathUtils.smoothstep(progress, 0, 1);
export const slowDown = (progress: number) => 1 - (1 - THREE.MathUtils.clamp(progress, 0, 1)) ** 3;
/** How far to glide toward a target this frame, as a share of the way left. */
export const glide = (seconds: number, speed: number) => 1 - Math.exp(-seconds * speed);
/** Height above the resting place while falling: one small bounce, then still. */
export const bounce = (progress: number) =>
  progress >= 1 ? 0 : Math.abs(Math.exp(-6.5 * progress) * Math.cos(9.5 * progress));

interface Animation {
  wait?: number;
  /** Length in seconds. */
  length: number;
  /** Called with 0 at the start, up to 1 at the end. */
  run(progress: number): void;
  done?(): void;
}

export class Animations {
  private playing: (Animation & { wait: number; progress: number })[] = [];

  play(animation: Animation) {
    if (isStill()) {
      animation.run(1);
      animation.done?.();
      return;
    }
    animation.run(0);
    this.playing.push({ wait: 0, ...animation, progress: 0 });
  }

  get isPlaying() {
    return this.playing.length > 0;
  }
  /** Returns true while something is moving. */
  update(seconds: number): boolean {
    if (!this.playing.length) return false;
    for (const animation of this.playing) {
      animation.wait -= seconds;
      if (animation.wait > 0) continue;
      animation.progress = Math.min(1, animation.progress + seconds / animation.length);
      animation.run(animation.progress);
      if (animation.progress === 1) animation.done?.();
    }
    this.playing = this.playing.filter(({ progress }) => progress < 1);
    return true;
  }
}
