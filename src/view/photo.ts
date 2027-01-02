// Takes the small pictures of circuits, for the list and for sharing.
import type * as THREE from 'three';
import type { CameraRig } from './camera';

export interface Size {
  width: number;
  height: number;
}

/** `extent` is the middle and the width of what has to be in the picture. */
export function photograph(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  rig: CameraRig,
  { middle, width }: { middle: number; width: number },
  size: Size,
  type = 'image/jpeg',
): string {
  const { camera } = rig;
  const source = renderer.domElement;
  const position = camera.position.clone();
  const rotation = camera.quaternion.clone();

  const sourceShape = source.width / source.height;
  const pictureShape = size.width / size.height;
  // The camera draws the whole window. On a wide window the sides are cut off, so step back less.
  const stepBack = Math.max(0.74, (sourceShape / pictureShape) * 0.74) * (width / 66);
  camera.clearViewOffset();
  camera.position.set(-13, 82, 76).multiplyScalar(stepBack);
  camera.position.x += middle;
  camera.lookAt(middle, 1, 0);
  camera.updateMatrixWorld();
  renderer.setRenderTarget(null);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  const picture = cropMiddle(source, size);

  camera.position.copy(position);
  camera.quaternion.copy(rotation);
  rig.applyShift();
  return picture.toDataURL(type, 0.82);
}

/** Cuts the biggest middle piece with the right shape out of a canvas. */
function cropMiddle(source: HTMLCanvasElement, size: Size) {
  const scale = Math.min(source.width / size.width, source.height / size.height);
  const width = size.width * scale;
  const height = size.height * scale;
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const left = (source.width - width) / 2;
  const top = (source.height - height) / 2;
  canvas
    .getContext('2d')!
    .drawImage(source, left, top, width, height, 0, 0, size.width, size.height);
  return canvas;
}
