// Finds where names are made in the code: functions, classes, constants and variables.
import { blankOut, topLevelFunctions } from './sketch';

export interface CodeSymbol {
  name: string;
  kind: 'function' | 'class' | 'constant' | 'variable';
  /** Where the name starts in the text. */
  start: number;
  /** How it's written, on one line. */
  text: string;
}

const CLASS = /\b(?:struct|class|enum(?:\s+class)?|union|namespace)\s+([A-Za-z_]\w*)[^;{}()]*\{/g;
const DEFINE = /^[ \t]*#[ \t]*define[ \t]+([A-Za-z_]\w*).*$/gm;
/** Like "const int led = D0;" or "int values[8];". */
const VARIABLE =
  /(?:^|[;}\n])[ \t]*((?:[A-Za-z_][\w:]*(?:<[^;{}()]*>)?[\s*&]+)+)([A-Za-z_]\w*)\s*(?=[=;[{])/g;
/** Like "void pinMode(uint8_t pin, uint8_t mode);". Only headers have these. */
const DECLARATION =
  /(?:^|[;}\n])[ \t]*((?:[A-Za-z_][\w:]*[\s*&]+)+)([A-Za-z_]\w*)\s*\([^(){};]*\)\s*;/g;
const NOT_A_TYPE =
  /^\s*(?:return|using|typedef|delete|new|else|goto|struct|class|enum|namespace)\b/;

export function symbolsOf(code: string, isHeader = false): CodeSymbol[] {
  const blank = blankOut(code);
  const outside = withoutBodies(blank);
  const lineAt = (start: number) => {
    const from = code.lastIndexOf('\n', start - 1) + 1;
    const to = code.indexOf('\n', start);
    return code.slice(from, to < 0 ? undefined : to).trim();
  };
  const symbols: CodeSymbol[] = [];
  const found = (kind: CodeSymbol['kind'], name: string, start: number, text = lineAt(start)) =>
    symbols.push({ name, kind, start, text });

  for (const { signature, start } of topLevelFunctions(blank)) {
    const name = /([A-Za-z_]\w*)\s*\([^()]*\)$/.exec(signature)?.[1];
    if (name)
      found('function', name, start + code.slice(start).search(`\\b${name}\\s*\\(`), signature);
  }
  for (const match of blank.matchAll(CLASS))
    found('class', match[1]!, match.index + match[0].indexOf(match[1]!, 5));
  for (const match of code.matchAll(DEFINE))
    found('constant', match[1]!, match.index + match[0].indexOf(match[1]!, 7));
  const named = (match: RegExpExecArray) =>
    match.index + match[0].indexOf(match[1]!) + match[1]!.length;
  for (const match of outside.matchAll(VARIABLE))
    if (!NOT_A_TYPE.test(match[1]!)) found('variable', match[2]!, named(match));
  if (isHeader)
    for (const match of blank.matchAll(DECLARATION)) found('function', match[2]!, named(match));
  return symbols.sort((a, b) => a.start - b.start);
}

/** Leaves only what is outside every { }. */
function withoutBodies(code: string): string {
  let depth = 0;
  return code.replace(/[^\n]/g, char => {
    if (char === '}') depth = Math.max(0, depth - 1);
    const isOutside = depth === 0;
    if (char === '{') depth++;
    return isOutside ? char : ' ';
  });
}
