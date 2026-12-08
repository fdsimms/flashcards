import { useRouter } from 'expo-router';
import React from 'react';
import { studiedCount, TEXTS_AT } from '../../core/fromZero';
import type { GlossLanguage } from '../../reader/api';
import { glossInfo } from '../../reader/languages';
import { listenOnLessons } from '../../reader/storage';
import { usePathWords } from '../FromZeroCards';
import { useFromZero } from '../fromZeroStorage';
import { Button, Card, Meter, Text } from '../kit';
import { LESSONS_PATH } from '../tabPaths';
import { space, type, useTheme } from '../theme';

/**
 * The shelf's note for a language started from zero (src/core/fromZero.ts): a text needs most of its words
 * known, so until about `TEXTS_AT` words are studied it says when texts start, and sends the learner to the
 * lessons made from their first words. Drawn above the shelf; nothing when the language isn't on a path.
 */
export function ReadFromZero({ language }: { language: GlossLanguage }) {
  const c = useTheme();
  const router = useRouter();
  const path = useFromZero().find((z) => z.language === language);
  const { words } = usePathWords(path);
  if (!path) return null;
  const studied = studiedCount(words);
  return (
    <Card style={{ gap: space.s }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{`${glossInfo(language).name} from zero`}</Text>
      <Text style={{ ...type.body, color: c.text }}>{`Texts start once you've studied about ${TEXTS_AT} words.`}</Text>
      <Meter value={studied / TEXTS_AT} color={c.accent} />
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{`You've studied ${studied}. Until then, the lessons made from your first words are on Listen.`}</Text>
      <Button label="Go to Listen" variant="secondary" onPress={() => { listenOnLessons(); router.push(LESSONS_PATH); }} />
    </Card>
  );
}
