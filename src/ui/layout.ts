// How much of the window the panels cover, so the camera can aim at the free part.
import type { SceneView } from '../view/scene';
import { $ } from './dom';

/** Width of the details panel, with its margin. */
export const PANEL_WIDTH = 342;
export const isNarrow = () => innerWidth <= 820;
/** Below this width the guide and the warnings would overlap. */
const ROOM_FOR_GUIDE_AND_ALERTS = 1420;

export function updateLayout(scene: SceneView) {
  const guide = $('coach');
  const guideBottom = guide.offsetTop + guide.offsetHeight;
  $('alerts').style.top =
    !guide.hidden && innerWidth < ROOM_FOR_GUIDE_AND_ALERTS ? `${guideBottom + 10}px` : '';

  scene.setInsets({
    top: coveredTop(),
    bottom: $('tray').offsetHeight,
    left: isNarrow() ? 50 : 120,
    right: $('info').hidden || isNarrow() ? 0 : PANEL_WIDTH,
  });
}

function coveredTop(): number {
  const guide = $('coach');
  const invite = $('invite');
  if (!guide.hidden) return guide.offsetHeight + 78;
  if (!invite.hidden) return invite.offsetTop + invite.offsetHeight - 6;
  return 64;
}
