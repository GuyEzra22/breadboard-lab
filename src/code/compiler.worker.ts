// Runs Clang, a real C++ compiler, next to the app. It stays loaded, because loading takes the longest.
import { commands, type Tree } from '@yowasp/clang';

export interface ClangJob {
  files: Tree;
  args: string[];
  /** The file it makes, if any. */
  output?: string;
  /** Headers that are read once and kept. Reading Arduino.h again and again would take a second each time. */
  preamble?: string;
}
export interface ClangResult {
  isOk: boolean;
  /** Everything it says about the code. */
  messages: string;
  /** What it prints when asked for completions. */
  answer: string;
  made?: Uint8Array;
}

const PREAMBLE = 'preamble.h';
const COMPILED_PREAMBLE = 'preamble.h.pch';

async function clang(args: string[], files: Tree, output?: string): Promise<ClangResult> {
  const result: ClangResult = { isOk: true, messages: '', answer: '' };
  const collect = (key: 'messages' | 'answer') => {
    const decoder = new TextDecoder();
    return (bytes: Uint8Array | null) => {
      if (bytes) result[key] += decoder.decode(bytes, { stream: true });
    };
  };
  try {
    const made = await commands['clang++']([...args, ...(output ? ['-o', output] : [])], files, {
      stderr: collect('messages'),
      stdout: collect('answer'),
      fetchProgress: () => undefined,
    });
    if (output) result.made = (made as Tree)[output] as Uint8Array;
  } catch (error) {
    result.isOk = false;
    result.messages ||= String(error);
  }
  return result;
}

/** One for each set of headers. The files of a sketch often include different ones. */
const kept = new Map<string, Uint8Array | undefined>();
const MOST_KEPT = 4;

async function compiledPreamble({ files, args, preamble }: ClangJob) {
  const key = JSON.stringify([preamble, files.core]);
  if (kept.has(key)) return kept.get(key);
  const options = args.filter(arg => /^-(std|O|I|D|f(no-exceptions|unsigned-char))/.test(arg));
  const build = ['-x', 'c++-header', PREAMBLE, '-Xclang', '-fno-pch-timestamp'];
  const { made } = await clang(
    [...options, ...build],
    { ...files, [PREAMBLE]: preamble! },
    COMPILED_PREAMBLE,
  );
  if (kept.size === MOST_KEPT) kept.delete(kept.keys().next().value!);
  kept.set(key, made);
  return made;
}

async function run(job: ClangJob): Promise<ClangResult> {
  const { files, args, output, preamble } = job;
  const compiled = preamble === undefined ? undefined : await compiledPreamble(job);
  if (!compiled) return clang(args, files, output);
  const use = ['-include-pch', COMPILED_PREAMBLE, '-Xclang', '-fno-validate-pch'];
  // Sometimes it also looks at the text again.
  const withPreamble = { ...files, [PREAMBLE]: preamble!, [COMPILED_PREAMBLE]: compiled };
  return clang([...use, ...args], withPreamble, output);
}

// One at a time.
let last = Promise.resolve();
onmessage = ({ data }: MessageEvent<ClangJob & { number: number }>) => {
  last = last.then(async () => {
    postMessage({ number: data.number, ...(await run(data)) });
  });
};
