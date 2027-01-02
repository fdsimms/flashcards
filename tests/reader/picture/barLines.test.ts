import { describe, expect, it } from 'vitest';
import type { Language } from '../../../src/reader/api';
import { FRIENDS } from '../../../src/reader/justTalk';
import { waysToSay } from '../../../src/reader/picture/barLines';
import { FACTS, LIKE_IDS, LIKES, makeStranger, type Fact, type Meeting } from '../../../src/reader/picture/strangers';

const LANGUAGES = Object.keys(FRIENDS) as Language[];
const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'singing', hates: 'spicy', shared: 'hates', drink: 'beer', snacks: [] };
const said = (m: Meeting, fact: Fact) => waysToSay(m, fact, 'khrap').map((l) => l.line);

describe('asking for what there is to find out', () => {
  it('has two ways for each, with the learner’s own polite word in Thai', () => {
    expect(waysToSay(PLOY, 'name', 'khrap')).toEqual([{ line: 'คุณชื่ออะไรครับ', english: "What's your name?" }, { line: 'เรียกคุณว่าอะไรดีครับ', english: 'What should I call you?' }]);
    expect(waysToSay(PLOY, 'from', 'kha')[0]!.line).toBe('คุณเป็นคนที่ไหนคะ');
    expect(said(PLOY, 'loves')).toEqual(['เวลาว่างชอบทำอะไรครับ', 'มีงานอดิเรกไหมครับ']);
  });

  it('has one that goes with what it is', () => {
    const hates = (id: Meeting['hates']) => waysToSay({ ...PLOY, hates: id }, 'hates', 'khrap')[1]!.english;
    expect([hates('spicy'), hates('milk'), hates('snakes'), hates('dancing'), hates('rain')]).toEqual(["Is there anything you don't eat?", "Is there anything you don't drink?", 'What are you afraid of?', "What don't you like doing?", "What can't you stand?"]);
  });

  it('asks someone older the way a stranger their age is asked', () => {
    const older: Meeting = { ...PLOY, language: 'pl', name: 'Ewa', spelled: 'Ewa', face: 'plum' };
    expect(said(older, 'name')).toEqual(['Jak ma pani na imię?', 'Jak mam do pani mówić?']);
    expect(said({ ...older, gender: 'male', face: 'uncle' }, 'name')).toEqual(['Jak ma pan na imię?', 'Jak mam do pana mówić?']);
    expect(said({ ...older, face: 'mint' }, 'name')[0]).toBe('Jak masz na imię?');
    expect(said({ ...PLOY, language: 'de', face: 'plum' }, 'from')[0]).toBe('Woher kommen Sie?');
  });

  it('is there in every language, for anybody there can be', () => {
    for (const language of LANGUAGES) {
      const m = makeStranger(language);
      for (const like of LIKE_IDS) for (const fact of FACTS) {
        const kind = LIKES[like].can[0]!, all = waysToSay({ ...m, [kind]: like }, fact, 'kha');
        expect(all.length).toBe(2);
        expect(new Set(all.map((l) => l.line)).size).toBe(2);
        for (const { line, english } of all) expect(line.trim() && english.trim() && !/undefined|[!]/.test(line), line).toBeTruthy();
      }
    }
  });
});
