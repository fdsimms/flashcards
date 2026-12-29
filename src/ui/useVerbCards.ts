import { useEffect, useRef, useState } from 'react';
import { ensureDeck } from '../anki/deckService';
import { saveNote, setCardStates } from '../anki/noteService';
import { refreshFromKeptCollection } from '../anki/transfer';
import { skillSettingsIn } from '../anki/skillSettings';
import { maintainedDecks } from '../core/maintaining';
import { SKILL_LEARNED_TAG } from '../core/skillTag';
import type { Card, Note, ReviewLogEntry } from '../core/types';
import { inSlices } from '../core/slices';
import { reviewWrites } from '../core/writeQueue';
import { startPass } from './busyMonitor';
import { useSessionNow } from './useSessionNow';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { languageOfDeck, SKILL_NOTE_TYPE, verbsIn } from '../tools/skills';
import { spellingCardOf, spellingCardSteps } from '../tools/spellingCards';
import { learnedCandidates, verbCardDraft, verbCardSteps, WORD_CARDS, type WordCardKind } from '../tools/verbCards';

/**
 * Verb and noun cards (src/tools/verbCards.ts), once when a review session's cards are first loaded, worked out in slices so
 * Show answer never waits for it (`inSlices`), and written behind any answer being written: adds the ones a deck with automatic skill cards and Tenses on wants (a verb missed on an irregular form, or a
 * first-tier verb with irregular forms), releases the waiting ones a couple a day, and sets aside the ones done with
 * (`skill::learned`, suspended). Notes go through `saveNote` and suspension through `setCardStates`, so Anki and sync
 * carry them. `onSaved` gets the cards and notes as written, new ones included, for the open session to take them in (`useSavedCards`).
 * Spelling cards (src/tools/spellingCards.ts) are added in the same pass.
 * A language being maintained gets none. Returns whether a language deck adds verb (noun) cards on their own (skill cards on, automatic, Tenses or Cases on), so a
 * tense or case card's miss can say its word gets a card.
 */
