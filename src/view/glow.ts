// The light that lit parts throw on the board around them.
import * as THREE from 'three';
import { canvasTexture } from './build';

export interface Glow {
  at: THREE.Vector3;
  color: string;
  strength: number;
}

/** Only the brightest parts light up the board. The others still get a halo. */
const MAX_LIGHTS = 5;

export class GlowView {
  readonly group = new THREE.Group();
  // The number of lights never changes: adding one would make the graphics card rebuild every material.
  private lights = Array.from(
    { length: MAX_LIGHTS },
    () => new THREE.PointLight('#fff', 0, 26, 1.7),
  );
  private halos: THREE.Sprite[] = [];
  private haloTexture = makeHaloTexture();
  private glows: Glow[] = [];
  private isHidden = false;

  constructor() {
    this.group.add(...this.lights);
  }

  set(glows: Glow[]) {
    this.glows = glows;
    this.draw(this.isHidden ? [] : glows);
  }
  hide(isHidden: boolean) {
    this.isHidden = isHidden;
    this.set(this.glows);
  }

  private draw(glows: Glow[]) {
    const brightest = [...glows].sort((a, b) => b.strength - a.strength);
    this.lights.forEach((light, i) => {
      const glow = brightest[i];
      light.intensity = glow ? glow.strength * 95 : 0;
      if (!glow) return;
      light.color.set(glow.color);
      light.position.copy(glow.at).setY(glow.at.y + 1.2);
    });

    while (this.halos.length < glows.length) this.addHalo();
    this.halos.forEach((halo, i) => {
      const glow = glows[i];
      halo.visible = !!glow;
      if (!glow) return;
      halo.position.copy(glow.at);
      halo.scale.setScalar(5 + 7 * glow.strength);
      halo.material.color.set(glow.color);
      halo.userData.opacity = Math.min(1, 0.25 + glow.strength * 0.65);
    });
  }

  /** The haze fades up close, so you can see into the LED. */
  look(eye: THREE.Vector3) {
    for (const halo of this.halos) {
      const closeness = THREE.MathUtils.clamp(halo.position.distanceTo(eye) / 60, 0.2, 1);
      halo.material.opacity = halo.userData.opacity * closeness;
    }
  }

  private addHalo() {
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.haloTexture,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    // The mouse must reach the part behind the haze.
    halo.raycast = () => undefined;
    this.halos.push(halo);
    this.group.add(halo);
  }
}

function makeHaloTexture() {
  const texture = canvasTexture(128, 128, ctx => {
    const haze = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    haze.addColorStop(0, 'rgba(255,255,255,.95)');
    haze.addColorStop(0.18, 'rgba(255,255,255,.42)');
    haze.addColorStop(0.5, 'rgba(255,255,255,.09)');
    haze.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, 128, 128);
  });
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}
