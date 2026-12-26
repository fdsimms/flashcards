import { describe, expect, it } from 'vitest';
import { grammarPoint } from '../../src/core/grammar';
import { FORMS_MAX_INTERVAL_DAYS } from '../../src/core/skillTag';
import type { Language } from '../../src/reader/api';
import { ALSO_FORM_LABELS, FRAME_PATTERNS, patternForms, builtinFormLabels, fillersFor, frameSaying, frameView, withDerivedForms, type FrameFiller } from '../../src/tools/frames';
import { GRAMMAR_QUESTIONS, newLessons, drawPointQuestion, framePoint, framesOfPoint, lessonExamples, pointFrames, pointMissing, pointSentences } from '../../src/tools/grammarCards';
import { coursePointOrder } from '../../src/tools/courses';
import { wordKind } from '../../src/tools/frameLesson';
import {
  coverable, drawRound, drillCapped, drillMaxDays, drillOfTags, drillQuestions, fillerOf, frameSections, GRAMMAR_STEPS, FRAMES_STEPS, holdable, missingByCard, questionKey, releasable, uncoverable, skillDrafts, skillGroups, skillSections, stepWaits, type SkillCardInfo,
} from '../../src/tools/skills';
import type { Note } from '../../src/core/types';
import { withoutCourse } from '../support/withoutCourse';

/** A seeded random, so a draw is the same every run. */
const seeded = (seed = 7) => { let state = seed; return () => { state = (state * 16807) % 2147483647; return state / 2147483647; }; };

const FORMS: Record<string, [string, string]> = {
  'te-form · plain': ['て', 'て'], 'past · plain': ['た', 'た'], 'desire · plain': ['たい', 'たい'], 'polite · present': ['ます', 'ます'],
  'polite · past': ['ました', 'ました'], 'polite · negative': ['ません', 'ません'], 'polite · past negative': ['ませんでした', 'ませんでした'],
  'negative · plain': ['ない', 'ない'], 'negative · plain past': ['なかった', 'なかった'], 'volitional · polite': ['ましょう', 'ましょう'],
};
/** An ichidan verb as a slot word, with every form a pattern asks for and the two たい forms made from it. */
const verb = (id: string, stem: string, kana: string, meaning: string, transitive = true): FrameFiller => ({
  id, text: `${stem}る`, roman: `${kana}る`, meaning, transitive, categories: ['action'],
  forms: {
    ...Object.fromEntries(Object.entries(FORMS).map(([label, [w, r]]) => [label, { text: `${stem}${w}`, roman: `${kana}${r}` }])),
    'desire · negative': { text: `${stem}たくない`, roman: `${kana}たくない` },
    'desire · past': { text: `${stem}たかった`, roman: `${kana}たかった` },
  },
});
const VERBS = [verb('1', '食べ', 'たべ', 'to eat', false), verb('2', '見', 'み', 'to watch'), verb('3', '届け', 'とどけ', 'to deliver'), verb('4', '調べ', 'しらべ', 'to check'), verb('5', '数え', 'かぞえ', 'to count')];

describe('the grammar points a language has cards for', () => {
  it('are the points its patterns name, in the order they are learned, each with a plain sentence to start on', () => {
    const points = pointFrames('ja');
    expect(points.map((p) => p.point)).toEqual(coursePointOrder('ja'));
    for (const p of points) {
      expect(grammarPoint(p.point)?.name, p.point).toBe(p.title);
      expect(p.base.length, p.point).toBeGreaterThan(0);
      for (const id of [...p.base, ...p.later]) expect(frameSaying('ja', id)?.pattern.point, id).toBe(p.point);
    }
    expect(points.find((p) => p.point === 'ja.tai')).toMatchObject({ base: ['want-to'], later: ['not-want-to', 'wanted-to'] });
    // A language with no patterns of the app's has none.
    expect(pointFrames('en')).toEqual([]);
    expect(framePoint('ja', 'want-to')).toBe('ja.tai');
    expect(framePoint('ja', 'where-is')).toBeUndefined();
  });

  it('are a step each, with the point\'s name as the title and a card that waits', () => {
    const ja = GRAMMAR_STEPS.filter((s) => s.language === 'ja');
    expect(ja.map((s) => s.id)).toEqual(coursePointOrder('ja').map((p) => `grammar-${p}`));
    expect(ja.every((s) => stepWaits(s, 'ja'))).toBe(true);
    expect(skillGroups('ja').find((g) => g.id === 'grammar')).toMatchObject({ title: 'Grammar', count: ja.length });
    expect(skillGroups('en').some((g) => g.id === 'grammar')).toBe(false);
    const drafts = skillDrafts('ja', 'Japanese', ['grammar']);
    expect(drafts.map((d) => d.tags[1])).toEqual(ja.map((s) => `skill::drill::${s.id}`));
    expect(drafts.every((d) => d.suspended)).toBe(true);
    const want = drafts[ja.findIndex((s) => s.point === 'ja.tai')];
    expect(want.fields.Front).toContain('Japanese · Grammar: Want to (たい)');
    expect(want.fields.Back).toContain('___です');
    expect(drillOfTags(want.tags)).toMatchObject({ language: 'ja', step: { group: 'grammar', point: 'ja.tai' } });
  });

  it('take their frames out of Sentence frames: no card of its own is written for one', () => {
    const written = skillDrafts('ja', 'Japanese', skillGroups('ja').map((g) => g.id)).flatMap((d) => d.tags);
    expect(written).not.toContain('skill::drill::frames-ja-want-to');
    expect(written).not.toContain('skill::drill::frames-ja-not-want-to');
    expect(written).toContain('skill::drill::frames-ja-where-is');
    // The step is still there, so a card written before is still read as that frame's.
    expect(FRAMES_STEPS.some((s) => s.id === 'frames-ja-want-to')).toBe(true);
  });
});

