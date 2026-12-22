import { describe, expect, it } from 'vitest';
import { cardDocument, fieldIsEmpty, holdMediaAutoplay, pageAudioMessage, playSoundScript, replayScript, soundFiles, renderTemplate, renderTemplateCard, sideAudio, soundTapped, START_AUTOPLAY, templateOrdinals } from '../../src/core/template';
import type { Note, NoteType } from '../../src/core/types';
import vectors from '../fixtures/anki/template-vectors.json';

const geo: NoteType = {
  name: 'Ultimate Geography', kind: 'normal', fields: ['Country', 'Capital info', 'Capital', 'Flag'], css: '.card { color: red; }',
  templates: [
    { ord: 0, name: 'Country - Capital', front: '{{#Capital}}{{Country}}{{/Capital}}', back: '{{FrontSide}}<hr id=answer>{{Capital}}{{#Capital info}}<br>{{Capital info}}{{/Capital info}}' },
    { ord: 1, name: 'Flag - Country', front: '{{#Flag}}{{Flag}}{{/Flag}}', back: '{{FrontSide}}<hr id=answer>{{Country}}' },
  ],
};
const peru: Note = {
  id: '1', deck: 'Trivia::Geo', model: 'Ultimate Geography', tags: ['americas'],
  fields: { Country: 'Peru', 'Capital info': '', Capital: 'Lima', Flag: '<img src="ug-flag-peru.svg" />' },
};
const cloze: NoteType = { name: 'Cloze', kind: 'cloze', fields: ['Text', 'Extra'], css: '', templates: [{ ord: 0, name: 'Cloze', front: '{{cloze:Text}}', back: '{{cloze:Text}}<br>{{Extra}}' }] };

