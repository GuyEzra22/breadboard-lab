// The workbench around the board: table, printed cutting mat and the desk lamp.
import * as THREE from 'three';

const MAT = { w: 160, d: 78, x: -12, z: 4 };

export class Bench {
  readonly group = new THREE.Group();
  private lamp = new THREE.SpotLight('#fff', 1, 0, 0.7, 0.75, 0);
  private fill = new THREE.HemisphereLight('#dff1ff', '#17465c', 1);
  private level = 1;
  private to = 1; // 1 = lights on, 0 = lamp only
  private colors = {
    day: new THREE.Color('#123f55'),
    night: new THREE.Color('#04121a'),
    warm: new THREE.Color('#ffdcb4'),
    white: new THREE.Color('#fff4e6'),
  };

  constructor(private scene: THREE.Scene) {
    const { lamp, group } = this;
    lamp.position.set(-34, 82, 34);
    lamp.target.position.set(-1, 0, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(4096, 4096);
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.03;
    lamp.shadow.radius = 4;
    lamp.shadow.camera.near = 30;
    lamp.shadow.camera.far = 170;
    const table = new THREE.Mesh(
      new THREE.CircleGeometry(500, 48),
      new THREE.MeshStandardMaterial({ color: '#2b5a70', roughness: 0.75 }),
    );
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.5;
    table.receiveShadow = true;
    const texture = matTexture();
    const top = new THREE.Mesh(
      new THREE.PlaneGeometry(MAT.w, MAT.d),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.82, transparent: true }),
    );
    top.rotation.x = -Math.PI / 2;
    top.position.set(MAT.x, -0.02, MAT.z);
    top.receiveShadow = true;
    top.renderOrder = -5;
    // A thin block under the mat, only to throw its edge shadow.
    const under = new THREE.Mesh(
      new THREE.BoxGeometry(MAT.w - 1.4, 0.4, MAT.d - 1.4),
      new THREE.MeshStandardMaterial({ color: '#0c3a50' }),
    );
    under.position.set(MAT.x, -0.25, MAT.z);
    under.castShadow = true;
    group.add(lamp, lamp.target, this.fill, table, under, top);
    scene.background = new THREE.Color();
    scene.fog = new THREE.Fog('#000', 150, 420);
    scene.add(group);
    this.apply();
  }
  setNight(night: boolean, instant = false) {
    this.to = night ? 0 : 1;
    if (instant) {
      this.level = this.to;
      this.apply();
    }
  }
  update(dt: number): boolean {
    if (this.level === this.to) return false;
    this.level = THREE.MathUtils.clamp(
      this.level + Math.sign(this.to - this.level) * dt * 1.8,
      0,
      1,
    );
    this.apply();
    return true;
  }
  private apply() {
    const k = this.level * this.level * (3 - 2 * this.level);
    const mix = THREE.MathUtils.lerp;
    const c = this.colors;
    this.lamp.intensity = mix(2.5, 2.15, k);
    this.lamp.angle = mix(0.47, 0.78, k);
    this.lamp.penumbra = mix(1, 0.75, k);
    this.lamp.color.lerpColors(c.warm, c.white, k);
    this.fill.intensity = mix(0.12, 0.7, k);
    this.scene.environmentIntensity = mix(0.09, 0.42, k);
    (this.scene.background as THREE.Color).lerpColors(c.night, c.day, k);
    this.scene.fog!.color.copy(this.scene.background as THREE.Color);
  }
}

/** One number on the ruler is one inch, which is exactly ten breadboard holes. */
function matTexture() {
  const S = 26;
  const { w, d } = MAT;
  const canvas = document.createElement('canvas');
  canvas.width = w * S;
  canvas.height = d * S;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(S, S);
  ctx.beginPath();
  ctx.roundRect(0.3, 0.3, w - 0.6, d - 0.6, 2.4);
  ctx.fillStyle = '#1f7099';
  ctx.fill();
  ctx.clip();
  const m = 4;
  const line = (x0: number, y0: number, x1: number, y1: number, t: number, a: number) => {
    ctx.strokeStyle = `rgba(214,240,252,${a})`;
    ctx.lineWidth = t;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  for (let x = 0; x <= w - 2 * m; x++)
    line(m + x, m, m + x, d - m, x % 10 ? 0.03 : 0.09, x % 10 ? (x % 5 ? 0.1 : 0.22) : 0.42);
  for (let y = 0; y <= d - 2 * m; y++)
    line(m, m + y, w - m, m + y, y % 10 ? 0.03 : 0.09, y % 10 ? (y % 5 ? 0.1 : 0.22) : 0.42);
  ctx.fillStyle = 'rgba(224,244,253,.8)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 1.7px "Barlow Semi Condensed", sans-serif';
  for (let x = 0; x <= w - 2 * m; x += 10)
    for (const y of [2.1, d - 2.1]) ctx.fillText(String(x / 10), m + x, y);
  for (let y = 10; y < d - 2 * m; y += 10)
    for (const x of [2.1, w - 2.1]) ctx.fillText(String(y / 10), x, d - m - y);
  for (let x = 0; x < w - 2 * m; x++)
    for (const [y, s] of [
      [m, -1],
      [d - m, 1],
    ] as const)
      line(m + x, y, m + x, y + s * (x % 5 ? 0.45 : 0.8), 0.06, 0.7);
  ctx.textAlign = 'right';
  ctx.font = '600 3.4px "Barlow Semi Condensed", sans-serif';
  ctx.fillStyle = 'rgba(224,244,253,.55)';
  ctx.fillText('Breadboard Lab', w - m - 1.4, d - m - 5);
  ctx.font = '500 1.45px "Barlow Semi Condensed", sans-serif';
  ctx.fillText('1 square = 1 hole apart (2.54 mm)', w - m - 1.4, d - m - 2.2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}
