// Small helpers for building part shapes.
import * as THREE from 'three';

/** Height of the breadboard's top surface. */
export const H = 3.35;
/** Height of the metal strips inside the board. */
export const STRIP_HEIGHT = 1.7;
export const FONT = '"Barlow Semi Condensed", sans-serif';

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const sharedMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** A material shared by every part with the same look. Don't change it after creation. */
export function mat(color: string, look: THREE.MeshStandardMaterialParameters = {}) {
  const key = color + JSON.stringify(look);
  let material = sharedMaterials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...look });
    sharedMaterials.set(key, material);
  }
  return material;
}
export const metal = () => mat('#c9ced2', { metalness: 0.9, roughness: 0.3 });
export const gold = () => mat('#d6a93a', { metalness: 0.9, roughness: 0.3 });

export function add(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export const box = (
  parent: THREE.Object3D,
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
) => add(parent, new THREE.BoxGeometry(width, height, depth), material, x, y, z);

export function cyl(
  parent: THREE.Object3D,
  radius: number,
  height: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  axis?: 'x',
) {
  const mesh = add(
    parent,
    new THREE.CylinderGeometry(radius, radius, height, 32),
    material,
    x,
    y,
    z,
  );
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  return mesh;
}

/** A round wire or cable that bends smoothly through the points. */
export function tube(
  parent: THREE.Object3D,
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material,
) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return add(parent, new THREE.TubeGeometry(curve, 40, radius, 10), material);
}

/** A picture drawn with canvas commands. */
export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Writes in the middle, smaller when the text would be wider than `width`. */
export function fitText(ctx: CanvasRenderingContext2D, text: string, size: number, width: number) {
  ctx.font = `600 ${size}px ${FONT}`;
  const shrink = Math.min(1, width / ctx.measureText(text).width);
  ctx.font = `600 ${size * shrink}px ${FONT}`;
  ctx.fillText(text, 0, 0);
}

/** Printing on a flat surface. (0, 0) is its middle, and `scale` is its sharpness in pixels per hole pitch. */
export function decal(
  parent: THREE.Object3D,
  width: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  scale: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const map = canvasTexture(width * scale, depth * scale, ctx => {
    ctx.scale(scale, scale);
    ctx.translate(width / 2, depth / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    draw(ctx);
  });
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  material.userData.own = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** The room a part takes up. A long cable (marked `isCable`) doesn't count: the part itself is elsewhere. */
export function boundsOf(root: THREE.Object3D) {
  const bounds = new THREE.Box3();
  root.updateWorldMatrix(false, true);
  root.traverse(object => {
    if (object instanceof THREE.Mesh && !object.userData.isCable) bounds.expandByObject(object);
  });
  return bounds;
}

/** Frees what a removed part used. Shared materials stay: only those marked `own` belong to one part. */
export function dispose(root: THREE.Object3D) {
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const material = object.material as THREE.MeshBasicMaterial;
    if (!material.userData.own) return;
    material.map?.dispose();
    material.dispose();
  });
  root.removeFromParent();
}