describe('renderTemplate', () => {
  it('fills fields and shows a section only when its field has content', () => {
    const { front, back } = renderTemplateCard(peru, geo, 0);
    expect(front).toBe('Peru');
    expect(back).toBe('Peru<hr id=answer>Lima');
  });
  it('counts an image and a no-break space as content, and only ASCII whitespace, <br> and <div> as empty', () => {
    expect(fieldIsEmpty('<img src="x.png">')).toBe(false);
    expect(fieldIsEmpty(' <br> <div></div>\n')).toBe(true);
    expect(fieldIsEmpty('&nbsp;')).toBe(false);
    expect(fieldIsEmpty(' ')).toBe(false);
    expect(renderTemplateCard(peru, geo, 1).front).toBe('<img src="ug-flag-peru.svg" />');
  });

  /** Recorded from the real `anki` 26.09.4 package (tests/fixtures/anki/make-template-vectors.py). */
  it.each(vectors.conditionals)('shows {{#Field}} for $value as Anki does', ({ value, front }) => {
    const nt: NoteType = { name: 'Conditional', kind: 'normal', fields: ['A', 'B'], css: '', templates: [{ ord: 0, name: 'T', front: '{{A}}|{{#B}}has B{{/B}}{{^B}}no B{{/B}}', back: 'x' }] };
    const note: Note = { id: 'n', deck: 'D', model: 'Conditional', tags: [], fields: { A: 'a', B: value } };
    expect(renderTemplateCard(note, nt, 0).front).toBe(front);
  });
  /** Recorded from the real `anki` 26.09.4 package (tests/fixtures/anki/make-template-vectors.py). */
  it.each(vectors.filters)('reads the furigana, kana and kanji of $value as Anki does', ({ value, ...expected }) => {
    const nt: NoteType = { name: 'Filter', kind: 'normal', fields: ['X', 'A'], css: '', templates: [] };
    const ctx = { note: { id: 'n', deck: 'D', model: 'Filter', tags: [], fields: { X: 'x', A: value } }, noteType: nt, ord: 0, side: 'front' as const };
    const shown = (filter: string) => renderTemplate(`{{X}}{{${filter}:A}}`, ctx);
    expect({ furigana: shown('furigana'), kana: shown('kana'), kanji: shown('kanji') }).toEqual(expected);
  });
  /** Recorded from the real `anki` 26.09.4 package (tests/fixtures/anki/make-template-vectors.py). */
  it.each(vectors.braces)('renders $template as Anki does', ({ template, front }) => {
    const nt: NoteType = { name: 'Braces', kind: 'normal', fields: ['X', 'A', 'B'], css: '', templates: [] };
    const note: Note = { id: 'n', deck: 'D', model: 'Braces', tags: [], fields: { X: 'x', A: 'a', B: '' } };
    expect(renderTemplate(`{{X}}${template}`, { note, noteType: nt, ord: 0, side: 'front' })).toBe(front);
  });
  it('inverts with ^, nests sections, and fills special fields', () => {
    const ctx = { note: peru, noteType: geo, ord: 1, side: 'front' as const };
    expect(renderTemplate('{{^Capital info}}none{{/Capital info}}', ctx)).toBe('none');
    expect(renderTemplate('{{#Country}}[{{#Capital}}{{Capital}}{{/Capital}}]{{/Country}}', ctx)).toBe('[Lima]');
    expect(renderTemplate('{{Card}} / {{Type}} / {{Subdeck}} / {{Tags}}', ctx)).toBe('Flag - Country / Ultimate Geography / Geo / americas');
  });
  it('fills {{CardFlag}} and {{CardID}} from the card, as Anki does', () => {
    const ctx = { note: peru, noteType: geo, ord: 1, side: 'front' as const };
    const tpl = '<div class="{{CardFlag}}">{{CardID}}</div>{{#CardFlag}}flagged{{/CardFlag}}';
    expect(renderTemplate(tpl, { ...ctx, card: { id: 'n1:t1', ankiId: '1700000000000', flag: 3 } })).toBe('<div class="flag3">1700000000000</div>flagged');
    expect(renderTemplate(tpl, { ...ctx, card: { id: 'n1:t1' } })).toBe('<div class="">n1:t1</div>');
    expect(renderTemplate(tpl, ctx)).toBe('<div class=""></div>');
    expect(renderTemplateCard(peru, { ...geo, templates: [{ ...geo.templates[0], front: '{{CardFlag}}' }] }, 0, '', { id: 'x', flag: 1 }).front).toBe('flag1');
  });
  it('applies filters: hint, text, type, furigana, tts', () => {
    const note: Note = { ...peru, fields: { ...peru.fields, Reading: '日本[にほん]', Html: '<b>bold</b>' } };
    const ctx = { note, noteType: geo, ord: 0, side: 'front' as const };
    expect(renderTemplate('{{hint:Capital}}', ctx)).toMatch(/>Capital<\/a><div class="hint" style="display:none">Lima<\/div>/);
    expect(renderTemplate('{{text:Html}}', ctx)).toBe('bold');
    // As rslib: a placeholder for the reviewer's pass (renderTemplateCard).
    expect(renderTemplate('{{type:Capital}}', ctx)).toBe('[[type:Capital]]');
    expect(renderTemplate('{{type:cloze:Capital}} {{type:nc:Capital}} {{type:text:Capital}}', ctx)).toBe('[[type:cloze:Capital]] [[type:nc:Capital]] [[type:Capital]]');
    expect(renderTemplate('{{furigana:Reading}}', ctx)).toBe('<ruby><rb>日本</rb><rt>にほん</rt></ruby>');
    expect(renderTemplate('{{kana:Reading}}', ctx)).toBe('にほん');
    expect(renderTemplate('{{tts en_US speed=0.8:Capital}}', ctx)).toBe('[anki:tts lang=en_US speed=0.8]Lima[/anki:tts]');
  });
});

