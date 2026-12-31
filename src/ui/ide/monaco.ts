// The editor from VS Code, with only what C++ needs.
import 'monaco-editor/features/register.all.js';
// Missing from the line above. It gives functions and types their colors.
import 'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js';
import 'monaco-editor/languages/definitions/cpp/register.js';
import * as monaco from 'monaco-editor/editor/editor.api.js';
import { THEMES } from './themes';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

export const CODE_FONT = "'JetBrains Mono', Consolas, monospace";

/** Many themes give the words that steer the program a color of their own. */
const CONTROL_WORDS =
  'if else for while do switch case default break continue return goto try catch throw directive';

/** Rules want their colors without the #. */
const rule = (token: string, color: string, fontStyle?: string) => ({
  token,
  foreground: color.slice(1),
  fontStyle,
});

for (const { id, isLight, colors } of THEMES)
  monaco.editor.defineTheme(id, {
    base: isLight ? 'vs' : 'vs-dark',
    inherit: true,
    rules: [
      rule('', colors.ink),
      rule('comment', colors.comment, 'italic'),
      rule('keyword', colors.keyword),
      ...CONTROL_WORDS.split(' ').map(word => rule(`keyword.${word}`, colors.control)),
      rule('number', colors.number),
      rule('string', colors.string),
      rule('string.escape', colors.escape),
      rule('delimiter', colors.delimiter),
      rule('function', colors.function),
      rule('type', colors.type),
      rule('constant', colors.constant),
    ],
    colors: {
      'editor.background': colors.background,
      'editor.foreground': colors.ink,
      'editor.lineHighlightBackground': '#00000000',
      'editor.lineHighlightBorder': colors.line,
      'editor.selectionBackground': colors.selection,
      'editorLineNumber.foreground': colors.lineNumber,
      'editorLineNumber.activeForeground': colors.ink,
      'editorCursor.foreground': colors.cursor,
      'editorIndentGuide.background1': colors.line,
      'editorIndentGuide.activeBackground1': colors.lineNumber,
      'editorWidget.background': colors.bar,
      'editorWidget.border': colors.line,
      'editorHoverWidget.background': colors.bar,
      'editorHoverWidget.border': colors.line,
      'editorSuggestWidget.background': colors.bar,
      'editorSuggestWidget.border': colors.line,
      'editorSuggestWidget.selectedBackground': colors.chosen,
      'editorSuggestWidget.selectedForeground': colors.ink,
      'editorSuggestWidget.highlightForeground': colors.constant,
      'editorSuggestWidget.focusHighlightForeground': colors.constant,
      'editorStickyScroll.background': colors.background,
      'editorStickyScrollHover.background': colors.bar,
      'input.background': colors.background,
      'input.foreground': colors.ink,
      'input.border': colors.line,
      'quickInput.background': colors.bar,
      'quickInput.foreground': colors.ink,
      'quickInputList.focusBackground': colors.chosen,
      'quickInputList.focusForeground': colors.ink,
      'list.highlightForeground': colors.constant,
      'list.focusHighlightForeground': colors.constant,
      'menu.background': colors.bar,
      'menu.foreground': colors.ink,
      'menu.selectionBackground': colors.chosen,
      'menu.selectionForeground': colors.ink,
      'minimap.background': colors.background,
      'scrollbarSlider.background': `${colors.lineNumber}55`,
      'scrollbarSlider.hoverBackground': `${colors.lineNumber}88`,
      'scrollbar.shadow': '#00000055',
      focusBorder: colors.accent,
    },
  });

export { monaco };
