import { describe, expect, it } from 'vitest';
import { autoplayFor, canRecordYourself, cardKindsFor, isSilentLanguage, playbackFor, renderCard, speechLangFor } from '../../src/core/cards';
import type { Note } from '../../src/core/types';
import { omniNote } from '../support/fixtures';

describe('cards', () => {
  it('gates reverse/audio cards on the Generate* fields', () => {
    expect(cardKindsFor(omniNote())).toEqual(['forward']);
    expect(cardKindsFor(omniNote({ GenerateReverse: 'y' }))).toEqual(['forward', 'reverse']);
    // As Anki's {{#GenerateReverse}} and {{^SuppressFrontCard}} read them: anything in the field
    // turns it on, "no" and "0" included; only an empty one (or a bare <br>) is off.
    expect(cardKindsFor(omniNote({ GenerateReverse: 'no' }))).toEqual(['forward', 'reverse']);
    expect(cardKindsFor(omniNote({ GenerateReverse: '<br>', SuppressFrontCard: '0' }))).toEqual([]);
    expect(cardKindsFor(omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }))).toEqual(['forward', 'reverse', 'audio']);
    expect(cardKindsFor(omniNote({ SuppressFrontCard: 'y', GenerateAudioCard: 'y' }))).toEqual(['audio']);
  });
  it('renders forward front as the entry and speaks it in the right language', () => {
    const r = renderCard(omniNote(), 'forward');
    expect(r.front.blocks[0].text).toBe('หนังสือ');
    expect(r.front.speak).toBe('หนังสือ');
    expect(r.speechLang).toBe('th-TH');
    expect(r.back.blocks.map((b) => b.text)).toContain('book');
  });
  it('keeps bold, italic and underline in a Mnemonic or Notes for the card to draw', () => {
    const back = renderCard(omniNote({ Mnemonic: 'a <b>bold</b> idea', Notes: 'plain' }), 'forward').back.blocks;
    const mnemonic = back.find((b) => b.field === 'Mnemonic')!;
    expect(mnemonic.text).toBe('a bold idea');
    expect(mnemonic.html).toBe('a <b>bold</b> idea');
    expect(back.find((b) => b.field === 'Notes')!.html).toBeUndefined();
  });
  it('says on the front when the card asks for a counter, and only then', () => {
    const counter = renderCard(omniNote({ Entry: '年', Language: 'japanese', PartOfSpeech: 'classifier' }), 'forward');
    expect(counter.front.blocks.map((b) => b.text)).toEqual(['年', 'Counter word']);
    expect(renderCard(omniNote({ PartOfSpeech: 'noun' }), 'forward').front.blocks).toHaveLength(1);
  });
  it('says it on the reverse front too, without naming the word', () => {
    const note = omniNote({ Entry: '年', Language: 'japanese', Meaning: 'year', PartOfSpeech: 'classifier' });
    expect(renderCard(note, 'reverse').front.blocks.map((b) => b.text)).toEqual(['year', 'Counter word']);
    expect(renderCard(omniNote({ Meaning: 'year', PartOfSpeech: 'noun' }), 'reverse').front.blocks.map((b) => b.text)).toEqual(['year']);
  });
  it('asks a noun\'s article and plural on the reverse card, and gives them with the word', () => {
    const r = renderCard(omniNote({ Entry: 'Tisch', Language: 'german', Meaning: 'table', PartOfSpeech: 'noun', Gender: 'm', Plural: 'Tische' }), 'reverse');
    expect(r.front.blocks.map((b) => b.text)).toEqual(['table', 'Article: a ___\nPlural: ___s']);
    expect(r.front.blocks[1]).toMatchObject({ role: 'asks', rows: [{ label: 'Article', value: 'a ___' }, { label: 'Plural', value: '___s' }] });
    expect(r.back.blocks[0]).toMatchObject({ text: 'Tisch', prefix: 'der', forms: ['die Tische'] });
    // French asks un or une, so the answer shows it in place of le or l'.
    const fr = renderCard(omniNote({ Entry: 'arbre', Language: 'french', Meaning: 'tree', PartOfSpeech: 'noun', Gender: 'm' }), 'reverse');
    expect(fr.back.blocks[0]).toMatchObject({ text: 'arbre', prefix: 'un', forms: [] });
  });
  it('leaves a Grammar row out when the answer already shows that form under the word', () => {
    const note = omniNote({ Entry: 'Tisch', Language: 'german', Meaning: 'table', PartOfSpeech: 'noun', Gender: 'm', Plural: 'Tische' });
    // The meaning → word back lists the plural under the word, so Grammar doesn't repeat it; the word → meaning back has no such line.
    expect(renderCard(note, 'reverse').back.blocks.some((b) => b.role === 'grammar')).toBe(false);
    expect(renderCard(note, 'forward').back.blocks.find((b) => b.role === 'grammar')?.cells?.map((c) => c.label)).toEqual(['plural']);
  });
  it('gives a Thai noun counted with two, in the extras shade', () => {
    const r = renderCard(omniNote({ Entry: 'โต๊ะ', Language: 'thai', Meaning: 'table', PartOfSpeech: 'noun', Classifier: 'ตัว' }), 'reverse');
    expect(r.front.blocks.map((b) => b.text)).toEqual(['table', 'Counted with two: ___ 2 ___']);
    expect(r.back.blocks[0]).toMatchObject({ text: 'โต๊ะ', extras: 'สองตัว', extrasCounted: true });
    // A noun that is its own classifier takes the number before it, so the classifier isn't said twice.
    expect(renderCard(omniNote({ Entry: 'คน', Language: 'thai', Meaning: 'person', PartOfSpeech: 'noun', Classifier: 'คน' }), 'reverse').back.blocks[0]).toMatchObject({ text: 'คน', prefix: 'สอง', extras: '', extrasCounted: true });
    // A German plural is not a count, so it keeps the word's own shade.
    expect(renderCard(omniNote({ Entry: 'Tisch', Language: 'german', Meaning: 'table', PartOfSpeech: 'noun', Gender: 'm', Plural: 'Tische' }), 'reverse').back.blocks[0].extrasCounted).toBeUndefined();
    expect(renderCard(omniNote({ Entry: 'Tisch', Language: 'german', Meaning: 'table', PartOfSpeech: 'noun', Gender: 'm', Plural: 'Tische' }), 'reverse').back.blocks[0]).toMatchObject({ forms: ['die Tische'] });
  });
  it('strips HTML and sound tags', () => {
    const r = renderCard(omniNote({ Meaning: 'a <b>book</b><br>(noun) [sound:x.mp3]' }), 'forward');
    expect(r.back.blocks.find((b) => b.text.startsWith('a book'))?.text).toBe('a book\n(noun)');
  });
  it('puts the literal reading on the translation block, so it opens with the translation', () => {
    const back = renderCard(omniNote({ Context: 'Ctx', ContextTranslation: 'I keep working even though I am tired.', ContextLiteral: 'Even though tired, still working.' }), 'forward').back.blocks;
    const translation = back.find((b) => b.role === 'exampleTranslation');
    expect(translation?.text).toBe('I keep working even though I am tired.');
    expect(translation?.literal).toBe('Even though tired, still working.');
    expect(back.some((b) => b.text === 'Even though tired, still working.')).toBe(false);
    expect(renderCard(omniNote({ Context: 'Ctx', ContextTranslation: 'He reads.' }), 'forward').back.blocks.find((b) => b.role === 'exampleTranslation')?.literal).toBeUndefined();
  });
  it("hides what Anki's template wraps in {{hint:}} behind a tap-to-show label", () => {
    const note = omniNote({ Transliteration: 'nang-suu', Context: 'Ctx', ContextRomanized: 'rom', ContextTranslation: 'He reads.' });
    const back = renderCard(note, 'forward').back.blocks;
    expect(back.find((b) => b.text === 'nang-suu')?.tapLabel).toBe('Show transliteration');
    expect(back.find((b) => b.text === 'rom')?.tapLabel).toBe('Show romanization');
    expect(back.find((b) => b.text === 'He reads.')?.tapLabel).toBe('Show translation');
    expect(back.find((b) => b.text === 'Ctx')?.tapLabel).toBeUndefined();
    expect(back.find((b) => b.text === 'book')?.tapLabel).toBeUndefined();
  });
  it('puts the answer first, then the transliteration link under it, on the forward and audio cards', () => {
    const note = omniNote({ Entry: 'หนังสือ', Transliteration: 'nang-suu', Meaning: 'book' });
    for (const kind of ['forward', 'audio'] as const) {
      expect(renderCard(note, kind).back.blocks.map((b) => b.text).slice(0, 2)).toEqual(kind === 'audio' ? ['หนังสือ', 'book'] : ['book', 'nang-suu']);
    }
  });
  it("shows the note's Pronunciation plainly on the back, after the answer, and nothing when it has none", () => {
    const note = omniNote({ Entry: 'дом', Meaning: 'house', Transliteration: '', Pronunciation: '[dom]' });
    expect(renderCard(note, 'forward').back.blocks.map((b) => b.text).slice(0, 2)).toEqual(['house', '[dom]']);
    expect(renderCard(note, 'reverse').back.blocks.map((b) => b.text).slice(0, 2)).toEqual(['дом', '[dom]']);
    expect(renderCard(note, 'audio').back.blocks.map((b) => b.text)).toContain('[dom]');
    expect(renderCard(note, 'audio').back.blocks.find((b) => b.text === '[dom]')?.tapLabel).toBeUndefined();
    // Marked as the IPA, so the screen can open what its symbols mean (ipaGuide.ts).
    for (const kind of ['forward', 'reverse', 'audio'] as const) expect(renderCard(note, kind).back.blocks.find((b) => b.text === '[dom]')?.role).toBe('pronunciation');
    expect(renderCard(omniNote({ Entry: 'дом', Meaning: 'house', Transliteration: '' }), 'forward').back.blocks.map((b) => b.text)).not.toContain('[dom]');
  });
  it("shows a Russian word's stress mark on answers only: a line on the forward back, the headword where the word is the answer", () => {
    const note = omniNote({ Entry: 'говорить', Meaning: 'to speak', Transliteration: '', Language: 'russian', GenerateReverse: 'y', GenerateAudioCard: 'y', Stress: 'говори\u0301ть' });
    const forward = renderCard(note, 'forward');
    expect(forward.front.blocks.map((b) => b.text)).toEqual(['говорить']);
    expect(forward.back.blocks.map((b) => b.text)).toContain('говори\u0301ть');
    for (const kind of ['reverse', 'audio'] as const) {
      const side = renderCard(note, kind);
      expect(side.front.blocks.map((b) => b.text)).not.toContain('говори\u0301ть');
      expect(side.back.blocks[0].text).toBe('говори\u0301ть');
      expect(side.back.blocks.map((b) => b.text)).not.toContain('говорить');
    }
    // With none, the word is shown as it's written.
    expect(renderCard({ ...note, fields: { ...note.fields, Stress: '' } }, 'reverse').back.blocks[0].text).toBe('говорить');
  });

  it("puts a note's picture first on the reverse card's front with the meaning behind a tap, and with the meaning on answer sides", () => {
    const note = omniNote({ Entry: 'ร่ม', Meaning: 'umbrella', GenerateReverse: 'y', GenerateAudioCard: 'y', Icon: '#fff M0,0H9Z' });
    const front = renderCard(note, 'reverse').front.blocks;
    expect(front[0]).toMatchObject({ role: 'picture', pictures: [{ shapes: [{ d: 'M0,0H9Z', fill: '#fff' }] }] });
    expect([front[1].text, front[1].emphasis ?? false, front[1].tapLabel]).toEqual(['umbrella', false, 'Show meaning']);
    // The word-to-meaning and listening cards show it with the answer, where it's learned, and never on the front that asks for the meaning.
    for (const kind of ['forward', 'audio'] as const) {
      const card = renderCard(note, kind);
      expect(card.front.blocks.some((b) => b.role === 'picture')).toBe(false);
      const at = card.back.blocks.findIndex((b) => b.role === 'picture');
      expect(card.back.blocks[at + 1].text).toBe('umbrella');
    }
    // A verb's drawing says it's a verb's on every card, so the picture isn't taken for the thing in it.
    const verb = { ...note, fields: { ...note.fields, PartOfSpeech: 'verb' } };
    for (const side of [renderCard(verb, 'reverse').front, renderCard(verb, 'forward').back]) expect(side.blocks.find((b) => b.role === 'picture')?.pictures).toEqual([{ shapes: [{ d: 'M0,0H9Z', fill: '#fff' }], sign: 'verb' }]);
    // With no picture, or a value that isn't one, the meaning is the headline, as before.
    for (const icon of ['', '☂️', 'umbrella', '<svg onload="x">']) {
      const plain = renderCard({ ...note, fields: { ...note.fields, Icon: icon } }, 'reverse').front.blocks[0];
      expect([plain.text, plain.emphasis, plain.tapLabel]).toEqual(['umbrella', true, undefined]);
    }
  });

  it('draws a picture for each numbered meaning over them on an answer, and side by side on the front that asks for the word', () => {
    const note = omniNote({ Entry: 'αγώνας', Meaning: '1. match<br>2. struggle', GenerateReverse: 'y', GenerateAudioCard: 'y', Icon: '#fff M0,0H9Z;#000 M0,0H9Z' });
    for (const [kind, role] of [['forward', 'meaning'], ['audio', 'gloss']] as const) {
      const back = renderCard(note, kind).back.blocks;
      expect(back.some((b) => b.role === 'picture')).toBe(false);
      expect(back.find((b) => b.role === role)).toMatchObject({ senses: ['match', 'struggle'], pictures: [{}, {}] });
    }
    expect(renderCard(note, 'reverse').front.blocks[0]).toMatchObject({ role: 'picture', pictures: [{}, {}] });
    // One picture, or a count that doesn't match the meanings, stays apart from them.
    const uneven = renderCard({ ...note, fields: { ...note.fields, Meaning: 'match' } }, 'forward').back.blocks;
    expect(uneven.find((b) => b.role === 'picture')?.pictures).toHaveLength(2);
    expect(uneven.find((b) => b.role === 'meaning')?.pictures).toBeUndefined();
  });

  it("keeps the Pronunciation behind a tap when the card already hides a transliteration or a reading, after it", () => {
    const thai = omniNote({ Entry: 'ความสุข', Meaning: 'happiness', Transliteration: 'khwaam-sùk', Pronunciation: '/kʰwaːm˧.sùk/' });
    const japanese = omniNote({ Entry: '大人', Meaning: 'adult', KanaReading: 'おとな', Language: 'Japanese', Pronunciation: '/otona/' });
    for (const kind of ['forward', 'reverse', 'audio'] as const) {
      for (const [note, hidden] of [[thai, 'Show transliteration'], [japanese, 'Show reading']] as const) {
        const taps = renderCard(note, kind).back.blocks.filter((b) => b.tapLabel).map((b) => b.tapLabel);
        expect(taps).toContain('Show pronunciation');
        expect(taps).toContain(hidden);
      }
      const blocks = renderCard(thai, kind).back.blocks;
      expect(blocks.findIndex((b) => b.tapLabel === 'Show pronunciation')).toBe(blocks.findIndex((b) => b.tapLabel === 'Show transliteration') + 1);
    }
  });
  it("shows the Pronunciation plainly when the card hides no reading, and nothing for a note with none", () => {
    const german = omniNote({ Entry: 'Haus', Meaning: 'house', Language: 'German', Transliteration: '', Pronunciation: '[haʊ̯s]' });
    expect(renderCard(german, 'forward').back.blocks.find((b) => b.text === '[haʊ̯s]')?.tapLabel).toBeUndefined();
    const thaiNone = omniNote({ Entry: 'ความสุข', Meaning: 'happiness', Transliteration: 'khwaam-sùk' });
    expect(renderCard(thaiNone, 'forward').back.blocks.some((b) => b.tapLabel === 'Show pronunciation')).toBe(false);
  });
  it("shows the audio card's meaning as a gloss under the word, and the forward card's as the headline", () => {
    const note = omniNote({ Entry: 'หนังสือ', Meaning: 'book' });
    const audio = renderCard(note, 'audio').back.blocks;
    expect(audio.find((b) => b.text === 'book')).toMatchObject({ role: 'gloss', emphasis: undefined });
    expect(audio.find((b) => b.text === 'หนังสือ')?.emphasis).toBe(true);
    expect(renderCard(note, 'forward').back.blocks.find((b) => b.text === 'book')?.emphasis).toBe(true);
  });
  it("shows a Japanese word's kana after the word on every card's back, behind a tap as in Anki", () => {
    const note = omniNote({ Entry: '大人', Meaning: 'adult', KanaReading: 'おとな', Language: 'Japanese' });
    for (const kind of ['forward', 'reverse', 'audio'] as const) {
      const back = renderCard(note, kind).back.blocks;
      const at = back.findIndex((b) => b.text === 'おとな');
      expect(back[at]?.tapLabel).toBe('Show reading');
      expect(at).toBeGreaterThan(back.findIndex((b) => b.text === '大人'));
    }
  });
  it('heads each run of numbered senses with its reading when a word is read differently by meaning', () => {
    const note = omniNote({
      Entry: '辛い', Language: 'Japanese', PartOfSpeech: 'adjective',
      Meaning: '1. painful; tough<br>2. spicy; hot<br>3. salty', KanaReading: 'つらい (1)<br>からい (2, 3)',
    });
    for (const kind of ['forward', 'audio'] as const) {
      const back = renderCard(note, kind).back.blocks;
      expect(back.find((b) => b.senses)?.senseReadings).toEqual(['つらい', 'からい', 'からい']);
      // The readings are over the senses, so there is no reading line and no furigana source for the word.
      expect(back.find((b) => b.role === 'reading')).toBeUndefined();
      expect(back.find((b) => b.reading)).toBeUndefined();
    }
  });
  it('shows a word with readings that do not cover its senses as one reading, the first', () => {
    const note = omniNote({ Entry: '辛い', Language: 'Japanese', Meaning: '1. painful<br>2. spicy<br>3. salty', KanaReading: 'つらい (1)<br>からい (3)' });
    const back = renderCard(note, 'forward').back.blocks;
    expect(back.find((b) => b.senses)?.senseReadings).toBeUndefined();
    expect(back.find((b) => b.role === 'reading')?.text).toBe('つらい');
  });
  it('lays out the back as the answer, tags, the mnemonic and notes, then the example sentence', () => {
    const note = omniNote({
      Entry: 'ดม', Transliteration: 'dom', Meaning: 'to smell', PartOfSpeech: 'verb', Register: 'neutral',
      Context: 'ขอดมดอกไม้หน่อยครับ', ContextRomanized: 'khǎaw dom dòk-máai nòi khráp', ContextTranslation: 'May I smell the flower?',
      Notes: 'active smelling', Mnemonic: 'dome',
    });
    const back = renderCard(note, 'forward').back.blocks;
    expect(back.map((b) => b.role)).toEqual(['meaning', 'transliteration', 'chips', undefined, 'note', 'example', 'exampleRomanized', 'exampleTranslation']);
    expect(back[3]?.label).toBe('Mnemonic');
    // A neutral register is the ordinary case: the chips leave it out.
    expect(back.find((b) => b.role === 'chips')?.chips).toEqual(['verb']);
    expect(back.find((b) => b.role === 'example')).toMatchObject({ segments: [{ text: 'ขอ', marked: false }, { text: 'ดม', marked: true }, { text: 'ดอกไม้หน่อยครับ', marked: false }], label: undefined, tapLabel: undefined });
    expect(back.find((b) => b.role === 'exampleRomanized')).toMatchObject({ tapLabel: 'Show romanization' });
    expect(back.find((b) => b.role === 'exampleRomanized')?.segments?.find((s) => s.marked)?.text).toBe('dom');
    expect(back.find((b) => b.role === 'note')?.label).toBe('Notes');
  });
  it("puts the word's grammar in one box under the tags and before the example, each form under its name", () => {
    const note = omniNote({
      Entry: 'die Einstellung', Meaning: 'settings', Language: 'german', Gender: 'f', Register: 'neutral',
      Plural: 'Einstellungen', Genitive: 'der Einstellung', Context: 'Die <b>Einstellungen</b> sind im Menü.', Transliteration: '',
    });
    const back = renderCard(note, 'forward').back.blocks;
    expect(back.map((b) => b.role)).toEqual(['meaning', 'chips', 'grammar', 'example']);
    expect(back.find((b) => b.role === 'chips')?.chips).toEqual(['feminine']);
    expect(back.find((b) => b.role === 'grammar')).toMatchObject({
      label: 'Grammar', text: 'plural: Einstellungen\ngenitive: der Einstellung',
      cells: [{ label: 'plural', value: 'Einstellungen', segments: [{ text: 'Einstellung', marked: false }, { text: 'en', marked: true }] }, { label: 'genitive', value: 'der Einstellung' }],
    });
    expect(back.find((b) => b.role === 'example')?.segments?.find((s) => s.marked)?.text).toBe('Einstellungen');
  });
  it('puts the line the word was met in after the note\'s own examples, headed by where, with its translation behind a tap', () => {
    const note = omniNote({
      Entry: 'abwerfen', Meaning: 'to throw off', Language: 'german', PartOfSpeech: 'verb', Transliteration: '',
      KeyForms: 'past: warf ab', Context: 'Er <b>warf</b> seinen Mantel <b>ab</b>.', ContextTranslation: 'He threw off his coat.',
      Source: '<b>Wirf</b> die Rüstung <b>ab</b>!<br>Throw off the armor!<br>The Last Train',
    });
    for (const kind of ['forward', 'reverse'] as const) {
      const back = renderCard({ ...note, fields: { ...note.fields, GenerateReverse: 'y' } }, kind).back.blocks;
      const roles = back.map((b) => b.role);
      expect(roles.indexOf('chips') + 1).toBe(roles.indexOf('grammar'));
      // The note's own example comes first, then the line it was met in.
      expect(back.filter((b) => b.role === 'example').map((b) => b.source)).toEqual([undefined, 'The Last Train']);
      const at = back.findIndex((b) => b.source !== undefined);
      expect(back[at]).toMatchObject({ text: 'Wirf die Rüstung ab!', source: 'The Last Train' });
      expect(back[at].segments?.filter((s) => s.marked).map((s) => s.text)).toEqual(['Wirf', 'ab']);
      expect(back[at + 1]).toMatchObject({ text: 'Throw off the armor!', tapLabel: 'Show translation' });
      expect(back.findIndex((b) => b.role === 'example')).toBeLessThan(at);
    }
    // A note without a Source shows as it always has.
    expect(renderCard({ ...note, fields: { ...note.fields, Source: '' } }, 'forward').back.blocks.some((b) => b.source !== undefined)).toBe(false);
  });
  it('shows labeled key forms, the counting word, the auxiliary and the aspect pair as cells, and the verb class as the top line', () => {
    const box = (over: Record<string, string>) => renderCard(omniNote(over), 'forward').back.blocks.find((b) => b.role === 'grammar');
    const cells = (over: Record<string, string>) => box(over)?.cells?.map((c) => [c.label, c.value]);
    expect(cells({ KeyForms: 'past: warf ab', Auxiliary: 'haben' })).toEqual([['past', 'warf ab'], ['auxiliary', 'haben']]);
    // An older note's line with no label stays whole, under the name it has today.
    expect(box({ KeyForms: 'warf ab' })?.cells).toEqual([{ label: 'key forms', value: 'warf ab', wide: true }]);
    expect(cells({ Entry: 'counter', Classifier: '個' })).toEqual([['counting word', '個']]);
    expect(cells({ AspectPartner: 'добиться' })).toEqual([['aspect pair', 'добиться']]);
    const verb = renderCard(omniNote({ PartOfSpeech: 'verb', VerbClass: 'strong', Dialect: 'Isan', Gender: 'common' }), 'forward').back.blocks;
    expect(verb.find((b) => b.role === 'chips')?.chips).toEqual(['verb', 'common', 'Isan']);
    expect(verb.find((b) => b.role === 'grammar')).toMatchObject({ pattern: 'strong', cells: [] });
    // A register that isn't neutral is still a chip.
    expect(renderCard(omniNote({ Register: 'casual' }), 'forward').back.blocks.find((b) => b.role === 'chips')).toMatchObject({ chips: ['casual'], register: 'casual' });
    expect(renderCard(omniNote({ Register: 'neutral' }), 'forward').back.blocks.some((b) => b.role === 'chips')).toBe(false);
  });
  it('shows a Thai noun counted with its counting word, not as a form', () => {
    const back = (over: Record<string, string>) => renderCard(omniNote(over), 'forward').back.blocks;
    const counting = back({ Entry: 'โรงพยาบาล', Classifier: 'แห่ง' }).find((b) => b.role === 'counting');
    expect(counting).toMatchObject({ label: 'Counting', rows: [{ label: 'แห่ง', value: 'โรงพยาบาลสองแห่ง', counts: { roman: 'hàeng', what: expect.stringContaining('hospitals') } }] });
    // A counting word with no description still shows counted.
    expect(back({ Classifier: 'ซอง' }).find((b) => b.role === 'counting')?.rows).toEqual([{ label: 'ซอง', value: 'หนังสือสองซอง' }]);
    // A word that counts itself is shown as "two times", not with its own noun in front.
    expect(back({ Entry: 'ครั้ง', Classifier: 'ครั้ง' }).find((b) => b.role === 'counting')?.rows?.map((r) => r.value)).toEqual(['สองครั้ง']);
    // Such a word is marked, with or without a description of what it counts, so the box can say so. No other word is.
    const itself = (over: Record<string, string>) => back(over).find((b) => b.role === 'counting')?.rows?.map((r) => r.itself);
    expect(itself({ Entry: 'แบบ', Classifier: 'แบบ' })).toEqual([true]);
    expect(itself({ Entry: 'เดือน', Classifier: 'เดือน' })).toEqual([true]);
    expect(itself({ Entry: 'คน', Classifier: 'คน, ท่าน' })).toEqual([true, undefined]);
    expect(itself({ Entry: 'โรงพยาบาล', Classifier: 'แห่ง' })).toEqual([undefined]);
    expect(back({ Entry: 'โรงพยาบาล', Classifier: 'แห่ง' }).some((b) => b.role === 'grammar')).toBe(false);
    // Several counting words each get a line; the other forms stay in the Grammar box.
    const several = back({ Classifier: 'ตัว, คัน', Plural: 'x' });
    expect(several.find((b) => b.role === 'counting')?.rows?.map((r) => r.value)).toEqual(['หนังสือสองตัว', 'หนังสือสองคัน']);
    expect(several.find((b) => b.role === 'grammar')?.cells).toEqual([{ label: 'plural', value: 'x' }]);
    expect(back({}).some((b) => b.role === 'counting')).toBe(false);
  });
  it('labels the Hanzi field Kanji on a Japanese note', () => {
    const block = (over: Record<string, string>) => renderCard(omniNote(over), 'forward').back.blocks.find((b) => b.text.startsWith('劇'));
    expect(block({ Entry: '劇団', Language: 'japanese', Hanzi: '劇(ゲキ) drama' })?.label).toBe('Kanji');
    expect(block({ Entry: '剧团', Language: 'mandarin', Hanzi: '劇 drama' })?.label).toBe('Hanzi');
  });
  it('puts этот / эта / это before a Russian noun wherever the word is shown and speaks it with the word', () => {
    const note = omniNote({ Entry: 'кошка', Meaning: 'cat', Language: 'russian', Gender: 'f', Transliteration: '' });
    const forward = renderCard(note, 'forward');
    expect(forward.front.blocks[0]).toMatchObject({ text: 'кошка', prefix: 'эта' });
    expect(forward.front.speak).toBe('эта кошка');
    expect(renderCard(note, 'reverse').back.blocks[0]).toMatchObject({ text: 'кошка', prefix: 'эта' });
  });
  it('puts ten / ta / to before a Polish noun by its Gender, but not before one that already starts with it', () => {
    const note = omniNote({ Entry: 'mężczyzna', Meaning: 'man', Language: 'polish', Gender: 'm', Transliteration: '' });
    const forward = renderCard(note, 'forward');
    expect(forward.front.blocks[0]).toMatchObject({ text: 'mężczyzna', prefix: 'ten' });
    expect(forward.front.speak).toBe('ten mężczyzna');
    expect(renderCard(note, 'reverse').back.blocks[0]).toMatchObject({ prefix: 'ten' });
    expect(renderCard({ ...note, fields: { ...note.fields, Entry: 'kobieta', Gender: 'f' } }, 'forward').front.blocks[0].prefix).toBe('ta');
    expect(renderCard({ ...note, fields: { ...note.fields, Entry: 'dziecko', Gender: 'n' } }, 'forward').front.blocks[0].prefix).toBe('to');
    // Not yet moved out of the Entry, or a plural-only noun with no Gender: nothing is added.
    expect(renderCard({ ...note, fields: { ...note.fields, Entry: 'ten mężczyzna' } }, 'forward').front.blocks[0].prefix).toBeUndefined();
    expect(renderCard({ ...note, fields: { ...note.fields, Entry: 'te spodnie', Gender: '' } }, 'forward').front.blocks[0].prefix).toBeUndefined();
    expect(renderCard({ ...note, fields: { ...note.fields, Language: 'italian' } }, 'forward').front.blocks[0].prefix).toBeUndefined();
  });
  it('puts te before a plural-only Polish noun (Gender pl) and ci before a plural of men (Gender mpl)', () => {
    const note = omniNote({ Entry: 'spodnie', Meaning: 'pants', Language: 'polish', Gender: 'pl', Transliteration: '' });
    const men = { ...note, fields: { ...note.fields, Entry: 'ludzie', Gender: 'mpl' } };
    expect(renderCard(note, 'forward').front.blocks[0]).toMatchObject({ text: 'spodnie', prefix: 'te' });
    expect(renderCard(note, 'forward').front.speak).toBe('te spodnie');
    expect(renderCard(men, 'forward').front.blocks[0]).toMatchObject({ text: 'ludzie', prefix: 'ci' });
  });
  it("puts å before a Norwegian verb and says it, and leaves a phrase or another language's verb alone", () => {
    const note = omniNote({ Entry: 'huske', Meaning: 'to remember', Language: 'norwegian', PartOfSpeech: 'verb', Transliteration: '' });
    const forward = renderCard(note, 'forward');
    expect(forward.front.blocks[0]).toMatchObject({ text: 'huske', prefix: 'å' });
    expect(forward.front.speak).toBe('å huske');
    expect(renderCard(note, 'reverse').back.blocks[0]).toMatchObject({ text: 'huske', prefix: 'å' });
    const phrase = renderCard({ ...note, fields: { ...note.fields, Entry: 'å gå seg vill', PartOfSpeech: 'phrase' } }, 'forward');
    expect(phrase.front.blocks[0].prefix).toBeUndefined();
    expect(phrase.front.speak).toBe('å gå seg vill');
    expect(renderCard({ ...note, fields: { ...note.fields, Entry: 'werfen', Language: 'german' } }, 'forward').front.blocks[0].prefix).toBeUndefined();
  });
  it('adds no Polish gender word before an Entry that already starts with one, whichever it is', () => {
    const note = omniNote({ Entry: 'ci ludzie', Meaning: 'people', Language: 'polish', Gender: 'm', Transliteration: '' });
    for (const entry of ['ci ludzie', 'te drzwi', 'ten mężczyzna', 'ta kobieta', 'to dziecko']) {
      expect(renderCard({ ...note, fields: { ...note.fields, Entry: entry } }, 'forward').front.blocks[0].prefix, entry).toBeUndefined();
    }
  });
  it('puts el / la and en / ei / et before a Spanish or Norwegian noun by its Gender, speaks it, and leaves an Entry that has its own article alone', () => {
    const es = omniNote({ Entry: 'blindaje', Meaning: 'armor plating', Language: 'spanish', Gender: 'm', Transliteration: '' });
    const forward = renderCard(es, 'forward');
    expect(forward.front.blocks[0]).toMatchObject({ text: 'blindaje', prefix: 'el', gender: 'm' });
    expect(forward.front.speak).toBe('el blindaje');
    expect(renderCard({ ...es, fields: { ...es.fields, Entry: 'demora', Gender: 'f' } }, 'forward').front.blocks[0].prefix).toBe('la');
    const nb = omniNote({ Entry: 'tilbakemelding', Meaning: 'feedback', Language: 'norwegian', Gender: 'f', Transliteration: '' });
    expect(renderCard(nb, 'forward').front.blocks[0].prefix).toBe('ei');
    expect(renderCard({ ...nb, fields: { ...nb.fields, Entry: 'bil', Gender: 'm' } }, 'reverse').back.blocks[0].prefix).toBe('en');
    expect(renderCard({ ...nb, fields: { ...nb.fields, Entry: 'hus', Gender: 'n' } }, 'forward').front.blocks[0].prefix).toBe('et');
    // El agua is feminine but takes el: the Entry keeps its article and gets no second one. Likewise a feminine noun written with en.
    const agua = renderCard({ ...es, fields: { ...es.fields, Entry: 'el agua', Gender: 'f' } }, 'forward');
    expect(agua.front.blocks[0].prefix).toBeUndefined();
    expect(agua.front.speak).toBe('el agua');
    expect(renderCard({ ...nb, fields: { ...nb.fields, Entry: 'en bok' } }, 'forward').front.blocks[0].prefix).toBeUndefined();
    // No Gender (a plural-only noun, or not a noun): nothing is added.
    expect(renderCard({ ...es, fields: { ...es.fields, Gender: '' } }, 'forward').front.blocks[0].prefix).toBeUndefined();
  });
  it('puts der / die / das, le / la / l\' and ο / η / το before a German, French or Greek noun by its Gender, and speaks it', () => {
    const de = omniNote({ Entry: 'Einstellung', Meaning: 'attitude', Language: 'german', Gender: 'f', Transliteration: '' });
    expect(renderCard(de, 'forward').front.blocks[0]).toMatchObject({ text: 'Einstellung', prefix: 'die', gender: 'f' });
    expect(renderCard(de, 'forward').front.speak).toBe('die Einstellung');
    const fr = omniNote({ Entry: 'morceau', Meaning: 'piece', Language: 'french', Gender: 'm', Transliteration: '' });
    expect(renderCard(fr, 'forward').front.blocks[0].prefix).toBe('le');
    const elided = renderCard({ ...fr, fields: { ...fr.fields, Entry: 'amertume', Gender: 'f' } }, 'forward');
    expect(elided.front.blocks[0]).toMatchObject({ text: 'amertume', prefix: "l'" });
    expect(elided.front.speak).toBe("l'amertume");
    // An h noun keeps its article in the Entry, so it gets no second one.
    expect(renderCard({ ...fr, fields: { ...fr.fields, Entry: "l'homme" } }, 'forward').front.blocks[0].prefix).toBeUndefined();
    const el = omniNote({ Entry: 'γειτονιά', Meaning: 'neighborhood', Language: 'greek', Gender: 'f', Transliteration: '' });
    expect(renderCard(el, 'forward').front.blocks[0].prefix).toBe('η');
    expect(renderCard(el, 'forward').front.speak).toBe('η γειτονιά');
  });
  it("shows which word is wanted under a reverse card's meaning, and nowhere else", () => {
    const note = omniNote({ Entry: 'esperar', Meaning: 'to wait', Language: 'Spanish', LeechHint: 'hint' });
    expect(renderCard(note, 'reverse', 'Not: aguardar').front.blocks.map((b) => [b.text, b.role]))
      .toEqual([['to wait', undefined], ['Not: aguardar', 'wanted'], ['hint', undefined]]);
    expect(renderCard(note, 'reverse').front.blocks.map((b) => b.text)).toEqual(['to wait', 'hint']);
    for (const kind of ['forward', 'audio'] as const) {
      expect(renderCard(note, kind, 'Not: aguardar').front.blocks.some((b) => b.role === 'wanted')).toBe(false);
    }
  });
  describe("a note's language", () => {
    const inDeck = (deck: string, over: Record<string, string> = {}) => ({ ...omniNote({ Language: '', ...over }), deck });
    it('reads the Language field, in English or as the language writes itself', () => {
      expect(speechLangFor(omniNote({ Language: 'Italian' }))).toBe('it-IT');
      expect(speechLangFor(omniNote({ Language: 'Türkçe' }))).toBe('tr-TR');
      expect(speechLangFor(omniNote({ Language: 'čeština' }))).toBe('cs-CZ');
      expect(speechLangFor(omniNote({ Language: 'Bahasa Indonesia' }))).toBe('id-ID');
    });
    it("reads Toki Pona, which the phone has no voice for, in Finnish's", () => {
      expect(speechLangFor(omniNote({ Language: 'Toki Pona' }))).toBe('fi-FI');
      expect(speechLangFor(inDeck('toki pona'))).toBe('fi-FI');
      expect(speechLangFor(omniNote({ Language: 'None' }))).toBeUndefined();
    });
    it('finds the language in the deck name when the note has no Language field', () => {
      const cases: [string, string][] = [
        ['Languages::Italiano', 'it-IT'], ['Português::Verbos', 'pt-BR'], ['Languages::中文', 'zh-CN'], ['한국어 단어', 'ko-KR'],
        ['Dutch', 'nl-NL'], ['Svenska', 'sv-SE'], ['Dansk', 'da-DK'], ['Czech vocab', 'cs-CZ'], ['Arabic', 'ar-SA'],
        ['Hebrew', 'he-IL'], ['Hindi', 'hi-IN'], ['Vietnamese', 'vi-VN'], ['Indonesian', 'id-ID'], ['Українська', 'uk-UA'],
        ['👅 Languages::🐘 ภาษาไทย', 'th-TH'],
      ];
      for (const [deck, lang] of cases) expect(speechLangFor(inDeck(deck)), deck).toBe(lang);
      expect(speechLangFor(inDeck('Languages::Klingon'))).toBeUndefined();
    });
    it('reads a code in the Language field as the language it stands for', () => {
      expect(speechLangFor(inDeck('Thai', { Language: 'pl' }))).toBe('pl-PL');
      expect(speechLangFor(inDeck('Thai', { Language: 'th-TH' }))).toBe('th-TH');
      expect(speechLangFor(inDeck('Thai', { Language: 'zh_HK' }))).toBe('zh-HK');
      expect(speechLangFor(inDeck('Thai', { Language: 'no' }))).toBe('nb-NO');
      expect(speechLangFor(inDeck('Polski', { Language: 'ไทย' }))).toBe('th-TH');
    });
    it('takes a language from the deck name only as a word of its own, top level first', () => {
      const cases: [string, string | undefined][] = [
        ['Trivia::Geography::Thailand', undefined], ['Prussian history', undefined], ['Gdansk trip', undefined],
        ['🧠 Trivia::🦅 U.S. Presidents', undefined], ['Russian::Polish cognates', 'ru-RU'], ['Polish for Thai speakers', 'pl-PL'],
        ['Spanish::French false friends', 'es-MX'], ['ไทย', 'th-TH'], ['ภาษาไทยพื้นฐาน', 'th-TH'],
        ['👅 Languages::🐘 ภาษาไทย::Tier 1', 'th-TH'], ['👅 Languages::🍥 日本語', 'ja-JP'], ['👅 Languages::🐻 Русский::Tier 2', 'ru-RU'],
      ];
      for (const [deck, lang] of cases) expect(speechLangFor(inDeck(deck)), deck).toBe(lang);
    });
    it("reads a note with no note type aloud in its deck's language, and not at all without one", () => {
      const plain = (deck: string) => ({ id: 'p', deck, model: '', fields: { Front: 'hola', Back: 'hello' }, tags: [] });
      const r = renderCard(plain('Spanish'), 'forward');
      expect(r.speechLang).toBe('es-MX');
      expect(playbackFor(r, false)).toEqual({ text: 'hola', file: undefined });
      expect(renderCard(plain('Trivia'), 'forward').front.speak).toBeUndefined();
      expect(renderCard(plain('Trivia'), 'forward').speechLang).toBeUndefined();
      // A deck set to no language: its notes say so, and aren't read aloud whatever the deck is called.
      const none = { ...plain('Greek mythology'), fields: { Front: 'Zeus', Back: 'king of the gods', Language: 'None' } };
      expect(renderCard(none, 'forward').speechLang).toBeUndefined();
      expect(renderCard(none, 'forward').back.blocks.map((b) => b.text)).toEqual(['king of the gods']);
    });
    it("doesn't speak a word whose language isn't known, but still plays its recording", () => {
      const note = inDeck('Languages::Klingon', { Entry: 'Qapla’', GenerateReverse: 'y', GenerateAudioCard: 'y' });
      for (const kind of ['forward', 'reverse', 'audio'] as const) {
        const r = renderCard(note, kind);
        expect(r.speechLang).toBeUndefined();
        for (const revealed of [false, true]) {
          expect(autoplayFor(r, revealed, true), `${kind} ${revealed}`).toBeUndefined();
          expect(playbackFor(r, revealed), `${kind} ${revealed}`).toBeUndefined();
        }
      }
      const recorded = { ...note, fields: { ...note.fields, Audio: '[sound:q.mp3]' } };
      expect(autoplayFor(renderCard(recorded, 'audio'), false, true)).toEqual({ text: undefined, file: 'q.mp3' });
      expect(autoplayFor(renderCard(recorded, 'reverse'), true, true)).toEqual({ text: undefined, file: 'q.mp3' });
      expect(playbackFor(renderCard(recorded, 'forward'), true)).toEqual({ text: undefined, file: 'q.mp3' });
    });
    it("says so on an audio card's front when there is nothing to play", () => {
      const note = inDeck('Languages::Klingon', { Entry: 'Qapla’', GenerateAudioCard: 'y' });
      const front = renderCard(note, 'audio').front.blocks;
      expect(front[1]).toMatchObject({ role: 'note' });
      expect(front[1].text).toContain("its language isn't known");
      const recorded = { ...note, fields: { ...note.fields, Audio: '[sound:q.mp3]' } };
      expect(renderCard(recorded, 'audio').front.blocks).toHaveLength(1);
      expect(renderCard(omniNote({ GenerateAudioCard: 'y' }), 'audio').front.blocks).toHaveLength(1);
    });
  });
  it('leaves out tags and the example when the note has none', () => {
    const back = renderCard(omniNote({ Meaning: 'book' }), 'forward').back.blocks;
    // The meaning and the word's transliteration are the blocks with a role the default fixture has.
    expect(back.filter((b) => b.role).map((b) => b.role)).toEqual(['meaning', 'transliteration']);
  });
  it('shows the Sense line right under the meaning on the forward and audio answers, and only when there is one', () => {
    const note = omniNote({ Entry: 'ประสบการณ์', Meaning: 'experience', Sense: 'know-how from doing, or something lived through', GenerateAudioCard: 'y' });
    for (const kind of ['forward', 'audio'] as const) {
      const back = renderCard(note, kind).back.blocks;
      const at = back.findIndex((b) => b.role === 'sense');
      expect(back[at]?.text).toBe('know-how from doing, or something lived through');
      expect(back[at - 1]?.text).toBe('experience');
    }
    expect(renderCard(omniNote({ Meaning: 'book' }), 'forward').back.blocks.some((b) => b.role === 'sense')).toBe(false);
    // The reverse card's prompt is the meaning, so the sense goes with it there, not on its answer.
    const reverse = renderCard(omniNote({ Meaning: 'experience', Sense: 'a skill, or something lived through', GenerateReverse: 'y' }), 'reverse');
    expect(reverse.front.blocks.map((b) => b.role)).toEqual([undefined, 'sense']);
    expect(reverse.back.blocks.some((b) => b.role === 'sense')).toBe(false);
  });
  it('gives an answer that shows a numbered Meaning its senses, and no other side', () => {
    const note = omniNote({ Entry: 'Zug', Language: 'german', Meaning: '1. train<br>2. move (in a game)<br>3. draft (of air)', GenerateReverse: 'y', GenerateAudioCard: 'y' });
    const senses = ['train', 'move (in a game)', 'draft (of air)'];
    expect(renderCard(note, 'forward').back.blocks.find((b) => b.role === 'meaning')?.senses).toEqual(senses);
    expect(renderCard(note, 'audio').back.blocks.find((b) => b.role === 'gloss')?.senses).toEqual(senses);
    // A reverse card's prompt is the senses: nothing on it can be marked.
    const reverse = renderCard(note, 'reverse');
    expect([...reverse.front.blocks, ...reverse.back.blocks].some((b) => b.senses)).toBe(false);
    expect(renderCard(note, 'forward').front.blocks.some((b) => b.senses)).toBe(false);
    expect(renderCard(omniNote({ Meaning: 'fame; glory' }), 'forward').back.blocks.some((b) => b.senses)).toBe(false);
  });
  it('shows the words a Sense rules out on every answer and never on a front', () => {
    const note = omniNote({ Entry: 'ducha', Language: 'spanish', Meaning: 'shower', Sense: 'a bathroom shower, not rain', SenseContrast: 'rain shower = aguacero; chubasco', GenerateReverse: 'y', GenerateAudioCard: 'y' });
    for (const kind of ['forward', 'reverse', 'audio'] as const) {
      const card = renderCard(note, kind);
      expect(card.front.blocks.some((b) => b.role === 'contrast' || b.text.includes('aguacero'))).toBe(false);
      const box = card.back.blocks.find((b) => b.role === 'contrast');
      expect(box?.rows).toEqual([{ label: 'rain shower', value: 'aguacero' }, { label: 'rain shower', value: 'chubasco' }]);
      expect(box?.text).toBe('rain shower: aguacero\nrain shower: chubasco');
    }
    // Right under the Sense where the answer shows one.
    const back = renderCard(note, 'forward').back.blocks;
    expect(back[back.findIndex((b) => b.role === 'sense') + 1]?.role).toBe('contrast');
    expect(renderCard(omniNote({ Sense: 'a bathroom shower, not rain' }), 'forward').back.blocks.some((b) => b.role === 'contrast')).toBe(false);
  });
  it('renders one example box per line of Context when ContextLabels is set, each with its own romanization, translation and tag', () => {
    const note = omniNote({
      Entry: 'ประสบการณ์', Transliteration: 'bprà-sòp-gaan', Meaning: 'experience',
      Context: 'เขามีประสบการณ์เยอะ<br>ฉันมีประสบการณ์ที่ดีที่นั่น',
      ContextRomanized: 'kǎo mii bprà-sòp-gaan yóe<br>chǎn mii bprà-sòp-gaan thîi dii thîi-nân',
      ContextTranslation: 'He has a lot of experience.<br>I had a good experience there.',
      ContextLabels: 'skill<br>event',
    });
    const back = renderCard(note, 'forward').back.blocks;
    expect(back.filter((b) => b.role?.startsWith('example')).map((b) => b.role)).toEqual([
      'example', 'exampleRomanized', 'exampleTranslation', 'example', 'exampleRomanized', 'exampleTranslation',
    ]);
    const examples = back.filter((b) => b.role === 'example');
    expect(examples.map((b) => [b.text, b.tag])).toEqual([['เขามีประสบการณ์เยอะ', 'skill'], ['ฉันมีประสบการณ์ที่ดีที่นั่น', 'event']]);
    expect(examples[1].segments?.find((s) => s.marked)?.text).toBe('ประสบการณ์');
    expect(back.filter((b) => b.role === 'exampleTranslation').map((b) => b.text)).toEqual(['He has a lot of experience.', 'I had a good experience there.']);
  });
  it('leaves a note whose Context already runs over two lines as one example when ContextLabels is empty', () => {
    const back = renderCard(omniNote({ Context: 'Line one<br>Line two', ContextTranslation: 'One<br>Two' }), 'forward').back.blocks;
    expect(back.filter((b) => b.role === 'example').map((b) => b.text)).toEqual(['Line one\nLine two']);
  });
  it('renders plain Front/Back notes for trivia', () => {
    const note: Note = { id: 't', deck: 'Trivia', model: 'Basic', fields: { Front: 'Capital of Peru?', Back: 'Lima' }, tags: [] };
    const r = renderCard(note, 'forward');
    expect(r.front.blocks[0].text).toBe('Capital of Peru?');
    expect(r.back.blocks[0].text).toBe('Lima');
  });

  it("names the note's recorded audio, for playing in place of text-to-speech", () => {
    const withAudio = omniNote({ Audio: '[sound:hypertts-cbb27612.mp3]' });
    for (const kind of ['forward', 'reverse', 'audio'] as const) {
      expect(renderCard(withAudio, kind).audioFile).toBe('hypertts-cbb27612.mp3');
    }
    expect(renderCard(omniNote(), 'forward').audioFile).toBeUndefined();
  });

  it('plays nothing for an English card, its recording and the phone voice both, and still shows its IPA', () => {
    const english = omniNote({ Entry: 'cachinnation', Language: 'english', Meaning: 'loud laughter', Audio: '[sound:hypertts-1.mp3]', Pronunciation: '/ˌkækɪˈneɪʃən/' });
    for (const kind of ['forward', 'reverse', 'audio'] as const) {
      const r = renderCard(english, kind);
      expect(r.audioFile).toBeUndefined();
      expect(r.front.speak).toBeUndefined();
      expect(r.back.speak).toBeUndefined();
      expect(playbackFor(r, true)).toBeUndefined();
      expect(autoplayFor(r, true, true)).toBeUndefined();
      expect(canRecordYourself(r)).toBe(false);
    }
    expect(renderCard(english, 'forward').back.blocks.some((b) => b.role === 'pronunciation' && b.text === '/ˌkækɪˈneɪʃən/')).toBe(true);
    expect(isSilentLanguage('en-US')).toBe(true);
    expect(isSilentLanguage('pl-PL')).toBe(false);
    expect(isSilentLanguage(undefined)).toBe(false);
  });

  it("names the clip of the line in Source, which isn't the word's recording", () => {
    const heard = omniNote({ Source: 'Poproszę <b>mleko</b>.<br>Milk, please.<br>Polski z Anią', SourceAudio: '[sound:franki-line-1.mp3]' });
    const r = renderCard(heard, 'forward');
    expect(r.sourceAudioFile).toBe('franki-line-1.mp3');
    expect(r.audioFile).toBeUndefined();
    expect(renderCard(omniNote(), 'forward').sourceAudioFile).toBeUndefined();
  });

  describe('where the recording plays, as the Omnilanguage templates put {{Audio}}', () => {
    const note = omniNote({ Audio: '[sound:a.mp3]', GenerateReverse: 'y', GenerateAudioCard: 'y' });
    const FILE = 'a.mp3';

    it('plays nothing by itself on the front of a forward or reverse card, and the recording when the answer is shown', () => {
      for (const kind of ['forward', 'reverse'] as const) {
        const r = renderCard(note, kind);
        expect(autoplayFor(r, false, true)).toBeUndefined();
        expect(autoplayFor(r, true, true)?.file).toBe(FILE);
      }
    });

    it('plays the recording on the front of the audio card', () => {
      expect(autoplayFor(renderCard(note, 'audio'), false, true)?.file).toBe(FILE);
    });

    it('offers Record yourself on every side of a card with a recording, and not on one without', () => {
      for (const kind of ['forward', 'reverse', 'audio'] as const) expect(canRecordYourself(renderCard(note, kind))).toBe(true);
      expect(canRecordYourself(renderCard(omniNote({ Entry: 'kot' }), 'forward'))).toBe(false);
    });

    it('keeps the recording off the Play button on the front of a reverse card until the answer is shown', () => {
      expect(playbackFor(renderCard(note, 'reverse'), false)).toBeUndefined();
      expect(playbackFor(renderCard(note, 'reverse'), true)?.file).toBe(FILE);
    });

    it('offers no Play on the front of a forward card, which shows the word, until the answer is shown', () => {
      const r = renderCard(note, 'forward');
      expect(playbackFor(r, false)).toBeUndefined();
      expect(playbackFor(r, true)?.file).toBe(FILE);
    });

    it('still offers Play on the front of the audio card, where the sound is the question', () => {
      expect(playbackFor(renderCard(note, 'audio'), false)?.file).toBe(FILE);
    });

    it('speaks nothing by itself on the front of a forward card, and the word when its answer is shown', () => {
      const plain = omniNote({ Entry: 'kot', GenerateReverse: 'y' });
      expect(autoplayFor(renderCard(plain, 'forward'), false, true)).toBeUndefined();
      expect(autoplayFor(renderCard(plain, 'forward'), true, true)?.text).toBe('kot');
      expect(playbackFor(renderCard(plain, 'forward'), false)).toBeUndefined();
      expect(playbackFor(renderCard(plain, 'forward'), true)).toEqual({ text: 'kot', file: undefined });
    });

    it('speaks the reverse word when its answer is shown, and the audio card its word as it comes up', () => {
      const plain = omniNote({ Entry: 'kot', GenerateReverse: 'y', GenerateAudioCard: 'y' });
      expect(autoplayFor(renderCard(plain, 'reverse'), false, true)).toBeUndefined();
      expect(autoplayFor(renderCard(plain, 'reverse'), true, true)?.text).toBe('kot');
      expect(autoplayFor(renderCard(plain, 'audio'), false, true)?.text).toBe('kot');
    });

    it("plays nothing by itself when the preset's Play audio on its own is off, and Play still plays", () => {
      const plain = omniNote({ Entry: 'kot', GenerateReverse: 'y', GenerateAudioCard: 'y' });
      for (const kind of ['forward', 'reverse', 'audio'] as const) {
        for (const revealed of [false, true]) {
          expect(autoplayFor(renderCard(plain, kind), revealed, false), `${kind} ${revealed}`).toBeUndefined();
          expect(autoplayFor(renderCard(note, kind), revealed, false), `${kind} ${revealed}`).toBeUndefined();
        }
      }
      expect(playbackFor(renderCard(note, 'audio'), false)?.file).toBe(FILE);
      expect(playbackFor(renderCard(plain, 'forward'), true)?.text).toBe('kot');
    });
  });
  describe('what the screen colors', () => {
    const german = (over: Record<string, string> = {}) => omniNote({ Entry: 'die Blutung', Meaning: 'bleeding', Language: 'German', Gender: 'f', Transliteration: '', ...over });

    it("marks the entry and the gender chip with the note's gender", () => {
      const r = renderCard(german(), 'forward');
      expect(r.front.blocks[0].gender).toBe('f');
      expect(r.back.blocks.find((b) => b.role === 'chips')?.gender).toBe('f');
    });

    it('marks the entry of a reverse card too, where the word is the answer', () => {
      expect(renderCard(german(), 'reverse').back.blocks[0].gender).toBe('f');
    });

    it('colors no gender the field does not name as m, f or n', () => {
      expect(renderCard(german({ Gender: 'pl' }), 'forward').front.blocks[0].gender).toBeUndefined();
      expect(renderCard(german({ Gender: '' }), 'forward').front.blocks[0].gender).toBeUndefined();
    });

    it("marks a Thai romanization and its example's romanization for tone colors, and no other language's", () => {
      const thai = renderCard(omniNote({ Context: 'ฉันชื่อนิดา', ContextRomanized: 'chǎn chûue Ni-daa' }), 'forward').back.blocks;
      expect(thai.find((b) => b.tapLabel === 'Show transliteration')?.tones).toBe(true);
      expect(thai.find((b) => b.role === 'exampleRomanized')?.tones).toBe(true);
      const polish = renderCard(omniNote({ Language: 'Polish', Entry: 'kot', Transliteration: 'kót' }), 'forward').back.blocks;
      expect(polish.find((b) => b.tapLabel === 'Show transliteration')?.tones).toBeFalsy();
    });

    it("marks a Thai word with its consonants' classes wherever it's shown, when its letters give its romanization's tones", () => {
      const classes = [{ text: 'หน', cls: 'high' }, { text: 'ั' + 'ง' }, { text: 'ส', cls: 'high' }, { text: 'ื' + 'อ' }];
      expect(renderCard(omniNote(), 'forward').front.blocks[0].classes).toEqual(classes);
      expect(renderCard(omniNote({ GenerateReverse: 'y' }), 'reverse').back.blocks[0].classes).toEqual(classes);
      // A loanword said against its spelling, and a word with no romanization, stay plain.
      expect(renderCard(omniNote({ Entry: 'ดอลลาร์', Transliteration: 'daawn-lâa' }), 'forward').front.blocks[0].classes).toBeUndefined();
      expect(renderCard(omniNote({ Transliteration: '' }), 'forward').front.blocks[0].classes).toBeUndefined();
      expect(renderCard(german(), 'forward').front.blocks[0].classes).toBeUndefined();
    });

    it("gives a noun's English prompt on the reverse card its gender, for the screen's optional underline", () => {
      expect(renderCard(german({ GenerateReverse: 'y' }), 'reverse').front.blocks[0]).toMatchObject({ text: 'bleeding', genderCue: 'f' });
      expect(renderCard(german({ GenerateReverse: 'y', Gender: '' }), 'reverse').front.blocks[0].genderCue).toBeUndefined();
      // Never on the forward card, whose front is the word itself.
      expect(renderCard(german(), 'forward').front.blocks[0].genderCue).toBeUndefined();
    });

    it('badges a false friend on the answer, with the English word it looks like', () => {
      const gift = { ...omniNote({ Language: 'German', Entry: 'Gift', Meaning: 'poison', PartOfSpeech: 'noun', Transliteration: '' }), tags: ['false-friend::gift'] };
      const back = renderCard(gift, 'forward').back.blocks;
      expect(back.find((b) => b.role === 'falseFriend')?.text).toBe('False friend: not "gift"');
      // First among the word's details, ahead of its chips.
      expect(back.findIndex((b) => b.role === 'falseFriend')).toBeLessThan(back.findIndex((b) => b.role === 'chips'));
      expect(renderCard(gift, 'forward').front.blocks.some((b) => b.role === 'falseFriend')).toBe(false);
      expect(renderCard(omniNote(), 'forward').back.blocks.some((b) => b.role === 'falseFriend')).toBe(false);
    });

    it('shows what the word takes as a pill under the word on every answer, and not in the Grammar box', () => {
      const verb = omniNote({ Language: 'Polish', Entry: 'dzwonić', Transliteration: '', GenerateReverse: 'y', KeyForms: 'I: dzwonię<br>takes: do + genitive (dzwonić do kogoś)' });
      const takes = { role: 'takes', text: 'do + genitive', detail: 'dzwonić do kogoś' };
      const forward = renderCard(verb, 'forward').back.blocks;
      expect(forward[0]).toMatchObject(takes);
      expect(forward.find((b) => b.role === 'grammar')?.cells?.map((c) => c.label)).toEqual(['I']);
      expect(renderCard(verb, 'reverse').back.blocks[1]).toMatchObject(takes);
      expect(renderCard(verb, 'reverse').front.blocks.some((b) => b.role === 'takes')).toBe(false);
    });

    it("colors Polish's ci before a plural of men as masculine, and leaves te dimmed", () => {
      const polish = (Gender: string, Entry: string) => renderCard(omniNote({ Language: 'Polish', Entry, Gender, Transliteration: '' }), 'forward').front.blocks[0];
      expect(polish('mpl', 'ludzie')).toMatchObject({ prefix: 'ci', prefixGender: 'm' });
      expect(polish('pl', 'spodnie').prefixGender).toBeUndefined();
    });

    it('marks the stressed vowel where the word is shown with its stress mark', () => {
      const word = omniNote({ Language: 'Russian', Entry: 'добиться', Stress: 'доби́ться', Transliteration: '', GenerateReverse: 'y' });
      const stress = [{ text: 'доб', marked: false }, { text: 'и́', marked: true }, { text: 'ться', marked: false }];
      // The forward card's answer has the stressed word on a line of its own; the reverse card's has it as the word.
      expect(renderCard(word, 'forward').back.blocks.find((b) => b.text === 'доби́ться')?.stress).toEqual(stress);
      expect(renderCard(word, 'reverse').back.blocks[0]).toMatchObject({ text: 'доби́ться', stress });
      // Never on a front, where the word is written without it.
      expect(renderCard(word, 'forward').front.blocks[0].stress).toBeUndefined();
    });

    it("marks a Russian or Polish verb's aspect as a chip, and its partner in the Grammar box with the other aspect", () => {
      const verb = { ...omniNote({ Language: 'Russian', Entry: 'добиться', PartOfSpeech: 'verb', AspectPartner: 'добиваться', Transliteration: '' }), tags: ['perfective'] };
      const back = renderCard(verb, 'forward').back.blocks;
      expect(back.find((b) => b.role === 'chips')).toMatchObject({ chips: ['verb', 'perfective'], aspect: 'perfective' });
      expect(back.find((b) => b.role === 'grammar')?.cells?.find((c) => c.label === 'aspect pair')?.aspect).toBe('imperfective');
      // A verb tagged with no aspect, or in a language without aspect pairs, has no aspect chip.
      expect(renderCard({ ...verb, tags: [] }, 'forward').back.blocks.find((b) => b.role === 'chips')?.chips).toEqual(['verb']);
      expect(renderCard({ ...verb, fields: { ...verb.fields, Language: 'German' } }, 'forward').back.blocks.find((b) => b.role === 'chips')?.aspect).toBeUndefined();
    });

    it("says a Russian or Polish verb's aspect on the reverse front, where its partner has the same meaning", () => {
      const verb = { ...omniNote({ Language: 'Polish', Entry: 'czytać', Meaning: 'to read', PartOfSpeech: 'verb', AspectPartner: 'przeczytać' }), tags: ['imperfective'] };
      const cue = renderCard(verb, 'reverse').front.blocks.find((b) => b.text === 'Imperfective');
      expect(cue).toMatchObject({ role: 'aspect', aspect: 'imperfective', text: 'Imperfective' });
      // It heads the front, ahead of the meaning.
      expect(renderCard(verb, 'reverse').front.blocks.map((b) => b.text).slice(0, 2)).toEqual(['Imperfective', 'to read']);
      expect(renderCard({ ...verb, tags: ['perfective'] }, 'reverse').front.blocks.find((b) => b.text === 'Perfective')).toBeTruthy();
      // Never on the forward front, a noun, an untagged verb or a language without aspect.
      expect(renderCard(verb, 'forward').front.blocks.some((b) => b.text === 'Imperfective')).toBe(false);
      expect(renderCard({ ...verb, tags: [] }, 'reverse').front.blocks.some((b) => b.aspect)).toBe(false);
      expect(renderCard({ ...verb, fields: { ...verb.fields, PartOfSpeech: 'noun' } }, 'reverse').front.blocks.some((b) => b.aspect)).toBe(false);
      expect(renderCard({ ...verb, fields: { ...verb.fields, Language: 'German' } }, 'reverse').front.blocks.some((b) => b.aspect)).toBe(false);
    });
  });
});
