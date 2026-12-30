// Small helpers for building part shapes.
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
  let material = shared.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
    shared.set(key, material);
  }
  return material;
}
export const metal = () => mat('#c9ced2', { metalness: 0.9, roughness: 0.3 });

export function add(
  object: THREE.Object3D,
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  object.add(mesh);
  return mesh;
}
export const box = (
  object: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
) => add(object, new THREE.BoxGeometry(w, h, d), m, x, y, z);
export function cyl(
  object: THREE.Object3D,
  r: number,
  h: number,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  axis?: 'x',
) {
  const mesh = add(object, new THREE.CylinderGeometry(r, r, h, 32), m, x, y, z);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  return mesh;
}
export const tube = (object: THREE.Object3D, pts: THREE.Vector3[], r: number, m: THREE.Material) =>
  add(
    object,
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 40, r, 10),
    m,
  );

export function decal(
  object: THREE.Object3D,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  scale: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = d * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(w / 2, d / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  material.userData.own = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  object.add(mesh);
  return mesh;
}

/** Frees what a removed part used. Shared materials stay. */
export function dispose(root: THREE.Object3D) {
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const material = object.material as THREE.MeshBasicMaterial;
    if (material.userData.own) {
      material.map?.dispose();
      material.dispose();
    }
  });
  root.removeFromParent();
}
