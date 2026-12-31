// The workbench around the board: table, printed cutting mat and the desk lamp.
import * as THREE from 'three';
import { canvasTexture, FONT } from './build';
import { smooth } from './motion';

const MAT = { width: 160, depth: 78, x: -12, z: 4 };
const FADE_SPEED = 1.8;
/** From the top down, after everything else, so nothing is painted where something already covers it. */
const DRAW_LAST = { mat: 1, block: 2, table: 3 };

const NIGHT = new THREE.Color('#04121a');
const DAY = new THREE.Color('#123f55');
const WARM_LIGHT = new THREE.Color('#ffdcb4');
const WHITE_LIGHT = new THREE.Color('#fff4e6');

export class Bench {
  private lamp = makeLamp();
  private roomLight = new THREE.HemisphereLight('#dff1ff', '#17465c', 1);
  private background = new THREE.Color();
  private fog = new THREE.Fog('#000', 150, 420);
  /** 1 = lights on, 0 = lamp only. */
  private level = 1;
  private goal = 1;

  constructor(private scene: THREE.Scene) {
    scene.background = this.background;
    scene.fog = this.fog;
    scene.add(this.lamp, this.lamp.target, this.roomLight, makeTable(), ...makeMat());
    this.applyLight();
  }

  setNight(night: boolean, instant = false) {
    this.goal = night ? 0 : 1;
    if (!instant) return;
    this.level = this.goal;
    this.applyLight();
  }
  /** Returns true while the light is changing. */
  update(seconds: number): boolean {
    if (this.level === this.goal) return false;
    const step = Math.sign(this.goal - this.level) * seconds * FADE_SPEED;
    this.level = THREE.MathUtils.clamp(this.level + step, 0, 1);
    this.applyLight();
    return true;
  }

  private applyLight() {
    const level = smooth(this.level);
    const between = (night: number, day: number) => THREE.MathUtils.lerp(night, day, level);
    this.lamp.intensity = between(2.5, 2.15);
    this.lamp.angle = between(0.47, 0.78);
    this.lamp.penumbra = between(1, 0.75);
    this.lamp.color.lerpColors(WARM_LIGHT, WHITE_LIGHT, level);
    this.roomLight.intensity = between(0.12, 0.7);
    this.scene.environmentIntensity = between(0.09, 0.42);
    this.background.lerpColors(NIGHT, DAY, level);
    this.fog.color.copy(this.background);
  }
}

function makeLamp() {
  const lamp = new THREE.SpotLight('#fff', 1, 0, 0.7, 0.75, 0);
  lamp.position.set(-34, 82, 34);
  lamp.target.position.set(-1, 0, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(4096, 4096);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.radius = 4;
  lamp.shadow.camera.near = 30;
  lamp.shadow.camera.far = 170;
  return lamp;
}

function makeTable() {
  const table = new THREE.Mesh(
    new THREE.CircleGeometry(500, 48),
    new THREE.MeshStandardMaterial({ color: '#2b5a70', roughness: 0.75 }),
  );
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.5;
  table.receiveShadow = true;
  table.renderOrder = DRAW_LAST.table;
  return table;
}

function makeMat() {
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(MAT.width, MAT.depth),
    new THREE.MeshStandardMaterial({
      map: matTexture(),
      roughness: 0.82,
      alphaTest: 0.5,
      alphaToCoverage: true,
    }),
  );
  top.rotation.x = -Math.PI / 2;
  top.position.set(MAT.x, -0.02, MAT.z);
  top.receiveShadow = true;
  top.renderOrder = DRAW_LAST.mat;
  // A thin block under the mat, only to throw its edge shadow.
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(MAT.width - 1.4, 0.4, MAT.depth - 1.4),
    new THREE.MeshStandardMaterial({ color: '#0c3a50' }),
  );
  block.position.set(MAT.x, -0.25, MAT.z);
  block.castShadow = true;
  block.renderOrder = DRAW_LAST.block;
  return [block, top];
}

/** The mat's grid and rulers. One number is one inch, which is exactly ten breadboard holes. */
function matTexture() {
  const { width, depth } = MAT;
  const pixels = 26;
  const margin = 4;
  const gridWidth = width - 2 * margin;
  const gridDepth = depth - 2 * margin;

  const texture = canvasTexture(width * pixels, depth * pixels, ctx => {
    const line = (
      [x1, y1]: [number, number],
      [x2, y2]: [number, number],
      thickness: number,
      opacity: number,
    ) => {
      ctx.strokeStyle = `rgba(214,240,252,${opacity})`;
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    ctx.scale(pixels, pixels);
    ctx.beginPath();
    ctx.roundRect(0.3, 0.3, width - 0.6, depth - 0.6, 2.4);
    ctx.fillStyle = '#1f7099';
    ctx.fill();
    ctx.clip();

    for (let x = 0; x <= gridWidth; x++)
      line([margin + x, margin], [margin + x, depth - margin], ...gridLine(x));
    for (let y = 0; y <= gridDepth; y++)
      line([margin, margin + y], [width - margin, margin + y], ...gridLine(y));
    for (let x = 0; x < gridWidth; x++) {
      const tick = x % 5 ? 0.45 : 0.8;
      line([margin + x, margin], [margin + x, margin - tick], 0.06, 0.7);
      line([margin + x, depth - margin], [margin + x, depth - margin + tick], 0.06, 0.7);
    }

    ctx.fillStyle = 'rgba(224,244,253,.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 1.7px ${FONT}`;
    for (let x = 0; x <= gridWidth; x += 10)
      for (const y of [2.1, depth - 2.1]) ctx.fillText(String(x / 10), margin + x, y);
    for (let y = 10; y < gridDepth; y += 10)
      for (const x of [2.1, width - 2.1]) ctx.fillText(String(y / 10), x, depth - margin - y);

    const right = width - margin - 1.4;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(224,244,253,.55)';
    ctx.font = `600 3.4px ${FONT}`;
    ctx.fillText('Breadboard Lab', right, depth - margin - 5);
    ctx.font = `500 1.45px ${FONT}`;
    ctx.fillText('1 square = 1 hole apart (2.54 mm)', right, depth - margin - 2.2);
  });
  texture.anisotropy = 16;
  return texture;
}

/** Every tenth line is the strongest, and every fifth is a bit stronger than the rest. */
function gridLine(index: number): [thickness: number, opacity: number] {
  if (index % 10 === 0) return [0.09, 0.42];
  return [0.03, index % 5 ? 0.1 : 0.22];
}
