import React, { useMemo } from 'react';
import { View } from 'react-native';
import { speechLangFor } from '../core/cards';
import { classifierLine, classifierQuestion, classifiersIn, type ClassifierQuestion } from '../core/classifierPick';
import type { Card, Note } from '../core/types';
import { haptic } from './haptics';
import { HoverPressable } from './hover';
import { Icon, Text, answerLook, type AnswerState } from './kit';
import { MIN_TAP, space, type, useTheme } from './theme';
import { useShowingState } from './useShowingState';

const isThai = (note: Note) => !!speechLangFor(note)?.startsWith('th');

/** The card's classifier question (classifierPick.ts) and what was picked for it, for one showing. */
export function useClassifierPick(showing: string | undefined, card: Card | undefined, note: Note | undefined, notes: ReadonlyMap<string, Note>) {
  const asked = !!note && isThai(note);
  const classifiers = useMemo(() => (asked ? classifiersIn(notes.values(), isThai) : []), [asked, notes]);
  const question = useMemo(
    () => (asked && note && card && showing ? classifierQuestion(note, card.kind, classifiers, showing) : undefined),
    [asked, note, card, classifiers, showing],
  );
  const [picked, setPicked] = useShowingState<string | undefined>(showing, undefined);
  return {
    question,
    picked,
    /** The first pick stands: the choices then show which was right. */
    pick: (word: string) => {
      if (!question || picked) return;
      if (question.accepted.includes(word)) haptic.right();
      else haptic.wrong();
      setPicked(word);
    },
  };
}

/** The four classifiers. Once one is picked, or the answer shows, the right one is marked and said what it counts. */
export function ClassifierChoices({ question, picked, revealed, onPick }: { question: ClassifierQuestion; picked?: string; revealed: boolean; onPick: (word: string) => void }) {
  const c = useTheme();
  const marked = !!picked || revealed;
  // Another classifier the note lists isn't among the choices, so a right pick is the one to mark.
  const right = picked && question.accepted.includes(picked) ? picked : question.answer;
  const line = marked ? classifierLine(right) : undefined;
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ ...type.overline, color: c.textDim, textAlign: 'center' }}>Classifier</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s }}>
        {question.choices.map((word) => {
          const state: AnswerState = !marked ? 'open' : word === right ? 'right' : word === picked ? 'wrong' : 'open';
          const ink = state === 'right' ? c.goodInk : state === 'wrong' ? c.danger : c.text;
          return (
            <HoverPressable
              key={word}
              hover="lift"
              disabled={marked}
              onPress={() => onPick(word)}
              accessibilityRole="button"
              accessibilityLabel={state === 'open' ? word : `${word}, ${state}`}
              accessibilityState={{ disabled: marked, selected: word === picked }}
              style={{ ...answerLook(c, state), flexGrow: 1, flexBasis: 64, minHeight: MIN_TAP + space.s, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, padding: space.s, opacity: marked && state === 'open' ? 0.45 : 1 }}
            >
              {state === 'open' ? null : <Icon name={state === 'right' ? 'checkmark' : 'xmark'} size={14} color={ink} />}
              <Text style={{ ...type.title, fontWeight: '400', color: ink }}>{word}</Text>
            </HoverPressable>
          );
        })}
      </View>
      {line ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{line}</Text> : null}
    </View>
  );
}
