import { describe, expect, it } from 'vitest';
import { isTransitive, FRAME_THEMES, builtinFrames, linesFor, patternForms, replaceFrames, setSpeakerForms, speakerForms } from '../../src/tools/frames';
import { COURSES } from '../../src/tools/courses';
import { ROMAN_LANGUAGES } from '../../src/tools/userFrames';
import { CATEGORY_LABELS, FRAME_CATEGORIES, FRAME_PATTERNS, FRAMES, GAP, MIN_FILLERS, categoriesOf, categoryTag, drawFrameQuestion, firstSense, fillersFor, frameById, frameQuestionKey, englishOverride, KEEP_FILLERS, frameSaying, frameView, framesIn, reflexiveVerb, ENDINGS, pointOnlyFrameIds, withDerivedForms, PERSON_PRONOUNS, type FrameFiller } from '../../src/tools/frames';

const filler = (id: string, text: string, roman: string, meaning: string, ...categories: FrameFiller['categories']): FrameFiller => ({ id, text, roman, meaning, categories, noun: ['water', 'tea'].includes(meaning) ? 'mass' : 'count' });
const BANK = filler('1', 'ธนาคาร', 'thá-naa-khaan', 'bank', 'place');
const MARKET = filler('2', 'ตลาด', 'dtà-làat', 'market', 'place');
const KEY = filler('3', 'กุญแจ', 'gun-jaae', 'key', 'thing');

describe('the shared frames', () => {
  it('have unique ids and a slot in the English', () => {
    expect(new Set(FRAMES.map((f) => f.id)).size).toBe(FRAMES.length);
    for (const f of FRAMES) {
      expect(f.english, f.id).toContain('{}');
      expect(f.slot.length, f.id).toBeGreaterThan(0);
      for (const c of f.slot) expect(FRAME_CATEGORIES).toContain(c);
    }
  });
  it('label every category', () => {
    for (const c of FRAME_CATEGORIES) expect(CATEGORY_LABELS[c]).toBeTruthy();
  });
});

describe('the frame themes', () => {
  it('are unique, and every frame is in one that exists, and every theme has a frame', () => {
    const ids = FRAME_THEMES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FRAMES) expect(ids, f.id).toContain(f.theme);
    for (const id of ids) expect(FRAMES.some((f) => f.theme === id), id).toBe(true);
  });
});

describe('every language', () => {
  for (const [language, patterns] of Object.entries(FRAME_PATTERNS)) {
    it(`${language}: says only frames that exist, each with one gap and a romanization`, () => {
      for (const [id, p] of Object.entries(patterns!)) {
        expect(frameById(id), `${language} ${id}`).toBeTruthy();
        expect(p.text.split(GAP).length, `${language} ${id} text`).toBe(2);
        // The same gap in the same place, so the slot lines up under its romanization; a Latin-letter language has none.
        if (ROMAN_LANGUAGES.includes(language as never)) expect(p.roman?.split(GAP).length, `${language} ${id} roman`).toBe(2);
        else expect(p.roman, `${language} ${id}`).toBeUndefined();
        for (const c of p.slot ?? []) expect(FRAME_CATEGORIES).toContain(c);
        if (p.english) expect(p.english, `${language} ${id}`).toContain('{}');
      }
    });
  }
  it('Thai says every shared frame (the ones written only for a grammar point\'s card aside)', () => {
    const pointOnly = pointOnlyFrameIds();
    expect(pointOnly).toContain('not-want-to');
    expect(pointOnly).not.toContain('want-to');
    expect(framesIn('th').map((s) => s.frame.id)).toEqual(FRAMES.map((f) => f.id).filter((id) => !pointOnly.includes(id) || !!FRAME_PATTERNS.th?.[id]));
  });
});

describe('Speaking about yourself', () => {
  it('leaves a sentence said of yourself out until a choice is made, then says it with that form', () => {
    expect(speakerForms()).toBeNull();
    expect(frameSaying('pl', 'have-done')).toBeUndefined();
    setSpeakerForms('feminine');
    expect(frameSaying('pl', 'have-done')?.form).toBe('past · ja (f)');
    expect(frameSaying('pl', 'have-done')?.pattern.text).toBe('Już _');
    setSpeakerForms('masculine');
    expect(frameSaying('pl', 'have-done')?.form).toBe('past · ja (m)');
    // The owner's frames are put in from the given patterns, and said for the choice too.
    const { frames, patterns } = builtinFrames();
    replaceFrames(frames, patterns);
    expect(frameSaying('pl', 'have-done')?.form).toBe('past · ja (m)');
    setSpeakerForms(null);
    expect(frameSaying('pl', 'have-done')).toBeUndefined();
    expect(frameSaying('pl', 'he-has')?.form).toBe('past · on');
  });
});

describe('frameSaying', () => {
  it('uses the shared frame unless the language says otherwise', () => {
    expect(frameSaying('th', 'go-to')).toMatchObject({ english: 'I want to go to the {}.', kind: 'statement', slot: ['place'] });
  });
  it('lets a language change the kind: Thai asks for a drink with a request, which takes ค่ะ', () => {
    expect(frameSaying('th', 'can-i-have')?.kind).toBe('statement');
  });
  it('is undefined for a frame the language lacks, or one that does not exist', () => {
    expect(frameSaying('pl', 'opens')).toBeUndefined();
    expect(frameSaying('th', 'nope')).toBeUndefined();
  });
  it('applies a per-language override of what is asked and what fits', () => {
    const patterns = FRAME_PATTERNS as Record<string, Record<string, unknown>>;
    patterns.xx = { 'go-to': { text: 'X_', roman: 'x _', english: 'Take me to {}.', slot: ['activity'], kind: 'question' } };
    try {
      expect(frameSaying('xx' as never, 'go-to')).toMatchObject({ english: 'Take me to {}.', slot: ['activity'], kind: 'question' });
    } finally { delete patterns.xx; }
  });
});

describe('drawFrameQuestion', () => {
  it('draws only a word that fits the slot', () => {
    for (let i = 0; i < 30; i++) expect(drawFrameQuestion('th', 'go-to', [BANK, KEY, MARKET])?.filler.categories).toContain('place');
  });
  it('is never the previous word again', () => {
    const prev = { frame: 'go-to', filler: BANK };
    for (let i = 0; i < 30; i++) expect(drawFrameQuestion('th', 'go-to', [BANK, MARKET], prev)?.filler.id).toBe('2');
  });
  it('is undefined when no word fits', () => {
    expect(drawFrameQuestion('th', 'go-to', [KEY])).toBeUndefined();
    expect(drawFrameQuestion('th', 'nope', [BANK])).toBeUndefined();
  });
  it('keys a question by frame and word', () => {
    expect(frameQuestionKey({ frame: 'go-to', filler: BANK })).toBe('go-to:1');
  });
  it('needs a few words, so a round can come without repeating', () => {
    expect(MIN_FILLERS).toBeGreaterThanOrEqual(3);
  });
});