describe('type the answer', () => {
  const typed = (front: string, back: string): NoteType => ({ ...geo, templates: [{ ord: 0, name: 'Typed', front, back }] });

  it('asks for the field under the card, and compares on the back where {{type:}} sits', () => {
    const nt = typed('{{Country}}<br>{{type:Capital}}', '{{Country}}<hr id=answer>{{type:Capital}}');
    const { front, back, typeAnswer } = renderTemplateCard(peru, nt, 0, 'Lma');
    expect(front).toBe('Peru<br>');
    expect(typeAnswer).toEqual({ expected: 'Lima', combining: true });
    expect(back).toBe('Peru<hr id=answer><div><code id=typeans><span class=typeGood>L</span><span class=typeMissed>-</span><span class=typeGood>ma</span><br><span id=typearrow>&darr;</span><br><span class=typeGood>L</span><span class=typeMissed>i</span><span class=typeGood>ma</span></code></div>');
  });

  it("shows the comparison where FrontSide's [[type:]] is, with the line moved above it, as Anki does", () => {
    const nt = typed('{{Country}} {{type:Capital}}', '{{FrontSide}}<hr id=answer>{{Capital}}');
    const { back } = renderTemplateCard(peru, nt, 0, 'Lima');
    expect(back).toBe('Peru <hr id=answer><div><code id=typeans><span class=typeGood>Lima</span></code></div>Lima');
  });

  it("shows the answer alone when nothing was typed, and asks nothing for an empty field", () => {
    const nt = typed('{{type:Capital}}', '{{type:Capital}}');
    expect(renderTemplateCard(peru, nt, 0).back).toBe('<div><code id=typeans>Lima</code></div>');
    const empty = renderTemplateCard({ ...peru, fields: { ...peru.fields, Capital: '' } }, nt, 0);
    expect([empty.front, empty.back, empty.typeAnswer]).toEqual(['', '', undefined]);
  });

  it("says when the field isn't in the note type", () => {
    const { front, typeAnswer } = renderTemplateCard(peru, typed('{{type:Nope}}', ''), 0);
    expect([front, typeAnswer]).toEqual(['Type answer: unknown field Nope', undefined]);
  });

  it("types a cloze's text, and ignores accents with nc", () => {
    const note: Note = { id: 'c', deck: 'D', model: 'Cloze', tags: [], fields: { Text: '{{c1::Łódź}} is in {{c2::Poland}}', Extra: '' } };
    const nt: NoteType = { ...cloze, templates: [{ ord: 0, name: 'Cloze', front: '{{cloze:Text}}{{type:cloze:Text}}', back: '{{type:cloze:Text}}' }] };
    expect(renderTemplateCard(note, nt, 0).typeAnswer).toEqual({ expected: 'Łódź', combining: true });
    expect(renderTemplateCard(note, nt, 1).typeAnswer).toEqual({ expected: 'Poland', combining: true });
    expect(renderTemplateCard(note, nt, 2).front).toContain("Type answer: cloze 3 isn't on this note.");
    const nc = typed('{{type:nc:Capital}}', '{{type:nc:Capital}}');
    const accented = { ...peru, fields: { ...peru.fields, Capital: 'Bogotá' } };
    expect(renderTemplateCard(accented, nc, 0, 'Bogota').back).toBe('<div><code id=typeans><span class=typeGood>Bogotá</span></code></div>');
  });
});

describe('reading aloud', () => {
  const spoken: NoteType = { ...geo, templates: [{ ord: 0, name: 'Spoken', front: '{{Country}}{{tts es_ES:Capital}}', back: '{{FrontSide}}<hr id=answer>{{tts es_ES:Country}}' }] };

  it('gives each side a play button per tag, and the back reads only its own', () => {
    const { front, back } = renderTemplateCard(peru, spoken, 0);
    expect(sideAudio(front)).toEqual({ tts: [{ text: 'Lima', lang: 'es_ES', voices: [], speed: 1 }], hasSound: false, mediaSound: false });
    expect(sideAudio(back).tts.map((t) => t.text)).toEqual(['Peru']);
    expect(cardDocument(front, { css: '', ord: 0, dark: false, autoplay: true })).toContain('onclick="speakTts(0);return false;"');
  });

  it("knows a side with a recording, which plays instead of being read", () => {
    expect(sideAudio('[sound:lima.mp3][anki:tts lang=es_ES]Lima[/anki:tts]').hasSound).toBe(true);
  });

  it('reads only the cloze with cloze-only, as Anki does', () => {
    const note: Note = { id: 'c', deck: 'D', model: 'Cloze', tags: [], fields: { Text: '{{c1::Lima}} and {{c1::Cusco::city}} are in {{c2::Peru}}', Extra: '' } };
    const nt: NoteType = { ...cloze, templates: [{ ord: 0, name: 'Cloze', front: '{{cloze:Text}}{{tts es_ES:cloze-only:Text}}', back: '{{tts es_ES:cloze-only:Text}}' }] };
    const card = renderTemplateCard(note, nt, 0);
    expect(sideAudio(card.front).tts[0].text).toBe('..., city');
    expect(sideAudio(card.back).tts[0].text).toBe('Lima, Cusco');
  });
});

