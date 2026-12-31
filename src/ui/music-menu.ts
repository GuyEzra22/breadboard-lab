// The little window behind the Music button.
import type { App } from './app';
import { $, el } from './dom';
import { Music, type Mood } from './music';

export const MOODS: [mood: Mood, name: string][] = [
  ['off', 'No music'],
  ['lofi', 'Lo-fi'],
  ['calm', 'Calm'],
  ['rain', 'Rain'],
];

export function pickMusic(app: App, music: Mood) {
  // Someone who picks music while the app is muted wants to hear it.
  app.changeSettings(music === 'off' ? { music } : { music, sound: true });
}

export function musicMenu(app: App) {
  const music = new Music();
  const button = $<HTMLButtonElement>('music');
  const menu = $('music-menu');
  button.popoverTargetElement = menu;
  menu.addEventListener('beforetoggle', () => {
    const { right, top } = button.getBoundingClientRect();
    menu.style.left = `${right + 12}px`;
    menu.style.top = `${top}px`;
  });

  const choices = MOODS.map(([mood, name]) => {
    const choice = el('button', { textContent: name, onclick: () => pickMusic(app, mood) });
    return { mood, choice };
  });
  const loudness = el('input', { type: 'range', min: '5', max: '100', step: '5' });
  loudness.oninput = () => app.changeSettings({ musicVolume: Number(loudness.value) });
  menu.replaceChildren(...choices.map(({ choice }) => choice), el('label', {}, 'Volume', loudness));

  function update() {
    const { music: mood, musicVolume, sound } = app.settings;
    music.set(sound ? mood : 'off', musicVolume);
    button.setAttribute('aria-pressed', String(sound && mood !== 'off'));
    loudness.value = String(musicVolume);
    for (const { mood: own, choice } of choices)
      choice.setAttribute('aria-pressed', String(own === mood));
  }
  app.onChange(update);
  // Music from last time can only start with the first click or key.
  addEventListener('pointerup', update, { once: true });
  addEventListener('keydown', update, { once: true });
}
