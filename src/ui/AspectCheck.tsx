import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ASPECT_MISS_RATING, aspectVerdict, partnerAspectLine, type Aspect } from '../core/aspectCheck';
import type { Card, Note } from '../core/types';
import { haptic } from './haptics';
import { answerLook, Tappable, Text } from './kit';
import { MIN_TAP, aspectColor, hairline, radius, space, type, useTheme } from './theme';

/**
 * Review's aspect check (src/core/aspectCheck.ts): the question and its two buttons in their own band
 * along the bottom of the verb's card, under a divider. Optional: Show answer works without a pick.
 * Nothing here may live in Review's footer: the footer keeps the tallest height it has shown for
 * the whole session (ReviewFooter.tsx), so a question there shrank every later card.
 *
 * Rule for any check run inside a Review card (this, a skill card's drill): it may only outline a
 * rating (`suggested`), never rate. Nothing feeds FSRS but the answer button the learner presses.
 * `showing` is Review's key for the card on screen, so a card shown again starts unanswered.
 */
export function useAspectCheck(showing: string | undefined, aspect: Aspect | undefined) {
  const [state, setState] = useState<{ key: string; pick: Aspect } | null>(null);
  const pick = state && state.key === showing ? state.pick : undefined;
  const verdict = aspect && pick ? aspectVerdict(aspect, pick) : undefined;
  // How tall the band is while it shows (0 while it doesn't), so Review can lift the Play button clear of it.
  const [bandHeight, setBandHeight] = useState(0);
  return {
    aspect,
    bandHeight,
    setBandHeight,
    pick,
    verdict,
    /** Hard, outlined after a wrong pick. */
    suggested: verdict && !verdict.right ? ASPECT_MISS_RATING : undefined,
    choose: (p: Aspect) => { if (showing && !pick) { haptic.select(); setState({ key: showing, pick: p }); } },
  };
}

const CHOICES: { value: Aspect; label: string }[] = [
  { value: 'imperfective', label: 'Imperfective' },
  { value: 'perfective', label: 'Perfective' },
];

/**
 * The question and its buttons. Before the answer is shown it is a band along the foot of the card
 * (`inline` false; Review puts it under the card's scroll area, so the short front never scrolls it
 * away). Once the answer is shown the back can be as tall as the card, and a pinned band would sit
 * over its grammar notes, so it moves to the end of the scrolling back (`inline`), with the result.
 * A right pick turns its button green; a wrong one turns red and the
 * right one is outlined green, so no line of text is needed (VoiceOver gets it as the button's label).
 * Left out once the answer is shown if nothing was picked.
 */
export function AspectQuestion({ check, revealed, inline = false }: { check: ReturnType<typeof useAspectCheck>; revealed: boolean; inline?: boolean }) {
  const c = useTheme();
  const { aspect, pick, verdict, setBandHeight } = check;
  const shown = !!aspect && !(revealed && !pick) && revealed === inline;
  // Only the band reports a height (the Play button lifts clear of it); the inline copy must not reset it.
  useEffect(() => { if (!inline && !shown) setBandHeight(0); }, [inline, shown, setBandHeight]);
  if (!shown) return null;
  return (
    <View
      onLayout={inline ? undefined : (e) => setBandHeight(Math.ceil(e.nativeEvent.layout.height))}
      style={inline
        ? { gap: space.s, alignSelf: 'stretch', padding: space.m, borderRadius: radius.m, backgroundColor: c.accentFill }
        : { gap: space.s, alignSelf: 'stretch', padding: space.m, borderTopWidth: hairline, borderTopColor: c.accent, backgroundColor: c.accentFill }}
    >
      <Text style={{ ...type.callout, fontWeight: '600', color: c.accentInk, textAlign: 'center' }}>Imperfective or perfective?</Text>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {CHOICES.map((o) => {
          const mark = !pick ? 'open' : o.value === aspect ? 'right' : o.value === pick ? 'wrong' : 'open';
          return (
            <Tappable
              key={o.value}
              onPress={() => check.choose(o.value)}
              disabled={!!pick}
              accessibilityRole="button"
              accessibilityLabel={pick && o.value === pick && verdict ? `${o.label}. ${verdict.text}` : o.label}
              accessibilityState={{ selected: pick === o.value, disabled: !!pick }}
              style={{ flex: 1, minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', ...answerLook(c, mark), ...(mark === 'open' && !pick ? { borderColor: c.accent } : null) }}
            >
              <Text style={{ ...type.body, color: c.text, fontWeight: mark === 'right' ? '600' : '400' }}>{o.label}</Text>
            </Tappable>
          );
        })}
      </View>
    </View>
  );
}

/** Under a typed or spoken answer that was the verb in its other aspect: says so (`partnerAspectLine`). */
export function AspectPartnerTyped({ note, card, answers, typed }: { note: Note; card: Pick<Card, 'kind'>; answers: readonly string[]; typed: string }) {
  const c = useTheme();
  const line = partnerAspectLine(note, card, answers, typed);
  return line ? <Text style={{ ...type.subhead, color: aspectColor(c, line.aspect), textAlign: 'center' }}>{line.text}</Text> : null;
}
