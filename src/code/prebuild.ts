// Builds everything that doesn't depend on a sketch. Runs while the app itself is built, not in it.
import { PARTS } from '../parts';
import { allLibraries } from './library-files';
import { addedSources, objectJob, objectKey, prebuiltPath } from './objects';
import { run } from './run-clang';

/** By the path of each file. */
export async function prebuild(): Promise<Map<string, Uint8Array>> {
  const built = new Map<string, Uint8Array>();
  for (const { controller } of PARTS) {
    if (!controller) continue;
    for (const [source, needs] of addedSources(allLibraries(), controller)) {
      const { made, messages } = await run(objectJob(source, needs));
      if (!made) throw new Error(`${source} could not be built.\n${messages}`);
      built.set(prebuiltPath(await objectKey(source, needs)).slice(1), made);
    }
  }
  return built;
}