describe('cloze', () => {
  const note: Note = { id: 'c', deck: 'D', model: 'Cloze', tags: [], fields: { Text: '{{c1::Lima}} is the capital of {{c2::Peru::country}}', Extra: 'South America' } };
  it('hides the active cloze on the front and shows the others', () => {
    expect(renderTemplateCard(note, cloze, 1).front).toBe('<span class="cloze-inactive" data-ordinal="1">Lima</span> is the capital of <span class="cloze" data-cloze="Peru" data-ordinal="2">[country]</span>');
    expect(renderTemplateCard(note, cloze, 0).back).toContain('<span class="cloze" data-ordinal="1">Lima</span>');
  });
  it('makes one card per cloze number', () => {
    expect(templateOrdinals(note, cloze)).toEqual([0, 1]);
  });
  it('makes a card for a cloze inside another, and for a cloze in any field', () => {
    expect(templateOrdinals({ ...note, fields: { Text: '{{c1::Paris {{c2::France}}}}', Extra: '' } }, cloze)).toEqual([0, 1]);
    expect(templateOrdinals({ ...note, fields: { Text: '{{c1::Lima}}', Extra: '{{c3::Peru}}' } }, cloze)).toEqual([0, 2]);
  });

  /** Recorded from the real `anki` 26.09.4 package (tests/fixtures/anki/make-template-vectors.py). */
  it.each(vectors.cloze)('makes the cards Anki makes for $text', ({ text, extra, cards }) => {
    const probe: NoteType = { ...cloze, fields: ['Text', 'Back Extra'] };
    const generated = templateOrdinals({ ...note, fields: { Text: text, 'Back Extra': extra } }, probe);
    // A note with no cloze gets card 1 from Anki, only to show an error on; Franki makes none.
    expect(generated).toEqual(Object.entries(cards).filter(([, c]) => !('empty' in c)).map(([ord]) => Number(ord)));
  });

  /** Recorded from the real `anki` 26.09.4 package (tests/fixtures/anki/make-template-vectors.py). */
  it('shows {{#c1}} on card 1 alone, and {{^c1}} on the others, as Anki does', () => {
    const { template, fields, cards } = vectors.clozeConditionals;
    const nt: NoteType = { name: 'Cloze', kind: 'cloze', fields: Object.keys(fields), css: '', templates: [{ ord: 0, name: 'Cloze', front: template, back: template }] };
    for (const [ord, card] of Object.entries(cards)) {
      const { front, back } = renderTemplateCard({ ...note, fields }, nt, Number(ord));
      expect({ front, back }).toEqual(card);
    }
  });

  /** Recorded from the real `anki` 26.09.4 package, with its stock Image Occlusion note type. */
  it.each(vectors.imageOcclusion.notes)('renders an image occlusion note as Anki does (%#)', ({ fields, cards }) => {
    const { name, fields: names, css, front, back } = vectors.imageOcclusion.noteType;
    const io: NoteType = { name, kind: 'cloze', fields: names, css, templates: [{ ord: 0, name, front, back }] };
    const n: Note = { id: 'io', deck: 'D', model: name, tags: [], fields };
    expect(templateOrdinals(n, io)).toEqual(Object.keys(cards).map(Number));
    for (const [ord, card] of Object.entries(cards)) {
      const rendered = renderTemplateCard(n, io, Number(ord));
      expect([rendered.front, rendered.back]).toEqual([card.front, card.back]);
    }
  });
});

