// The panel below the code: mistakes in the code, and what happened while building and running it.
import type { Problem } from '../../code/problems';
import { el } from '../dom';
import { icon } from '../icons';
import { toolButton } from './sidebar';

export type PanelTab = 'problems' | 'output';
type LineKind = 'info' | 'good' | 'bad';
const MAX_LINES = 500;

const timeNow = () => new Date().toLocaleTimeString('en-GB');

export function outputPanel(goTo: (at: NonNullable<Problem['at']>) => void, close: () => void) {
  const problemList = el('div', { className: 'problems' });
  const log = el('div', { className: 'log' });
  log.setAttribute('role', 'log');
  const count = el('span', { className: 'count' });
  const tabs = {
    problems: el('button', { onclick: () => show('problems') }, 'Problems', count),
    output: el('button', { onclick: () => show('output') }, 'Output'),
  };
  const clear = toolButton('bin', 'Clear the output', () => log.replaceChildren());
  const box = el(
    'section',
    { className: 'ide-panel' },
    el(
      'div',
      { className: 'panel-head' },
      tabs.problems,
      tabs.output,
      el('span', { className: 'grow' }),
      clear,
      toolButton('close', 'Hide this panel (Ctrl+J)', close),
    ),
    problemList,
    log,
  );
  box.setAttribute('aria-label', 'Problems and output');

  function show(tab: PanelTab) {
    tabs.problems.setAttribute('aria-pressed', String(tab === 'problems'));
    tabs.output.setAttribute('aria-pressed', String(tab === 'output'));
    problemList.hidden = tab !== 'problems';
    log.hidden = clear.hidden = tab !== 'output';
    if (tab === 'output') log.scrollTop = log.scrollHeight;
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
  }

  show('output');
  return { box, show, showProblems, write };
}
