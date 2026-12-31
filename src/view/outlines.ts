// The colored lines around parts. Drawn straight onto the finished picture, all in one go.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Later ones are drawn over earlier ones. Each has its own channel in the mask. */
const LOOKS = {
  hover: { color: '#ffffff', channel: '#ff0000' },
  trouble: { color: '#ff2d20', channel: '#00ff00' },
  selected: { color: '#ffb21a', channel: '#0000ff' },
};
export type OutlineName = keyof typeof LOOKS;
const NAMES = Object.keys(LOOKS) as OutlineName[];
/** In pixels of the page, not of the screen. */
const LINE_WIDTH = 1.7;

export class Outlines {
  private groups = new Map<OutlineName, THREE.Object3D[]>();
  /** Where the outlined parts are on the screen, as flat color. */
  private mask = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private scene = new THREE.Scene();
  private paints = new Map(NAMES.map(name => [name, flatPaint(LOOKS[name].channel)]));
  private lines = new FullScreenQuad(lineMaterial());

  constructor(private camera: THREE.Camera) {
    (this.lines.material as THREE.ShaderMaterial).uniforms.mask!.value = this.mask.texture;
    // It borrows the parts from the real scene, which keeps their places up to date.
    this.scene.matrixWorldAutoUpdate = false;
  }

  set(name: OutlineName, groups: THREE.Object3D[]) {
    this.groups.set(name, groups);
  }
  get(name: OutlineName): THREE.Object3D[] {
    return this.groups.get(name) ?? [];
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.mask.setSize(width * pixelRatio, height * pixelRatio);
    const { step } = (this.lines.material as THREE.ShaderMaterial).uniforms;
    step!.value.set(LINE_WIDTH / width, LINE_WIDTH / height);
  }

  render(renderer: THREE.WebGLRenderer) {
    const wanted = NAMES.filter(name => this.get(name).length);
    if (!wanted.length) return;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.mask);
    renderer.setClearColor(0, 0);
    renderer.clear();
    for (const name of wanted) {
      this.scene.children = this.get(name);
      this.scene.overrideMaterial = this.paints.get(name)!;
      renderer.render(this.scene, this.camera);
    }
    this.scene.children = [];

    renderer.setRenderTarget(null);
    this.lines.render(renderer);
    renderer.autoClear = autoClear;
  }
}

const flatPaint = (color: string) =>
  new THREE.MeshBasicMaterial({
    color,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

/** Paints every spot that is just outside a part: near its flat color, but not on it. */
function lineMaterial() {
  const colorOf = (name: OutlineName) => {
    const { r, g, b } = new THREE.Color(LOOKS[name].color).convertLinearToSRGB();
    return new THREE.Vector3(r, g, b);
  };
  return new THREE.ShaderMaterial({
    uniforms: {
      mask: { value: null },
      step: { value: new THREE.Vector2() },
      colors: { value: NAMES.map(colorOf) },
    },
    vertexShader: `
      varying vec2 spot;
      void main() {
        spot = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D mask;
      uniform vec2 step;
      uniform vec3 colors[3];
      varying vec2 spot;
      void main() {
        vec3 around = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          float angle = float(i) * 0.5236;
          around += texture2D(mask, spot + step * vec2(cos(angle), sin(angle))).rgb;
        }
        if (around == vec3(0.0)) discard;
        vec3 line = smoothstep(0.0, 4.0, around) * (1.0 - texture2D(mask, spot).rgb);
        vec3 color = mix(mix(colors[0], colors[1], line.g), colors[2], line.b);
        gl_FragColor = vec4(color, max(line.r, max(line.g, line.b)));
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
}