describe('frameView', () => {
  const q = { frame: 'go-to', filler: BANK };
  it('puts the word in the slot, in the language and romanized', () => {
    const v = frameView('th', q)!;
    expect(v.english).toBe('I want to go to the bank.');
    expect(v).toMatchObject({ before: 'อยากไป', slot: 'ธนาคาร', after: 'ครับ', text: 'อยากไปธนาคารครับ' });
    expect(v.roman).toEqual({ before: 'yàak bpai ', slot: 'thá-naa-khaan', after: ' khráp' });
  });
  it('puts the ending the learner chose after the sentence, by whether it is a question', () => {
    expect(frameView('th', q, 'khrap')?.text).toBe('อยากไปธนาคารครับ');
    expect(frameView('th', q, 'kha')?.text).toBe('อยากไปธนาคารค่ะ');
    expect(frameView('th', { frame: 'where-is', filler: BANK }, 'kha')?.text).toBe('ธนาคารอยู่ที่ไหนคะ');
    expect(frameView('th', { frame: 'can-i-have', filler: filler('9', 'น้ำ', 'náam', 'water', 'food') }, 'kha')?.text).toBe('ขอน้ำหน่อยค่ะ');
    expect(frameView('th', { frame: 'where-is', filler: BANK }, 'kha')?.roman?.after).toBe(' yùu thîi-nǎi khá');
  });
  it("counts a Thai word with its classifier, a number before it and นี้ or นั้น after it, and says a noun that is its own classifier once", () => {
    const coffee: FrameFiller = { ...filler('c', 'กาแฟ', 'gaa-faae', 'coffee', 'food'), classifier: { text: 'แก้ว', roman: 'gâaeo' } };
    const two = frameView('th', { frame: 'two-of', filler: coffee }, 'khrap')!;
    expect([two.english, two.text, two.roman?.slot]).toEqual(['Two coffees, please.', 'ขอกาแฟสองแก้วครับ', 'gaa-faae sǎawng gâaeo']);
    const shirt: FrameFiller = { ...filler('s', 'เสื้อ', 'sûea', 'shirt', 'thing'), classifier: { text: 'ตัว', roman: 'dtua' } };
    const take = frameView('th', { frame: 'take-this', filler: shirt }, 'khrap')!;
    expect([take.text, take.roman?.slot]).toEqual(['เอาเสื้อตัวนี้ครับ', 'sûea dtua níi']);
    expect(frameView('th', { frame: 'how-much-that', filler: shirt }, 'khrap')!.text).toBe('เสื้อตัวนั้นเท่าไหร่ครับ');
    const person: FrameFiller = { ...filler('p', 'คน', 'khon', 'person', 'thing'), classifier: { text: 'คน', roman: 'khon' } };
    expect(frameView('th', { frame: 'two-of', filler: person }, 'khrap')!.text).toBe('ขอสองคนครับ');
    expect(frameView('th', { frame: 'take-this', filler: person }, 'khrap')!.roman?.slot).toBe('khon níi');
    // Only a word with a classifier can be counted.
    expect(fillersFor([coffee, filler('t', 'ชา', 'chaa', 'tea', 'food')], frameSaying('th', 'two-of')!).map((f) => f.id)).toEqual(['c']);
  });
  it('doubles a Thai word to soften it', () => {
    const slow = filler('s', 'ช้า', 'cháa', 'slow', 'quality');
    const v = frameView('th', { frame: 'x-please', filler: slow }, 'khrap')!;
    expect([v.english, v.text, v.roman?.slot]).toEqual(['Slower, please.', 'ช้าๆหน่อยครับ', 'cháa cháa']);
  });
  it('is undefined for a frame the language lacks', () => {
    expect(frameView('pl', { ...q, frame: 'opens' })).toBeUndefined();
  });
});

describe('polite endings', () => {
  it('are ครับ unless the learner chose ค่ะ in Settings, Audio lessons', () => {
    expect(frameView('th', { frame: 'go-to', filler: BANK })?.text).toBe('อยากไปธนาคารครับ');
    expect(frameView('th', { frame: 'go-to', filler: BANK }, 'kha')?.text).toBe('อยากไปธนาคารค่ะ');
  });
  it('are only for a language that has them', () => {
    expect(ENDINGS.pl).toBeUndefined();
  });
});

