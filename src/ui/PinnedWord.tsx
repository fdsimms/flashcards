import React, { useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { WORD_PART } from '../core/cardParts';
import type { PinnedLines } from '../core/pinnedWord';
import { Tappable, Text } from './kit';
import { useCardScrolled, type CardLanguage } from './LanguagePill';
import { Reveal, useReduceMotion } from './motion';
import { hairline, space, type, useTheme } from './theme';
import type { CardJump } from './useCardJump';

/**
 * A bar across the top of Review's card with the card's word, once the word has scrolled out of view. In a deck
 * that mixes languages it takes the language pill's place, with the deck's name. A tap goes back to the top.
 * It's also what tells the card it's scrolled, so the pill hides before the word is gone.
 */
export function PinnedWord({ jump, on, lines, language, onTop }: {
  jump: CardJump;
  /** The answer is showing and nothing else is over the card. */
  on: boolean;
  lines: PinnedLines | undefined;
  language?: CardLanguage;
  /** Scrolls the card to its top. */
  onTop: (key: string, animated: boolean) => void;
}) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const { gone, scrolled } = useSyncExternalStore(jump.subscribe, jump.current);
  useCardScrolled(scrolled);
  if (!on || !gone || !lines) return null;
  return (
    <View onLayout={(e) => jump.barSized(e.nativeEvent.layout.height)} style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: c.surface }}>
      <Reveal rise={0}>
        <Tappable
          accessibilityRole="button"
          accessibilityHint="Goes back to the top of the card"
          onPress={() => onTop(WORD_PART, !reduce)}
          style={{ alignItems: 'center', paddingHorizontal: space.l, paddingVertical: space.s, borderBottomWidth: hairline, borderColor: c.cards?.edge ?? c.border, backgroundColor: language?.wash }}
        >
          <Text numberOfLines={1} style={{ ...type.title, fontWeight: '700', color: c.text }}>{lines.word}</Text>
          {lines.meaning ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{lines.meaning}</Text> : null}
          {language ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{language.emoji ? `${language.emoji} ` : ''}{language.name}</Text> : null}
        </Tappable>
      </Reveal>
    </View>
  );
}
