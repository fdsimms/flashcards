import { describe, expect, it } from 'vitest';
import { heldByAnswer, heldNow, type HoldInput } from '../../src/core/answerHolds';
import { makeCards } from '../../src/core/cards';
import { lookalikeIndex, seenEvents } from '../../src/core/lookalikes';
import { review, type RatingValue } from '../../src/core/scheduler';
import type { Card, DeckSettings, Note, ReviewLogEntry } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;

function random(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/**
 * Polish words in families that look alike (kotek, kotka, koty...), each with a reverse card, some
 * compounds of two of them in a deck that holds compounds, and the months, which wait in a series.
 */
function collection(seed: number) {
  const r = random(seed);
  const stems = ['kotek', 'domek', 'lasek', 'piesek', 'ptasze'];
  const words = stems.flatMap((s) => [s, `${s}a`, `${s}i`, `${s}iem`]);
  const months = ['styczeń', 'luty', 'marzec', 'kwiecień'];
  const notes: Note[] = [
    ...[...words, ...months].map((w, i) => ({ ...omniNote({ Entry: w, Meaning: `m${i}`, Language: 'Polish', GenerateReverse: 'y' }), id: `n${i}`, deck: 'Polski' })),
    ...[0, 1, 2].map((i) => ({ ...omniNote({ Entry: `${words[i * 4]} ${words[i * 4 + 4]}`, Meaning: `c${i}`, Language: 'Polish' }), id: `c${i}`, deck: 'Polski::Zestawy', tags: ['compound'] })),
  ];
  const cards: Card[] = notes.flatMap((n) => makeCards(n, NOW).map((c, k): Card => {
    const card = { ...c, id: `${n.id}-${k}` };
    if (n.id.startsWith('c') || months.includes(n.fields.Entry) || r() < 0.3) return card;
    const days = r() < 0.5 ? 2 : 12;
    return { ...card, sched: { ...card.sched, state: 2, reps: 3, stability: days, difficulty: 5, scheduledDays: days, lastReview: new Date(NOW.getTime() - 3 * 86400000).toISOString(), due: new Date(NOW.getTime() - 3600000).toISOString() } };
  }));
  return { notes, cards };
}

describe('heldByAnswer', () => {
  const settings = new Map<string, DeckSettings>([['Polski::Zestawy', { holdCompounds: true } as DeckSettings]]);
  it('holds exactly the cards a full count of the holds newly holds after the answer', () => {
    let checked = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = random(seed * 7 + 3);
      const { notes, cards: start } = collection(seed);
      const noteMap = new Map(notes.map((n) => [n.id, n]));
      const index = lookalikeIndex(notes);
      const noteOfCard = new Map(start.map((c) => [c.id, c.noteId]));
      const input = (events: ReviewLogEntry[], now: Date): HoldInput => ({
        notes: noteMap, deckOf: new Map(notes.map((n) => [n.id, n.deck])), index, events: seenEvents(events, noteOfCard, []), settings, now, dayStartsAtHour: H,
      });
      let cards = start;
      const log: ReviewLogEntry[] = [];
      let now = NOW;
      for (let turn = 0; turn < 30; turn++) {
        const before = heldNow(cards, input(log, now));
        const open = cards.filter((c) => !before.has(c.id) && !c.suspended);
        const cur = open[Math.floor(r() * open.length)];
        const rating = (1 + Math.floor(r() * 4)) as RatingValue;
        const res = review(cur.sched, rating, now, undefined, { dayStartsAtHour: H });
        const updated: Card = { ...cur, sched: res.sched };
        log.push({ cardId: cur.id, rating, reviewedAt: now.toISOString(), state: res.sched.state, due: res.sched.due, stability: res.sched.stability, difficulty: res.sched.difficulty });
        const holds = heldByAnswer(cur.noteId, cards, [updated], input(log, now));
        cards = cards.map((c) => (c.id === cur.id ? updated : c));
        const after = heldNow(cards, input(log, now));
        // What the session still has: every card the full count didn't hold before the answer, besides the one answered.
        for (const c of cards) {
          if (before.has(c.id) || c.id === cur.id) continue;
          expect(holds(c), `seed ${seed}, turn ${turn}, ${c.id} after ${cur.id} rated ${rating}`).toBe(after.has(c.id));
          if (after.has(c.id)) checked++;
        }
        now = new Date(now.getTime() + 10000);
      }
    }
    // Lookalikes, reverse cards and compounds were each newly held somewhere.
    expect(checked).toBeGreaterThan(20);
  });
  it("never holds a series' next word, which an answer only lets in", () => {
    const { notes, cards } = collection(1);
    const march = notes.find((n) => n.fields.Entry === 'marzec')!;
    const input: HoldInput = { notes: new Map(notes.map((n) => [n.id, n])), deckOf: new Map(), index: new Map(), events: [], settings, now: NOW, dayStartsAtHour: H };
    expect(heldNow(cards, input).has(`${march.id}-0`)).toBe(true);
    const january = cards.find((c) => c.noteId === notes.find((n) => n.fields.Entry === 'styczeń')!.id && c.kind === 'forward')!;
    const started: Card = { ...january, sched: review(january.sched, 3, NOW, undefined, { dayStartsAtHour: H }).sched };
    const before = heldNow(cards, input);
    const holds = heldByAnswer(january.noteId, cards, [started], input);
    expect(cards.filter((c) => !before.has(c.id) && holds(c))).toEqual([]);
    // And the full count agrees: February's word is let in, nothing newly held.
    const after = heldNow(cards.map((c) => (c.id === january.id ? started : c)), input);
    expect([...after].filter((id) => !before.has(id))).toEqual([]);
    expect(before.size).toBeGreaterThan(after.size);
  });
});
