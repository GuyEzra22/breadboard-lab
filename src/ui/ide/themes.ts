// The color themes of the code editor. One palette colors both the text and the panels around it.

export interface Palette {
  background: string;
  /** The files, the bars at the top and bottom, and the output. */
  side: string;
  bar: string;
  panel: string;
  line: string;
  ink: string;
  soft: string;
  accent: string;
  /** Text on top of the accent color. */
  onAccent: string;
  /** The chosen row in a list. */
  chosen: string;
  selection: string;
  lineNumber: string;
  cursor: string;
  good: string;
  bad: string;
  warn: string;

  comment: string;
  keyword: string;
  /** `if`, `for`, `return` and `#include`. */
  control: string;
  number: string;
  string: string;
  escape: string;
  delimiter: string;
  function: string;
  type: string;
  constant: string;
}
export interface Theme {
  id: string;
  name: string;
  isLight?: boolean;
  colors: Palette;
}

export const THEMES: Theme[] = [
  {
    id: 'vscode-dark',
    name: 'VS Code Dark',
    colors: {
      background: '#1f1f1f',
      side: '#181818',
      bar: '#181818',
      panel: '#181818',
      line: '#2b2b2b',
      ink: '#cccccc',
      soft: '#9d9d9d',
      accent: '#0078d4',
      onAccent: '#ffffff',
      chosen: '#37373d',
      selection: '#264f78',
      lineNumber: '#6e7681',
      cursor: '#aeafad',
      good: '#73c991',
      bad: '#f88070',
      warn: '#cca700',
      comment: '#6a9955',
      keyword: '#569cd6',
      control: '#c586c0',
      number: '#b5cea8',
      string: '#ce9178',
      escape: '#d7ba7d',
      delimiter: '#cccccc',
      function: '#dcdcaa',
      type: '#4ec9b0',
      constant: '#4fc1ff',
    },
  },
  {
    id: 'bench',
    name: 'Breadboard Lab',
    colors: {
      background: '#0c1d27',
      side: '#0f2430',
      bar: '#112a37',
      panel: '#0a1820',
      line: '#1d3c4b',
      ink: '#dce7ec',
      soft: '#8fabb7',
      accent: '#ffb21a',
      onAccent: '#2b1c00',
      chosen: '#1f465a',
      selection: '#214a5e',
      lineNumber: '#48636f',
      cursor: '#ffb21a',
      good: '#4fdca0',
      bad: '#ff7f74',
      warn: '#ffc55c',
      comment: '#6f8f9c',
      keyword: '#7cb7ff',
      control: '#d9a2f5',
      number: '#f2b27c',
      string: '#a5d99b',
      escape: '#f2d07c',
      delimiter: '#9fb6c0',
      function: '#f6d57e',
      type: '#5fd3c4',
      constant: '#f2937c',
    },
  },
  {
    id: 'one-dark',
    name: 'One Dark',
    colors: {
      background: '#282c34',
      side: '#21252b',
      bar: '#21252b',
      panel: '#21252b',
      line: '#3a3f4b',
      ink: '#d0d5de',
      soft: '#9da5b4',
      accent: '#4470c4',
      onAccent: '#ffffff',
      chosen: '#3a3f4b',
      selection: '#3e4a5e',
      lineNumber: '#5c6473',
      cursor: '#528bff',
      good: '#98c379',
      bad: '#e8808a',
      warn: '#e5c07b',
      comment: '#9197a3',
      keyword: '#c678dd',
      control: '#c678dd',
      number: '#d19a66',
      string: '#98c379',
      escape: '#56b6c2',
      delimiter: '#abb2bf',
      function: '#61afef',
      type: '#e5c07b',
      constant: '#d19a66',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    colors: {
      background: '#282a36',
      side: '#21222c',
      bar: '#21222c',
      panel: '#21222c',
      line: '#3c3e4e',
      ink: '#f8f8f2',
      soft: '#a9aec8',
      accent: '#bd93f9',
      onAccent: '#21222c',
      chosen: '#44475a',
      selection: '#44475a',
      lineNumber: '#6272a4',
      cursor: '#f8f8f2',
      good: '#50fa7b',
      bad: '#ff7b7b',
      warn: '#ffb86c',
      comment: '#8794c8',
      keyword: '#8be9fd',
      control: '#ff79c6',
      number: '#bd93f9',
      string: '#f1fa8c',
      escape: '#ff79c6',
      delimiter: '#f8f8f2',
      function: '#50fa7b',
      type: '#8be9fd',
      constant: '#bd93f9',
    },
  },
  {
    id: 'monokai',
    name: 'Monokai',
    colors: {
      background: '#272822',
      side: '#1e1f1c',
      bar: '#1e1f1c',
      panel: '#1e1f1c',
      line: '#3b3c35',
      ink: '#f8f8f2',
      soft: '#aeafa2',
      accent: '#e6db74',
      onAccent: '#272822',
      chosen: '#414339',
      selection: '#525648',
      lineNumber: '#75766c',
      cursor: '#f8f8f0',
      good: '#a6e22e',
      bad: '#ff6d98',
      warn: '#fd971f',
      comment: '#989483',
      keyword: '#66d9ef',
      control: '#ff5c8d',
      number: '#ae81ff',
      string: '#e6db74',
      escape: '#ae81ff',
      delimiter: '#f8f8f2',
      function: '#a6e22e',
      type: '#66d9ef',
      constant: '#ae81ff',
    },
  },
  {
    id: 'github-dark',
    name: 'GitHub Dark',
    colors: {
      background: '#0d1117',
      side: '#010409',
      bar: '#010409',
      panel: '#010409',
      line: '#30363d',
      ink: '#e6edf3',
      soft: '#8d96a0',
      accent: '#238636',
      onAccent: '#ffffff',
      chosen: '#21262d',
      selection: '#264f78',
      lineNumber: '#6e7681',
      cursor: '#e6edf3',
      good: '#3fb950',
      bad: '#ff7b72',
      warn: '#d29922',
      comment: '#8b949e',
      keyword: '#ff7b72',
      control: '#ff7b72',
      number: '#79c0ff',
      string: '#a5d6ff',
      escape: '#79c0ff',
      delimiter: '#e6edf3',
      function: '#d2a8ff',
      type: '#ffa657',
      constant: '#79c0ff',
    },
  },
  {
    id: 'vscode-light',
    name: 'VS Code Light',
    isLight: true,
    colors: {
      background: '#ffffff',
      side: '#f8f8f8',
      bar: '#f8f8f8',
      panel: '#f8f8f8',
      line: '#dcdcdc',
      ink: '#3b3b3b',
      soft: '#616161',
      accent: '#005fb8',
      onAccent: '#ffffff',
      chosen: '#e0e4ef',
      selection: '#add6ff',
      lineNumber: '#6e7681',
      cursor: '#000000',
      good: '#1a7f37',
      bad: '#c42b1c',
      warn: '#8a5a00',
      comment: '#008000',
      keyword: '#0000ff',
      control: '#af00db',
      number: '#098658',
      string: '#a31515',
      escape: '#d00000',
      delimiter: '#3b3b3b',
      function: '#795e26',
      type: '#267f99',
      constant: '#0070c1',
    },
  },
];

export const themeOf = (id: string) => THEMES.find(theme => theme.id === id) ?? THEMES[0]!;

/** Gives the panels their colors: `ide.css` reads them as `--ide-…`. */
export function paint(root: HTMLElement, { colors, isLight }: Theme) {
  for (const [name, color] of Object.entries(colors))
    root.style.setProperty(`--ide-${name}`, color);
  root.style.colorScheme = isLight ? 'light' : 'dark';
}
