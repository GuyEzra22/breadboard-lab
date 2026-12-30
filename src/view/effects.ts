// Finishing touches on each frame: the glow of bright things, and outlines around parts.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const OUTLINES = {
  hover: { color: '#ffffff', strength: 2 },
  trouble: { color: '#ff2d20', strength: 5 },
  selected: { color: '#ffb21a', strength: 3.2 },
};
type OutlineName = keyof typeof OUTLINES;

const SLOW_FRAME = 0.03;
/** Loading makes the first seconds slow, so they say nothing about the computer. */
const WARM_UP_SECONDS = 4;
/** A gap this long means the tab was in the background. */
const PAUSE_SECONDS = 0.4;

export class Effects {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private outlines = new Map<OutlineName, OutlinePass>();
  private pixelRatio = Math.min(devicePixelRatio, 2);
  private age = 0;
  private slowShare = 0;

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
    this.composer.addPass(this.bloom);
    // Outlines come after the glow effect: a selected LED must not look like it is lit.
    for (const [name, { color, strength }] of Object.entries(OUTLINES)) {
      const pass = new OutlinePass(size.clone(), scene, camera);
      pass.visibleEdgeColor.set(color);
      pass.hiddenEdgeColor.set(color).multiplyScalar(0.35);
      pass.edgeStrength = strength;
      pass.edgeThickness = 1;
      pass.edgeGlow = 0;
      pass.enabled = false;
      this.outlines.set(name as OutlineName, pass);
      this.composer.addPass(pass);
    }
    this.composer.addPass(new OutputPass());
  }

  outline(name: OutlineName, groups: THREE.Object3D[]) {
    const pass = this.outlines.get(name)!;
    pass.selectedObjects = groups;
    pass.enabled = groups.length > 0;
  }
  outlined(name: OutlineName): THREE.Object3D[] {
    return this.outlines.get(name)!.selectedObjects;
  }

  resize() {
    const { clientWidth, clientHeight } = this.stage;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(clientWidth, clientHeight);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(clientWidth, clientHeight);
  }

  render(seconds: number, realSeconds: number) {
    this.age += seconds;
    this.adapt(realSeconds);
    this.composer.render(seconds);
  }

  /** Lowers the sharpness, then the glow, when the computer can't keep up. */
  private adapt(seconds: number) {
    if (this.age < WARM_UP_SECONDS || seconds > PAUSE_SECONDS) return;
    this.slowShare = this.slowShare * 0.96 + (seconds > SLOW_FRAME ? 0.04 : 0);
    if (this.slowShare < 0.7) return;
    this.slowShare = 0;
    if (this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.5);
      this.resize();
    } else this.bloom.enabled = false;
  }
}
