// The light that lit parts throw on the board around them.
import * as THREE from 'three';

export interface Glow {
  at: THREE.Vector3;
  color: string;
  strength: number;
}
const LIGHTS = 5;

export class GlowView {
  readonly group = new THREE.Group();
  // The number of lights never changes: adding one would make the graphics card rebuild every material.
  private lights = Array.from({ length: LIGHTS }, () => new THREE.PointLight('#fff', 0, 26, 1.7));
  private halos: THREE.Sprite[] = [];
  private map: THREE.Texture;
  constructor() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const q = c.getContext('2d')!;
    const r = q.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,.95)');
    r.addColorStop(0.18, 'rgba(255,255,255,.42)');
    r.addColorStop(0.5, 'rgba(255,255,255,.09)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    q.fillStyle = r;
    q.fillRect(0, 0, 128, 128);
    this.map = new THREE.CanvasTexture(c);
    this.group.add(...this.lights);
  }
  set(glows: Glow[]) {
    const best = [...glows].sort((a, b) => b.strength - a.strength);
    this.lights.forEach((l, i) => {
      const g = best[i];
      l.intensity = g ? g.strength * 95 : 0;
      if (g) {
        l.color.set(g.color);
        l.position.copy(g.at).add(new THREE.Vector3(0, 1.2, 0));
      }
    });
    while (this.halos.length < glows.length) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.map,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        }),
      );
      s.raycast = () => undefined;
      this.halos.push(s);
      this.group.add(s);
    }
    this.halos.forEach((s, i) => {
      const g = glows[i];
      s.visible = !!g;
      if (g) {
        s.position.copy(g.at);
        s.scale.setScalar(5 + 7 * g.strength);
        s.material.color.set(g.color);
        s.userData.opacity = Math.min(1, 0.25 + g.strength * 0.65);
      }
    });
  }
  /** The haze fades up close, so you can see into the LED. */
  look(eye: THREE.Vector3) {
    for (const s of this.halos)
      s.material.opacity =
        s.userData.opacity * Math.min(1, Math.max(0.2, s.position.distanceTo(eye) / 60));
  }
}