describe('templateOrdinals', () => {
  it('skips a template whose front stays empty for this note', () => {
    expect(templateOrdinals(peru, geo)).toEqual([0, 1]);
    expect(templateOrdinals({ ...peru, fields: { ...peru.fields, Flag: '' } }, geo)).toEqual([0]);
  });

  it('makes a card only when the front fills in a non-empty field, whatever text it shows', () => {
    const nt: NoteType = { ...geo, fields: ['Front', 'Back', 'Extra'], templates: [{ ord: 0, name: 'T', front: '{{^Extra}}No extra{{/Extra}}{{Back}}', back: '' }] };
    const make = (fields: Record<string, string>) => templateOrdinals({ ...peru, fields: { Front: 'f', ...fields } }, nt);
    expect(make({ Back: '', Extra: 'x' })).toEqual([]);
    expect(make({ Back: 'b', Extra: 'x' })).toEqual([0]);
    expect(make({ Back: '&nbsp;', Extra: '' })).toEqual([0]);
  });

  /** Recorded from the real `anki` 26.09.4 package (tests/fixtures/anki/make-template-vectors.py). */
  it.each(vectors.cardgen)('$front with $case, tags $tags: $generates', ({ front, fields, tags, generates }) => {
    const nt: NoteType = {
      name: 'Gen', kind: 'normal', fields: ['Front', 'Back', 'Extra'], css: '',
      templates: [{ ord: 0, name: 'T0', front: '{{Front}}', back: '' }, { ord: 1, name: 'T1', front, back: '' }],
    };
    const note: Note = { id: 'n', deck: 'D::E', model: 'Gen', tags, fields };
    expect(templateOrdinals(note, nt).includes(1)).toBe(generates);
  });
});

describe('cardDocument, by language', () => {
  const page = (html: string, extra: Record<string, unknown> = {}) => cardDocument(html, { css: '.card { font-size: 18px; }', ord: 0, dark: false, autoplay: true, ...extra });
  it('marks kanji alone as Japanese when the note is in Japanese, and as nothing otherwise', () => {
    expect(page('今日', { language: 'ja-JP' })).toContain('<html lang="ja">');
    expect(page('今日')).not.toContain('lang="ja"');
  });
  it('sets Thai at the Thai text size, after the deck\'s own CSS', () => {
    const out = page('สวัสดี', { thai: { fontSize: 32, lineHeight: 48 } });
    expect(out).toContain('<html lang="th">');
    expect(out.indexOf('html[lang="th"] body.card { font-size: 32px; line-height: 1.50; }')).toBeGreaterThan(out.indexOf('.card { font-size: 18px; }'));
    expect(page('hello', { thai: { fontSize: 32, lineHeight: 48 } })).not.toContain('lang="th"');
  });
});