describe('every language with patterns of its own', () => {
  const word = (text: string, meaning: string, cat: 'action' | 'quality', forms?: FrameFiller['forms']): FrameFiller => ({ id: text, text, roman: `r-${text}`, meaning, categories: [cat], ...(forms ? { forms } : {}) });
  const said = (language: Parameters<typeof frameView>[0], frame: string, filler: FrameFiller) => { const v = frameView(language, { frame, filler }, 'khrap')!; return [v.english, v.text]; };

  it('has its points in the order they are learned', () => {
    const points = (l: Parameters<typeof pointFrames>[0]) => pointFrames(l).map((p) => p.point);
    // Their points come in their courses' order (src/tools/courses/).
    expect(points('th')).toEqual(coursePointOrder('th'));
    expect(points('es')).toEqual(coursePointOrder('es'));
    // Three of German's tell its forms apart in a text (modals, the passive, the genitive) and have no card.
    expect(points('de')).toEqual(coursePointOrder('de'));
    expect(points('fr')).toEqual(coursePointOrder('fr'));
    expect(points('pl')).toEqual(coursePointOrder('pl'));
    expect(points('ru')).toEqual(coursePointOrder('ru'));
    expect(points('nb')).toEqual(coursePointOrder('nb'));
    expect(points('el')).toEqual(coursePointOrder('el'));
    // Keigo is for reading, and has no card.
    expect(points('ja')).toEqual(coursePointOrder('ja'));
  });

  it("asks a Polish noun's genitive after nie, and leaves out a word that has none", () => {
    const kawa: FrameFiller = { id: 'kawa', text: 'kawa', meaning: 'coffee', categories: ['food'], noun: 'mass', forms: { 'genitive · singular': { text: 'kawy' } } };
    expect(said('pl', 'i-have-no', kawa)).toEqual(["I don't have any coffee.", 'Nie mam kawy']);
    expect(said('pl', 'there-is-no', kawa)).toEqual(["There's no coffee.", 'Nie ma kawy']);
    // An activity in "I don't like" is a verb, with no genitive to ask.
    const plywac: FrameFiller = { id: 'pływać', text: 'pływać', meaning: 'to swim', categories: ['activity'] };
    expect(fillersFor([kawa, plywac], frameSaying('pl', 'dont-like')!).map((f) => f.id)).toEqual(['kawa']);
  });

  it('names only points of its own language, and asks only for forms its notes have', () => {
    for (const [language, labels] of Object.entries(builtinFormLabels())) {
      for (const label of labels) expect([...patternForms(language as Language), ...(ALSO_FORM_LABELS[language as Language] ?? [])], `${language} ${label}`).toContain(label);
    }
    for (const [language, patterns] of Object.entries(FRAME_PATTERNS)) for (const [id, p] of Object.entries(patterns ?? {})) {
      if (!p.point) { expect(p.later, `${language} ${id}`).toBeUndefined(); continue; }
      expect(grammarPoint(p.point)?.language, `${language} ${id}`).toBe(language);
    }
  });

  it("asks only sentences that are the point itself: a pattern with a word of its own stays a frame", () => {
    // "Still", "can", "might", "planning to" and "should" use a point's form, but each is its own thing to know, with its own card.
    for (const [language, id] of [['ja', 'still'], ['ja', 'myself'], ['ja', 'might'], ['th', 'might'], ['th', 'planning'], ['th', 'not-anymore'], ['de', 'can'], ['de', 'need-to'], ['de', 'should'], ['de', 'might'], ['fr', 'want-to'], ['fr', 'should'], ['pl', 'can'], ['es', 'should']] as const) {
      expect(frameSaying(language, id)?.pattern.point, `${language} ${id}`).toBeUndefined();
      expect(skillDrafts(language, 'x', skillGroups(language).map((g) => g.id)).some((d) => d.tags.includes(`skill::drill::frames-${language}-${id}`)), `${language} ${id}`).toBe(true);
    }
    expect(framesOfPoint('th', 'th.future', true)).toEqual(['going-to']);
    expect(framesOfPoint('ja', 'ja.te_iru', true)).toEqual(['right-now', 'was-doing', 'not-right-now']);
    expect(framesOfPoint('de', 'de.subjunctive', true)).toEqual(['would', 'id-like-to']);
    // The same frames `pointFrames` lists for every point with a card, and none for a point of another language or no catalog point.
    for (const language of Object.keys(FRAME_PATTERNS) as Language[]) {
      for (const p of pointFrames(language)) {
        expect(framesOfPoint(language, p.point, false)).toEqual(p.base);
        expect(framesOfPoint(language, p.point, true)).toEqual([...p.base, ...p.later]);
      }
    }
    expect(framesOfPoint('de', 'th.future', true)).toEqual([]);
    expect(framesOfPoint('th', 'th.nope', true)).toEqual([]);
  });

  it('keeps one slot in a point that needs two clauses, with the other clause fixed', () => {
    const eat = word('กิน', 'to eat', 'action');
    expect(said('th', 'if-tell', eat)).toEqual(["If I eat, I'll tell you.", 'ถ้ากิน จะบอกครับ']);
    expect(said('th', 'because-its', word('แพง', 'expensive', 'quality'))).toEqual(["Because it's expensive.", 'เพราะมันแพงครับ']);
    expect(said('de', 'because-must', word('arbeiten', 'to work', 'action'))).toEqual(["I'm staying because I have to work.", 'Ich bleibe, weil ich arbeiten muss']);
    // Japanese takes each from the verb's Forms field, and makes the polite causative from the plain one.
    const forms = withDerivedForms({ 'conditional · たら': { text: '食べたら', roman: 'たべたら' }, 'conditional · ば': { text: '食べれば', roman: 'たべれば' }, 'causative · plain': { text: '食べさせる', roman: 'たべさせる' } }, new Set(['causative · polite']));
    expect(forms?.['causative · polite']).toEqual({ text: '食べさせます', roman: 'たべさせます' });
    const taberu = word('食べる', 'to eat', 'action', forms);
    expect(said('ja', 'if-tell', taberu)).toEqual(["If I eat, I'll tell you.", '食べたら、教えます']);
    expect(said('ja', 'if-understand', taberu)).toEqual(["If you eat, you'll understand.", '食べれば分かります']);
    expect(said('ja', 'make-him', taberu)).toEqual(["I'll make him eat.", '彼に食べさせます']);
  });

  it('reads as short sentences', () => {
    const eat = word('กิน', 'to eat', 'action');
    expect(said('th', 'have-done', eat)).toEqual(["I've already eaten.", 'กินแล้วครับ']);
    expect(said('th', 'ever', eat)).toEqual(['Have you ever eaten?', 'เคยกินไหมครับ']);
    expect(said('th', 'or-not', word('เผ็ด', 'spicy', 'quality'))).toEqual(['Is it spicy or not?', 'เผ็ดหรือเปล่าครับ']);
    const comer = word('comer', 'to eat', 'action', { 'preterite · yo': { text: 'comí' }, 'imperfect · yo': { text: 'comía' }, 'future · yo': { text: 'comeré' }, 'conditional · yo': { text: 'comería' }, 'present subjunctive · tú': { text: 'comas' } });
    expect(said('es', 'have-done', comer)).toEqual(["I've already eaten.", 'Ya comí']);
    expect(said('es', 'didnt-yesterday', comer)).toEqual(["I didn't eat yesterday.", 'Ayer no comí']);
    expect(said('es', 'used-to', comer)).toEqual(['I used to eat.', 'Antes comía']);
    // A sentence that opens with the slot's word starts with a capital.
    expect(said('es', 'will-do', comer)).toEqual(["I'll eat.", 'Comeré']);
    expect(said('es', 'wont', comer)).toEqual(["I won't eat.", 'No comeré']);
    expect(said('es', 'would', comer)).toEqual(['I would eat.', 'Comería']);
    expect(said('es', 'want-you-to', comer)).toEqual(['I want you to eat.', 'Quiero que comas']);
    const perfect = word('comer', 'to eat', 'action', { 'perfect · participle': { text: 'comido' }, 'progressive · gerund': { text: 'comiendo' } });
    expect(said('es', 'i-have', perfect)).toEqual(['I have eaten.', 'He comido']);
    expect(said('es', 'i-had', perfect)).toEqual(['I had eaten.', 'Había comido']);
    expect(said('es', 'i-am-doing', perfect)).toEqual(["I'm eating.", 'Estoy comiendo']);
    const fao = word('τρώω', 'to eat', 'action', { 'perfect · εγώ': { text: 'έχω φάει' }, 'pluperfect · εγώ': { text: 'είχα φάει' } });
    expect(said('el', 'i-have', fao)).toEqual(['I have eaten.', 'Έχω φάει']);
    expect(said('el', 'i-had', fao)).toEqual(['I had eaten.', 'Είχα φάει']);
    expect(said('de', 'would', word('kommen', 'to come', 'action'))).toEqual(['I would come.', 'Ich würde kommen']);
    const manger = word('manger', 'to eat', 'action', { 'perfect · participle': { text: 'mangé' }, 'imperfect · il': { text: 'mangeait' }, 'future · il': { text: 'mangera' }, 'conditional · il': { text: 'mangerait' }, 'subjunctive · il': { text: 'mange' } });
    expect(said('fr', 'he-did', manger)).toEqual(['He ate.', 'Il a mangé']);
    expect(said('fr', 'he-used-to', manger)).toEqual(['He used to eat.', 'Il mangeait']);
    expect(said('fr', 'he-will', manger)).toEqual(["He'll eat.", 'Il mangera']);
    expect(said('fr', 'he-would-do', manger)).toEqual(['He would eat.', 'Il mangerait']);
    expect(said('fr', 'want-him-to', manger)).toEqual(['I want him to eat.', "Je veux qu'il mange"]);
    const spise = word('spise', 'to eat', 'action', { 'past · jeg': { text: 'spiste' }, 'perfect · participle': { text: 'spist' } });
    expect(said('nb', 'i-did', spise)).toEqual(['I ate yesterday.', 'Jeg spiste i går']);
    expect(said('nb', 'i-have', spise)).toEqual(['I have eaten.', 'Jeg har spist']);
    expect(said('nb', 'i-had', spise)).toEqual(['I had eaten.', 'Jeg hadde spist']);
    const essen = word('essen', 'to eat', 'action', { 'past · ich': { text: 'aß' }, 'perfect · participle': { text: 'gegessen' } });
    expect(said('de', 'i-did', essen)).toEqual(['I ate.', 'Ich aß']);
    expect(said('de', 'i-have', essen)).toEqual(['I have eaten.', 'Ich habe gegessen']);
    // A verb whose perfect takes sein or être doesn't fit the pattern with haben or avoir.
    const sayings = (l: 'de' | 'fr', id: string) => frameSaying(l, id)!;
    expect(fillersFor([word('gehen', 'to go', 'action', { 'perfect · participle': { text: 'gegangen' } }), essen], sayings('de', 'i-have')).map((f) => f.text)).toEqual(['essen']);
    expect(fillersFor([word('aller', 'to go', 'action', { 'perfect · participle': { text: 'allé' } }), manger], sayings('fr', 'he-did')).map((f) => f.text)).toEqual(['manger']);
    // Greek's forms come with their particle, and a verb's form has no romanized line of its own.
    const troo = word('τρώω', 'to eat', 'action', { 'past · εγώ': { text: 'έφαγα' }, 'future · εγώ': { text: 'θα φάω' }, 'subjunctive · εγώ': { text: 'να φάω' } });
    expect(said('el', 'i-did', troo)).toEqual(['I ate.', 'Έφαγα']);
    expect(said('el', 'will-do', troo)).toEqual(["I'll eat.", 'Θα φάω']);
    expect(said('el', 'want-to', troo)).toEqual(['I want to eat.', 'Θέλω να φάω']);
    expect(frameView('el', { frame: 'want-to', filler: troo })?.roman).toBeUndefined();
    expect(said('pl', 'he-has', word('jeść', 'to eat', 'action', { 'past · on': { text: 'jadł' } }))).toEqual(['He has already eaten.', 'On już jadł']);
  });
});