export function useVerbCards(
  repo: Repo & AnkiLink,
  cards: Card[] | null, notes: Map<string, Note>, dayStartsAtHour: number,
  onSaved: (cards: Card[], notes: Note[]) => void,
) {
  const saved = useRef(onSaved);
  saved.current = onSaved;
  const done = useRef(false);
  const session = useSessionNow(cards, notes);
  const [autoDecks, setAutoDecks] = useState<(deck: string, kind: WordCardKind) => boolean>(() => () => false);
  useEffect(() => {
    if (done.current || !cards || !notes.size) return;
    done.current = true;
    void (async () => {
      let settings, maintained;
      try {
        settings = await repo.ankiSkillSettings();
        maintained = maintainedDecks(await repo.ankiMaintaining());
      } catch { return; }
      const s = settings;
      const resting = maintained;
      // A language being maintained gets no new skill cards (src/core/maintaining.ts), so its automatic switch reads as off.
      const settingsOf = (deck: string) => { const x = skillSettingsIn(deck, s); return resting(deck) ? { ...x, auto: false } : x; };
      setAutoDecks(() => (deck: string, kind: WordCardKind) => { const x = settingsOf(deck); return x.on && x.auto && !x.off.includes(WORD_CARDS[kind].group); });
      const practice = await repo.listPractice();
      // The review log only for verb and noun cards that could be learned by now, so most sessions read none of it.
      const candidates = new Set(learnedCandidates(notes, cards));
      const logs = new Map<string, Pick<ReviewLogEntry, 'rating' | 'reviewedAt'>[]>();
      if (candidates.size) {
        const since = new Date();
        since.setFullYear(since.getFullYear() - 2);
        for (const r of await repo.listReviews(since)) if (candidates.has(r.cardId)) logs.set(r.cardId, [...(logs.get(r.cardId) ?? []), r]);
      }
      const now = new Date();
      const plan = await inSlices(verbCardSteps({
        notes, cards, practice, now, dayStartsAtHour,
        settingsOf,
        logOf: (id) => logs.get(id) ?? [],
        verbsIn: verbsIn(notes.values(), cards),
        languageOf: (deck) => languageOfDeck(deck)?.language,
      }), { wanted: session.open, onSlice: () => startPass('verb cards') });
      if (!plan) return;
      const spelling = await inSlices(spellingCardSteps({ notes, cards, settingsOf, languageOf: languageOfDeck, now, dayStartsAtHour }), { wanted: session.open, onSlice: () => startPass('spelling cards') });
      if (!spelling) return;
      if (!spelling.length && !plan.add.length && !plan.release.length && !plan.learned.length && !plan.refresh.length) return;
      reviewWrites.add(async () => {
        const written = new Map<string, Card>();
        const savedNotes: Note[] = [];
        try {
          const basic = (await repo.listNoteTypes()).get(SKILL_NOTE_TYPE);
          const added = new Set<string>();
          if (basic) {
            for (const a of plan.add) {
              const d = verbCardDraft(a.language, languageOfDeck(a.skillsDeck)?.name ?? a.language, a.verb, a.kind);
              const fields = { ...Object.fromEntries(basic.fields.map((f) => [f, ''])), ...d.fields };
              try {
                const note = await saveNote(repo, { deck: a.skillsDeck, model: SKILL_NOTE_TYPE, fields, tags: d.tags }, now);
                savedNotes.push(note);
                added.add(note.id);
              } catch {
                // Refused (another phone added the same card first): the next pass sees it.
              }
            }
          }
          if (basic) {
            for (const d of spelling) {
              const fields = { ...Object.fromEntries(basic.fields.map((f) => [f, ''])), ...d.fields };
              try {
                const deck = await ensureDeck(repo, d.deck, () => refreshFromKeptCollection(repo), now);
                savedNotes.push(await saveNote(repo, { deck, model: SKILL_NOTE_TYPE, fields, tags: d.tags }, now));
              } catch {
                // Refused (another phone added the same card first): the next pass sees it.
              }
            }
          }
          const all = added.size ? await repo.listCards() : cards;
          const fresh = all.filter((c) => added.has(c.noteId));
          // A spelling card goes in ready to study: only a day's worth is ever added, so there's nothing to release later.
          const spelled = new Set(savedNotes.filter((n) => spellingCardOf(n.tags)).map((n) => n.id));
          if (spelled.size) for (const c of (await repo.listCards()).filter((x) => spelled.has(x.noteId))) written.set(c.id, c);
          if (fresh.length) for (const c of (await setCardStates(repo, fresh, (s) => ({ ...s, suspended: true }), now, dayStartsAtHour)).cards) written.set(c.id, c);
          for (const r of plan.refresh) {
            const n = session.note(r.noteId);
            if (n) savedNotes.push(await saveNote(repo, { id: n.id, deck: n.deck, model: n.model, fields: { ...n.fields, Front: r.front }, tags: n.tags }, now));
          }
          // A verb with a card answered since the pass read it isn't set aside: the next session decides with that answer.
          const learned = plan.learned.filter((l) => session.cards(cards.filter((c) => l.cardIds.includes(c.id))).length === l.cardIds.length);
          for (const l of learned) {
            const n = savedNotes.find((x) => x.id === l.noteId) ?? session.note(l.noteId); // the refreshed copy, so its new Front stays
            if (n && !n.tags.includes(SKILL_LEARNED_TAG)) savedNotes.push(await saveNote(repo, { id: n.id, deck: n.deck, model: n.model, fields: n.fields, tags: [...n.tags, SKILL_LEARNED_TAG] }, now));
          }
          const learnedCards = session.cards(cards.filter((c) => learned.some((l) => l.cardIds.includes(c.id)))).filter((c) => !c.suspended);
          if (learnedCards.length) for (const c of (await setCardStates(repo, learnedCards, (s) => ({ ...s, suspended: true }), now, dayStartsAtHour)).cards) written.set(c.id, c);
          const release = session.cards(cards.filter((c) => plan.release.includes(c.id)));
          if (release.length) for (const c of (await setCardStates(repo, release, (s) => ({ ...s, suspended: false }), now, dayStartsAtHour)).cards) written.set(c.id, c);
        } finally {
          if (written.size || savedNotes.length) saved.current([...written.values()], savedNotes);
        }
      }).catch(() => undefined); // Nothing to show: what didn't happen is worked out again at the next session.
    })().catch(() => undefined);
  }, [repo, cards, notes, dayStartsAtHour]);
  return autoDecks;
}
