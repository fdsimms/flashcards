import { useEffect, useState } from 'react';
import { decodeForPitch, PITCH_SAMPLE_RATE } from '../../modules/audio-samples';
import { pitchLine, trackPitch, type PitchLine } from '../core/pitch';

/** The recordings' lines, by file: a recording doesn't change, so it's measured once. */
const recordings = new Map<string, PitchLine | null>();

/** A file's pitch line (src/core/pitch.ts), measured on the phone: null where no pitch can be heard, undefined in a build made before modules/audio-samples. */
export async function lineOf(uri: string): Promise<PitchLine | null | undefined> {
  const samples = await decodeForPitch(uri);
  if (samples === null) return undefined;
  return pitchLine(trackPitch(samples, PITCH_SAMPLE_RATE));
}

/** `lineOf` for a recording that a take is compared with. */
export async function recordingLineOf(uri: string): Promise<PitchLine | null | undefined> {
  const kept = recordings.get(uri);
  if (kept !== undefined) return kept;
  const line = await lineOf(uri);
  if (line !== undefined) recordings.set(uri, line);
  return line;
}

/** A recording was made again in the same file. */
export const forgetRecordingLine = (uri: string) => { recordings.delete(uri); };

export type PitchLines = { take: string; recording: PitchLine | null; yours: PitchLine | null } | { take: string; failed: true };

/** The take's line and the recording's, measured on the phone. Null until they are, and with no take. */
export function usePitchLines(takeUri: string | undefined, recordingUri: string | undefined): PitchLines | null {
  const [lines, setLines] = useState<PitchLines | null>(null);

  useEffect(() => {
    if (!takeUri) return;
    let live = true;
    (async () => {
      try {
        const recording = recordingUri ? await recordingLineOf(recordingUri) : null;
        const yours = await lineOf(takeUri);
        // A build made before the module was added: no line at all, rather than one that says it can't hear.
        if (recording === undefined || yours === undefined) return;
        // The take or the card can change while these were measured: only this take's lines are kept.
        if (live) setLines({ take: takeUri, recording, yours });
      } catch {
        if (live) setLines({ take: takeUri, failed: true });
      }
    })();
    return () => { live = false; };
  }, [takeUri, recordingUri]);

  return lines && lines.take === takeUri ? lines : null;
}
