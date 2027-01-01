// How much of the window the panels cover, so the camera can aim at the free part.
import type { SceneView } from '../view/scene';
import { $ } from './dom';

/** Width of the details panel, with its margin. */
const PANEL_WIDTH = 342;
/** The code editor and the bench each keep at least this much. */
export const LEAST_CODE_WIDTH = 440;
export const LEAST_BENCH_WIDTH = 420;
/** With less room than this next to the code, the details panel lies on top of the code. */
const ROOM_FOR_DETAILS = 760;
export const isNarrow = () => innerWidth <= 820;
/** Below this width the guide and the warnings would overlap. */
const ROOM_FOR_GUIDE_AND_ALERTS = 1420;

const isShown = (id: string) => !$(id).hidden;
/** On a narrow window the code covers the whole bench, so there is nothing to make room for. */
const codeWidth = () => (isShown('code') && !isNarrow() ? shownCodeWidth : 0);
const isInfoOverCode = () => codeWidth() > 0 && innerWidth - codeWidth() < ROOM_FOR_DETAILS;
let shownCodeWidth = 0;

/** How much the panels on the right cover. On a narrow window they lie at the bottom instead. */
export function coveredRight(): number {
  if (isNarrow()) return 0;
  return codeWidth() + (isShown('info') && !isInfoOverCode() ? PANEL_WIDTH : 0);
}

/** `chosenCodeWidth` is what the person dragged the code editor to. 0 = nothing yet. */
export function updateLayout(scene: SceneView, chosenCodeWidth: number) {
  const wanted = chosenCodeWidth || innerWidth * 0.48;
  const most = Math.max(LEAST_CODE_WIDTH, innerWidth - LEAST_BENCH_WIDTH);
  shownCodeWidth = Math.round(Math.min(most, Math.max(LEAST_CODE_WIDTH, wanted)));
  const { style } = document.documentElement;
  style.setProperty('--code-width', `${shownCodeWidth}px`);
  style.setProperty('--code', `${codeWidth()}px`);
  style.setProperty('--right', `${coveredRight()}px`);
  document.body.classList.toggle('info-over', isInfoOverCode());

  const guide = $('coach');
  const guideBottom = guide.offsetTop + guide.offsetHeight;
  $('alerts').style.top =
    !guide.hidden && innerWidth < ROOM_FOR_GUIDE_AND_ALERTS ? `${guideBottom + 10}px` : '';

  scene.setInsets({
    top: coveredTop(),
    bottom: $('tray').offsetHeight + (scene.isHeld ? $('turner').offsetHeight + 62 : 0),
    left: isNarrow() ? 50 : 120,
    right: coveredRight(),
  });
}

function coveredTop(): number {
  const guide = $('coach');
  const invite = $('invite');
  if (!guide.hidden) return guide.offsetHeight + 78;
  if (!invite.hidden) return invite.offsetTop + invite.offsetHeight - 6;
  return 64;
}
