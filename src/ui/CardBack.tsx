import React from 'react';
import { View } from 'react-native';
import type { CardPart } from '../core/cardParts';
import { CardFontScope } from './AppFont';
import { Side } from './CardSide';
import { space } from './theme';
import { JumpTarget, type CardJump } from './useCardJump';

/**
 * A native card's answer, drawn a part at a time (`cardParts`): the word with everything about it, then `check` (what the
 * learner typed or said, AnswerCheck.tsx) right under it, then Notes, Examples and the rest. With `jump`, each part can be scrolled
 * to from its pill (useCardJump.tsx). `scope` is the card's own font, for the parts alone.
 */
export function CardBack({ parts, check, jump, scope, markWord, ...side }: Omit<React.ComponentProps<typeof Side>, 'side' | 'which' | 'revealed' | 'genderCue'> & {
  parts: readonly CardPart[];
  check?: React.ReactNode;
  jump?: CardJump;
  scope?: Omit<React.ComponentProps<typeof CardFontScope>, 'children'>;
}) {
  return (
    <View style={{ gap: space.l }}>
      {parts.map((part, i) => {
        const drawn = <Side side={part} which="back" markWord={i === 0 ? markWord : undefined} {...side} />;
        return (
          <React.Fragment key={part.key}>
            <JumpTarget jump={jump} part={part.key}>{scope ? <CardFontScope {...scope}>{drawn}</CardFontScope> : drawn}</JumpTarget>
            {i === 0 ? check : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}