describe('cardDocument', () => {
  it('scrolls to the answer line, so a back that repeats a tall image still shows the answer', () => {
    const doc = cardDocument('<img src="a.jpg"><hr id=answer>John Tyler', { css: '', ord: 0, dark: false, autoplay: false });
    expect(doc).toContain("document.getElementById('answer')");
    expect(doc).toContain("addEventListener('load', showAnswer)");
  });
  it('stops the answer scroll short of the language pill, and not otherwise', () => {
    const html = '<img src="a.jpg"><hr id=answer>Faroe Islands';
    expect(cardDocument(html, { css: '', ord: 0, dark: false, autoplay: false, underPill: true })).toContain('.top + window.pageYOffset - 52)');
    expect(cardDocument(html, { css: '', ord: 0, dark: false, autoplay: false })).toContain('.top + window.pageYOffset - 0)');
  });
  it('opens a text front as far down as its answer needs, and a front with media at the answer line', () => {
    const doc = cardDocument('<div>ภ</div><hr id=answer>Low class', { css: '', ord: 0, dark: false, autoplay: false });
    expect(doc).toContain("document.querySelector('#qa img, #qa video, #qa canvas, #qa object')");
    expect(doc).toContain('window.scrollTo(0, document.documentElement.scrollHeight)');
  });
  it('hides a skill card\'s question line on its answer side only', () => {
    expect(cardDocument('x', { css: '', ord: 0, dark: false, autoplay: false })).toContain('#qa:has(#answer) .skill-ask { display: none !important; }');
  });
  it('wraps the card with its CSS, Anki body classes and sound buttons', () => {
    const doc = cardDocument('Hi [sound:hello.mp3]', { css: '.card { color: red; }', ord: 1, dark: true, autoplay: true });
    expect(doc).toContain('<body class="card card2 nightMode night_mode">');
    expect(doc).toContain('.card { color: red; }');
    expect(doc).toContain('data-sound="hello.mp3"');
    expect(doc).toContain('window.startAutoplay = function () {');
    expect(doc).toContain('  playFrom(0);\n};');
  });

  it("defines anki.imageOcclusion before the card's own script calls it, with Anki's layout for it", () => {
    const { noteType, notes } = vectors.imageOcclusion;
    const front = notes[0].cards[0].front;
    const doc = cardDocument(front, { css: noteType.css, ord: 0, dark: false, autoplay: false });
    const head = doc.slice(0, doc.indexOf('<body'));
    expect(head).toContain('#image-occlusion-container img { position: absolute; top: 0; left: 0; width: 100%; height: 100%;');
    expect(head.indexOf('#image-occlusion-canvas {')).toBeLessThan(head.indexOf(noteType.css));
    const script = /<script>([\s\S]*?)<\/script><\/head>/.exec(doc)![1];
    const win: { anki?: { imageOcclusion: { setup: unknown } } } = {};
    new Function('window', 'document', script)(win, {});
    expect(typeof win.anki?.imageOcclusion.setup).toBe('function');
    expect(doc.indexOf('anki.imageOcclusion.setup();')).toBeGreaterThan(doc.indexOf('<body'));
  });

  it("paints the page in the app's colors when given them", () => {
    const doc = cardDocument('Hi', { css: '', ord: 0, dark: true, autoplay: false, colors: { background: '#123456', text: '#abcdef', cloze: '#fedcba' } });
    expect(doc).toContain('background: #123456; color: #abcdef;');
    expect(doc).toContain('.cloze { font-weight: bold; color: #fedcba; }');
  });

  it('keeps a deck\'s white .card background out of dark mode, after the deck\'s own CSS', () => {
    const css = '.card { background-color: white; color: black; }';
    const dark = cardDocument('Hi', { css, ord: 0, dark: true, autoplay: false, colors: { background: '#123456', text: '#abcdef', cloze: '#fedcba' } });
    expect(dark.indexOf('body.card { background: #123456; color: #abcdef; }')).toBeGreaterThan(dark.indexOf(css));
    expect(cardDocument('Hi', { css, ord: 0, dark: false, autoplay: false })).not.toContain('body.card {');
  });
});

describe('a side with an image', () => {
  const page = (html: string, extra: Record<string, unknown> = {}) => cardDocument(html, { css: '', ord: 0, dark: false, autoplay: false, ...extra });
  it('stays hidden until its images are in, so Show answer places it once instead of shifting and scrolling', () => {
    expect(page('<img src="flag.svg"><hr id="answer">Barbados')).toContain('<html class="hold">');
  });
  it('shows a side with no image at once', () => {
    expect(page('<div>kot</div><hr id="answer">cat')).not.toContain('class="hold"');
  });
});

