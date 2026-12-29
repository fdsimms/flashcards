import { isInDeck } from '../core/deckTree';
import { headword } from '../core/forms';
import { SKILL_TAG } from '../core/skillTag';
import { atOnce } from '../core/slices';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { fillersFor, frameSaying, type FrameSaying } from './frames';
import { courseUnitOf } from './courses';
import { framesOfPoint } from './grammarCards';
import { knownAmong } from './knownWords';
import { drillOfTags, fillerOf, fillersIn, knownIn, missingByCardSteps, pointWordsWanted, skillLanguageDeck, verbsIn, type FramesStep, type GrammarStep } from './skills';

type SlotCard = Pick<Card, 'id' | 'noteId' | 'suspended' | 'retired'> & { sched: Pick<Card['sched'], 'state' | 'scheduledDays'> };

/**
 * The notes whose new cards a waiting sentence frames or grammar card could use: words not studied yet that fit one of
 * the card's slots (`fillersFor`, the same test the card's own count makes), and the ones a grammar point's sentences
 * are said with (`pointWordsWanted`: ใน for อยู่ใน_). The queue puts them first with the
 * course's words, or with the skill words' share in a language with none waiting (`boostFor`), so a card waiting on
 * "5 more food words" gets them without the learner setting anything. In a language with a course they are the words of
 * one unit's cards at a time, the earliest that still has some to learn, since later lessons wait for that unit's anyway.
 * A card waits when `missingByCard` says so, the same answer Skill cards and Sentence frames show.
 */
export const slotWordsWanted = (notes: Iterable<Note>, cards: Iterable<SlotCard>): Set<string> => atOnce(slotWordsSteps(notes, cards));

/** `slotWordsWanted` a skill card, then a course unit, at a time (`inSlices`). */
export function* slotWordsSteps(notes: Iterable<Note>, cards: Iterable<SlotCard>): Generator<void, Set<string>> {
  const allNotes = [...notes];
  const allCards = [...cards];
  const byId = new Map(allNotes.map((n) => [n.id, n]));
  const slotCards = allCards.filter((c) => {
    if (c.retired) return false;
    const group = drillOfTags(byId.get(c.noteId)?.tags ?? [])?.step.group;
    return group === 'frames' || group === 'grammar';
  });
  const out = new Set<string>();
  if (!slotCards.length) return out;
  const known = knownIn(allNotes, allCards);
  const waiting = yield* missingByCardSteps(slotCards, byId, known, fillersIn(allNotes, allCards), verbsIn(allNotes, allCards));
  if (!waiting.size) return out;
  yield;

  // A word is wanted while nothing of it is started and it has a card to start: one new, not suspended and not retired.
  // A started word's reverse and listening cards don't make it known any sooner, and took the share from the words that would.
  const unstarted = new Set<string>();
  for (const c of allCards) if (c.sched.state === 0 && !c.suspended && !c.retired) unstarted.add(c.noteId);
  for (const c of allCards) if (c.sched.state !== 0) unstarted.delete(c.noteId);
  const candidates = allNotes.filter((n) => unstarted.has(n.id) && !n.tags.includes(SKILL_TAG));

  // The slots every waiting card asks for, by language deck and then by the course unit that teaches it (one no unit
  // teaches comes last), so each word is read once however many cards wait.
  interface Turn { sayings: FrameSaying[]; words: string[] }
  const wanted = new Map<string, { language: Language; turns: Map<number, Turn> }>();
  for (const c of slotCards) {
    if (!waiting.has(c.id)) continue;
    const n = byId.get(c.noteId)!;
    const drill = drillOfTags(n.tags)!;
    const deck = skillLanguageDeck(n.deck);
    const own = drill.step.group === 'grammar' ? pointWordsWanted(drill.step.id, drill.language, known(deck)) : [];
    // A lesson that waits for nothing but its own words has enough to put in the gaps already.
    const gaps = waiting.get(c.id)!.some((m) => !own.includes(m));
    const ids = !gaps ? [] : drill.step.group === 'grammar' ? framesOfPoint(drill.language, (drill.step as GrammarStep).point, false) : [(drill.step as FramesStep).frame];
    const found = wanted.get(deck) ?? { language: drill.language, turns: new Map() };
    const turn = courseUnitOf(drill.language, drill.step.id) ?? Number.MAX_SAFE_INTEGER;
    const asked = found.turns.get(turn) ?? { sayings: [], words: [] };
    for (const id of ids) { const s = frameSaying(drill.language, id); if (s && !s.pattern.names) asked.sayings.push(s); }
    asked.words.push(...own);
    found.turns.set(turn, asked);
    wanted.set(deck, found);
  }
  for (const [deck, { language, turns }] of wanted) {
    const words = candidates.filter((w) => isInDeck(w.deck, deck)).map((w) => ({ id: w.id, heads: [headword(w)], filler: fillerOf(w, language) }));
    // The earliest unit the deck still has words for, and no later one: with every waiting card asking at once, nearly
    // every word was wanted, and the first lesson's five verbs came no sooner than any others.
    for (const [, turn] of [...turns].sort(([a], [b]) => a - b)) {
      yield;
      const fit = words.filter(({ heads, filler }) => (filler && turn.sayings.some((s) => fillersFor([filler], s).length > 0)) || (turn.words.length > 0 && knownAmong(turn.words, heads).some(Boolean)));
      for (const w of fit) out.add(w.id);
      if (fit.length) break;
    }
  }
  return out;
}
