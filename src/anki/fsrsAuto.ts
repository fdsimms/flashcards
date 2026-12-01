import { parseFsrsAuto, type FsrsAuto } from '../core/fsrsFit';
import { utf8Decode } from './protobuf';

/**
 * What the server's monthly FSRS check found and each preset's last change of weights
 * (server/mcp/franki_mcp/fsrs.py, `AUTO_KEY`), kept in the Anki collection so a sync carries them here.
 * One config value, a JSON object from a preset's id to `{"ready", "last"}` (src/core/fsrsFit.ts).
 *
 * The phone only reads it. A sync replaces a config value whole with the side changed last, so Keep
 * current and going back are asked of the server (fsrsOptimize.ts), which is the one that writes it.
 */
export const FSRS_AUTO_KEY = 'frankiFsrsOptimize';

/** The entries in a config value, by preset id. */
export function fsrsAutoFromConfig(val: Uint8Array | string | null | undefined): Map<number, FsrsAuto> {
  if (val == null) return new Map();
  return parseFsrsAuto(typeof val === 'string' ? val : utf8Decode(val));
}