describe('English wording', () => {
  const OPEN = { id: '5', text: 'เปิด', roman: 'bpə̀ət', meaning: 'to open', categories: ['action' as const] };
  it('asks an action without its "to", and a note can give its own phrase in place of the meaning and article', () => {
    expect(frameView('th', { frame: 'help', filler: OPEN })?.english).toBe('Can you open for me?');
    expect(frameView('th', { frame: 'help', filler: { ...OPEN, english: 'open it' } })?.english).toBe('Can you open it for me?');
    expect(frameView('th', { frame: 'can-i-have', filler: { ...BANK, english: 'some water' } })?.english).toBe('Can I have some water?');
    expect(frameView('th', { frame: 'do-you-have', filler: { ...BANK, english: 'water' } })?.english).toBe('Do you have water?');
  });
  it('keeps a verb\'s parenthetical from splitting it from its object', () => {
    const verb = (meaning: string, transitive: boolean) => ({ id: 'v', text: 'x', meaning, categories: ['action' as const], transitive });
    const english = (frame: string, meaning: string, transitive = true) => frameView('fr', { frame, filler: verb(meaning, transitive) })?.english;
    expect(english('need-to', 'to hang (up)')).toBe('I need to hang it up.');
    expect(english('need-to', 'to hang (up)', false)).toBe('I need to hang up.');
    expect(english('need-to', 'to spend (money)')).toBe('I need to spend it (money).');
    expect(english('he-did', 'to spend (money)')).toBe('He spent it (money).');
    expect(english('need-to', 'to spend (money)', false)).toBe('I need to spend (money).');
  });
  it('leaves out a note about the word, which no sentence says', () => {
    const english = (meaning: string, transitive = false) => frameView('fr', { frame: 'need-to', filler: { id: 'v', text: 'x', meaning, categories: ['action'], transitive } })?.english;
    expect(english('to manage (more common word); to succeed at', true)).toBe('I need to manage it.');
    expect(english('1. to land (intransitive, with sein) 2. to land (transitive, with haben)')).toBe('I need to land.');
    expect(english('to eat (polite)')).toBe('I need to eat.');
    expect(english('to play (like children)')).toBe('I need to play (like children).');
  });
  it('puts the object of a phrasal verb before its particle', () => {
    const verb = (meaning: string) => ({ id: 'v', text: 'x', meaning, categories: ['action' as const], transitive: true });
    const english = (frame: string, meaning: string) => frameView('fr', { frame, filler: verb(meaning) })?.english;
    expect(english('need-to', 'to cut out')).toBe('I need to cut it out.');
    expect(english('he-used-to', 'to pick up')).toBe('He used to pick it up.');
    expect(english('he-did', 'to cut out')).toBe('He cut it out.');
    expect(english('need-to', 'to delete')).toBe('I need to delete it.');
    expect(english('need-to', 'to hand in')).toBe('I need to hand it in.');
    expect(english('need-to', 'to believe in')).toBe('I need to believe in it.');
  });
  it('says "it" for a verb whose meaning says something is the object', () => {
    const english = (meaning: string, transitive = true) => frameView('fr', { frame: 'need-to', filler: { id: 'v', text: 'x', meaning, categories: ['action'], transitive } })?.english;
    expect(english('to lift something')).toBe('I need to lift it.');
    expect(english('to lower (something)')).toBe('I need to lower it.');
    expect(english('to bring (a thing)')).toBe('I need to bring it.');
    expect(english('to pick up something')).toBe('I need to pick it up.');
    expect(english('to put something on')).toBe('I need to put it on.');
    expect(english('to lift something', false)).toBe('I need to lift something.');
  });
  it('says "him" for a verb whose object is a person', () => {
    const verb = (meaning: string) => ({ id: 'v', text: 'x', meaning, categories: ['action' as const], transitive: true });
    const english = (frame: string, meaning: string) => frameView('fr', { frame, filler: verb(meaning) })?.english;
    expect(english('he-will', 'to bring (a person)')).toBe("He'll bring him.");
    expect(english('need-to', 'to pick up (someone)')).toBe('I need to pick him up.');
    expect(english('he-will', 'to take (someone) along; to take (someone) somewhere')).toBe("He'll take him along.");
    expect(english('need-to', 'to give someone a ride')).toBe('I need to give him a ride.');
    expect(english('need-to', 'to drop (hope in someone/something)')).toBe('I need to drop it (hope in someone/something).');
  });
  it("says whose something is of whoever does it", () => {
    const brush = { id: 'v', text: '歯を磨く', meaning: 'to brush your teeth', categories: ['action' as const], forms: Object.fromEntries(patternForms('ja').map((label) => [label, { text: 'x' }])) };
    const english = (frame: string) => frameView('ja', { frame, filler: brush })?.english;
    expect(english('will-do')).toBe("I'll brush my teeth.");
    expect(english('make-him')).toBe("I'll make him brush his teeth.");
    expect(english('shall-we')).toBe('Shall we brush our teeth?');
    expect(english('should')).toBe('You should brush your teeth.');
  });
  it("uses the language's word for a person where its word for \"it\" is for things", () => {
    const answer = (language: 'de' | 'pl' | 'nb' | 'fr' | 'ru', frame: string, meaning: string) =>
      frameView(language, { frame, filler: { id: 'v', text: 'x', meaning, categories: ['action' as const], transitive: true } })?.text;
    expect(answer('de', 'need-to', 'to bring (a person)')).toBe('Ich muss ihn x');
    expect(answer('pl', 'need-to', 'to bring (a person)')).toBe('Muszę go x');
    expect(answer('nb', 'need-to', 'to bring (a person)')).toBe('Jeg må x ham');
    expect(answer('fr', 'need-to', 'to bring (a person)')).toBe('Je dois le x');
    expect(answer('ru', 'dont', 'to bring (a person)')).toBe('Не x его!');
    expect(answer('de', 'need-to', 'to bring')).toBe('Ich muss es x');
  });
  it('has a word to swap for a person in every sentence with an object', () => {
    for (const [language, { it: thing }] of Object.entries(PERSON_PRONOUNS)) {
      const sentences = Object.values(builtinFrames().patterns[language as 'de'] ?? {}).flatMap((p) => p.withObject?.text ?? []);
      expect(sentences.length).toBeGreaterThan(0);
      for (const text of sentences) expect(text.split(/[^\p{L}]+/u).filter((w) => w.toLowerCase() === thing)).toHaveLength(1);
    }
  });
  it('takes only the words a pattern names, where it names them', () => {
    const time = (text: string, meaning: string, gender: 'm' | 'f'): FrameFiller => ({ id: text, text, meaning, categories: ['time'], noun: 'name', gender, forms: { 'accusative · singular': { text: text.replace(/а$/, 'у') } } });
    const words = [time('среда', 'Wednesday', 'f'), time('вторник', 'Tuesday', 'm'), time('весна', 'spring', 'f')];
    expect(fillersFor(words, frameSaying('ru', 'last')!).map((f) => frameView('ru', { frame: 'last', filler: f })?.text)).toEqual(['В прошлую среду', 'В прошлый вторник']);
  });
  it('gives a sentence with its own "it" only a verb that takes one', () => {
    const verb = (meaning: string, more: Partial<FrameFiller> = {}): FrameFiller => ({ id: meaning, text: 'x', meaning, categories: ['action'], ...more });
    const words = [verb('to open', { english: 'open it' }), verb('to choose', { transitive: true }), verb('to look for', { transitive: true }), verb('to wait'), verb('to park', { english: 'park here' }), verb('to help (someone)', { transitive: true })];
    const saying = frameSaying('th', 'for-you')!;
    expect(fillersFor(words, saying).map((f) => frameView('th', { frame: 'for-you', filler: f })?.english)).toEqual(["I'll open it for you.", "I'll choose it for you.", "I'll look for it for you."]);
  });
  it('says what was done to the speaker without another object', () => {
    const got = (meaning: string, more: Partial<FrameFiller>) => frameView('th', { frame: 'got', filler: { id: 'v', text: 'x', meaning, categories: ['action'], ...more } })?.english;
    expect(got('to push', { english: 'push it' })).toBe('I got pushed.');
    expect(got('to call; to be named', { transitive: true })).toBe('I got called.');
  });
  it('says whose something is with the word that agrees with it', () => {
    const mine = (frame: string, text: string, meaning: string, gender: 'm' | 'f' | 'n', noun: FrameFiller['noun'] = 'count') => {
      const [filler] = fillersFor([{ id: text, text, meaning, gender, noun, categories: ['person'] }], frameSaying('pl', frame)!);
      const view = filler && frameView('pl', { frame, filler });
      return view && [view.text, view.english];
    };
    expect(mine('this-is-my', 'brat', 'brother', 'm')).toEqual(['To jest mój brat', 'This is my brother.']);
    expect(mine('this-is-your', 'siostra', 'sister', 'f')).toEqual(['To jest twoja siostra', 'This is your sister.']);
    expect(mine('this-is-our', 'dziecko', 'child', 'n')).toEqual(['To jest nasze dziecko', 'This is our child.']);
    expect(mine('this-is-my', 'rodzice', 'parents', 'm', 'plural')).toBeUndefined();
  });
  it('asks what a verb is done to without another object', () => {
    const asked = (meaning: string, more: Partial<FrameFiller>) => frameView('th', { frame: 'what-will', filler: { id: 'v', text: 'ดู', meaning, categories: ['action'], ...more } });
    expect(asked('to watch', { english: 'watch it' })).toMatchObject({ english: 'What are you going to watch?', text: expect.stringContaining('จะดูอะไร') });
    expect(asked('to look for', { transitive: true })?.english).toBe('What are you going to look for?');
  });
  it('keeps the preposition of a verb that has its object after it', () => {
    const need = (meaning: string, transitive: boolean) => frameView('fr', { frame: 'need-to', filler: { id: 'v', text: 'x', meaning, categories: ['action'], transitive } })?.english;
    expect(need('to look for', true)).toBe('I need to look for it.');
    expect(need('to wait for', false)).toBe('I need to wait.');
  });
  it('says "last" in the answer wherever the English does', () => {
    const since = (text: string, meaning: string, noun: FrameFiller['noun']) => frameView('th', { frame: 'since', filler: { id: 't', text, roman: 'x', meaning, categories: ['time'], noun } }, 'khrap');
    expect(since('อาทิตย์', 'week', 'count')).toMatchObject({ english: 'Since last week.', text: 'ตั้งแต่อาทิตย์ที่แล้วครับ' });
    expect(since('วันจันทร์', 'Monday', 'name')).toMatchObject({ english: 'Since Monday.', text: 'ตั้งแต่วันจันทร์ครับ' });
    const { last: _last, ...pattern } = frameSaying('th', 'since')!.pattern;
    const week: FrameFiller = { id: 'w', text: 'อาทิตย์', meaning: 'week', categories: ['time'], noun: 'count' };
    expect(fillersFor([week], frameSaying('th', 'since')!)).toEqual([week]);
    expect(fillersFor([week], { ...frameSaying('th', 'since')!, pattern })).toEqual([]);
  });
  it('reads a phrase from a note tag', () => {
    expect(englishOverride(['cat::food', 'eng::some_water'])).toBe('some water');
    expect(englishOverride(['cat::food', 'eng::'])).toBeUndefined();
    expect(englishOverride([])).toBeUndefined();
  });
  it('says "need" in everyday Thai, as "I want" in English, and the help frame with a verb in the slot', () => {
    expect(frameSaying('th', 'need')).toMatchObject({ english: 'I want the {}.', kind: 'statement' });
    expect(frameView('th', { frame: 'need', filler: BANK })?.text).toBe('อยากได้ธนาคารครับ');
    expect(frameSaying('th', 'help')).toMatchObject({ english: 'Can you {} for me?', slot: ['action'], kind: 'statement' });
    expect(frameView('th', { frame: 'help', filler: OPEN })).toMatchObject({ text: 'ช่วยเปิดหน่อยครับ' });
    // A request takes ค่ะ for a woman, like a statement, and not คะ.
    expect(frameView('th', { frame: 'help', filler: OPEN }, 'kha')?.text).toBe('ช่วยเปิดหน่อยค่ะ');
  });
});