describe('the sentences missed on an earlier day', () => {
  const step = GRAMMAR_STEPS.find((s) => s.id === 'grammar-ja.tai')!;
  const round = (missed: string[], recent: string[] = [], later = false, words = VERBS) => drawRound(step, seeded(), 'ja', undefined, recent, [], words, later, missed).map(questionKey);

  it('start the round, oldest miss first, however lately they were asked', () => {
    const got = round(['want-to:4', 'want-to:2'], VERBS.map((v) => `want-to:${v.id}`));
    expect(got.slice(0, 2)).toEqual(['want-to:4', 'want-to:2']);
    expect(got).toHaveLength(GRAMMAR_QUESTIONS);
    expect(new Set(got).size).toBe(got.length);
    // More of them than a round asks: the rest wait for the next.
    expect(round(['5', '4', '3', '2', '1'].map((id) => `want-to:${id}`))).toEqual(['5', '4', '3', '2'].map((id) => `want-to:${id}`));
  });

  it('pass over one that cannot be asked now: a word gone or said to be odd there, or a pattern that waits for the card to settle', () => {
    expect(round(['want-to:9', 'want-to:3'])[0]).toBe('want-to:3');
    const odd = VERBS.map((v) => (v.id === '3' ? { ...v, odd: ['want-to'] } : v));
    expect(round(['want-to:3'], [], false, odd)).not.toContain('want-to:3');
    expect(round(['wanted-to:3'])).not.toContain('wanted-to:3');
    expect(round(['wanted-to:3'], [], true)[0]).toBe('wanted-to:3');
  });

  it("start a frame's round too, where it asks for a form of the word", () => {
    const frame = FRAMES_STEPS.find((s) => s.id === 'frames-ja-could-you')!;
    const keys = drawRound(frame, seeded(), 'ja', undefined, [], [], VERBS, false, ['could-you:5']).map(questionKey);
    expect(keys[0]).toBe('could-you:5');
    expect(new Set(keys).size).toBe(drillQuestions(frame));
  });
});

