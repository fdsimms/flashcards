import { useEffect, useRef } from 'react';
import { saveNote, setCardStates, type NoteStore } from '../anki/noteService';
import { skillsPausedIn } from '../anki/skillSettings';
import { SKILL_COVERED_TAG } from '../core/skillTag';
import { setDueDates } from '../anki/rescheduleService';
import type { Card, DeckParams, DeckSettings, Note } from '../core/types';
import { inSlices } from '../core/slices';
import { reviewWrites } from '../core/writeQueue';
import { startPass } from './busyMonitor';
import { useSessionNow } from './useSessionNow';
import type { AnkiLink } from '../db/ankiLink';
import { drillRules } from '../tools/drillOrder';
import { skillReleaseSteps } from '../tools/skillRelease';
import { hasTalks, loadUnitTalks } from '../tools/unitTalkStorage';

/**
 * Releases a skill card's next drill step (src/tools/skills.ts) once the step before has settled:
 * started, and its next review a week or more out (the progress gate's line, `isSettled`), and the
 * deck knows the words the step needs (`stepNeeds`: the months for dates, a hundred for the hundreds),
 * each one's card settled the same way. A first step that waits only for words is released once they are
 * known, and a step that's live without them is held back again (`holdable`), as is one not started whose grammar isn't known yet (`neededPoints`). A step a later one of its ladder asks everything
 * of is set aside once that one has settled (`coverable`): tagged `skill::covered` and suspended, as is a card of a group its language no longer offers (`retiredGroupCards`), and a frames card set aside for a grammar point that no longer asks its frame gets its tag taken off again (`uncoverable`). A drill card due further out
 * than its cap is brought within it with Set Due Date (`drillDueTooFar`), so the cap of a week or a month holds for one scheduled before it. Nothing is released or held while the deck's skill
 * cards are paused. `skillReleaseSteps` (src/tools/skillRelease.ts) works out what to do, and this
 * writes it. Run once when a review session's cards are first loaded, in slices (`inSlices`), since the first card is
 * already up and Show answer would wait for the whole pass; the writes go behind any answer being
 * written, to the cards as they are by then, and a card answered meanwhile is left for the next session. A session left before the pass is through writes nothing: the next one works it out. Suspending and unsuspending go through `setCardStates`, as the review menu's do, so Anki and
 * sync carry them. `onSaved` gets the cards and notes as written, for the open session to take them in (`useSavedCards`):
 * a step set aside leaves it, and a card brought within its cap can come up in it.
 */
export function useSkillRelease(
  repo: NoteStore & Pick<AnkiLink, 'setAnkiCardStates' | 'ankiSkillSettings'>, cards: Card[] | null, notes: Map<string, Note>, deckSettings: Map<string, DeckSettings>, params: Map<string, DeckParams>, dayStartsAtHour: number,
  onSaved: (cards: Card[], notes: Note[]) => void,
) {
  const saved = useRef(onSaved);
  saved.current = onSaved;
  const done = useRef(false);
  const session = useSessionNow(cards, notes);
  useEffect(() => {
    if (done.current || !cards || !notes.size) return;
    done.current = true;
    void (async () => {
      // Without the pause switches nothing is released: a paused deck's cards must stay as they are.
      let settings;
      try { settings = await repo.ankiSkillSettings(); } catch { return; }
      // A Listening or Replying card starts only once this phone has something for it to ask.
      await loadUnitTalks();
      const plan = await inSlices(
        skillReleaseSteps({ cards, notes, paused: (deck) => skillsPausedIn(deck, settings), haveTalks: hasTalks, drills: drillRules(deckSettings, params), now: new Date(), dayStartsAtHour }),
        { wanted: session.open, onSlice: () => startPass('skill release') },
      );
      if (!plan) return;
      const { uncover, retired } = plan;
      reviewWrites.add(async () => {
        const now = new Date();
        const [release, hold, cover] = [plan.release, plan.hold, plan.cover].map(session.cards);
        // Each card as last written, so a later write starts from an earlier one's and the session gets the last.
        const written = new Map<string, Card>();
        const savedNotes: Note[] = [];
        const latest = (list: Card[]) => list.map((cd) => written.get(cd.id) ?? cd);
        const keep = (list: Card[]) => { for (const cd of list) written.set(cd.id, cd); };
        try {
          // The tag first, so a card the suspend below doesn't reach is still passed by from now on.
          const covering = [...cover, ...retired];
          for (const noteId of new Set(covering.map((cd) => cd.noteId))) {
            const n = session.note(noteId);
            if (n && !n.tags.includes(SKILL_COVERED_TAG)) savedNotes.push(await saveNote(repo, { id: n.id, deck: n.deck, model: n.model, fields: n.fields, tags: [...n.tags, SKILL_COVERED_TAG] }, now));
          }
          for (const noteId of new Set(uncover.map((cd) => cd.noteId))) {
            const n = session.note(noteId);
            if (n?.tags.includes(SKILL_COVERED_TAG)) savedNotes.push(await saveNote(repo, { id: n.id, deck: n.deck, model: n.model, fields: n.fields, tags: n.tags.filter((t) => t !== SKILL_COVERED_TAG) }, now));
          }
          const toSuspend = [...hold, ...cover.filter((cd) => !cd.suspended)];
          if (release.length) keep((await setCardStates(repo, release, (s) => ({ ...s, suspended: false }), now, dayStartsAtHour)).cards);
          if (toSuspend.length) keep((await setCardStates(repo, latest(toSuspend), (s) => ({ ...s, suspended: true }), now, dayStartsAtHour)).cards);
          for (const { days, cards: found } of plan.far) {
            const far = session.cards(found);
            if (far.length) keep((await setDueDates(repo, latest(far), { min: 0, max: days, forceReset: false }, now)).cards);
          }
        } finally {
          if (written.size || savedNotes.length) saved.current([...written.values()], savedNotes);
        }
      }).catch(() => undefined); // Nothing to show: what didn't happen is worked out again at the next session.
    })();
  }, [repo, cards, notes, deckSettings, dayStartsAtHour]);
}