describe('the frames added from the deck\'s own phrases', () => {
  const word = (id: string, text: string, roman: string, meaning: string, category: 'place' | 'thing' | 'food' | 'activity' | 'action' | 'person' | 'quality') => ({ id, text, roman, meaning, categories: [category], noun: ['water', 'rice'].includes(meaning) ? 'mass' as const : 'count' as const });
  const MOTHER = word('m', 'แม่', 'mâae', 'mother', 'person');
  const HOT = word('h', 'ร้อน', 'ráawn', 'hot', 'quality');
  const WATER = word('w', 'น้ำ', 'náam', 'water', 'food');
  it('puts the slot in the middle of a pattern and the ending after it', () => {
    expect(frameView('th', { frame: 'not-anymore', filler: HOT })).toMatchObject({ english: "It's not hot anymore.", before: 'ไม่', slot: 'ร้อน', after: 'แล้วครับ', text: 'ไม่ร้อนแล้วครับ' });
    expect(frameView('th', { frame: 'not-anymore', filler: HOT })?.roman).toEqual({ before: 'mâi ', slot: 'ráawn', after: ' láaeo khráp' });
    expect(frameView('th', { frame: 'is-it', filler: HOT }, 'kha')?.text).toBe('ร้อนไหมคะ');
  });
  it('asks about people, places, food and things', () => {
    expect(frameView('th', { frame: 'miss', filler: MOTHER })).toMatchObject({ english: 'I miss my mother.', text: 'คิดถึงแม่ครับ' });
    expect(frameView('th', { frame: 'visit', filler: MOTHER })?.text).toBe('ไปหาแม่ครับ');
    expect(frameView('th', { frame: 'worried', filler: MOTHER })?.text).toBe('เป็นห่วงแม่ครับ');
    expect(frameView('th', { frame: 'allergic', filler: WATER })).toMatchObject({ english: "I'm allergic to water.", text: 'แพ้น้ำครับ' });
    expect(frameView('th', { frame: 'without', filler: WATER })?.english).toBe('No water, please.');
    expect(frameView('th', { frame: 'what-kinds', filler: WATER })?.text).toBe('มีน้ำอะไรบ้างครับ');
    expect(frameView('th', { frame: 'dont-have', filler: WATER })?.english).toBe("We don't have any water.");
    expect(frameView('th', { frame: 'opens', filler: BANK })).toMatchObject({ english: 'What time does the bank open?', text: 'ธนาคารเปิดกี่โมงครับ' });
    expect(frameView('th', { frame: 'closes', filler: BANK })?.text).toBe('ธนาคารปิดกี่โมงครับ');
  });
  it('asks "could you" with a bare verb, or the word\'s own phrase', () => {
    const wait = word('w2', 'รอ', 'raaw', 'to wait for', 'action');
    expect(frameView('th', { frame: 'could-you', filler: wait })).toMatchObject({ english: 'Could you wait?', text: 'รอหน่อยได้ไหมครับ' });
    expect(frameView('th', { frame: 'could-you', filler: { ...wait, english: 'open it' } })?.english).toBe('Could you open it?');
    expect(frameView('th', { frame: 'could-you', filler: wait }, 'kha')?.text).toBe('รอหน่อยได้ไหมคะ');
  });
  it('takes person and quality words, and no frame mixes them up', () => {
    expect(categoriesOf(['cat::person', 'cat::quality'])).toEqual(['person', 'quality']);
    const slots = (id: string) => frameSaying('th', id)?.slot;
    expect(slots('miss')).toEqual(['person']);
    expect(slots('is-it')).toEqual(['quality']);
    expect(slots('could-you')).toEqual(['action']);
  });
  it('asks how someone feels with a feeling word only, never a quality', () => {
    const tired = { id: 't', text: 'เหนื่อย', roman: 'nùeai', meaning: 'tired', categories: ['feeling' as const] };
    expect(categoriesOf(['cat::feeling'])).toEqual(['feeling']);
    expect(fillersFor([HOT, tired], frameSaying('th', 'feel')!)).toEqual([tired]);
    expect(fillersFor([HOT, tired], frameSaying('th', 'is-it')!)).toEqual([HOT]);
    // Asked only whether there are enough, it stops at that many that fit, not at that many words.
    expect(fillersFor([HOT, tired, { ...tired, id: 'tired-2' }], frameSaying('th', 'feel')!, 1)).toEqual([tired]);
    expect(frameView('th', { frame: 'no-longer', filler: tired })).toMatchObject({ english: "I'm not tired anymore.", text: 'ไม่เหนื่อยแล้วครับ' });
    expect(frameView('th', { frame: 'are-you', filler: tired }, 'kha')?.text).toBe('เหนื่อยไหมคะ');
  });
  it('thanks someone for a verb in its -ing form', () => {
    const wait = word('w3', 'รอ', 'raaw', 'to wait for', 'action');
    expect(frameView('th', { frame: 'thanks-for', filler: wait })).toMatchObject({ english: 'Thank you for waiting.', text: 'ขอบคุณที่รอครับ' });
  });
});

describe('the time, done-yet and call-in-thai frames', () => {
  const word = (id: string, text: string, roman: string, meaning: string, category: 'time' | 'task' | 'action' | 'thing') => ({ id, text, roman, meaning, categories: [category], noun: ['water', 'rice'].includes(meaning) ? 'mass' as const : 'count' as const });
  it('says "last ___" with a unit of time', () => {
    expect(frameView('th', { frame: 'last', filler: word('y', 'ปี', 'bpii', 'year', 'time') })).toMatchObject({ english: 'Last year.', before: '', slot: 'ปี', text: 'ปีที่แล้วครับ' });
    expect(frameView('th', { frame: 'last', filler: word('t', 'ครั้ง', 'khráng', 'time', 'time') })?.english).toBe('Last time.');
  });
  it('asks "have you ___ yet?" with the verb as a past participle', () => {
    const view = (meaning: string, category: 'task' | 'action' = 'task', english?: string) => frameView('th', { frame: 'done-yet', filler: { ...word('v', 'กิน', 'gin', meaning, category), ...(english ? { english } : {}) } });
    expect(view('to eat')?.english).toBe('Have you eaten yet?');
    expect(view('to pay')?.english).toBe('Have you paid yet?');
    expect(view('to arrive; to reach')?.english).toBe('Have you arrived yet?');
    expect(view('to wake up')?.english).toBe('Have you woken up yet?');
    expect(view('to wait for', 'action')?.english).toBe('Have you waited yet?');
    // A note's own phrase is used, with its first verb as a participle.
    expect(view('to open', 'action', 'open it')?.english).toBe('Have you opened it yet?');
    expect(view('to eat')).toMatchObject({ text: 'กินหรือยังครับ', roman: { before: '', slot: 'gin', after: ' rǔue-yang khráp' } });
    expect(frameView('th', { frame: 'done-yet', filler: word('v', 'กิน', 'gin', 'to eat', 'task') }, 'kha')?.text).toBe('กินหรือยังคะ');
  });
  it('asks "what do you call the ___ in Thai?" with any word in the slot', () => {
    expect(frameView('th', { frame: 'call-in-thai', filler: word('b', 'ขวด', 'khùat', 'bottle', 'thing') })).toMatchObject({ english: 'What do you call the bottle in Thai?', text: 'ภาษาไทยเรียกขวดว่าอะไรครับ' });
  });
  it('takes only the kinds of word each frame means', () => {
    expect(frameSaying('th', 'last')?.slot).toEqual(['time']);
    expect(frameSaying('th', 'done-yet')).toMatchObject({ slot: ['task', 'action'], inflect: 'participle', verb: true });
    expect(categoriesOf(['cat::time', 'cat::task'])).toEqual(['time', 'task']);
  });
});

describe('Japanese frames', () => {
  const bank = { id: 'b', text: '銀行', roman: 'ぎんこう', meaning: 'bank', categories: ['place' as const], noun: 'count' as const };
  it('puts the word in the slot with the particle after it, and its reading under it, with no polite ending to add', () => {
    const v = frameView('ja', { frame: 'go-to', filler: bank })!;
    expect(v).toMatchObject({ english: 'I want to go to the bank.', before: '', slot: '銀行', after: 'に行きたいです', text: '銀行に行きたいです' });
    expect(v.roman).toEqual({ before: '', slot: 'ぎんこう', after: 'にいきたいです' });
    expect(frameView('ja', { frame: 'where-is', filler: bank }, 'kha')?.text).toBe('銀行はどこですか');
    expect(frameView('ja', { frame: 'without', filler: { ...bank, text: 'ネギ', roman: 'ねぎ', meaning: 'green onion', categories: ['food' as const] } })?.text).toBe('ネギ抜きでお願いします');
  });
  it('says a frame that needs a conjugated slot only by asking for that form, and takes the English override', () => {
    expect(framesIn('ja').map((f) => f.frame.id)).not.toContain('help');
    for (const id of ['could-you', 'done-yet', 'please-do', 'should', 'want-to']) expect(frameSaying('ja', id)?.form, id).toBeTruthy();
    expect(framesIn('ja').length).toBeGreaterThan(15);
    expect(frameView('ja', { frame: 'need', filler: bank })?.english).toBe('I want the bank.');
  });
});

describe('review fixes', () => {
  it('reads tags without regard to case, as Anki does, keeping the case of an English phrase', () => {
    expect(categoriesOf(['Cat::Place', 'CAT::food', 'cat::none'])).toEqual(['place', 'food']);
    expect(englishOverride(['Eng::New_York'])).toBe('New York');
  });
  it('treats a "$&" in a meaning as text, not a replacement pattern', () => {
    expect(frameView('th', { frame: 'go-to', filler: { ...BANK, meaning: 'cost $& more' } })?.english).toBe('I want to go to the cost $& more.');
    expect(frameView('th', { frame: 'go-to', filler: { ...BANK, english: 'the $& place' } })?.english).toBe('I want to go to the $& place.');
  });
  it('asks a verb bare in the help frame, without its "to" or a hanging preposition, and keeps "to" in the like frame', () => {
    const wait = { id: '7', text: 'รอ', roman: 'raaw', meaning: 'to wait for', categories: ['action' as const] };
    expect(frameView('th', { frame: 'help', filler: wait })?.english).toBe('Can you wait for me?');
    // A word that is both an activity and an action: "to" stays where the frame does not take actions.
    const swim = { id: '8', text: 'ว่ายน้ำ', roman: 'wâai-náam', meaning: 'to swim', categories: ['activity' as const, 'action' as const] };
    expect(frameView('th', { frame: 'like', filler: swim })?.english).toBe('I like to swim.');
    expect(frameView('th', { frame: 'help', filler: swim })?.english).toBe('Can you swim for me?');
  });
  it('splits a meaning only outside parentheses and never returns just a note', () => {
    expect(firstSense('bank (the kind, financial)')).toBe('bank (the kind, financial)');
    expect(firstSense('(finance) bank, shore')).toBe('bank');
    expect(firstSense('(rare)')).toBe('(rare)');
  });
  it('shows a word with no transliteration as written in the romanization line', () => {
    const plain = { id: '9', text: 'ธนาคาร', meaning: 'bank', categories: ['place' as const], noun: 'count' as const };
    expect(frameView('th', { frame: 'where-is', filler: plain })?.roman?.slot).toBe('ธนาคาร');
  });
  it('lets a running card keep going on fewer words than release needs, but not fewer than a round', () => {
    expect(KEEP_FILLERS).toBeGreaterThanOrEqual(3);
    expect(KEEP_FILLERS).toBeLessThan(MIN_FILLERS);
  });
});