describe("a grammar card's sentences", () => {
  it('are four, from the plain frames only until the card has settled', () => {
    const step = GRAMMAR_STEPS.find((s) => s.id === 'grammar-ja.tai')!;
    expect(drillQuestions(step)).toBe(GRAMMAR_QUESTIONS);
    const plain = drawRound(step, seeded(), 'ja', undefined, [], [], VERBS, false);
    expect(plain).toHaveLength(4);
    expect(new Set(plain.map((q) => (q.kind === 'frame' ? q.frame : '')))).toEqual(new Set(['want-to']));
    // No sentence twice in a round.
    expect(new Set(plain.map((q) => (q.kind === 'frame' ? `${q.frame}:${q.filler.id}` : ''))).size).toBe(4);
    // Fewer different sentences than questions: the round is as long as there are sentences, none asked twice.
    const few = drawRound(step, seeded(), 'ja', undefined, [], [], VERBS.slice(0, 2), false);
    expect(few).toHaveLength(2);
    expect(new Set(few.map((q) => (q.kind === 'frame' ? `${q.frame}:${q.filler.id}` : ''))).size).toBe(2);
    const all = new Set<string>();
    const random = seeded(3);
    for (let i = 0; i < 10; i++) for (const q of drawRound(step, random, 'ja', undefined, [], [], VERBS, true)) if (q.kind === 'frame') all.add(q.frame);
    expect(all).toEqual(new Set(['want-to', 'not-want-to', 'wanted-to']));
  });

  it('never asks a sentence twice in a round while there is another to ask', () => {
    const random = seeded(5);
    const step = GRAMMAR_STEPS.find((s) => s.point === 'pl.locative')!;
    // One of its two patterns takes a person and the other a thing: with one thing to say, taking turns asked that sentence twice.
    const noun = (id: string, kind: string): FrameFiller => ({ id, text: id, meaning: id, english: id, categories: [kind], noun: 'count', forms: { 'locative · singular': { text: `${id}u` } } } as never);
    const words = [noun('phone', 'thing'), noun('brother', 'person'), noun('son', 'person'), noun('sister', 'person')];
    for (let i = 0; i < 200; i++) {
      const keys = drawRound(step, random, 'pl', undefined, [], [], words).map(questionKey);
      expect(new Set(keys).size).toBe(keys.length);
    }
    // With fewer sentences than questions the round is as long as they are.
    expect(drawRound(step, random, 'pl', undefined, [], [], words.slice(0, 1))).toHaveLength(1);
  });

  it('go round the frames, not the same pattern twice running while there is another', () => {
    const random = seeded(11);
    let previous = drawPointQuestion('ja', 'ja.te_shimau', VERBS, false, undefined, random);
    for (let i = 0; i < 30; i++) {
      const next = drawPointQuestion('ja', 'ja.te_shimau', VERBS, false, previous, random)!;
      expect(next.frame).not.toBe(previous!.frame);
      previous = next;
    }
    expect(framesOfPoint('ja', 'ja.te_shimau', false)).toEqual(['finished-doing', 'by-mistake']);
  });

  it('read as short sentences in both languages', () => {
    const eat = VERBS[0];
    const said = (frame: string) => { const v = frameView('ja', { frame, filler: eat })!; return [v.english, v.text]; };
    expect(said('will-do')).toEqual(["I'll eat.", '食べます']);
    expect(said('wont')).toEqual(["I won't eat.", '食べません']);
    expect(said('did-not')).toEqual(["I didn't eat.", '食べませんでした']);
    expect(said('have-done')).toEqual(["I've already eaten.", 'もう食べた']);
    expect(said('didnt-yesterday')).toEqual(["I didn't eat yesterday.", '昨日は食べなかった']);
    expect(said('was-doing')).toEqual(['I was eating.', '食べていました']);
    expect(said('not-right-now')).toEqual(["I'm not eating right now.", '今は食べていません']);
    expect(said('lets')).toEqual(["Let's eat.", '食べましょう']);
    expect(said('shall-we')).toEqual(['Shall we eat?', '食べましょうか']);
    // てしまう is both meanings, so two prompts have the one sentence.
    expect(said('finished-doing')).toEqual(["I've finished eating.", '食べてしまいました']);
    expect(said('by-mistake')).toEqual(["I've eaten by mistake.", '食べてしまいました']);
  });

  it('wait for enough words, and say how many more', () => {
    expect(pointSentences('ja', 'ja.tai', VERBS)).toEqual({ have: 5, words: 'action or task words' });
    expect(pointMissing('ja', 'ja.tai', VERBS, false)).toBeUndefined();
    // A round's four questions, so a card starts on as many sentences as it asks.
    expect(pointMissing('ja', 'ja.tai', VERBS.slice(0, 4), false)).toBeUndefined();
    expect(pointMissing('ja', 'ja.tai', VERBS.slice(0, 3), false)).toBe('1 more action or task word');
    // Two patterns make four sentences from two words, and it still waits for a third word.
    expect(pointSentences('ja', 'ja.te_shimau', VERBS.slice(1, 3)).have).toBe(4);
    expect(pointMissing('ja', 'ja.te_shimau', VERBS.slice(1, 3), false)).toMatch(/^1 more /);
    expect(pointMissing('ja', 'ja.te_shimau', VERBS.slice(0, 3), false)).toBeUndefined();
    // A running card keeps going with three.
    expect(pointMissing('ja', 'ja.tai', VERBS.slice(0, 3), true)).toBeUndefined();
    expect(pointMissing('ja', 'ja.tai', VERBS.slice(0, 2), true)).toBe('2 more action or task words');
    // A verb with no Forms field fits none of its patterns.
    expect(pointSentences('ja', 'ja.tai', [{ id: '9', text: '行く', meaning: 'to go', categories: ['action'] }]).have).toBe(0);
    expect(drawPointQuestion('ja', 'ja.tai', [], false)).toBeUndefined();
  });

  it('reads a verb note\'s forms, with the two たい forms the field does not list', () => {
    const note = { id: 'n', deck: 'Japanese', model: 'Omnilanguage', tags: ['cat::action'], fields: { Entry: '食べる', Meaning: 'to eat', KanaReading: 'たべる', Forms: 'desire · plain: 食べたい / たべたい\nte-form · plain: 食べて / たべて' } } as unknown as Note;
    const filler = fillerOf(note, 'ja')!;
    expect(filler.forms?.['desire · negative']).toEqual({ text: '食べたくない', roman: 'たべたくない' });
    expect(filler.forms?.['desire · past']).toEqual({ text: '食べたかった', roman: 'たべたかった' });
  });

  it('reads an edited note afresh', () => {
    const note = { id: 'n', deck: 'Polski', model: 'Omnilanguage', tags: ['cat::task'], fields: { Entry: 'kupić', Meaning: 'to buy' } } as unknown as Note;
    expect(fillerOf(note, 'pl')?.meaning).toBe('to buy');
    expect(fillerOf(note, 'pl')).toBe(fillerOf(note, 'pl'));
    expect(fillerOf({ ...note, fields: { ...note.fields, Meaning: 'to purchase' } }, 'pl')?.meaning).toBe('to purchase');
  });

  it("reads a Polish verb's aspect from its note's tag, and none from a note with neither or both", () => {
    const note = (tags: string[]) => ({ id: 'n', deck: 'Polski', model: 'Omnilanguage', tags: ['cat::task', ...tags], fields: { Entry: 'kupić', Meaning: 'to buy', Forms: 'past · on: kupił' } } as unknown as Note);
    expect(fillerOf(note(['perfective']), 'pl')?.aspect).toBe('perfective');
    expect(fillerOf(note(['Imperfective']), 'pl')?.aspect).toBe('imperfective');
    expect(fillerOf(note([]), 'pl')?.aspect).toBeUndefined();
    expect(fillerOf(note(['perfective', 'imperfective']), 'pl')?.aspect).toBeUndefined();
  });
});

