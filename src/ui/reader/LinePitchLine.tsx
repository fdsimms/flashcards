import React from 'react';
import { showsPitch } from '../../core/pitch';
import type { Api } from '../../reader/api';
import { Help } from '../kit';
import { PitchLine } from '../PitchLine';
import { pitchEveryLanguage } from '../pitchPrefs';
import type { SelfRecording } from '../useSelfRecording';
import { useLineFile } from './useLineFile';

/**
 * Record yourself's pitch line on a Read & Listen line (the reader's player, a line drill's Say it):
 * once a take is made, its pitch over the line's own recording (useLineFile), in the languages the
 * cards show it in (`showsPitch`: Thai, Japanese and Norwegian, or every language with Settings,
 * Speaking's setting). The tone and accent checks stay on cards, where a single word can be read.
 */
export function LinePitchLine({ api, rec, textId, line, speechLang, hasAudio }: {
  api: Api;
  rec: Pick<SelfRecording, 'recording' | 'takeUri'> | null;
  textId: number;
  line: number | null;
  speechLang: string;
  /** Whether the line has a recording at all. */
  hasAudio: boolean;
}) {
  const everyLanguage = pitchEveryLanguage.use();
  const shown = !!rec?.takeUri && !rec.recording && line !== null && hasAudio && showsPitch(speechLang, everyLanguage);
  const file = useLineFile(api, shown ? textId : null, shown ? line : null);
  if (!shown || !rec?.takeUri) return null;
  if (file.error) return <Help>{file.error}</Help>;
  return file.uri ? <PitchLine takeUri={rec.takeUri} recordingUri={file.uri} /> : null;
}