describe('categories', () => {
  it('are read from a note tags', () => {
    expect(categoriesOf(['skill', categoryTag('place'), 'cat::food', 'cat::unknown'])).toEqual(['place', 'food']);
  });
  it('first sense', () => {
    expect(firstSense('bank; to bank')).toBe('bank');
    expect(firstSense('(finance) bank, shore')).toBe('bank');
    expect(firstSense('coffee shop')).toBe('coffee shop');
  });
  it('takes the first item of a numbered meaning, so "1." is not read as the verb', () => {
    expect(firstSense('1. to shop 2. to act.')).toBe('to shop');
    expect(firstSense('1) bank 2) shore')).toBe('bank');
    expect(firstSense('1.5 liters')).toBe('1.5 liters');
  });
});

describe('the Grammar words frames', () => {
  const word = (id: string, text: string, meaning: string, cat: 'action' | 'quality', forms?: FrameFiller['forms']): FrameFiller => ({ id, text, roman: `r-${text}`, meaning, categories: [cat], ...(forms ? { forms } : {}) });

  it('puts the slot word in the form its English needs', () => {
    expect(frameView('th', { frame: 'right-now', filler: word('1', 'กิน', 'to eat', 'action') })?.english).toBe("I'm eating right now.");
    expect(frameView('th', { frame: 'still', filler: word('1', 'รอ', 'to wait', 'action') })?.english).toBe("I'm still waiting.");
    expect(frameView('th', { frame: 'just', filler: word('1', 'กิน', 'to eat', 'action') })?.english).toBe("I've just eaten.");
    expect(frameView('th', { frame: 'more', filler: word('2', 'ใหญ่', 'big', 'quality') })?.english).toBe("It's bigger.");
    expect(frameView('th', { frame: 'most', filler: word('2', 'แพง', 'expensive', 'quality') })?.english).toBe("It's the most expensive.");
  });

  it('names a Russian or Polish verb\'s aspect, which the English does not show', () => {
    const buy = { ...word('1', 'kupić', 'to buy', 'action', { 'past · on': { text: 'kupił' } }), aspect: 'perfective' as const };
    expect(frameView('pl', { frame: 'he-did', filler: buy })?.aspect).toBe('perfective');
    expect(frameView('pl', { frame: 'he-did', filler: { ...buy, aspect: undefined } })?.aspect).toBeUndefined();
    expect(frameView('fr', { frame: 'he-did', filler: buy })?.aspect).toBeUndefined();
  });

  it('shows the form of a Japanese verb the pattern asks for, with its reading', () => {
    const eat = word('1', '食べる', 'to eat', 'action', { 'te-form · plain': { text: '食べて', roman: 'たべて' }, 'past · plain': { text: '食べた', roman: 'たべた' } });
    const view = frameView('ja', { frame: 'right-now', filler: eat })!;
    expect(view.text).toBe('食べています');
    expect(view.roman).toEqual({ before: '', slot: 'たべて', after: 'います' });
    expect(frameView('ja', { frame: 'just', filler: eat })?.text).toBe('食べたばかりです');
    expect(frameView('ja', { frame: 'planning', filler: eat })?.text).toBe('食べるつもりです');
  });

  it('makes the negative and past of たい from the form the note has', () => {
    const wanted = new Set(['desire · negative', 'desire · past']);
    const forms = withDerivedForms({ 'desire · plain': { text: '食べたい', roman: 'たべたい' } }, wanted);
    expect(forms?.['desire · negative']).toEqual({ text: '食べたくない', roman: 'たべたくない' });
    expect(forms?.['desire · past']).toEqual({ text: '食べたかった', roman: 'たべたかった' });
    const eat = word('1', '食べる', 'to eat', 'action', forms);
    expect(frameView('ja', { frame: 'not-want-to', filler: eat })).toMatchObject({ english: "I don't want to eat.", text: '食べたくないです' });
    expect(frameView('ja', { frame: 'wanted-to', filler: eat })).toMatchObject({ english: 'I wanted to eat.', text: '食べたかったです' });
    // Nothing is made up for a word without the form, or one a caller didn't ask for.
    expect(withDerivedForms({ 'te-form · plain': { text: '食べて' } }, wanted)).toEqual({ 'te-form · plain': { text: '食べて' } });
    expect(withDerivedForms({ 'desire · plain': { text: '食べたい' } }, new Set())).toEqual({ 'desire · plain': { text: '食べたい' } });
  });
  it('makes the stem of a Japanese verb, where one is used by itself', () => {
    const wanted = new Set(['polite · stem', 'negative · stem']);
    const made = (present: string, negative: string) => withDerivedForms({ 'polite · present': { text: present }, 'negative · plain': { text: negative } }, wanted);
    expect(made('使います', '使わない')).toMatchObject({ 'polite · stem': { text: '使い' }, 'negative · stem': { text: '使わ' } });
    // 運転の仕方 and 薬の飲み方, never 運転し方 or 薬を飲み方, though both can be "must".
    for (const [present, negative, stem] of [['運転します', '運転しない', '運転し'], ['薬を飲みます', '薬を飲まない', '薬を飲ま']]) {
      expect(made(present, negative)?.['polite · stem'], present).toBeUndefined();
      expect(made(present, negative)?.['negative · stem'], present).toEqual({ text: stem });
    }
  });
  it('makes what a Japanese describing word is before a noun and before すぎます', () => {
    const wanted = new Set(['before a noun · plain', 'adjective · stem']);
    const high = withDerivedForms({ 'polite · present': { text: '高いです', roman: 'たかいです' }, 'negative · plain': { text: '高くない', roman: 'たかくない' } }, wanted);
    expect(high).toMatchObject({ 'before a noun · plain': { text: '高い', roman: 'たかい' }, 'adjective · stem': { text: '高', roman: 'たか' } });
    // A な adjective's own line stays, and いい goes by よくない.
    const quiet = withDerivedForms({ 'before a noun · plain': { text: '静かな' }, 'polite · present': { text: '静かです' }, 'negative · plain': { text: '静かじゃない' } }, wanted);
    expect(quiet).toMatchObject({ 'before a noun · plain': { text: '静かな' }, 'adjective · stem': { text: '静か' } });
    expect(withDerivedForms({ 'negative · plain': { text: 'よくない' } }, wanted)?.['adjective · stem']).toEqual({ text: 'よ' });
    expect(linesFor('polite · stem')).toEqual(['polite · stem', 'polite · present', 'negative · plain']);
    expect(linesFor('past · plain')).toEqual(['past · plain']);
  });
  it('takes no verb where Japanese puts a particle straight after a noun', () => {
    // 旅行が好きです, but 旅行するのが好きです.
    const fitting = (id: string, words: FrameFiller[]) => fillersFor(words, frameSaying('ja', id)!).map((f) => f.id);
    const trip: FrameFiller = { id: '旅行', text: '旅行', meaning: 'trip', categories: ['activity'], noun: 'count' };
    const travel: FrameFiller = { id: '旅行する', text: '旅行する', meaning: 'to travel', categories: ['activity'] };
    for (const id of ['like', 'dont-like', 'hate', 'sick-of', 'interested-in', 'hooked-on']) expect(fitting(id, [trip, travel]), id).not.toContain('旅行する');
    expect(fitting('interested-in', [trip, travel])).toEqual(['旅行']);
    expect(fitting('like-to', [trip, { ...travel, forms: Object.fromEntries(patternForms('ja').map((label) => [label, { text: '旅行する' }])) }])).toEqual(['旅行する']);
  });
  it('offers a sentence for things no animal, which Japanese says is there with another verb', () => {
    const there = frameSaying('ja', 'do-you-have')!;
    const thing = (id: string, meaning: string): FrameFiller => ({ id, text: id, meaning, categories: ['thing'], noun: 'count' });
    expect(fillersFor([thing('犬', 'dog'), thing('椅子', 'chair'), thing('鳥', 'bird (small)')], there).map((f) => f.id)).toEqual(['椅子']);
  });
  it('offers a pattern only the words that have the form it asks for', () => {
    const plain = word('1', '食べる', 'to eat', 'action');
    const withTe = word('2', '読む', 'to read', 'action', { 'te-form · plain': { text: '読んで', roman: 'よんで' } });
    const ja = frameSaying('ja', 'right-now')!;
    expect(fillersFor([plain, withTe], ja).map((f) => f.id)).toEqual(['2']);
    expect(fillersFor([plain, withTe], frameSaying('ja', 'planning')!).map((f) => f.id)).toEqual(['1', '2']);
  });
  it("offers a Polish pattern that takes one aspect only the verbs tagged with it, and asks each in its own sentence", () => {
    const past = { 'past · on': { text: '' } };
    const czytac: FrameFiller = { id: 'i', text: 'czytać', meaning: 'to read', categories: ['action'], aspect: 'imperfective', forms: { 'past · on': { text: 'czytał' } } };
    const przyjechac: FrameFiller = { id: 'p', text: 'przyjechać', meaning: 'to arrive', categories: ['task'], aspect: 'perfective', forms: { 'past · on': { text: 'przyjechał' } } };
    const untagged: FrameFiller = { id: 'u', text: 'gotować', meaning: 'to cook', categories: ['action'], forms: past };
    const ids = (frame: string) => fillersFor([czytac, przyjechac, untagged], frameSaying('pl', frame)!).map((f) => f.id);
    expect(ids('he-will')).toEqual(['i']);
    expect(ids('was-doing')).toEqual(['i']);
    expect(ids('he-did')).toEqual(['p']);
    expect(ids('he-has')).toEqual(['i', 'p', 'u']);
    expect(frameView('pl', { frame: 'he-will', filler: czytac })).toMatchObject({ english: "He'll be reading.", text: 'On będzie czytać' });
    expect(frameView('pl', { frame: 'he-did', filler: przyjechac })).toMatchObject({ english: 'He finally arrived.', text: 'On w końcu przyjechał' });
  });
});