describe("a point's lesson", () => {
  it('shows up to three different sentences from the plain frames', () => {
    const examples = lessonExamples('ja', 'ja.te_shimau', VERBS, [], seeded());
    expect(examples).toHaveLength(3);
    expect(new Set(examples.map((q) => `${q.frame}:${q.filler.id}`)).size).toBe(3);
    expect(examples.every((q) => ['finished-doing', 'by-mistake'].includes(q.frame))).toBe(true);
    expect(new Set(examples.map((q) => q.frame)).size).toBe(2);
    // As many as the words allow, and none without words.
    expect(lessonExamples('ja', 'ja.tai', VERBS.slice(0, 2), [], seeded())).toHaveLength(2);
    expect(lessonExamples('ja', 'ja.tai', [], [], seeded())).toEqual([]);
  });

  it('shows each ending the round asks, over the frames that ask it', () => {
    const thing = (text: string, form: string, meaning: string): FrameFiller => ({ id: text, text, meaning, categories: ['thing'], noun: 'count', forms: { 'accusative · singular': { text: form } } });
    const words = [thing('kawa', 'kawę', 'coffee'), thing('woda', 'wodę', 'water'), thing('książka', 'książkę', 'book'), thing('telefon', 'telefon', 'phone'), thing('samochód', 'samochód', 'car')];
    const asked = [{ frame: 'like', filler: words[0] }, { frame: 'can-i-have', filler: words[3] }];
    for (let seed = 1; seed <= 40; seed++) {
      const out = lessonExamples('pl', 'pl.accusative', words, asked, seeded(seed));
      expect(out).toHaveLength(3);
      expect(new Set(out.map((q) => wordKind('pl', q))).size).toBe(2);
      expect(new Set(out.map((q) => q.frame)).size).toBe(2);
      expect(out.map((q) => q.filler.text)).not.toContain('kawa');
      expect(out.map((q) => q.filler.text)).not.toContain('telefon');
    }
  });
});

