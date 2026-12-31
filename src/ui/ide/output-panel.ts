// The panel below the code: mistakes in the code, and what happened while building and running it.
import type { Problem } from '../../code/problems';
import { el } from '../dom';
import { icon } from '../icons';
import { serialMonitor } from './serial-monitor';
import { toolButton } from './sidebar';

export type PanelTab = 'problems' | 'output' | 'serial';
type LineKind = 'info' | 'good' | 'bad' | 'note';
const MAX_LINES = 500;

const timeNow = () => new Date().toLocaleTimeString('en-GB');

interface Actions {
  goTo(at: NonNullable<Problem['at']>): void;
  close(): void;
  /** Sends a line to the program. */
  send(line: string): void;
}

export function outputPanel({ goTo, close, send }: Actions) {
  const problemList = el('div', { className: 'problems' });
  const log = el('div', { className: 'log' });
  log.setAttribute('role', 'log');
  const serial = serialMonitor(send);
  const count = el('span', { className: 'count' });
  const tabs = {
    problems: el('button', { onclick: () => show('problems') }, 'Problems', count),
    output: el('button', { onclick: () => show('output') }, 'Output'),
    serial: el('button', { onclick: () => show('serial') }, 'Serial Monitor'),
  };
  const clear = toolButton('bin', 'Clear this text', () => {
    if (tab === 'serial') serial.clear();
    else log.replaceChildren();
  });
  let tab: PanelTab = 'output';
  const box = el(
    'section',
    { className: 'ide-panel' },
    el(
      'div',
      { className: 'panel-head' },
      tabs.problems,
      tabs.output,
      tabs.serial,
      el('span', { className: 'grow' }),
      clear,
      toolButton('close', 'Hide this panel (Ctrl+J)', close),
    ),
    problemList,
    log,
    serial.box,
  );
  box.setAttribute('aria-label', 'Problems, output and Serial Monitor');

  function show(wanted: PanelTab) {
    tab = wanted;
    for (const [name, button] of Object.entries(tabs))
      button.setAttribute('aria-pressed', String(name === tab));
    problemList.hidden = tab !== 'problems';
    log.hidden = tab !== 'output';
    clear.hidden = tab === 'problems';
    if (tab === 'output') {
      log.scrollTop = log.scrollHeight;
      tabs.output.classList.remove('unread');
    }
    if (tab === 'serial') serial.open();
    else serial.close();
  }

  function problemRow(problem: Problem) {
    const { level, at, text, hint } = problem;
    const words = el('span', { className: 'words' }, el('b', { textContent: hint ?? text }));
    if (hint) words.append(el('small', { textContent: text }));
    const place = at ? `${at.file}  ${at.line}:${at.column}` : '';
    const row = el(
      'button',
      { className: `problem ${level}`, disabled: !at, onclick: () => at && goTo(at) },
      icon(level),
      words,
      el('span', { className: 'place', textContent: place }),
    );
    return row;
  }

  let shownProblems = '';
  function showProblems(problems: Problem[] | null) {
    const key = JSON.stringify(problems);
    if (key === shownProblems) return;
    shownProblems = key;
    count.textContent = problems?.length ? String(problems.length) : '';
    count.classList.toggle('bad', !!problems?.some(({ level }) => level === 'error'));
    const text = problems ? 'No problems found.' : 'Reading your code…';
    problemList.replaceChildren(
      ...(problems?.length ? problems.map(problemRow) : [el('p', { textContent: text })]),
    );
  }

  function write(text: string, kind: LineKind = 'info') {
    log.append(
      el('p', { className: kind }, el('time', { textContent: timeNow() }), el('span', {}, text)),
    );
    while (log.childElementCount > MAX_LINES) log.firstElementChild!.remove();
    log.scrollTop = log.scrollHeight;
    // Someone who looks at the Serial Monitor shouldn't miss it.
    if (kind === 'note' && tab !== 'output') tabs.output.classList.add('unread');
  }

  show('output');
  return { box, show, showProblems, write, showSerial: serial.show, tab: () => tab };
}
