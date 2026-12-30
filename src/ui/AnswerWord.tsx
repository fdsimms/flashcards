import { furiganaRuns } from '../core/furigana';
import { japaneseFont } from '../core/script';
import { useFont } from './AppFont';
import { Text } from './kit';
import { Ruby } from './Ruby';
import { type, useTheme } from './theme';

/**
 * A drill's answer. One with kanji has its reading set over them (`answerReading`), never on a line of its own, where
 * it reads as a second answer (the owner's choice, 30 December 2026, over a line labeled "Reading").
 */
export function AnswerWord({ word, reading, center, speech }: { word: string; reading: string | undefined; center?: boolean; /** The word's language, for VoiceOver. */ speech?: string }) {
  const c = useTheme();
  const font = useFont();
  if (reading) return <Ruby runs={furiganaRuns(word, reading)} style={{ ...type.title, ...japaneseFont(word, 'ja-JP', font), color: c.text }} rubyColor={c.textSecondary} center={center} />;
  return <Text selectable accessibilityLanguage={speech} style={{ ...type.headline, color: c.text, textAlign: center ? 'center' : 'left' }}>{word}</Text>;
}