describe('when a grammar card starts and what it sets aside', () => {
  const state = (id: string, stepId: string, over: Partial<Parameters<typeof releasable>[0][number]> = {}) => ({ id, stepId, language: 'ja' as const, suspended: true, settled: false, ...over });

  it('starts the first point at once, and each next one once those before it have been answered', () => {
    expect(releasable([state('a', 'grammar-ja.masu'), state('b', 'grammar-ja.past')])).toEqual(['a']);
    expect(releasable([state('a', 'grammar-ja.masu', { suspended: false }), state('b', 'grammar-ja.past')])).toEqual([]);
    expect(releasable([state('a', 'grammar-ja.masu', { suspended: false, fresh: true }), state('b', 'grammar-ja.past')])).toEqual([]);
    // Answered once, not settled: the next starts, and the one after waits for that one.
    expect(releasable([state('a', 'grammar-ja.masu', { suspended: false, fresh: false }), state('b', 'grammar-ja.past'), state('c', 'grammar-ja.te_kudasai')])).toEqual(['b']);
    expect(releasable([state('a', 'grammar-ja.masu', { suspended: false, settled: true }), state('b', 'grammar-ja.past'), state('c', 'grammar-ja.te_kudasai')])).toEqual(['b']);
  });

  it('has as many waiting to be started as the deck starts a day, counting those already released', () => {
    const three = { atOnce: 3 };
    const points = GRAMMAR_STEPS.filter((s) => s.language === 'fr' && !grammarPoint(s.point)!.needs.length).slice(0, 4).map((s) => s.point);
    const [a, b, c, d] = points.map((p) => ({ ...state(p, `grammar-${p}`, three), language: 'fr' as const }));
    expect(releasable([a, b, c, d])).toEqual(points.slice(0, 3));
    expect(releasable([{ ...a, suspended: false, fresh: true }, b, c, d])).toEqual(points.slice(1, 3));
    expect(releasable([{ ...a, suspended: false, fresh: false }, b, c, d])).toEqual(points.slice(1));
    // A deck that starts none today still has its next one ready.
    expect(releasable([{ ...a, atOnce: 0 }, { ...b, atOnce: 0 }])).toEqual(points.slice(0, 1));
  });

  it('passes over a point that waits for words, and never releases one that does', () => {
    const waiting = { missing: ['5 more action or task words'] };
    expect(releasable([state('a', 'grammar-ja.masu', waiting), state('b', 'grammar-ja.past')])).toEqual(['b']);
    expect(releasable([state('a', 'grammar-ja.masu', { suspended: false, settled: true }), state('b', 'grammar-ja.past', waiting)])).toEqual([]);
    // A paused deck, and a point the learner stopped, stay as they are; a stopped one doesn't hold the next.
    expect(releasable([state('a', 'grammar-ja.masu', { paused: true })])).toEqual([]);
    expect(releasable([state('a', 'grammar-ja.masu', { setAside: 'stopped' }), state('b', 'grammar-ja.past')])).toEqual(['b']);
  });

  it("waits for an earlier unit's point whose words are on their way, and for no other", () => {
    const pl = (id: string, point: string, over: Partial<Parameters<typeof releasable>[0][number]> = {}) => ({ ...state(id, `grammar-${point}`, over), language: 'pl' as const });
    const missing = ['2 more person words'];
    const negation = pl('n', 'pl.negation');
    // The negative changes the accusative of the unit before it.
    expect(releasable([pl('a', 'pl.accusative', { missing, coming: true }), negation])).toEqual([]);
    expect(releasable([pl('a', 'pl.accusative', { missing }), negation])).toEqual(['n']);
    // However many start a day: it comes after the accusative, not beside it.
    expect(releasable([pl('a', 'pl.accusative', { missing, coming: true, atOnce: 3 }), { ...negation, atOnce: 3 }])).toEqual([]);
    expect(releasable([pl('a', 'pl.accusative', { missing, coming: true, setAside: 'stopped' }), negation])).toEqual(['n']);
    expect(releasable([pl('a', 'pl.accusative', { suspended: false, fresh: false }), negation])).toEqual(['n']);
    // Points of one unit don't hold each other: the present tense and czy are both Unit 1's.
    expect(releasable([pl('p', 'pl.present', { missing, coming: true }), pl('c', 'pl.czy')])).toEqual(['c']);
    // Nor in a language with no course.
    withoutCourse('ja', () => expect(releasable([state('a', 'grammar-ja.masu', { missing, coming: true }), state('b', 'grammar-ja.past')])).toEqual(['b']));
  });

  it('keeps a typed case or tense drill waiting until its lesson has been answered', () => {
    const drill = state('d', 'tense-pl-present', { language: 'pl' as never });
    const lesson = (over: Partial<Parameters<typeof releasable>[0][number]>) => ({ ...state('l', 'grammar-pl.present', over), language: 'pl' as const });
    expect(releasable([drill])).toEqual(['d']);
    expect(releasable([drill, lesson({})])).toEqual(['l']);
    expect(releasable([drill, lesson({ suspended: false, fresh: true })])).toEqual([]);
    expect(releasable([drill, lesson({ missing: ['1 more action words'], coming: true })])).toEqual([]);
    expect(releasable([drill, lesson({ suspended: false, fresh: false })])).toEqual(['d']);
    // Nothing to wait for: a lesson stopped, paused with its deck, or without the words to start.
    expect(releasable([drill, lesson({ setAside: 'stopped' })])).toEqual(['d']);
    expect(releasable([drill, lesson({ paused: true })])).toEqual(['d']);
    expect(releasable([drill, lesson({ missing: ['1 more action words'] })])).toEqual(['d']);
  });

  it('keeps a sentence that asks for a case waiting for the lesson on it, unless the course teaches the sentence first', () => {
    const pl = (id: string, stepId: string, over: Partial<Parameters<typeof releasable>[0][number]> = {}) => ({ ...state(id, stepId, over), language: 'pl' as const });
    const genitive = (over: Partial<Parameters<typeof releasable>[0][number]>) => pl('g', 'grammar-pl.genitive', { missing: ['2 more thing words'], coming: true, ...over });
    // "Boję się psa": a genitive.
    const afraid = pl('f', 'frames-pl-afraid-of');
    expect(releasable([afraid, genitive({})])).toEqual([]);
    expect(releasable([afraid, genitive({ suspended: false, fresh: false })])).toEqual(['f']);
    expect(releasable([afraid, genitive({ setAside: 'stopped' })])).toEqual(['f']);
    expect(releasable([afraid])).toEqual(['f']);
    // "Dziękuję za kawę" is Unit 1's, two units before the accusative; "Can I?" asks for no case at all.
    const accusative = pl('a', 'grammar-pl.accusative', { missing: ['2 more thing words'], coming: true });
    expect(releasable([pl('t', 'frames-pl-thanks-for-the'), pl('c', 'frames-pl-can'), accusative])).toEqual(['t', 'c']);
  });

  describe('a point built on another', () => {
    const el = (id: string, stepId: string, over: Partial<Parameters<typeof releasable>[0][number]> = {}) => ({ ...state(id, stepId, over), language: 'el' as const });
    const past = (over: Partial<Parameters<typeof releasable>[0][number]>) => el('past', 'grammar-el.past', { suspended: false, fresh: false, ...over });
    const tha = (over: Partial<Parameters<typeof releasable>[0][number]> = {}) => el('tha', 'grammar-el.tha', { fresh: true, ...over });

    it('starts once that one has settled, not at its first answer', () => {
      expect(releasable([past({}), tha()])).toEqual([]);
      expect(releasable([past({ settled: true }), tha()])).toEqual(['tha']);
      // The simple past was stopped, or isn't in the deck: nothing to wait for.
      expect(releasable([past({ suspended: true, setAside: 'stopped' }), tha()])).toEqual(['tha']);
      expect(releasable([tha()])).toEqual(['tha']);
    });

    it('is passed over meanwhile, and comes before the ones after it once it can start', () => {
      const pl = (point: string, over: Partial<Parameters<typeof releasable>[0][number]> = {}) => ({ ...state(point, `grammar-pl.${point}`, { fresh: true, ...over }), language: 'pl' as const });
      const genitive = (over: Partial<Parameters<typeof releasable>[0][number]>) => pl('genitive', { suspended: false, fresh: false, ...over });
      // "Idę do ___" takes a genitive; the instrumental after it is built on nothing.
      expect(releasable([genitive({}), pl('motion'), pl('instrumental'), pl('that')])).toEqual(['instrumental']);
      expect(releasable([genitive({ settled: true }), pl('motion'), pl('instrumental'), pl('that')])).toEqual(['motion']);
      expect(releasable([genitive({ settled: true }), pl('motion', { suspended: false, fresh: false }), pl('instrumental'), pl('that')])).toEqual(['instrumental']);
      // One built on it waits as well: every Greek point after the simple past is.
      expect(releasable([past({}), tha(), el('na', 'grammar-el.na', { fresh: true }), el('imperfect', 'grammar-el.imperfect', { fresh: true }), el('perfect', 'grammar-el.perfect', { fresh: true })])).toEqual([]);
    });

    it("waits even when the learner was just corrected on it, and doesn't take the turn of another they were", () => {
      const corrected = tha({ corrected: 0 });
      expect(releasable([past({}), corrected])).toEqual([]);
      expect(releasable([past({ settled: true }), corrected])).toEqual(['tha']);
      const pl = (point: string, over: Partial<Parameters<typeof releasable>[0][number]> = {}) => ({ ...state(point, `grammar-pl.${point}`, { fresh: true, ...over }), language: 'pl' as const });
      expect(releasable([pl('genitive', { suspended: false, fresh: false }), pl('motion', { corrected: 0 }), pl('instrumental', { suspended: false }), pl('dative', { corrected: 1 })])).toEqual(['dative']);
    });

    it('is held back if it came up too soon, but not once it has been started', () => {
      const live = tha({ suspended: false });
      expect(holdable([past({}), live])).toEqual(['tha']);
      expect(holdable([past({ settled: true }), live])).toEqual([]);
      expect(holdable([past({}), tha({ suspended: false, fresh: false })])).toEqual([]);
      expect(holdable([past({}), tha({ suspended: false, paused: true })])).toEqual([]);
    });

    it('has its choice asked once its lesson has been answered', () => {
      const choice = (over: Partial<Parameters<typeof releasable>[0][number]> = {}) => el('aspect', 'contrast-el-aspect', { fresh: true, ...over });
      const lesson = (over: Partial<Parameters<typeof releasable>[0][number]> = {}) => el('lesson', 'grammar-el.aspect', { fresh: true, ...over });
      const known = tha({ suspended: false, fresh: false, settled: true });
      expect(releasable([tha({ suspended: false, fresh: false }), lesson(), choice()])).toEqual([]);
      expect(releasable([known, lesson({ suspended: false }), choice()])).toEqual([]);
      expect(releasable([known, lesson({ suspended: false, fresh: false }), choice()])).toEqual(['aspect']);
      expect(releasable([choice()])).toEqual(['aspect']);
      // A new deck has no verbs for the lesson yet, and the choice needs none: it still waits.
      expect(releasable([lesson({ missing: ['3 more verbs'] }), choice()])).toEqual([]);
      expect(releasable([lesson({ setAside: 'stopped' }), choice()])).toEqual(['aspect']);
      expect(holdable([known, lesson(), choice({ suspended: false })])).toEqual(['aspect']);
      expect(holdable([known, lesson(), choice({ suspended: false, fresh: false })])).toEqual([]);
    });
  });

  it('holds a running card back when its words drop too low', () => {
    expect(holdable([state('a', 'grammar-ja.tai', { suspended: false, missing: ['3 more action or task words'] })])).toEqual(['a']);
    expect(holdable([state('a', 'grammar-ja.tai', { suspended: false })])).toEqual([]);
  });

  it("sets a frame's own card aside once its point's card is running", () => {
    const frame = state('f', 'frames-ja-want-to', { suspended: false, settled: true });
    expect(coverable([frame, state('g', 'grammar-ja.tai', { suspended: false })])).toEqual(['f']);
    // Not while the point's card still waits, is stopped, or isn't in the deck; and not a frame no point asks.
    expect(coverable([frame, state('g', 'grammar-ja.tai')])).toEqual([]);
    expect(coverable([frame, state('g', 'grammar-ja.tai', { suspended: false, setAside: 'stopped' })])).toEqual([]);
    expect(coverable([frame])).toEqual([]);
    expect(coverable([state('f', 'frames-ja-go-to', { suspended: false }), state('g', 'grammar-ja.tai', { suspended: false })])).toEqual([]);
  });

  it('gives a frame its own card back when no grammar point asks it any more', () => {
    const covered = { suspended: true, setAside: 'covered' as const };
    // "Still" was the ている card's and is a frame of its own again: its tag comes off. A frame a point still asks stays covered.
    expect(uncoverable([state('f', 'frames-ja-still', covered), state('g', 'frames-ja-want-to', covered), state('h', 'grammar-ja.tai', { suspended: false })])).toEqual(['f']);
    // Not a ladder's covered step, a stopped frame, or anything in a paused deck.
    expect(uncoverable([state('a', 'time-hours', covered), state('b', 'frames-ja-still', { suspended: true, setAside: 'stopped' }), state('c', 'frames-ja-still', { ...covered, paused: true })])).toEqual([]);
  });

  it('counts a card\'s missing words from its language deck', () => {
    const drillNote = (id: string, step: string): Note => ({ id, deck: 'Japanese::Skills', model: 'Basic', fields: {}, tags: ['skill', `skill::drill::${step}`, 'skill::lang::ja'] } as unknown as Note);
    const notes = new Map([['n1', drillNote('n1', 'grammar-ja.tai')]]);
    const cards = [{ id: 'c1', noteId: 'n1', suspended: true }];
    expect(missingByCard(cards, notes, () => ({ settled: [], started: [] }), () => VERBS.slice(0, 1), () => []).get('c1')).toEqual(['3 more action or task words']);
    expect(missingByCard(cards, notes, () => ({ settled: [], started: [] }), () => VERBS, () => []).has('c1')).toBe(false);
  });
});

