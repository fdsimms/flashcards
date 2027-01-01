import { describe, expect, it } from 'vitest';
import type { Language } from '../../../src/reader/api';
import { FRIENDS } from '../../../src/reader/justTalk';
import { barLines, waysToSay } from '../../../src/reader/picture/barLines';
import type { Evening } from '../../../src/reader/picture/meeting';
import { newTab } from '../../../src/reader/picture/orders';
import { FACTS, LIKE_IDS, LIKES, makeStranger, type Fact, type Meeting } from '../../../src/reader/picture/strangers';

const LANGUAGES = Object.keys(FRIENDS) as Language[];
const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'singing', hates: 'spicy', shared: 'hates', drink: 'beer', snacks: [] };
const evening = (known: readonly Fact[], here = false): Evening => ({ known: new Set(known), recalled: {}, heard: [], here, told: {}, tab: newTab(PLOY) });
const before = evening([]), friend = evening(FACTS, true);
const said = (m: Meeting, fact: Fact, now: Evening) => waysToSay(m, fact, now, 'khrap').lines.map((l) => l.line);

describe('asking for what there is to find out', () => {
  it('has two ways for each, with the learner’s own polite word in Thai', () => {
    expect(waysToSay(PLOY, 'name', before, 'khrap')).toEqual({ lines: [{ line: 'คุณชื่ออะไรครับ', english: "What's your name?" }, { line: 'เรียกคุณว่าอะไรดีครับ', english: 'What should I call you?' }] });
    expect(waysToSay(PLOY, 'from', before, 'kha').lines[0]!.line).toBe('คุณเป็นคนที่ไหนคะ');
    expect(said(PLOY, 'loves', before)).toEqual(['เวลาว่างชอบทำอะไรครับ', 'มีงานอดิเรกไหมครับ']);
  });

  it('has one that goes with what it is', () => {
    const hates = (id: Meeting['hates']) => waysToSay({ ...PLOY, hates: id }, 'hates', before, 'khrap').lines[1]!.english;
    expect([hates('spicy'), hates('milk'), hates('snakes'), hates('dancing'), hates('rain')]).toEqual(["Is there anything you don't eat?", "Is there anything you don't drink?", 'What are you afraid of?', "What don't you like doing?", "What can't you stand?"]);
  });

  it('asks someone older the way a stranger their age is asked', () => {
    const older: Meeting = { ...PLOY, language: 'pl', name: 'Ewa', spelled: 'Ewa', face: 'plum' };
    expect(said(older, 'name', before)).toEqual(['Jak ma pani na imię?', 'Jak mam do pani mówić?']);
    expect(said({ ...older, gender: 'male', face: 'uncle' }, 'name', before)).toEqual(['Jak ma pan na imię?', 'Jak mam do pana mówić?']);
    expect(said({ ...older, face: 'mint' }, 'name', before)[0]).toBe('Jak masz na imię?');
    expect(said({ ...PLOY, language: 'de', face: 'plum' }, 'from', before)[0]).toBe('Woher kommen Sie?');
  });

  it('is there in every language, for anybody there can be', () => {
    for (const language of LANGUAGES) {
      const m = makeStranger(language);
      for (const face of [m.face]) for (const like of LIKE_IDS) for (const fact of FACTS) for (const now of [before, friend, evening([], true)]) {
        const kind = LIKES[like].can[0]!, { lines, ask } = waysToSay({ ...m, face, [kind]: like }, fact, now, 'kha');
        const all = [...lines, ...(ask ? [ask] : [])];
        expect(all.length).toBe(2);
        expect(new Set(all.map((l) => l.line)).size).toBe(2);
        for (const { line, english } of all) expect(line.trim() && english.trim() && !/undefined|[!]/.test(line), line).toBeTruthy();
        // What it is, is the learner's to remember.
        if (now.here) expect(lines[0]!.line).toContain('…');
      }
    }
  });
});

describe('telling the friend', () => {
  it('starts the line and leaves out what it is, with how to ask for it again', () => {
    expect(waysToSay(PLOY, 'loves', friend, 'khrap')).toEqual({ lines: [{ line: 'พลอยชอบ…ครับ', english: 'Ploy likes…' }], ask: { line: 'ขอโทษครับ ชอบอะไรนะครับ', english: 'Sorry, what is it you like again?' } });
    expect(said(PLOY, 'name', friend)).toEqual(['นี่…ครับ']);
  });

  it('asks as if for the first time where it was never told, and doesn’t give a name away', () => {
    const { lines, ask } = waysToSay(PLOY, 'work', evening(['from'], true), 'khrap');
    expect(ask!.english).toBe('What do you do?');
    expect(lines[0]).toEqual({ line: 'เขาเป็น…ครับ', english: 'She is…' });
  });

  it('goes with how many there are, where the language does', () => {
    const at = (m: Partial<Meeting>, fact: Fact, known: readonly Fact[] = FACTS) => barLines({ ...PLOY, ...m }, 'khrap').tell(fact, { known: new Set(known) }).line;
    const lucia = { language: 'es', name: 'Lucía', spelled: 'Lucía' } as const, nikos = { language: 'el', name: 'Nikos', spelled: 'Νίκος', gender: 'male' } as const;
    expect(at({ ...lucia, loves: 'cats' }, 'loves')).toBe('A Lucía le gustan…');
    expect(at({ ...lucia, loves: 'singing' }, 'loves', [])).toBe('A ella le gusta…');
    expect(at({ ...nikos, hates: 'mushrooms' }, 'hates')).toBe('Στον Νίκο δεν αρέσουν…');
    expect(at(nikos, 'from')).toBe('Ο Νίκος είναι από…');
    expect(at({ language: 'ja', name: 'Emi', spelled: 'えみ' }, 'work')).toBe('えみさんは…です。');
  });
});