describe('the frames for languages written in Latin letters', () => {
  const eat: FrameFiller = { id: '1', text: 'comer', meaning: 'to eat', categories: ['action'] };
  it('puts the verb after the helper, with the English in the form its sentence needs', () => {
    expect(frameView('es', { frame: 'can', filler: eat })?.text).toBe('Puedo comer');
    expect(frameView('es', { frame: 'just', filler: eat })?.english).toBe("I've just eaten.");
    expect(frameView('es', { frame: 'want-to', filler: eat })?.english).toBe('I want to eat.');
    expect(frameView('de', { frame: 'need-to', filler: { ...eat, text: 'essen' } })?.text).toBe('Ich muss essen');
  });
  it('writes only frames that exist, in languages that have them, and none that need a conjugated verb', () => {
    for (const language of ['es', 'fr', 'de', 'pl', 'nb'] as const) {
      expect(framesIn(language).length, language).toBeGreaterThanOrEqual(4);
      // One that asks for the form from the verb's Forms field (Nie mów!, ¡No fumes!) needs no conjugating here, and French's "Je suis en train de _" takes the infinitive.
      for (const id of ['dont', 'right-now', 'still', 'before', 'myself'].filter((f) => !(language === 'fr' && f === 'right-now'))) if (!frameSaying(language, id)?.form) expect(frameSaying(language, id), `${language} ${id}`).toBeUndefined();
    }
  });
});

describe('words a pattern leaves out', () => {
  it('are countries and cities where the sentence is for going on foot or has an article', () => {
    const place = (text: string, meaning: string, noun: 'name' | 'count'): FrameFiller => ({ id: text, text, meaning, categories: ['place'], noun, gender: 'm', forms: { 'genitive · singular': { text: `${text}a` } } });
    const fits = (language: 'pl' | 'es' | 'fr' | 'de', frame: string, f: FrameFiller) => fillersFor([f], frameSaying(language, frame)!).length === 1;
    for (const frame of ['go-to', 'get-to']) {
      expect(fits('pl', frame, place('Kraków', 'Krakow', 'name')), frame).toBe(false);
      expect(fits('pl', frame, place('sklep', 'shop', 'count')), frame).toBe(true);
    }
    expect(fits('pl', 'im-from', place('Kraków', 'Krakow', 'name'))).toBe(true);
    expect(fits('pl', 'how-long', place('Kraków', 'Krakow', 'name'))).toBe(true);
    for (const language of ['es', 'fr', 'de'] as const) {
      expect(fits(language, 'favorite', place('Berlin', 'Berlin', 'name')), language).toBe(false);
      expect(fits(language, 'favorite', place('park', 'park', 'count')), language).toBe(true);
    }
  });

  it('keeps a Japanese motion verb out of the in-progress patterns only', () => {
    const forms = { 'te-form · plain': { text: '行って', roman: 'いって' }, 'past · plain': { text: '行った', roman: 'いった' } };
    const go: FrameFiller = { id: '1', text: '行く', roman: 'いく', meaning: 'to go', categories: ['action'], forms };
    const eat: FrameFiller = { id: '2', text: '食べる', roman: 'たべる', meaning: 'to eat', english: 'eat it', categories: ['action'], forms };
    for (const frame of ['right-now', 'still']) expect(fillersFor([go, eat], frameSaying('ja', frame)!).map((f) => f.id)).toEqual(['2']);
    for (const frame of ['planning', 'just', 'before']) expect(fillersFor([go, eat], frameSaying('ja', frame)!).map((f) => f.id)).toEqual(['1', '2']);
  });

  it('keeps a reflexive verb out of a sentence whose helper verb would need its pronoun', () => {
    for (const text of ['se souvenir de', "s'habituer à", 'sich erholen', 'desplomarse', 'inmiscuirse en', 'irse']) expect(reflexiveVerb(text)).toBe(true);
    // Norwegian's seg stays with the participle (har skyndet seg), and these only look alike.
    for (const text of ['skynde seg', 'parler', 'sehen', 'serrer', 'sichern']) expect(reflexiveVerb(text)).toBe(false);
    const verb = (id: string, text: string, meaning: string, forms: Record<string, { text: string }>): FrameFiller => ({ id, text, meaning, categories: ['task'], forms });
    const fr = frameSaying('fr', 'he-did')!;
    const words = [verb('1', 'manger', 'to eat', { 'perfect · participle': { text: 'mangé' } }), verb('2', 'se réveiller', 'to wake up', { 'perfect · participle': { text: 'réveillé' } })];
    expect(fillersFor(words.map((w) => ({ ...w, categories: [...fr.slot] })), fr).map((f) => f.id)).toEqual(['1']);
  });

  it("keeps a verb its language can't say alone out of every sentence, as French aller needs a place", () => {
    const verb = (text: string, meaning: string): FrameFiller => ({ id: text, text, meaning, categories: ['action', 'activity', 'task'] });
    for (const frame of ['want-to', 'need-to', 'going-to', 'one-must']) expect(fillersFor([verb('aller', 'to go'), verb('penser', 'to think'), verb('partir', 'to leave')], frameSaying('fr', frame)!).map((f) => f.id), frame).toEqual(['partir']);
    expect(fillersFor([verb('ir', 'to go')], frameSaying('es', 'want-to')!)).toHaveLength(1);
  });

  it("shows a pattern's own words whole, one that starts like an article included", () => {
    const italy = frameSaying('fr', 'been-to')!.pattern.names!.find((n) => n.text === 'en Italie')!;
    const filler: FrameFiller = { id: 'i', meaning: italy.english!, noun: 'name', categories: ['place'], ...italy };
    expect(frameView('fr', { frame: 'been-to', filler })?.text).toBe('Tu es déjà allé en Italie ?');
  });
});

describe('a sentence said of nobody in particular', () => {
  const verb = (text: string, meaning: string): FrameFiller => ({ id: text, text, meaning, categories: ['action', 'activity', 'task'] });

  it('keeps the se of a Spanish verb, where one about the learner says me', () => {
    expect(frameView('es', { frame: 'one-must', filler: verb('levantarse', 'to get up') })?.text).toBe('Hay que levantarse');
    expect(frameView('es', { frame: 'want-to', filler: verb('levantarse', 'to get up') })?.text).toBe('Quiero levantarme');
  });

  it("takes no verb with se where it has a se already", () => {
    const words = [verb('dormir', 'to sleep'), verb('dormirse', 'to fall asleep')];
    expect(fillersFor(words, frameSaying('es', 'can-here')!).map((f) => f.text)).toEqual(['dormir']);
  });
});