describe('where grammar cards show on Skill cards', () => {
  const info = (step: string, over: Partial<SkillCardInfo> = {}): SkillCardInfo => ({ tags: ['skill', `skill::drill::${step}`, 'skill::lang::ja'], suspended: false, started: true, settled: false, dueInDays: 3, percent: 90, ...over });

  it('lists each point under Grammar, and says what a waiting one waits for', () => {
    const rows = skillSections([info('grammar-ja.masu'), info('grammar-ja.past', { suspended: true, started: false })]).find((s) => s.title === 'Grammar')?.rows;
    expect(rows).toEqual([
      { title: 'Polite ます form', detail: 'Next in 3 days', meter: 90, locked: false },
      { title: 'Past tense', detail: 'Starts once you have reviewed the grammar before it', locked: true },
    ]);
  });

  it('names the point a locked one is built on, with any words it needs too', () => {
    const greek = (over: Partial<SkillCardInfo>): SkillCardInfo => ({ ...info('grammar-el.tha', { suspended: true, started: false, ...over }), tags: ['skill', 'skill::drill::grammar-el.tha', 'skill::lang::el'] });
    const row = (over: Partial<SkillCardInfo>) => skillSections([greek(over)]).flatMap((s) => s.rows).find((r) => r.title.startsWith('θα'));
    expect(row({ needs: ['el.past'] })).toMatchObject({ detail: 'Starts once you know the simple past well', locked: true });
    expect(row({ needs: ['el.past'], missing: ['3 more verbs'] })?.detail).toBe('Starts once you know the simple past and 3 more verbs well');
  });

  it('asks only for a review of the words its sentences are said with', () => {
    const row = (missing: string[]) => skillSections([{ ...info('grammar-th.location', { suspended: true, started: false, missing }), tags: ['skill', 'skill::drill::grammar-th.location', 'skill::lang::th'] }]).flatMap((s) => s.rows)[0];
    expect(row(['ใน', 'ใต้'])).toMatchObject({ detail: 'Starts once you have reviewed ใน, ใต้', locked: true });
    expect(row(['2 more place or thing words', 'ใน']).detail).toBe('Starts once you know 2 more place or thing words well and have reviewed ใน');
  });

  it('says which lesson a typed drill or a sentence waits for', () => {
    const polish = (step: string, over: Partial<SkillCardInfo> = {}): SkillCardInfo => ({ ...info(step, over), tags: ['skill', `skill::drill::${step}`, 'skill::lang::pl'] });
    const waiting = { suspended: true, started: false };
    const rows = (lesson: Partial<SkillCardInfo>) => {
      const cards = [polish('case-pl-accusative', waiting), polish('frames-pl-visit', waiting), polish('grammar-pl.accusative', lesson)];
      return [...skillSections(cards).flatMap((s) => s.rows), ...frameSections('pl', cards).flatMap((s) => s.rows)].filter((r) => r.detail.startsWith('Starts once you have seen the lesson'));
    };
    expect(rows(waiting).map((r) => r.detail)).toEqual(Array(2).fill('Starts once you have seen the lesson “Accusative”'));
    expect(rows({ started: true })).toEqual([]);
  });

  it("shows a frame's old card as practiced in its point, and leaves out a point's frames that never had one", () => {
    const rows = frameSections('ja', [info('frames-ja-want-to', { tags: ['skill', 'skill::drill::frames-ja-want-to', 'skill::lang::ja', 'skill::covered'], suspended: true })]).find((s) => s.id === 'grammar')?.rows ?? [];
    expect(rows.find((r) => r.title === 'I want to ___.')).toEqual({ title: 'I want to ___.', detail: 'Practiced in “Want to (たい)”', locked: false, covered: true });
    expect(rows.some((r) => r.title === "I don't want to ___.")).toBe(false);
    expect(rows.some((r) => r.title === 'I might ___.')).toBe(true);
  });
});

