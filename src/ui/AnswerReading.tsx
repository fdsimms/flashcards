import { Text } from './kit';
import { space, type, useTheme } from './theme';

/** How a drill's answer is read, in kana, under the answer: nothing for one with no kanji (`answerReading`). */
export function AnswerReading({ reading, center }: { reading: string | undefined; center?: boolean }) {
  const c = useTheme();
  if (!reading) return null;
  return <Text selectable accessibilityLanguage="ja-JP" style={{ ...type.body, color: c.textBody, marginTop: -space.xs, textAlign: center ? 'center' : 'left' }}>{reading}</Text>;
}