describe('a sentence about more than one', () => {
  const thing = (text: string, meaning: string, gender: 'm' | 'f', noun: FrameFiller['noun'] = 'count', plural?: string): FrameFiller => ({ id: text, text, meaning, gender, noun, categories: ['food', 'thing'], ...(plural ? { forms: { plural: { text: plural } } } : {}) });

  it("says a Spanish noun's plural with the article for its gender, and leaves out one that has none", () => {
    const words = [thing('manzana', 'apple', 'f', 'count', 'manzanas'), thing('limón', 'lime', 'm', 'count', 'limones'), thing('leche', 'milk', 'f', 'mass')];
    expect(fillersFor(words, frameSaying('es', 'like-many')!).map((f) => f.text)).toEqual(['manzana', 'limón']);
    expect(frameView('es', { frame: 'like-many', filler: words[0] })).toMatchObject({ text: 'Me gustan mucho las manzanas', english: 'I like apples a lot.' });
    expect(frameView('es', { frame: 'these-are', filler: words[1] })).toMatchObject({ text: 'Son limones', english: 'These are limes.' });
  });

  it("takes only the nouns its English counts the same way", () => {
    const words = [thing('manzana', 'apple', 'f', 'count', 'manzanas'), thing('leche', 'milk', 'f', 'mass')];
    expect(fillersFor(words, frameSaying('es', 'there-is-no')!).map((f) => f.text)).toEqual(['leche']);
  });
});

describe('a frame whose words agree with its word', () => {
  const word = (text: string, gender: FrameFiller['gender'], meaning = 'coffee', roman?: string): FrameFiller => ({ id: text, text, meaning, categories: ['food'], noun: 'mass', ...(gender ? { gender } : {}), ...(roman ? { roman } : {}) });
  const saying = (language: 'es' | 'fr' | 'de' | 'el' | 'nb') => frameSaying(language, 'favorite')!;

  it('takes only a word with a gender it has a sentence for', () => {
    const words = [word('café', 'm'), word('pizza', 'f'), word('agua', undefined), word('x', 'n')];
    expect(fillersFor(words, saying('es')).map((w) => w.text)).toEqual(['café', 'pizza']);
    expect(fillersFor(words, saying('de')).map((w) => w.text)).toEqual(['café', 'pizza', 'x']);
    // Norwegian's sentence agrees with nothing, so any word of the kind fits that has the form it is said with.
    expect(fillersFor(words.map((w) => ({ ...w, forms: { 'definite · singular': { text: `${w.text}en` } } })), saying('nb'))).toHaveLength(4);
  });

  it("says the sentence for the word's gender, with its article and not the Entry's", () => {
    expect(frameView('es', { frame: 'favorite', filler: word('café', 'm') })?.text).toBe('El café es mi favorito');
    expect(frameView('es', { frame: 'favorite', filler: word('la pizza', 'f', 'pizza') })?.text).toBe('La pizza es mi favorita');
    expect(frameView('de', { frame: 'favorite', filler: word('Brot', 'n', 'bread') })?.text).toBe('Das Brot ist mein Favorit');
    expect(frameView('el', { frame: 'favorite', filler: word('σοκολάτα', 'f', 'chocolate', 'sokoláta') })?.roman).toEqual({ before: 'I ', slot: 'sokoláta', after: ' íne i agapiméni mou' });
  });

  it("says a Norwegian feminine's words as for a masculine one where its ending is -en", () => {
    const thing = (text: string, gender: 'm' | 'f' | 'n', the: string): FrameFiller => ({ id: text, text, meaning: 'phone', categories: ['thing'], noun: 'count', gender, forms: { 'definite · singular': { text: the } } });
    const mine = (filler: FrameFiller) => frameView('nb', { frame: 'this-is-my', filler })?.text;
    expect(mine(thing('bok', 'f', 'boken'))).toBe('Dette er boken min');
    expect(mine(thing('jente', 'f', 'jenta'))).toBe('Dette er jenta mi');
    expect(mine(thing('bil', 'm', 'bilen'))).toBe('Dette er bilen min');
    expect(mine(thing('hus', 'n', 'huset'))).toBe('Dette er huset mitt');
    expect(frameView('nb', { frame: 'have-a-new', filler: thing('bok', 'f', 'boken') })?.text).toBe('Jeg har ei ny bok');
  });

  it("puts a Norwegian verb's own words around who does it", () => {
    const verb = (text: string, form: string, meaning: string): FrameFiller => ({ id: text, text, meaning, categories: ['action'], forms: { 'present · jeg': { text: form } } });
    expect(frameView('nb', { frame: 'right-now', filler: verb('stå opp', 'står opp', 'to get up') })?.text).toBe('Nå står jeg opp');
    expect(frameView('nb', { frame: 'first', filler: verb('legge seg', 'legger seg', 'to go to bed') })?.text).toBe('Først legger jeg meg');
    expect(frameView('nb', { frame: 'might', filler: verb('legge seg', 'legger seg', 'to go to bed') })?.text).toBe('Jeg skal kanskje legge meg');
  });

  it("drops French le and la's vowel before a vowel or an h", () => {
    expect(frameView('fr', { frame: 'favorite', filler: word('eau', 'f', 'water') })?.text).toBe("L'eau est ma préférée");
    expect(frameView('fr', { frame: 'favorite', filler: word('fromage', 'm', 'cheese') })?.text).toBe('Le fromage est mon préféré');
  });

  it("drops French de's vowel before a verb that starts with one", () => {
    const verb = (text: string): FrameFiller => ({ id: text, text, meaning: text, categories: ['action'] });
    expect(frameView('fr', { frame: 'just', filler: verb('arriver') })?.text).toBe("Je viens d'arriver");
    expect(frameView('fr', { frame: 'might', filler: verb('être') })?.text).toBe('Je pourrais être');
    expect(frameView('fr', { frame: 'risk', filler: verb('être') })?.text).toBe("Je risque d'être");
    expect(frameView('fr', { frame: 'risk', filler: { ...verb('être'), meaning: 'to be late' } })?.english).toBe('I risk being late.');
    expect(frameView('fr', { frame: 'just', filler: verb('partir') })?.text).toBe('Je viens de partir');
  });

  it('drops the ν of Greek την in the sentence and in its romanized line', () => {
    const said = (text: string, roman: string) => { const v = frameView('el', { frame: 'ill-take-it', filler: word(text, 'f', 'bag', roman) })!; return [v.text, v.roman?.after]; };
    expect(said('τσάντα', 'tsánda')).toEqual(['Η τσάντα; Την παίρνω', '? Tin pérno']);
    const been = (text: string, meaning: string, form: string) => frameView('el', { frame: 'been-to', filler: { id: text, text, meaning, noun: 'name', gender: 'f', categories: ['place'], forms: { 'accusative · singular': { text: form } } } })?.text;
    expect(been('Γαλλία', 'France', 'Γαλλία')).toBe('Έχεις πάει ποτέ στη Γαλλία;');
    expect(been('Αθήνα', 'Athens', 'Αθήνα')).toBe('Έχεις πάει ποτέ στην Αθήνα;');
  });

  it("puts a Greek verb's form in once, with its particle or after the sentence's own, and the second accent before μου", () => {
    const see: FrameFiller = { id: 's', text: 'βλέπω', meaning: 'to see', categories: ['action'], transitive: true, forms: { 'subjunctive · εγώ': { text: 'να δω' }, 'past · εγώ': { text: 'είδα' } } };
    const wait: FrameFiller = { id: 'w', text: 'περιμένω', meaning: 'to wait', categories: ['action'], forms: { 'subjunctive · εγώ': { text: 'να περιμένω' } } };
    expect(frameView('el', { frame: 'want-to', filler: see })?.text).toBe('Θέλω να το δω');
    expect(frameView('el', { frame: 'want-to', filler: { ...see, meaning: 'to see (someone)' } })?.text).toBe('Θέλω να τον δω');
    expect(frameView('el', { frame: 'want-to', filler: wait })?.text).toBe('Θέλω να περιμένω');
    expect(frameView('el', { frame: 'i-did', filler: { ...see, meaning: 'to see (someone)' } })).toMatchObject({ text: 'Τον είδα', english: 'I saw him.' });
    expect(frameView('el', { frame: 'this-is-my', filler: { ...word('αυτοκίνητο', 'n', 'car'), categories: ['thing'], noun: 'count' } })?.text).toBe('Αυτό είναι το αυτοκίνητό μου');
  });

  it('describes a thing nobody has named with the Greek neuter, from the note', () => {
    const quality = (forms?: FrameFiller['forms']): FrameFiller => ({ id: 'q', text: 'ακριβός', meaning: 'expensive', categories: ['quality'], ...(forms ? { forms } : {}) });
    const words = [quality({ 'nominative · neuter': { text: 'ακριβό' } }), quality()];
    expect(fillersFor(words, frameSaying('el', 'so')!)).toHaveLength(1);
    expect(frameView('el', { frame: 'so', filler: words[0] })).toMatchObject({ text: 'Είναι τόσο ακριβό!', english: "It's so expensive!" });
  });

  it('starts the English with a capital when the word comes first', () => {
    expect(frameView('nb', { frame: 'favorite', filler: word('kaffe', 'm') })).toMatchObject({ english: 'Coffee is my favorite.', text: 'Kaffe er favoritten min' });
  });
});

