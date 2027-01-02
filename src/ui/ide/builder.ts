// Checks the code while the person types, and builds it when they ask.
import type { Problem } from '../../code/problems';
import type { Files } from '../../code/sketch';
import type { PartDef } from '../../parts/types';
import type { App } from '../app';
import { countText } from '../dom';
import type { outputPanel, PanelTab } from './output-panel';

/** How long to wait after the last key before the code is checked. */
const CHECK_DELAY_MS = 350;

export type Build = 'verify' | 'upload';

/** The code that is open right now. */
interface Open {
  board: string;
  /** Different for each board in each circuit. */
  scope: string;
  def: PartDef;
  files: Files;
}
interface Actions {
  open(): Open | null;
  showPanel(tab: PanelTab): void;
  showProblems(found: Problem[]): void;
  uploaded(board: string): void;
  /** It has started or stopped building. */
  changed(): void;
}

export function builder(app: App, panel: ReturnType<typeof outputPanel>, actions: Actions) {
  const { controllers } = app;
  let isBuilding = false;
  let timer = 0;
  /** Counts the changes, so that an answer about older code is thrown away. */
  let version = 0;

  function checkSoon() {
    version++;
    clearTimeout(timer);
    timer = window.setTimeout(() => void check(), CHECK_DELAY_MS);
  }
  async function check() {
    if (!actions.open() || isBuilding) return;
    const asked = version;
    const { findProblems } = await import('../../code/analyze');
    const open = actions.open();
    if (!open) return;
    const found = await findProblems(open.files, open.def.controller!);
    if (asked === version && !isBuilding) actions.showProblems(found);
  }

  async function build(kind: Build) {
    const open = actions.open();
    if (isBuilding || !open) return;
    const { board, scope, files } = open;
    const { name } = open.def;
    app.sound.play('press');
    actions.showPanel('output');
    if (kind === 'upload' && !controllers.isOn(board)) {
      panel.write(`No ${name} found. Plug in its USB cable, then press Upload.`, 'bad');
      return;
    }
    isBuilding = true;
    actions.changed();
    panel.write(`Building ${Object.keys(files).join(', ')} for the ${name}…`);
    const started = performance.now();
    const found = await controllers[kind](board).catch((error: Error): Problem[] => [
      { level: 'error', text: `The app could not build this code. ${error.message}` },
    ]);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    isBuilding = false;
    // Another circuit can be open by now, also one with a board of the same name.
    if (actions.open()?.scope !== scope) checkSoon();
    else if (found.length) {
      actions.showProblems(found);
      const errors = found.filter(({ level }) => level === 'error').length;
      panel.write(`Stopped: ${countText(errors, 'error')}. See Problems.`, 'bad');
      actions.showPanel('problems');
    } else {
      panel.write(`Built in ${seconds} s.`, 'good');
      if (kind === 'upload') {
        panel.write(`Uploaded to the ${name}.`, 'good');
        actions.uploaded(board);
      }
      checkSoon();
    }
    actions.changed();
  }

  return { build, checkSoon, isBuilding: () => isBuilding };
}
