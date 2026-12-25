import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answersFrom } from '../../src/core/stats';
import type { Card } from '../../src/core/types';
import { cardWeek, missThemes } from '../../src/core/week';

// The same vectors the MCP's weekly_review is tested against (server/mcp/tests/test_week.py).
const VECTORS = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'week-vectors.json'), 'utf8'));

describe('the week vectors the MCP shares', () => {
  it("counts the cards' week as the MCP does", () => {
    const v = VECTORS.cards;
    const cids = [...new Set<number>(v.revlog.map((r: { cid: number }) => r.cid))];
    const cards = cids.map((cid) => ({ id: `c${cid}`, ankiId: String(cid) }) as unknown as Card);
    const revlog = v.revlog.map((r: { cid: number; at: string; ease: number; type: number; ivl: number; lastIvl: number; time: number }) => ({
      id: new Date(r.at).getTime(), cid: r.cid, ease: r.ease, type: r.type, ivl: r.ivl, lastIvl: r.lastIvl, time: r.time,
    }));
    const week = cardWeek({ answers: answersFrom({ revlog, reviews: [], cards }), cardIds: new Set(v.language.map((cid: number) => `c${cid}`)), start: new Date(v.start), dayStartsAtHour: v.dayStartsAtHour });
    const { misses: _, ...counts } = week;
    expect(counts).toEqual(v.expected);
  });

  it('puts the misses under the names the MCP does', () => {
    const v = VECTORS.misses;
    expect(missThemes({ cards: new Map(Object.entries(v.cards)), forms: v.forms, grammar: v.grammar, journal: v.journal, situations: v.situations, sentences: v.sentences, talk: v.talk, replies: v.replies })).toEqual(v.expected);
  });
});
