// Small helpers for building part shapes, taken from breadboard-reference.html.
import * as THREE from 'three';

export const H = 3.35; // height of the breadboard's top surface
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const shared = new Map<string, THREE.MeshStandardMaterial>();

/** A material shared by every part with the same look. Don't change it after creation. */
export function mat(
  color: string,
  o: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  const key = color + JSON.stringify(o);
  let m = shared.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
    shared.set(key, m);
  }
  return m;
}
export const metal = () => mat('#c9ced2', { metalness: 0.9, roughness: 0.3 });

export function add(
  g: THREE.Object3D,
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}
export const box = (
  g: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
export function cyl(
  g: THREE.Object3D,
  r: number,
  h: number,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  axis?: 'x',
) {
  const o = add(g, new THREE.CylinderGeometry(r, r, h, 32), m, x, y, z);
  if (axis === 'x') o.rotation.z = Math.PI / 2;
  return o;
}
export const tube = (g: THREE.Object3D, pts: THREE.Vector3[], r: number, m: THREE.Material) =>
  add(
    g,
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 40, r, 10),
    m,
  );

export function decal(
  g: THREE.Object3D,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  scale: number,
  draw: (q: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = d * scale;
  const q = c.getContext('2d')!;
  q.scale(scale, scale);
  q.translate(w / 2, d / 2);
  q.textAlign = 'center';
  q.textBaseline = 'middle';
  draw(q);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
  m.userData.own = true;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  o.rotation.x = -Math.PI / 2;
  o.position.set(x, y, z);
  g.add(o);
  return o;
}

/** Frees what a removed part used. Shared materials stay. */
export function dispose(root: THREE.Object3D) {
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    const m = o.material as THREE.MeshBasicMaterial;
    if (m.userData.own) {
      m.map?.dispose();
      m.dispose();
    }
  });
  root.removeFromParent();
}