describe('autoplay', () => {
  it("holds a deck's own <audio autoplay> and <video autoplay> until the page is shown", () => {
    expect(holdMediaAutoplay('<audio src="a.mp3" autoplay></audio>')).toBe('<audio src="a.mp3" data-autoplay></audio>');
    expect(holdMediaAutoplay('<VIDEO autoplay="autoplay" muted src=v.mp4>')).toBe('<VIDEO data-autoplay muted src=v.mp4>');
    expect(holdMediaAutoplay("<audio autoplay='' controls/>")).toBe('<audio data-autoplay controls/>');
    // Only the attribute, and only on media.
    expect(holdMediaAutoplay('<audio data-autoplayer="x" src="autoplay.mp3"></audio>')).toBe('<audio data-autoplayer="x" src="autoplay.mp3"></audio>');
    expect(holdMediaAutoplay('<div autoplay>autoplay</div>')).toBe('<div autoplay>autoplay</div>');
  });

  it('plays the held media once the page is shown, with the preset autoplaying', () => {
    const page = cardDocument('<audio src="a.mp3" autoplay></audio>', { css: '', ord: 0, dark: false, autoplay: true });
    let plays = 0;
    const media = { muted: false, play: () => { plays++; return Promise.resolve(); } };
    const document = { getElementById: () => null, querySelectorAll: (sel: string) => (sel === '[data-autoplay]' ? [media] : []) };
    const window: { startAutoplay?: () => void; addEventListener?: () => void } = { addEventListener: () => {} };
    const script = page.match(/<script>\nvar player[\s\S]*?<\/script>/)![0].replace(/<\/?script>/g, '');
    new Function('document', 'Audio', 'window', script)(document, undefined, window);
    expect(plays).toBe(0);
    new Function('window', START_AUTOPLAY)(window);
    new Function('window', START_AUTOPLAY)(window);
    expect(plays).toBe(1);
  });

  it("holds media that makes a sound when the page doesn't autoplay (the preset, Quiet mode, the volume warning), and plays a muted video", () => {
    const page = cardDocument('<audio src="a.mp3" autoplay></audio><video src="v.mp4" autoplay muted></video>', { css: '', ord: 0, dark: false, autoplay: false });
    const played: string[] = [];
    const media = [
      { name: 'audio', muted: false, play: () => { played.push('audio'); return Promise.resolve(); } },
      { name: 'video', muted: true, play: () => { played.push('video'); return Promise.resolve(); } },
    ];
    const document = { getElementById: () => null, querySelectorAll: (sel: string) => (sel === '[data-autoplay]' ? media : []) };
    const window: { startAutoplay?: () => void; addEventListener?: () => void } = { addEventListener: () => {} };
    const script = page.match(/<script>\nvar player[\s\S]*?<\/script>/)![0].replace(/<\/?script>/g, '');
    new Function('document', 'Audio', 'window', script)(document, undefined, window);
    new Function('window', START_AUTOPLAY)(window);
    expect(played).toEqual(['video']);
  });

  it("says when a side's own media will make a sound as it's shown", () => {
    expect(sideAudio('<audio src="a.mp3" autoplay></audio>').mediaSound).toBe(true);
    expect(sideAudio('<VIDEO autoplay="autoplay" src=v.mp4>').mediaSound).toBe(true);
    expect(sideAudio('<video autoplay muted src=v.mp4>').mediaSound).toBe(false);
    expect(sideAudio('<audio src="a.mp3" controls></audio>').mediaSound).toBe(false);
    expect(sideAudio('<audio data-autoplayer="x" src="autoplay.mp3"></audio>').mediaSound).toBe(false);
  });

  /** Runs a page's player script with a stand-in Audio, and says which files played, in order. `shown` runs START_AUTOPLAY, as the app does once the page is on screen. */
  function runPlayer(page: string, shown = true, app?: { postMessage(data: string): void }) {
    const played: string[] = [];
    const players: { file: string; onended?: () => void; paused: boolean; pause(): void; play(): void; listeners: Record<string, (() => void)[]>; emit(ev: string): void }[] = [];
    function Audio(this: (typeof players)[number], file: string) {
      const listeners: Record<string, (() => void)[]> = {};
      Object.assign(this, {
        file, paused: false, listeners, pause() { this.paused = true; }, play() { played.push(file); },
        addEventListener(ev: string, fn: () => void) { (listeners[ev] ??= []).push(fn); },
        emit(ev: string) { for (const fn of listeners[ev] ?? []) fn(); },
      });
      players.push(this);
    }
    const files = [...page.matchAll(/data-sound="([^"]+)"/g)].map((m) => m[1]);
    const document = { getElementById: () => null, querySelectorAll: (sel: string) => (sel === '[data-sound]' ? files.map((sound) => ({ dataset: { sound } })) : []) };
    const script = page.match(/<script>\nvar player[\s\S]*?<\/script>/)![0].replace(/<\/?script>/g, '');
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const window: { startAutoplay?: () => void; ReactNativeWebView?: typeof app; addEventListener?: () => void } = { ReactNativeWebView: app, addEventListener: () => {} };
    const { playSound, tapSound } = new Function('document', 'Audio', 'window', `${script}; return { playSound, tapSound };`)(document, Audio, window) as Record<'playSound' | 'tapSound', (f: string) => void>;
    const start = () => new Function('window', START_AUTOPLAY)(window);
    if (shown) start();
    return { played, players, playSound, tapSound, window, start };
  }
  const opts = { css: '', ord: 0, dark: false };

  it('tells the app when each sound starts and ends, for Auto Advance to wait on', () => {
    const sent: string[] = [];
    const { players, playSound } = runPlayer(cardDocument('[sound:a.mp3]', { ...opts, autoplay: false }), true, { postMessage: (d) => sent.push(d) });
    playSound('a.mp3');
    players[0].emit('playing');
    players[0].emit('ended');
    expect(sent.map(pageAudioMessage)).toEqual(['start', 'end']);
    expect(pageAudioMessage('{"sound":"a.mp3"}')).toBeUndefined();
    expect(pageAudioMessage('not json')).toBeUndefined();
  });

  it("plays each of a side's sounds in turn, as Anki does", () => {
    const { played, players } = runPlayer(cardDocument('[sound:word.mp3] a sentence [sound:sentence.mp3]', { ...opts, autoplay: true }));
    expect(played).toEqual(['word.mp3']);
    players[0].onended!();
    expect(played).toEqual(['word.mp3', 'sentence.mp3']);
    players[1].onended!();
    expect(played).toEqual(['word.mp3', 'sentence.mp3']);
  });

  it('waits to be shown before playing, and plays once however often it is told to', () => {
    // The next card's page is loaded out of sight while the current card is studied.
    const page = runPlayer(cardDocument('[sound:a.mp3][sound:b.mp3]', { ...opts, autoplay: true }), false);
    expect(page.played).toEqual([]);
    page.start();
    page.start();
    expect(page.played).toEqual(['a.mp3']);
  });

  it('stops the rest when a play button is tapped, and plays nothing on its own without autoplay', () => {
    const tapped = runPlayer(cardDocument('[sound:a.mp3][sound:b.mp3]', { ...opts, autoplay: true }));
    tapped.playSound('b.mp3');
    expect(tapped.players[0].paused).toBe(true);
    expect(tapped.played).toEqual(['a.mp3', 'b.mp3']);
    expect(runPlayer(cardDocument('[sound:a.mp3][sound:b.mp3]', { ...opts, autoplay: false })).played).toEqual([]);
  });

  it('stops the sound playing at a tap, and asks the app for the tapped one, which plays it once the headphones are awake', () => {
    const sent: string[] = [];
    const page = runPlayer(cardDocument('[sound:a.mp3][sound:b.mp3]', { ...opts, autoplay: true }), true, { postMessage: (d) => sent.push(d) });
    page.tapSound('b.mp3');
    expect(page.players[0].paused).toBe(true);
    expect(page.played).toEqual(['a.mp3']);
    expect(sent.map(soundTapped)).toEqual(['b.mp3']);
    new Function('window', playSoundScript(sent.map(soundTapped)[0]!))(page.window);
    expect(page.played).toEqual(['a.mp3', 'b.mp3']);
  });

  it('plays a tapped sound itself with no app to ask', () => {
    const page = runPlayer(cardDocument('[sound:a.mp3]', { ...opts, autoplay: false }));
    page.tapSound('a.mp3');
    expect(page.played).toEqual(['a.mp3']);
  });

  it("reads only a play button's message as a tapped sound", () => {
    expect(soundTapped(JSON.stringify({ sound: 'it\'s "here".mp3' }))).toBe('it\'s "here".mp3');
    expect(soundTapped('{"tap":true}')).toBeUndefined();
    expect(soundTapped(JSON.stringify({ tts: 0 }))).toBeUndefined();
    expect(soundTapped('not json')).toBeUndefined();
  });
});

describe('Replay audio', () => {
  it("plays the question's sounds, then the side's own, in order, whether or not the preset autoplays", () => {
    expect(soundFiles('<b>kot</b>[sound:kot.mp3] and [sound:kot 2.mp3]')).toEqual(['kot.mp3', 'kot 2.mp3']);
    expect(replayScript(['a.mp3'])).toBe('window.replay && window.replay(["a.mp3"]); true;');
    const page = cardDocument('[sound:b.mp3]', { css: '', ord: 0, dark: false, autoplay: false });
    expect(page).toContain('window.replay = function (first)');
  });
});