describe('a verb that takes an object', () => {
  const perfect = (text: string) => ({ 'perfect · participle': { text } });
  const del: FrameFiller = { id: 'd', text: 'supprimer', meaning: 'to delete', categories: ['action'], transitive: true, forms: perfect('supprimé') };
  const wait: FrameFiller = { id: 'w', text: 'attendre', meaning: 'to wait', categories: ['action'], forms: perfect('attendu') };
  it('is said with "it" in English and the pronoun in French', () => {
    const v = frameView('fr', { frame: 'going-to', filler: del })!;
    expect(v.english).toBe("I'm going to delete it.");
    expect(v.text).toBe('Je vais le supprimer');
    expect(v.slot).toBe('supprimer');
  });
  it('elides le before a vowel', () => {
    const buy: FrameFiller = { id: 'b', text: 'acheter', meaning: 'to buy', categories: ['action'], transitive: true };
    expect(frameView('fr', { frame: 'can', filler: buy })!.text).toBe("Je peux l'acheter");
  });
  it('puts "it" after the verb in whatever form the frame needs', () => {
    expect(frameView('fr', { frame: 'just', filler: del })!.english).toBe("I've just deleted it.");
    expect(frameView('fr', { frame: 'going-to', filler: { ...del, english: 'delete the file' } })!.english).toBe("I'm going to delete the file.");
  });
  it('names the infinitive when the slot shows a form of the verb, and not when it shows the verb itself', () => {
    const comer: FrameFiller = { id: 'c', text: 'comer', meaning: 'to eat', categories: ['action'], forms: perfect('comido') };
    const v = frameView('es', { frame: 'i-have', filler: comer })!;
    expect(v.slot).toBe('comido');
    expect(v.infinitive).toBe('comer');
    expect(frameView('es', { frame: 'going-to', filler: comer })!.infinitive).toBeUndefined();
  });
  it('leaves a verb with no object as it was', () => {
    const v = frameView('fr', { frame: 'going-to', filler: wait })!;
    expect(v.english).toBe("I'm going to wait.");
    expect(v.text).toBe('Je vais attendre');
  });
  it('is not offered to a verb frame the language has no sentence with an object for', () => {
    expect(fillersFor([del, wait], frameSaying('fr', 'going-to')!).map((f) => f.id)).toEqual(['d', 'w']);
    // Greek's "Μπορώ να ... εδώ;" has no sentence with an object, so only the verb that takes none is offered.
    const greek = (id: string, transitive: boolean): FrameFiller => ({ id, text: 'x', meaning: 'to read', categories: ['action'], forms: { 'subjunctive · εγώ': { text: 'να x' } }, ...(transitive ? { transitive } : {}) });
    expect(fillersFor([greek('t', true), greek('i', false)], frameSaying('el', 'can-i-here')!).map((f) => f.id)).toEqual(['i']);
  });
  it('is said with its pronoun where each language puts it', () => {
    const say = (language: Parameters<typeof frameView>[0], frame: string, text: string, form?: string) =>
      frameView(language, { frame, filler: { id: 'x', text, meaning: 'to delete', categories: ['action'], transitive: true, ...(form ? { forms: { 'perfect · participle': { text: form } } } : {}) } })!.text;
    expect(say('es', 'going-to', 'borrar')).toBe('Voy a borrarlo');
    expect(say('de', 'can', 'löschen')).toBe('Ich kann es löschen');
    expect(say('de', 'i-have', 'löschen', 'gelöscht')).toBe('Ich habe es gelöscht');
    expect(say('nb', 'going-to', 'slette')).toBe('Jeg skal slette det');
    expect(say('pl', 'need-to', 'usunąć')).toBe('Muszę to usunąć');
    expect(say('fr', 'he-did', 'supprimer', 'supprimé')).toBe("Il l'a supprimé");
  });
  it('is read from the note\'s trans tag, whatever its case', () => {
    expect(isTransitive(['cat::action', 'Trans'])).toBe(true);
    expect(isTransitive(['cat::action'])).toBe(false);
  });
});

describe('introducing yourself', () => {
  const place = (text: string, genitive: string, meaning: string, noun: 'name' | 'count' = 'name'): FrameFiller => ({ id: text, text, meaning, categories: ['place'], noun, forms: { 'genitive · singular': { text: genitive } } });
  const PLACES = [place('Polska', 'Polski', 'Poland'), place('Szwecja', 'Szwecji', 'Sweden'), place('bank', 'banku', 'bank', 'count')];
  const view = (language: 'pl' | 'th' | 'ru', frame: string, filler: FrameFiller) => frameView(language, { frame, filler })!;

  it('says a job with "a" or "an", from words of the pattern\'s own', () => {
    const jobs = fillersFor([], frameSaying('ru', 'work-as')!);
    expect(jobs.slice(0, 3).map((job) => [view('ru', 'work-as', job).english, view('ru', 'work-as', job).text])).toEqual([
      ['I work as a doctor.', 'Я работаю врачом'], ['I work as a teacher.', 'Я работаю учителем'], ['I work as an engineer.', 'Я работаю инженером'],
    ]);
  });

  it('says a name with names of its own, whatever the deck has', () => {
    const names = fillersFor(PLACES, frameSaying('pl', 'my-name-is')!);
    expect(names.length).toBeGreaterThanOrEqual(MIN_FILLERS);
    expect(fillersFor([], frameSaying('pl', 'my-name-is')!)).toEqual(names);
    expect(view('pl', 'my-name-is', names[0])).toMatchObject({ english: 'My name is Anna Nowak.', text: 'Nazywam się Anna Nowak' });
    const [mali] = fillersFor([], frameSaying('th', 'my-name-is')!);
    expect(view('th', 'my-name-is', mali)).toMatchObject({ english: 'My name is Mali.', text: 'ชื่อมาลีครับ', roman: { before: 'chûue ', slot: 'maa-lii', after: ' khráp' } });
  });

  it('is from a country or a city, never a bank, in the genitive and with ze where Polish says it', () => {
    const saying = frameSaying('pl', 'im-from')!;
    expect(fillersFor(PLACES, saying).map((f) => f.text)).toEqual(['Polska', 'Szwecja']);
    expect(view('pl', 'im-from', PLACES[0])).toMatchObject({ english: "I'm from Poland.", text: 'Jestem z Polski' });
    expect(view('pl', 'im-from', PLACES[1]).text).toBe('Jestem ze Szwecji');
  });

  it('is in Unit 1 of every course, each of which promises it', () => {
    for (const [language, units] of Object.entries(COURSES)) {
      expect(units[0].goal, language).toMatch(/where you're from/);
      expect(units[0].frames, language).toEqual(expect.arrayContaining(['my-name-is', 'im-from']));
    }
  });
});

describe('Spanish sentences', () => {
  const word = (text: string, meaning: string, categories: FrameFiller['categories'], forms: Record<string, string> = {}, over: Partial<FrameFiller> = {}): FrameFiller =>
    ({ id: text, text, meaning, categories, forms: Object.fromEntries(Object.entries(forms).map(([k, v]) => [k, { text: v }])), ...over });
  it('open with a capital after ¿ too', () => {
    expect(frameView('es', { frame: 'do-you-often', filler: word('nadar', 'to swim', ['action'], { 'present · tú': 'nadas' }) })!.text).toBe('¿Nadas mucho?');
  });
  it("compare good and bad with a word of their own, so más isn't put before them", () => {
    const words = [word('bueno', 'good', ['quality']), word('caro', 'expensive', ['quality']), word('alto', 'tall', ['quality'])];
    for (const [id, one] of [['more', 'alto'], ['most', 'caro']]) {
      const fit = fillersFor(words, frameSaying('es', id)!).map((f) => f.text);
      expect(fit, id).toContain(one);
      expect(fit, id).not.toContain('bueno');
    }
  });
  it('leave out a reflexive verb that takes an object, whose two pronouns no pattern can place', () => {
    const words = [word('probarse', 'to try on', ['action'], {}, { transitive: true }), word('comprar', 'to buy', ['action'], {}, { transitive: true }), word('levantarse', 'to get up', ['action'])];
    expect(fillersFor(words, frameSaying('es', 'want-to')!).map((f) => f.text)).toEqual(['comprar', 'levantarse']);
  });
});
