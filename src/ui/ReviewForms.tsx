import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { studyDayStart } from '../core/day';
import { headword, NEW_WORD_DAYS, type PracticeRecord } from '../core/forms';
import { heldCards, lookalikeIndex, lookalikeSettings, seenEvents, soonerOffer, whenSeen, type SeenEvent } from '../core/lookalikes';
import { heldCompoundCards } from '../core/compoundHold';
import { heldReverseCards } from '../core/reverseHold';
import { heldSeriesCards } from '../core/seriesHold';
import type { Card, DeckSettings, Note, ReviewLogEntry } from '../core/types';
import type { Repo } from '../db/repo';
import { Card as Box, Help, SwitchRow } from './kit';
import { space, type, useTheme } from './theme';

/**
 * Review's forms practice and lookalikes, kept beside Review rather than inside it: practice and
 * the last week's answers (loaded again whenever Review comes back into view, as after a drill),
 * the cards held back because a lookalike was just seen, and the offer to show a card sooner.
 */
export function useReviewForms(repo: Repo, input: {
  cards: Card[] | null;
  notes: Map<string, Note>;
  deckSettings: Map<string, DeckSettings>;
  now: Date;
  dayStartsAtHour: number;
  /**
   * Just after an answer, while Review shows the next card from the queue as it was: the held cards
   * stay as they were, and are worked out again, over every card, once that card is on screen.
   */
  settling: boolean;
}) {
  const { cards, notes, deckSettings, now, dayStartsAtHour: H, settling } = input;
  // The card on screen and whether its answer is shown are set by `showing`, once Review knows them:
  // the held cards decide which card that is, so they can't be inputs here.
  const [shown, setShown] = useState<{ card?: Card; note?: Note; revealed: boolean }>({ revealed: false });
  const [practice, setPractice] = useState<PracticeRecord[]>([]);
  const [recent, setRecent] = useState<ReviewLogEntry[]>([]);
  // The cards whose "Show sooner" was turned off.
  const [notSooner, setNotSooner] = useState<Set<string>>(new Set());

  useFocusEffect(useCallback(() => {
    const since = studyDayStart(new Date(), H);
    since.setDate(since.getDate() - NEW_WORD_DAYS);
    Promise.all([repo.listPractice(), repo.listReviews(since)]).then(([p, r]) => { setPractice(p); setRecent(r); });
  }, [repo, H]));

  const deckOf = useMemo(() => new Map([...notes.values()].map((n) => [n.id, n.deck])), [notes]);
  const noteOfCard = useMemo(() => new Map((cards ?? []).map((c) => [c.id, c.noteId])), [cards]);
  const index = useMemo(() => lookalikeIndex([...notes.values()]), [notes]);
  const seen = useMemo(() => seenEvents(recent, noteOfCard, practice), [recent, noteOfCard, practice]);
  // The deck list holds back the same cards (`loadHeld`), so its counts match what opens here.
  const lastHeld = useRef<Set<string> | undefined>(undefined);
  const held = useMemo(() => {
    if (settling && lastHeld.current) return lastHeld.current;
    // With them, a new reverse card whose word isn't recognized yet (`heldReverseCards`), as `loadHeld` holds it.
    lastHeld.current = cards ? new Set([...heldCards({ cards, deckOf, index, events: seen, settings: deckSettings, now, dayStartsAtHour: H }), ...heldReverseCards(cards, notes.values(), deckSettings), ...heldCompoundCards(cards, [...notes.values()], deckSettings), ...heldSeriesCards(cards, notes.values())]) : undefined;
    return lastHeld.current;
  }, [cards, deckOf, index, seen, deckSettings, now, H, settling]);

  const { card, note, revealed } = shown;
  // The lookalike that may have given this card's answer away, once it's shown (`soonerOffer`).
  const look = note ? lookalikeSettings(note.deck, deckSettings) : undefined;
  const offer = card && revealed && look?.offerSooner
    ? soonerOffer({ card, index, events: seen, now, dayStartsAtHour: H, heldDays: look.keepApart ? look.days : undefined })
    : undefined;
  const soonerOn = !!card && !notSooner.has(card.id);

  return {
    held,
    /** The forms practice history, which a tense card's questions are chosen from (missed forms first). */
    practice,
    /** A practice answer just kept (a tense card's), so the next round, and what's been seen, count it. */
    practiced: useCallback((record: PracticeRecord) => setPractice((p) => [...p, record]), []),
    /** Tells the hook which card is on screen, and whether its answer is shown. */
    showing: useCallback((next: { card?: Card; note?: Note; revealed: boolean }) => {
      setShown((prev) => (prev.card === next.card && prev.note === next.note && prev.revealed === next.revealed ? prev : next));
    }, []),
    offer,
    /** Schedule the answer from when the lookalike was seen, unless that's been turned off for this card. */
    countFrom: offer && soonerOn ? offer.at : undefined,
    soonerOn,
    /** A seen word for lookalikes: called after each answer is written. */
    answered: (entry: ReviewLogEntry) => setRecent((r) => [...r, entry]),
    /**
     * Whether `entry`, once `answered`, holds `card` back, as `held` will once the queue is rebuilt: as a
     * lookalike of the word just answered (`heldCards` for that one card), or as a reverse card whose
     * forward card the answer put back in progress (`heldReverseCards`), or as a compound whose part
     * it did (`heldCompoundCards`), or as the next word of a series the answer started (`heldSeriesCards`), all over `cards` as the answer left them, `changed`. So Review can tell whether the queue rebuilt after an answer will have it.
     */
    holdsAfter: (entry: ReviewLogEntry, when: Date, changed: readonly Card[]) => {
      const events = seenEvents([...recent, entry], noteOfCard, practice);
      const now = new Map(changed.map((c) => [c.id, c]));
      const after = (cards ?? []).map((c) => now.get(c.id) ?? c);
      const reverse = new Set([...heldReverseCards(after, notes.values(), deckSettings), ...heldCompoundCards(after, [...notes.values()], deckSettings), ...heldSeriesCards(after, notes.values())]);
      return (card: Card) => reverse.has(card.id) || heldCards({ cards: [card], deckOf, index, events, settings: deckSettings, now: when, dayStartsAtHour: H }).size > 0;
    },
    /** An answer taken back: it no longer counts as seeing the word. */
    undone: (cardId: string) => setRecent((r) => {
      const i = r.map((x) => x.cardId).lastIndexOf(cardId);
      return i < 0 ? r : [...r.slice(0, i), ...r.slice(i + 1)];
    }),
    setSooner: (on: boolean) => {
      if (!card) return;
      setNotSooner((s) => { const out = new Set(s); if (on) out.delete(card.id); else out.add(card.id); return out; });
    },
    /**
     * What `AnswerExtras` shows about the offer. `goodIn` is when Good would bring the card back,
     * counted from `from` (the lookalike) or, without it, from the card's last review.
     */
    offerView: (goodIn: (from?: Date) => string) => {
      const word = offer ? notes.get(offer.noteId) : undefined;
      if (!offer || !word) return undefined;
      const soonerGood = goodIn(offer.at), plainGood = goodIn(undefined);
      // "8d, not 8d" offers nothing: leave it out when the interval wouldn't change.
      if (soonerGood === plainGood) return undefined;
      return { how: offer.how, word: headword(word), when: whenSeen(offer.at, now, H), on: soonerOn, soonerGood, plainGood };
    },
  };
}

/**
 * Under a card's answer: the offer to show it again sooner when a lookalike may have given it away.
 */
export function AnswerExtras(props: {
  word: string;
  offer?: { how: SeenEvent['how']; word: string; when: string; on: boolean; soonerGood: string; plainGood: string };
  onSooner: (on: boolean) => void;
}) {
  const c = useTheme();
  const { offer } = props;
  if (!offer) return null;
  return (
    <View style={{ gap: space.m }}>
      {offer ? (
        <Box>
          <View style={{ gap: space.xs }}>
            <Text style={{ ...type.headline, color: c.text }}>
              {offer.how === 'practice' ? `You practiced ${offer.word}'s forms ${offer.when}` : `You saw ${offer.word} ${offer.when}`}
            </Text>
            <Help>{`It looks a lot like ${props.word}, which may have given the answer away.`}</Help>
          </View>
          <SwitchRow
            first
            label="Show this card again sooner"
            hint={`Good brings it back in ${offer.soonerGood}, not ${offer.plainGood}`}
            value={offer.on}
            onValueChange={props.onSooner}
            style={{ paddingVertical: 0, paddingHorizontal: 0, minHeight: 0 }}
          />
        </Box>
      ) : null}
    </View>
  );
}