describe("new grammar cards, for sizing the day", () => {
  it('counts the ones released and never answered, in the deck', () => {
    const note = (id: string, deck: string, step: string) => ({ id, deck, tags: ['skill', `skill::drill::${step}`, 'skill::lang::ja'] });
    const notes = [note('a', 'Japanese::Skills', 'grammar-ja.tai'), note('b', 'Japanese::Skills', 'grammar-ja.past'), note('c', 'Japanese::Skills', 'frames-ja-go-to'), note('d', 'Thai::Skills', 'grammar-th.future'), note('e', 'Japanese::Skills', 'grammar-ja.masu')];
    const card = (noteId: string, state: number, over: { suspended?: boolean; retired?: boolean } = {}) => ({ noteId, sched: { state }, ...over });
    const cards = [card('a', 0), card('b', 0, { suspended: true }), card('c', 0), card('d', 0), card('e', 2)];
    expect(newLessons(notes, cards, 'Japanese')).toBe(1);
    expect(newLessons(notes, cards, 'Thai')).toBe(1);
    expect(newLessons(notes, cards, 'Polski')).toBe(0);
  });
});

describe('how long a drill card is put off', () => {
  const tags = (step: string, lang: string) => ['skill', `skill::drill::${step}`, `skill::lang::${lang}`];
  it("has no limit for a grammar point that takes its words as written and a frame of one sentence, which are one thing to know", () => {
    expect(drillMaxDays(tags('grammar-th.future', 'th'))).toBeUndefined();
    expect(drillMaxDays(tags('grammar-nb.future', 'nb'))).toBeUndefined();
    expect(drillMaxDays(tags('frames-ja-go-to', 'ja'))).toBeUndefined();
    expect(drillMaxDays(tags('frames-th-where-is', 'th'))).toBeUndefined();
  });
  it('is a month for a grammar point whose sentences change the word, which is not offered Stop practicing', () => {
    for (const [step, lang] of [['grammar-nb.past', 'nb'], ['grammar-ja.tai', 'ja'], ['grammar-pl.accusative', 'pl']]) {
      expect(drillMaxDays(tags(step, lang)), step).toBe(FORMS_MAX_INTERVAL_DAYS);
      expect(drillCapped(tags(step, lang)), step).toBe(false);
    }
  });
  it('is a week for a drill that samples: a time, a date, a frame that conjugates its word, and a step this version does not know', () => {
    expect(drillCapped(tags('time-hours', 'th'))).toBe(true);
    expect(drillCapped(tags('dates-day', 'pl'))).toBe(true);
    expect(drillCapped(tags('frames-ja-could-you', 'ja'))).toBe(true);
    expect(drillCapped(tags('frames-ja-gone', 'ja'))).toBe(true);
  });
});
