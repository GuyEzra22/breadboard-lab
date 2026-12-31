// Finishing touches on each frame: the glow of bright things, and outlines around parts.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Outlines, type OutlineName } from './outlines';

/** Seconds. A bit more than one frame on a normal screen, which shows 60 a second. */
const SLOW_FRAME = 0.02;
const VERY_SLOW_FRAME = 0.03;
/** How many frames to time before deciding anything. */
const TIMED_FRAMES = 60;
const SHARPNESS_STEP = 0.25;
/** Loading makes the first seconds slow, so they say nothing about the computer. */
const WARM_UP_SECONDS = 4;
/** A gap this long means the tab was in the background. */
const PAUSE_SECONDS = 0.4;

export class Effects {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private outlines: Outlines;
  private readonly sharpest = Math.min(devicePixelRatio, 2);
  private pixelRatio = this.sharpest;
  private age = 0;
  private frameTimes: number[] = [];
  /** The usual frame time before the sharpness was lowered. */
  private timeAtSharpest = 0;
  private isSettled = false;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private stage: HTMLElement,
    scene: THREE.Scene,
    camera: THREE.Camera,
  ) {
    const size = new THREE.Vector2(stage.clientWidth, stage.clientHeight);
    this.composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }),
    );
    this.bloom = new UnrealBloomPass(size.clone(), 0.38, 0.5, 1.3);
    this.composer.addPass(new RenderPass(scene, camera));
    // Smooth edges are only needed for the scene itself. The glow is added on a plain copy, or the
    // graphics card would smooth the whole picture a second time.
    this.composer.renderTarget1.samples = 0;
    this.composer.addPass(new ShaderPass(CopyShader));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.outlines = new Outlines(camera);
  }

  outline(name: OutlineName, groups: THREE.Object3D[]) {
    this.outlines.set(name, groups);
  }
  outlined(name: OutlineName): THREE.Object3D[] {
    return this.outlines.get(name);
  }

  resize() {
    const { clientWidth, clientHeight } = this.stage;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(clientWidth, clientHeight);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(clientWidth, clientHeight);
    this.outlines.resize(clientWidth, clientHeight, this.pixelRatio);
  }

  render(seconds: number, realSeconds: number) {
    this.age += seconds;
    this.adapt(realSeconds);
    this.composer.render(seconds);
    // After the glow effect: a selected LED must not look like it is lit.
    this.outlines.render(this.renderer);
  }

  /** Lowers the sharpness in small steps, then the glow, when the computer can't keep up. */
  private adapt(seconds: number) {
    if (this.isSettled || this.age < WARM_UP_SECONDS || seconds > PAUSE_SECONDS) return;
    this.frameTimes.push(seconds);
    if (this.frameTimes.length < TIMED_FRAMES) return;
    const usual = this.frameTimes.sort((a, b) => a - b)[TIMED_FRAMES / 2]!;
    this.frameTimes = [];
    if (usual <= SLOW_FRAME) return;

    this.timeAtSharpest ||= usual;
    if (this.pixelRatio > 1) {
      this.setSharpness(Math.max(1, this.pixelRatio - SHARPNESS_STEP));
      return;
    }
    // Something else is slow, such as a screen that shows 30 frames a second. Keep it sharp then.
    if (usual > this.timeAtSharpest * 0.9) this.setSharpness(this.sharpest);
    if (usual > VERY_SLOW_FRAME) this.bloom.enabled = false;
    this.isSettled = true;
  }
  private setSharpness(pixelRatio: number) {
    if (pixelRatio === this.pixelRatio) return;
    this.pixelRatio = pixelRatio;
    this.resize();
  }
}
