import { CONTRAST_STEP_PREFIX, contrastSet } from '../../src/tools/contrasts';
import type { Card, Note } from '../../src/core/types';
import { afterEach, describe, expect, it } from 'vitest';
import { FRAME_THEMES, setSpeakerForms } from '../../src/tools/frames';
import { EVERY_FRAME_FILLERS } from '../support/frameFillers';
import {
  retiredGroupCards, isOwnRound,
  CONTRAST_STEPS, FRAMES_STEPS, frameStepPoint, frameFillers, frameSections, frameWordCounts, frameGroupTheme, fillersIn, COUNT_STEPS, DATE_STEPS, DRILL_STEPS, drawQuestion, drawRound, DRILL_QUESTIONS, drillQuestions, MONEY_STEPS, questionText, drillAnswer, drillOfTags, drillStep, hasDrills, NUMBER_STEPS, questionKey, releasable, SKILL_TAG,
  heardRight, holdable, questionNote, cleanWeeks, coverable, coveringSteps, nextMonth, STOP_SUGGESTED_AFTER, languageOfDeck, missingByCard, skillDrafts, skillFrontKey, skillUpgrades, skillLanguageDeck, skillOffer, skillWordDrafts, stepWaits, knownHeadwords, knownIn, skillGroups, skillSections, suggestedRating, TIME_STEPS, type SkillCardInfo,
  countAsk, formsOf, ORDER_STEPS, orderReadings, orderWords, FRAME_LANGUAGES, framesRowDetail, skillCardOf, type SkillGroup, orderNextLabel, orderResults } from '../../src/tools/skills';
import { applyUserFrames, type UserFrame } from '../../src/tools/userFrames';
import { LANGUAGE_ORDER, LANGUAGES } from '../../src/reader/languages';
import type { Language } from '../../src/reader/api';
import { CLASS_COLORS, VOWELS } from '../../src/tools/thai/letters';
import { stepNeeds } from '../../src/tools/skillWords';
import { countEnding } from '../../src/tools/counting';
import { COUNTING } from '../../src/tools/tools';
import { SENTENCE_WORD_DAYS } from '../../src/core/progress';
import { COURSES, frameStepId } from '../../src/tools/courses';

const seq = (values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

/** Words for a frames step to draw from, in every category. */

describe('skill drills', () => {
  it('gives every step a unique id, and each later step the one before it', () => {
    expect(new Set(DRILL_STEPS.map((s) => s.id)).size).toBe(DRILL_STEPS.length);
    // Hearing numbers branches off 11 to 99, so it isn't a rung of the ladder the others are.
    for (const ladder of [TIME_STEPS, NUMBER_STEPS.filter((s) => !('ear' in s)), DATE_STEPS, MONEY_STEPS, COUNT_STEPS]) {
      expect(ladder[0].after).toBeUndefined();
      ladder.slice(1).forEach((s, i) => expect(s.after).toBe(ladder[i].id));
    }
    expect(drillStep('time-quarters')?.title).toBe('Quarter past and to');
    expect(drillStep('nope')).toBeUndefined();
  });

  it('draws times within each step', () => {
    for (let k = 0; k < 200; k++) {
      const hours = drawQuestion(TIME_STEPS[0]);
      const quarters = drawQuestion(TIME_STEPS[1]);
      const five = drawQuestion(TIME_STEPS[2]);
      if (hours.kind !== 'time' || quarters.kind !== 'time' || five.kind !== 'time') throw new Error('not a time');
      expect([0, 30]).toContain(hours.time.minute);
      expect([15, 45]).toContain(quarters.time.minute);
      expect(five.time.minute % 5).toBe(0);
      for (const t of [hours.time, quarters.time, five.time]) expect(t.hour).toBeGreaterThanOrEqual(0);
    }
  });

  it('draws numbers within each step', () => {
    for (const step of NUMBER_STEPS.filter((s) => !('ear' in s))) {
      for (let k = 0; k < 200; k++) {
        const q = drawQuestion(step);
        if (q.kind !== 'number' || q.question.kind !== 'number') throw new Error('not a number');
        const { min, max } = step as unknown as { min: number; max: number };
        expect(q.question.n).toBeGreaterThanOrEqual(min);
        expect(q.question.n).toBeLessThanOrEqual(max);
      }
    }
  });

  // A test for each language, so each has its own time limit: fifty draws of every step, each from every test word, take
  // longer with every course that is added.
  const languageOf = (s: (typeof DRILL_STEPS)[number]) => ('language' in s ? (s.language as Language) : 'any language');
  // A tense card's round is drawn whole from the learner's verbs (tenseCards.test.ts).
  // Months and weekdays have one question each, so there is no other to ask.
  const drawnAlone = DRILL_STEPS.filter((s) => !isOwnRound(s) && s.group !== 'order');
  it.each([...new Set(drawnAlone.map(languageOf))])('never asks the same question twice in a row: %s', (language) => {
    for (const step of drawnAlone.filter((s) => languageOf(s) === language)) {
      let previous = drawQuestion(step, undefined, seq([0.3]), undefined, undefined, undefined, EVERY_FRAME_FILLERS);
      for (let k = 0; k < 50; k++) {
        const next = drawQuestion(step, previous, undefined, undefined, undefined, undefined, EVERY_FRAME_FILLERS);
        expect(questionKey(next)).not.toBe(questionKey(previous));
        previous = next;
      }
    }
  });

  it('draws a round of DRILL_QUESTIONS, none the same as the one before it', () => {
    for (const step of [DATE_STEPS[0], TIME_STEPS[0]]) {
      for (let i = 0; i < 50; i++) {
        const round = drawRound(step);
        expect(round).toHaveLength(DRILL_QUESTIONS);
        round.slice(1).forEach((q, at) => expect(questionKey(q)).not.toBe(questionKey(round[at])));
      }
    }
  });


  it('asks In a sentence after Any minute, alternating "it\'s" and "at" so three questions ask both', () => {
    const step = drillStep('time-sentence')!;
    expect(step.after).toBe('time-any');
    expect(TIME_STEPS.map((x) => x.id)).toEqual(['time-hours', 'time-quarters', 'time-five', 'time-any', 'time-sentence']);
    const first = drawQuestion(step, undefined, seq([0.1, 0.5, 0.5]), 'nb');
    expect(first).toMatchObject({ kind: 'time', use: 'is' });
    const second = drawQuestion(step, first, Math.random, 'nb');
    const third = drawQuestion(step, second, Math.random, 'nb');
    expect([first, second, third].map((q) => q.kind === 'time' && q.use)).toEqual(['is', 'at', 'is']);
    expect(drawQuestion(step, undefined, seq([0.9, 0.5, 0.5]), 'nb')).toMatchObject({ use: 'at' });
  });

  it('shows the English sentence and answers with the language\'s own', () => {
    const is = { kind: 'time' as const, time: { hour: 6, minute: 0 }, use: 'is' as const };
    const at = { kind: 'time' as const, time: { hour: 18, minute: 30 }, use: 'at' as const };
    expect(questionText(is, 'nb')).toBe("It's 06:00.");
    expect(questionText(at, 'nb')).toBe('The movie starts at 18:30.');
    expect(drillAnswer(is, 'nb')?.everyday.text).toBe('Klokka er seks');
    expect(drillAnswer(at, 'nb')?.everyday.text).toBe('Filmen begynner klokka halv sju');
    // Saying the sentence is right, and saying its time as digits is not.
    expect(heardRight(is, 'Klokka er seks', 'nb')).toBe(true);
    expect(heardRight(is, '600', 'nb')).toBe(false);
    expect(heardRight({ kind: 'time', time: is.time }, '600', 'nb')).toBe(true);
    // No formal form: the 24-hour reading isn't a sentence.
    expect(drillAnswer(is, 'nb')?.last).toBeUndefined();
    expect(drillAnswer(is, 'en')).toBeUndefined();
    // The same time as a bare question and as each sentence are three different questions.
    expect(new Set([questionKey({ kind: 'time', time: is.time }), questionKey(is), questionKey({ ...is, use: 'at' })]).size).toBe(3);
  });

  it('answers in the language, with the formal form for a time', () => {
    const time = drillAnswer({ kind: 'time', time: { hour: 14, minute: 30 } }, 'th');
    expect(time?.everyday.text).toBeTruthy();
    expect(time?.last?.title).toBe('Formal');
    const number = drillAnswer({ kind: 'number', question: { kind: 'number', n: 7 } }, 'pl');
    expect(number?.everyday.text).toBeTruthy();
    expect(drillAnswer({ kind: 'number', question: { kind: 'number', n: 7 } }, 'en')).toBeUndefined();
  });

  it('knows which languages have the drills', () => {
    expect(hasDrills('time', 'th')).toBe(true);
    expect(hasDrills('numbers', 'pl')).toBe(true);
    expect(hasDrills('time', 'en')).toBe(false);
  });

  it('suggests Good for all right, Hard for one miss, Again for more', () => {
    expect(suggestedRating([true, true, true])).toBe(3);
    expect(suggestedRating([true, false, true])).toBe(2);
    expect(suggestedRating([true, false])).toBe(2);
    // A lone question missed, as when a card returns to ask only that: nothing else was right.
    expect(suggestedRating([false])).toBe(1);
    expect(suggestedRating([false, false, true])).toBe(1);
    expect(suggestedRating([])).toBe(3);
  });
});


describe('frame steps', () => {
  it("never give two frames in a language the same title, which is the card's front Anki and the MCP match by", () => {
    for (const language of new Set(FRAMES_STEPS.map((s) => s.language))) {
      const titles = FRAMES_STEPS.filter((s) => s.language === language).map((s) => s.title);
      expect(new Set(titles).size, language).toBe(titles.length);
    }
  });
  it("leave the slot's article off, and keep it only where leaving it off would take another frame's title", () => {
    const th = (id: string) => FRAMES_STEPS.find((s) => s.id === `frames-th-${id}`)?.title;
    expect(th('where-is')).toBe('Where is ___?');
    expect(th('more')).toBe("It's ___.");
    expect(th('most')).toBe("It's the ___.");
  });
});

describe('skill cards in the collection', () => {
  it('offers the groups a language has', () => {
    // Thai's classifiers are asked on every noun's own card now (nounAnswer.ts); Japanese keeps its counters.
    expect(skillGroups('th').map((g) => g.id)).toEqual(['time', 'numbers', 'dates', 'money', 'order', 'hearing', 'picture', 'consonants', 'vowels', 'letters', 'contrast', 'grammar', 'listening', 'replying', ...FRAME_THEMES.map((t) => `frames-${t.id}`), 'spelling']);
    expect(skillGroups('pl').map((g) => g.id)).toEqual(['time', 'numbers', 'dates', 'money', 'counting', 'order', 'hearing', 'cases', 'contrast', 'tenses', 'declension', 'articles', 'grammar', 'listening', 'replying', ...FRAME_THEMES.map((t) => `frames-${t.id}`)]);
    // One card of each per course unit, so none in a language with no course.
    expect(['th', 'ru', 'ja', 'en'].map((l) => skillGroups(l as Language).filter((g) => g.id === 'listening' || g.id === 'replying').map((g) => g.count))).toEqual([[24, 24], [24, 24], [24, 24], []]);
    expect(skillGroups('pl').find((g) => g.id === 'tenses')?.count).toBe(3);
    expect(skillGroups('pl').find((g) => g.id === 'declension')?.count).toBe(7);
    expect(skillGroups('de').some((g) => g.id === 'declension')).toBe(false);
    expect(skillGroups('de').find((g) => g.id === 'articles')?.count).toBe(5);
    // Polish, Russian, Greek and Norwegian have two cards of adjectives with nouns, Japanese three of an adjective's forms.
    expect(['pl', 'ru', 'el', 'nb', 'ja'].map((l) => skillGroups(l as Language).find((g) => g.id === 'articles')?.count)).toEqual([2, 2, 2, 2, 3]);
    expect(skillGroups('en')).toEqual([]);
    expect(skillGroups('th').find((g) => g.id === 'consonants')?.count).toBe(44);
    // One card per sound, Thai's five tones on one of them.
    expect(['th', 'pl', 'ru', 'ja', 'nb', 'es', 'de', 'fr', 'el'].map((l) => skillGroups(l as Language).find((g) => g.id === 'hearing')?.count)).toEqual([7, 4, 3, 3, 4, 3, 4, 4, 2]);
  });

  it('sets aside the cards of a group its language no longer offers', () => {
    const note = (id: string, tags: string[]): Note => ({ id, deck: 'ไทย::Skills', model: 'Basic', fields: {}, tags: ['skill', ...tags] });
    const notes = new Map([
      ['a', note('a', ['skill::classifiers', 'skill::lang::th'])],
      ['b', note('b', ['skill::classifiers', 'skill::lang::ja'])],
      ['c', note('c', ['skill::classifiers', 'skill::lang::th', 'skill::covered'])],
    ]);
    const cards = ['a', 'b', 'c'].map((id) => ({ id: `c${id}`, noteId: id, retired: false } as Card));
    expect(retiredGroupCards(cards, notes).map((c) => c.id)).toEqual(['ca']);
    expect(skillGroups('ja').some((g) => g.id === 'classifiers')).toBe(true);
  });

  it('writes one tense card per tense, each waiting for verbs and the tense before it', () => {
    const drafts = skillDrafts('es', 'Spanish', ['tenses']);
    expect(drafts.map((d) => d.tags[1])).toEqual(['present', 'preterite', 'imperfect', 'perfect', 'imperative', 'future', 'progressive', 'conditional', 'present-subjunctive'].map((t) => `skill::drill::tense-es-${t}`));
    expect(drafts.every((d) => d.suspended)).toBe(true);
    expect(drafts[1].fields.Front).toContain('Spanish · Tenses: Preterite');
    expect(drillStep('tense-es-preterite')?.after).toBe('tense-es-present');
  });

  it('writes one drill card per step, each suspended until its step before settles or its words are studied', () => {
    const drafts = skillDrafts('th', 'Thai', ['time']);
    expect(drafts).toHaveLength(5);
    // The first step waits for "half" (ครึ่ง), the others for the step before.
    expect(drafts.map((d) => d.suspended)).toEqual([true, true, true, true, true]);
    expect(drafts[0].tags).toEqual([SKILL_TAG, 'skill::drill::time-hours', 'skill::lang::th']);
    expect(drafts[0].fields.Front).toContain("Thai · Telling the time: O'clock and half past");
  });

  it('writes a card per sound to tell apart, all at once, with its pairs on the back for Anki on a computer', () => {
    const drafts = skillDrafts('pl', 'Polish', ['hearing']);
    expect(drafts.map((d) => d.tags[1])).toEqual(['sz-si', 'cz-ci', 's-sz', 'y-i'].map((s) => `skill::drill::hearing-pl-${s}`));
    expect(drafts.every((d) => !d.suspended)).toBe(true);
    expect(skillFrontKey(drafts[0].fields.Front)).toBe('Polish · Hearing sounds: sz or ś');
    expect(drafts[0].fields.Back).toContain('sz is darker');
    expect(drafts[0].fields.Back).toMatch(/<div>wiesz \(.+\), wieś \(.+\)<\/div>/);
    // Thai's tones share a card, whose back says what each sounds like.
    const [tones] = skillDrafts('th', 'Thai', ['hearing']);
    expect(skillFrontKey(tones.fields.Front)).toBe('Thai · Hearing sounds: Tones');
    for (const tone of ['Mid', 'Low', 'Falling', 'High', 'Rising']) expect(tones.fields.Back).toContain(`<div>${tone} `);
    expect(skillDrafts('en', 'English', ['hearing'])).toEqual([]);
  });

  it('writes one Picture card, waiting for words, with the words for on, under and in on its back for Anki on a computer', () => {
    const [card, ...more] = skillDrafts('th', 'Thai', ['picture']);
    expect(more).toEqual([]);
    expect(card!.tags).toEqual([SKILL_TAG, 'skill::drill::picture-th', 'skill::lang::th']);
    expect(card!.suspended).toBe(true);
    expect(skillFrontKey(card!.fields.Front)).toBe('Thai · Picture: Where things are');
    expect(card!.fields.Back).toContain('<div><b>ใต้</b> (under)</div>');
    expect(['th', 'el', 'pl', 'en'].map((l) => skillGroups(l as Language).some((g) => g.id === 'picture'))).toEqual([true, true, false, false]);
    expect(skillDrafts('pl', 'Polish', ['picture'])).toEqual([]);
  });

  it('writes a card per consonant, none suspended, and none for a language without them', () => {
    const drafts = skillDrafts('th', 'Thai', ['consonants']);
    expect(drafts).toHaveLength(44);
    expect(drafts.every((d) => !d.suspended && d.tags.includes('skill::consonants'))).toBe(true);
    expect(new Set(drafts.map((d) => d.fields.Front)).size).toBe(44);
    expect(skillDrafts('pl', 'Polish', ['consonants'])).toEqual([]);
  });

  it('has the phone read a consonant\'s name and a vowel\'s example word on the back only', () => {
    const [ko] = skillDrafts('th', 'Thai', ['consonants']);
    expect(ko.fields.Front).not.toContain('[anki:tts');
    expect(ko.fields.Back).toContain('[anki:tts lang=th_TH]กอ ไก่[/anki:tts]');
    // The answer is in the class's color, and the question isn't, which would give it away.
    expect(ko.fields.Back).toContain(`color:${CLASS_COLORS.mid}`);
    expect(ko.fields.Front).not.toContain(CLASS_COLORS.mid);
    // A vowel's length can be heard, so reading it on the front would give the answer away.
    const vowels = skillDrafts('th', 'Thai', ['vowels']);
    expect(vowels.every((d) => !d.fields.Front.includes('[anki:tts') && d.fields.Back.includes('[anki:tts lang=th_TH]'))).toBe(true);
  });

  it('counts a card as already added with or without its audio tag, and whatever it looks like', () => {
    const [ko] = skillDrafts('th', 'Thai', ['consonants']);
    expect(skillFrontKey(ko.fields.Front)).toBe('ก');
    expect(skillFrontKey(ko.fields.Front.replace(/<div>\[anki:tts[^\]]*\].*?\[\/anki:tts\]<\/div>/, ''))).toBe('ก');
    // The first version of the card, before it was restyled, is the same card.
    expect(skillFrontKey('<div style="font-size:64px">ก</div><div>Which class?</div>')).toBe('ก');
  });

  it('gives every card of a language its own key, so a restyled front never matches the wrong card', () => {
    for (const language of LANGUAGE_ORDER) {
      const keys = skillDrafts(language, LANGUAGES[language].name, skillGroups(language).map((g) => g.id)).map((d) => skillFrontKey(d.fields.Front));
      expect(new Set(keys).size, language).toBe(keys.length);
    }
  });

  it('rewrites a card from before the restyle to the current look, once', () => {
    const [ko] = skillDrafts('th', 'Thai', ['consonants']);
    const old = {
      id: 'n1', deck: 'Thai::Skills', model: 'Basic', tags: ko.tags,
      fields: { Front: '<div style="font-size:64px">ก</div><div>Which class?</div>', Back: '<div><b style="color:#3a9a96">● Middle class</b></div><div>old</div>' },
    };
    const [up] = skillUpgrades([old]);
    expect(up.note.id).toBe('n1');
    expect(up.fields).toEqual(ko.fields);
    expect(skillUpgrades([{ ...old, fields: up.fields }])).toEqual([]);
    // A card with a recording, or one whose first block was edited by hand, is left alone.
    expect(skillUpgrades([{ ...old, fields: { ...old.fields, Back: '[sound:a.mp3]' } }])).toEqual([]);
    expect(skillUpgrades([{ ...old, fields: { ...old.fields, Front: '<div>mine</div>' } }])).toEqual([]);
  });

  it('takes front audio off a counter card written before its front was made silent', () => {
    const [car] = skillDrafts('ja', 'Japanese', ['classifiers']);
    const old = { id: 'n1', deck: 'Japanese::Skills', model: 'Basic', tags: car.tags, fields: { ...car.fields, Front: `${car.fields.Front}<div>[anki:tts lang=ja_JP]かさ[/anki:tts]</div>` } };
    const [up] = skillUpgrades([old]);
    expect(up.fields).toEqual(car.fields);
    expect(skillUpgrades([{ ...old, fields: up.fields }])).toEqual([]);
  });

  it('asks for three of the noun by its English plural', () => {
    expect(countAsk('umbrella')).toBe('How do you say 3 umbrellas?');
    expect(countAsk('fish')).toBe('How do you say 3 fish?');
    expect(countAsk('child')).toBe('How do you say 3 children?');
    // No counting noun in either classifier language gets a plural that isn't one.
    for (const lang of ['th', 'ja'] as const) {
      for (const n of COUNTING[lang]!.nouns) expect(countAsk(n.meaning)).toMatch(/^How do you say 3 (?:[a-z]+s|fish|children)\?$/);
    }
  });

  it('keeps the answer out of the question, and gives the counter card sound on its back only', () => {
    const [kasa] = skillDrafts('ja', 'Japanese', ['classifiers']);
    expect(kasa.fields.Front).toMatch(/How do you say 3 \w+\?/);
    expect(kasa.fields.Front).not.toContain('Say three of them');
    expect(kasa.fields.Back).toContain('[anki:tts lang=ja_JP]');
    expect(skillDrafts('ja', 'Japanese', ['classifiers']).some((d) => d.fields.Front.includes('[anki:tts'))).toBe(false);
  });

  it('gives each language its own first field, so the same step in two languages is two notes', () => {
    expect(skillDrafts('th', 'Thai', ['numbers'])[0].fields.Front).not.toBe(skillDrafts('pl', 'Polish', ['numbers'])[0].fields.Front);
  });

  it('reads a drill back from its tags', () => {
    expect(drillOfTags(['skill', 'skill::drill::numbers-99', 'skill::lang::pl'])).toMatchObject({ step: { id: 'numbers-99' }, language: 'pl' });
    expect(drillOfTags(['skill::drill::numbers-99', 'skill::lang::pl'])).toBeUndefined();
    expect(drillOfTags(['skill', 'skill::consonants', 'skill::lang::th'])).toBeUndefined();
    expect(drillOfTags(['skill', 'skill::drill::nope', 'skill::lang::th'])).toBeUndefined();
    expect(drillOfTags(['skill', 'skill::drill::time-any', 'skill::lang::xx'])).toBeUndefined();
  });

  it('releases a step once the step before has settled, in the same language only', () => {
    const cards = [
      { id: 'a', stepId: 'time-hours', language: 'th' as const, suspended: false, settled: true },
      { id: 'b', stepId: 'time-quarters', language: 'th' as const, suspended: true, settled: false },
      { id: 'c', stepId: 'time-five', language: 'th' as const, suspended: true, settled: false },
      { id: 'd', stepId: 'time-quarters', language: 'pl' as const, suspended: true, settled: false },
      { id: 'e', stepId: 'time-hours', language: 'pl' as const, suspended: false, settled: false },
    ];
    expect(releasable(cards)).toEqual(['b']);
  });
});

describe("a deck's language", () => {
  it('is read from its name, as Review reads it', () => {
    expect(languageOfDeck('Languages::Thai')).toEqual({ language: 'th', name: 'Thai' });
    expect(languageOfDeck('Polski::Verbs')).toEqual({ language: 'pl', name: 'Polish' });
    expect(languageOfDeck('🧠 Trivia')).toBeUndefined();
  });
});


describe('skill progress', () => {
  const info = (tag: string, over: Partial<SkillCardInfo> = {}) => ({
    tags: ['skill', tag, 'skill::lang::th'], suspended: false, started: true, settled: false, dueInDays: 3, percent: 90, ...over,
  });

  it('says why a frames card with enough words is still waiting, and what it waits for when it lacks words', () => {
    const sections = frameSections('th', [
      info('skill::drill::frames-th-go-to', { suspended: true }),
      info('skill::drill::frames-th-where-is', { suspended: true, missing: ['3 more place words'] }),
    ]);
    const go = sections.find((s) => s.id === 'go')!;
    expect(go.title).toBe('Getting around');
    expect(go.rows.slice(0, 2).map((r) => r.detail)).toEqual(['Starts once you have reviewed the frames before it', 'Starts once you know 3 more place words well']);
  });

  it('lists every frame of a theme, added or not, with how many are added and running', () => {
    const sections = frameSections('th', [
      info('skill::drill::frames-th-go-to', { started: true }),
      info('skill::drill::frames-th-where-is', { suspended: true }),
      info('skill::drill::frames-th-get-to', { suspended: false, started: false }),
    ]);
    expect(sections.map((s) => s.title)).toEqual(FRAME_THEMES.map((t) => t.title));
    const go = sections.find((s) => s.id === 'go')!;
    expect(go.group).toBe('frames-go');
    expect(go.rows).toHaveLength(FRAMES_STEPS.filter((s) => s.language === 'th' && s.theme === 'go').length);
    expect(go.added).toBe(3);
    // Released and not stopped: the first and the third (the second is suspended).
    expect(go.running).toBe(2);
    expect(go.rows.filter((r) => r.detail === 'Not added yet')).toHaveLength(go.rows.length - 3);
    // A theme with nothing added still lists its frames.
    const time = sections.find((s) => s.id === 'time')!;
    expect(time).toMatchObject({ added: 0, running: 0 });
    expect(time.rows.map((r) => r.detail)).toEqual(time.rows.map(() => 'Not added yet'));
    expect(time.rows.length).toBeGreaterThan(0);
    expect(frameSections('en', [])).toEqual([]);
  });

  it('leaves Sentence frames out of the other skills list', () => {
    expect(skillSections([info('skill::drill::frames-th-go-to')])).toEqual([]);
  });

  it('lists each drill step in order, locked, new or with when it is due', () => {
    const sections = skillSections([
      info('skill::drill::time-quarters', { suspended: true }),
      info('skill::drill::time-hours', { dueInDays: 12, percent: 94 }),
      info('skill::drill::numbers-10', { started: false }),
      info('skill::drill::numbers-99', { dueInDays: 1 }),
    ]);
    expect(sections.map((s) => s.title)).toEqual(['Telling the time', 'Numbers']);
    expect(sections[0].rows).toEqual([
      { title: "O'clock and half past", detail: 'Next in 12 days', meter: 94, locked: false },
      { title: 'Quarter past and to', detail: "Starts once you know o'clock and half past well", locked: true },
    ]);
    expect(sections[1].rows.map((r) => r.detail)).toEqual(['Not started yet', 'Due tomorrow']);
  });

  it('counts a set of letters by how many have settled', () => {
    const sections = skillSections([info('skill::consonants', { settled: true }), info('skill::consonants'), info('skill::consonants', { started: false })]);
    expect(sections).toEqual([{ title: 'Letters', rows: [{ title: 'Consonant classes', detail: '1 of 3 learned\n1 not started', meter: 33, locked: false }] }]);
  });

  it('shows a covered step as done, a stopped one with Start again, and a run of clean weeks with Stop practicing', () => {
    const sections = skillSections([
      info('skill::drill::dates-day', { suspended: true, settled: true, tags: ['skill', 'skill::drill::dates-day', 'skill::covered'] }),
      info('skill::drill::dates-weekday', { settled: true, noteId: 'w', weeks: 6 }),
      info('skill::drill::dates-year', { noteId: 'y', weeks: 5 }),
      info('skill::drill::time-hours', { suspended: true, noteId: 'h', tags: ['skill', 'skill::drill::time-hours', 'skill::stopped'] }),
    ]);
    expect(sections[0].rows).toEqual([
      { title: "O'clock and half past", detail: 'Stopped', locked: false, action: { kind: 'start', noteId: 'h' } },
    ]);
    expect(sections[1].rows).toEqual([
      { title: 'Day and month', detail: 'Covered by \u201cWith the weekday\u201d', locked: false, covered: true },
      { title: 'With the weekday', detail: 'Right 6 weeks in a row', locked: false, clean: true, action: { kind: 'stop', noteId: 'w' } },
      { title: 'With the weekday and year', detail: 'Next in 3 days', meter: 90, locked: false },
    ]);
  });

  it('is empty with no skill cards', () => {
    expect(skillSections([])).toEqual([]);
  });
});

describe('steps that cover the ones before them', () => {
  const state = (id: string, stepId: string, over: Partial<Parameters<typeof coverable>[0][number]> = {}) => ({ id, stepId, language: 'pl' as const, suspended: false, settled: false, ...over });

  it('names, for each step, the later ones of its ladder that ask everything it does', () => {
    expect(coveringSteps('dates-day').map((s) => s.id)).toEqual(['dates-weekday', 'dates-year']);
    // Quarter past and to asks only quarters, so the hour step waits for five-minute steps.
    expect(coveringSteps('time-hours').map((s) => s.id)).toEqual(['time-five', 'time-any']);
    expect(coveringSteps('counting-few').map((s) => s.id)).toEqual(['counting-any']);
    // Number ranges don't overlap: none covers another.
    expect(coveringSteps('numbers-10')).toEqual([]);
    expect(coveringSteps('dates-year')).toEqual([]);
  });

  it('sets a step aside once a step covering it has settled, in the same language, and not while paused', () => {
    expect(coverable([state('a', 'dates-day', { settled: true }), state('b', 'dates-weekday', { settled: true })])).toEqual(['a']);
    expect(coverable([state('a', 'dates-day', { settled: true }), state('b', 'dates-weekday')])).toEqual([]);
    expect(coverable([state('a', 'dates-day'), state('b', 'dates-weekday', { settled: true, language: 'ru' })])).toEqual([]);
    expect(coverable([state('a', 'dates-day', { paused: true }), state('b', 'dates-weekday', { settled: true, paused: true })])).toEqual([]);
    expect(coverable([state('a', 'dates-day', { setAside: 'covered' }), state('b', 'dates-weekday', { settled: true })])).toEqual([]);
  });

  it('never releases or holds back a step set aside', () => {
    const settled = state('a', 'dates-day', { settled: true });
    expect(releasable([settled, state('b', 'dates-weekday', { suspended: true, setAside: 'stopped' })])).toEqual([]);
    expect(holdable([state('c', 'dates-day', { missing: ['styczeń'], setAside: 'stopped' })])).toEqual([]);
  });
});

describe('clean weeks', () => {
  const day = (n: number) => new Date(2026, 9, 1 + n, 12);
  const rev = (n: number, rating = 3) => ({ at: day(n), kind: 'Review', rating });

  it('counts the reviews a week apart answered Good or Easy, newest first, until an Again or Hard', () => {
    // Learned, reviewed at 2 and 5 days while climbing (not weeks), then weekly.
    const history = [rev(54), rev(47, 4), rev(40), rev(33), rev(26), rev(19), rev(12), rev(5), rev(2), { at: day(0), kind: 'Learn', rating: 3 }];
    expect(cleanWeeks(history, 4)).toBe(7);
    expect(cleanWeeks([rev(54), rev(47), rev(40, 2), rev(33)], 4)).toBe(2);
    expect(cleanWeeks([{ at: day(55), kind: 'Relearn', rating: 3 }, rev(47)], 4)).toBe(0);
    // A change made by hand isn't an answer: passed over.
    expect(cleanWeeks([rev(54), { at: day(50), kind: 'Manual', rating: 0 }, rev(47), rev(40)], 4)).toBe(2);
    // A week at the cap is fuzzed to 5 to 7 days, and counts in study days: 5 days apart is a week, an
    // answer at 9 AM six days after one at 8 PM is too, and one 4 days on isn't.
    const at = (n: number, hour: number) => ({ at: new Date(2026, 9, 1 + n, hour), kind: 'Review', rating: 3 });
    expect(cleanWeeks([at(10, 12), at(5, 12), at(0, 12)], 4)).toBe(2);
    expect(cleanWeeks([at(6, 9), at(0, 20)], 4)).toBe(1);
    expect(cleanWeeks([at(4, 12), at(0, 12)], 4)).toBe(0);
    expect(STOP_SUGGESTED_AFTER).toBe(6);
  });
});

describe('which month a dates drill asks', () => {
  const keys = (...months: number[]) => months.map((m, i) => `2030-${m}-${i + 1}`);

  it('asks a month not asked lately first, so a month just learned comes up at once', () => {
    expect(nextMonth([1, 3, 4], keys(3, 4, 3, 4), [], () => 0)).toBe(1);
  });

  it('then a month missed lately, then the one asked longest ago', () => {
    expect(nextMonth([3, 4, 5], keys(3, 4, 5), [5])).toBe(5);
    expect(nextMonth([3, 4, 5], keys(3, 4, 5), [])).toBe(3);
    expect(nextMonth([3, 4, 5], keys(4, 3, 5, 4), [])).toBe(3);
    // A missed month the deck no longer knows isn't asked.
    expect(nextMonth([3, 4], keys(3, 4), [5])).toBe(3);
  });

  it("gives a round's three questions three different months, the new one included", () => {
    const step = DATE_STEPS[0];
    const recent = keys(2, 3, 4, 2, 3, 4, 2, 3, 4);
    const round = drawRound(step, Math.random, 'pl', { months: [1, 2, 3, 4] }, recent);
    const months = round.map((q) => (q.kind === 'date' ? q.date.month : 0));
    expect(months[0]).toBe(1);
    expect(new Set(months).size).toBe(3);
  });
});

describe('dates and money drills', () => {
  it('asks a date with the parts of its step, and says it in the language', () => {
    for (const step of DATE_STEPS) {
      const q = drawQuestion(step);
      if (q.kind !== 'date') throw new Error('not a date');
      expect(q.parts).toEqual((step as unknown as { parts: unknown }).parts);
      expect(drillAnswer(q, 'th')?.last?.title).toBe('As written');
    }
    expect(questionText({ kind: 'date', date: { year: 2026, month: 11, day: 12 }, parts: { weekday: true, year: true } })).toBe('Thursday, November 12, 2026');
    expect(questionText({ kind: 'date', date: { year: 2026, month: 11, day: 12 }, parts: { weekday: false, year: false } })).toBe('November 12');
  });

  it("asks a price within the step, in the language's own money", () => {
    for (let k = 0; k < 100; k++) {
      const q = drawQuestion(MONEY_STEPS[0], undefined, Math.random, 'th');
      if (q.kind !== 'money') throw new Error('not money');
      expect(q.amount).toBeGreaterThan(0);
      expect(q.amount).toBeLessThanOrEqual(100 * 100);
    }
    expect(questionText({ kind: 'money', amount: 135000 }, 'th')).toBe('฿1,350');
    expect(drillAnswer({ kind: 'money', amount: 135000 }, 'th')?.everyday.text).toBeTruthy();
  });

  it('writes a card per Thai vowel and per case-taking word, with unique first fields', () => {
    const vowels = skillDrafts('th', 'Thai', ['vowels']);
    expect(vowels.length).toBeGreaterThan(10);
    expect(new Set(vowels.map((d) => d.fields.Front)).size).toBe(vowels.length);
    expect(vowels[0].fields.Back).toMatch(/Short|Long/);
    const cases = skillDrafts('pl', 'Polish', ['cases']);
    expect(cases.length).toBeGreaterThan(10);
    expect(new Set(cases.map((d) => d.fields.Front)).size).toBe(cases.length);
    expect(cases[0].fields.Back).toContain('takes the');
    expect(cases[0].fields.Front).toContain('Which case does it take?');
    expect(skillDrafts('th', 'Thai', ['cases'])).toEqual([]);
  });

  it('reads every counter card aloud on its back only, in its language, a Japanese one from its kana', () => {
    for (const language of ['ja'] as const) {
      const cards = skillDrafts(language, language, ['classifiers']);
      expect(cards.length, language).toBeGreaterThan(0);
      for (const d of cards) {
        expect(d.fields.Front, language).not.toContain('[anki:tts');
        expect(d.face!.backSpeak, language).toBeTruthy();
        expect(d.fields.Back, language).toContain('[anki:tts lang=');
      }
    }
    const umbrella = skillDrafts('ja', 'Japanese', ['classifiers']).find((d) => d.fields.Front.includes('傘'))!;
    expect(umbrella.face).toMatchObject({ backSpeak: 'かさがさんぼん' });
    expect(umbrella.fields.Back).toContain('[anki:tts lang=ja_JP]かさがさんぼん[/anki:tts]');
  });

  it("gives each case card an example sentence with its translation and audio, in the language's own voice", () => {
    const po = skillDrafts('pl', 'Polish', ['cases']).find((d) => d.fields.Front.includes('<b>po</b>'))!;
    expect(po.fields.Back).toContain('Po obiedzie idziemy na spacer.');
    expect(po.fields.Back).toContain('After lunch we go for a walk.');
    expect(po.fields.Back).toContain('[anki:tts lang=pl_PL]Po obiedzie idziemy na spacer.[/anki:tts]');
    expect(po.fields.Front).not.toContain('[anki:tts');
    expect(po.face).toMatchObject({ backSpeak: 'Po obiedzie idziemy na spacer.' });
    expect(po.face!.back).toContainEqual({ text: 'Po obiedzie idziemy na spacer.', role: 'example' });
    expect(po.face!.back).toContainEqual({ text: 'After lunch we go for a walk.', role: 'exampleTranslation', tapLabel: 'Show translation' });
    // The audio tag doesn't change the card's key, so a deck's existing cards are upgraded rather than added again.
    expect(skillFrontKey(po.fields.Front)).toBe('po');
  });

  it('counts vowels with the letters and cases under grammar', () => {
    const tag = (t: string, settled: boolean) => ({ tags: ['skill', `skill::${t}`], suspended: false, started: true, settled, dueInDays: 2, percent: 80 });
    const sections = skillSections([tag('consonants', true), tag('vowels', false), tag('cases', true)]);
    expect(sections.map((s) => [s.title, s.rows.map((r) => r.title)])).toEqual([['Letters', ['Consonant classes', 'Vowel length']], ['Grammar', ['Which case']]]);
  });
});

describe('the five additions', () => {
  it('writes a counter card per Japanese noun, and none for Thai (its noun cards ask it) or a language without counters', () => {
    const drafts = skillDrafts;
    const groups = skillGroups;
    const ja = drafts('ja', 'Japanese', ['classifiers']);
    expect(ja.length).toBeGreaterThan(5);
    expect(ja[0].tags).toContain('skill::classifiers');
    expect(drafts('th', 'Thai', ['classifiers'])).toEqual([]);
    expect(groups('th').some((g) => g.id === 'classifiers')).toBe(false);
    expect(groups('ja').find((g) => g.id === 'classifiers')?.title).toBe('Counters');
    expect(drafts('pl', 'Polish', ['classifiers'])).toEqual([]);
  });

  it('waits for the words a step needs, and says so', () => {
    const release = releasable;
    const sections = skillSections;
    const cards = [
      { id: 'a', stepId: 'numbers-99', language: 'th' as const, suspended: false, settled: true },
      { id: 'b', stepId: 'numbers-999', language: 'th' as const, suspended: true, settled: false, missing: ['ร้อย'] },
    ];
    expect(release(cards)).toEqual([]);
    expect(release([cards[0], { ...cards[1], missing: [] }])).toEqual(['b']);
    const shown = sections([{ tags: ['skill', 'skill::drill::numbers-999'], suspended: true, started: false, settled: false, dueInDays: 0, missing: ['ร้อย'] }]);
    expect(shown[0].rows[0].detail).toBe('Starts once you know ร้อย well');
  });

  it('suggests Hard for a drill all right but slow', () => {
    expect(suggestedRating([true, true, true], [2000, 3000, 2500], 'time')).toBe(3);
    expect(suggestedRating([true, true, true], [9000, 7000, 1000], 'time')).toBe(2);
    expect(suggestedRating([true, false, true], [1000, 1000, 1000], 'time')).toBe(2);
    expect(suggestedRating([true, true, true], [9000, 9000, 9000])).toBe(3);
    // With Hard turned off the suggestion names a button that is there.
    expect(suggestedRating([true, false, true], [1000, 1000, 1000], 'time', false)).toBe(1);
    expect(suggestedRating([true, true, true], [9000, 7000, 1000], 'time', false)).toBe(3);
  });

  it('gives a spoken answer 2 seconds more before it counts as slow', () => {
    // 7 s is slow for a time tapped, but not said aloud (6 + 2).
    expect(suggestedRating([true, true, true], [7000, 7000, 7000], 'time', true, [false, false, false])).toBe(2);
    expect(suggestedRating([true, true, true], [7000, 7000, 7000], 'time', true, [true, true, true])).toBe(3);
    expect(suggestedRating([true, true, true], [9000, 9000, 9000], 'time', true, [true, true, true])).toBe(2);
    // Mixed: each answer gets its own allowance before the middle one is taken.
    expect(suggestedRating([true, true, true], [7000, 7500, 1000], 'time', true, [true, true, false])).toBe(3);
  });

  it('takes a spoken answer said any accepted way, or as the digits the phone wrote', () => {
    const q = { kind: 'number' as const, question: { kind: 'number' as const, n: 1350 } };
    const said = drillAnswer(q, 'th')!.everyday.text;
    expect(heardRight(q, said, 'th')).toBe(true);
    expect(heardRight(q, said.replace(/\s/g, '') + '.', 'th')).toBe(true);
    expect(heardRight(q, '1350', 'th')).toBe(true);
    expect(heardRight(q, '1,350', 'th')).toBe(true);
    expect(heardRight(q, '1351', 'th')).toBe(false);
    expect(heardRight(q, '', 'th')).toBe(false);
    const t = { kind: 'time' as const, time: { hour: 14, minute: 45 } };
    expect(heardRight(t, '14:45', 'pl')).toBe(true);
    expect(heardRight(t, '2:45', 'pl')).toBe(true);
    expect(heardRight({ kind: 'money', amount: 135000 }, '1350', 'th')).toBe(true);
  });

  it('offers skill cards for a language deck without any', () => {
    expect(skillOffer('Thai', [])).toBe('Thai');
    expect(skillOffer('Thai', [{ deck: 'Thai::Skills', tags: ['skill'] }])).toBeUndefined();
    expect(skillOffer('🧠 Trivia', [])).toBeUndefined();
  });
});

describe('skill steps that wait for words', () => {
  const note = (id: string, deck: string, Entry: string, tags: string[] = []) => ({ id, deck, model: 'Omnilanguage', fields: { Entry, Meaning: 'x' }, tags });

  it('hold every first step that says a word back, and the rest as before', () => {
    const suspended = (lang: 'th' | 'nb', groups: ('time' | 'numbers' | 'dates' | 'money')[]) => skillDrafts(lang, 'x', groups).map((d) => [d.tags.find((t) => t.startsWith('skill::drill::'))!.slice(14), d.suspended]);
    expect(suspended('nb', ['dates'])).toEqual([['dates-day', true], ['dates-weekday', true], ['dates-year', true]]);
    expect(suspended('nb', ['numbers', 'money'])).toEqual(expect.arrayContaining([['numbers-10', true], ['money-100', true]]));
    expect(stepWaits(drillStep('time-hours')!, 'nb')).toBe(true);
    // Thai has no word for a quarter, so its quarter step waits only for the hours before it.
    expect(stepWaits(drillStep('time-quarters')!, 'th')).toBe(true);
    expect(stepWaits(drillStep('time-five')!, 'nb')).toBe(true);
    expect(stepWaits(drillStep('time-hours')!, 'en')).toBe(false);
  });

  it('write the words for the groups that need them, and nothing for the others', () => {
    expect(skillWordDrafts('nb', ['dates'])).toHaveLength(70);
    expect(skillWordDrafts('nb', ['time', 'numbers', 'money']).map((d) => d.fields.Entry)).toEqual(expect.arrayContaining(['halv', 'kvart', 'en', 'ti', 'hundre', 'tusen', 'krone']));
    expect(skillWordDrafts('nb', ['consonants', 'classifiers'])).toEqual([]);
    expect(skillWordDrafts('en', ['dates'])).toEqual([]);
  });

  it('say what a card still waits for, from the headwords known in its own language deck', () => {
    const notes = new Map([
      ['n1', note('n1', 'Norsk::Skills', '', ['skill', 'skill::drill::dates-day', 'skill::lang::nb'])],
      ['n2', note('n2', 'Norsk::Skills', '', ['skill', 'skill::drill::dates-year', 'skill::lang::nb'])],
    ]);
    const cards = [{ id: 'c1', noteId: 'n1' }, { id: 'c2', noteId: 'n2' }];
    const asks: string[] = [];
    const known = (settled: string[], started = settled) => (deck: string) => { asks.push(deck); return { settled, started }; };
    const months = ['januar', 'februar', 'mars'];
    const weekdays = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
    const ordinals = ['første', 'andre', 'tredje', 'fjerde', 'femte', 'sjette', 'sjuende', 'åttende', 'niende', 'tiende'];
    const numberWords = ['en', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti'];
    const yearWords = ['elleve', 'tolv', 'tretten', 'fjorten', 'femten', 'seksten', 'sytten', 'atten', 'nitten', 'tjue', 'tretti', 'førti', 'femti', 'seksti', 'sytti', 'åtti', 'nitti', 'hundre', 'tusen', 'og'];
    expect(missingByCard(cards, notes, known(['januar']), () => [], () => [])).toEqual(new Map([
      ['c1', ['2 more month names', '10 more of the number words', '10 more day ordinals']],
      ['c2', ['2 more month names', 'weekday names', 'hundre', 'tusen', '9 more of the numbers 11 to 19', '8 more of the tens', 'og']],
    ]));
    expect(asks[0]).toBe('Norsk');
    expect(missingByCard(cards, notes, known([...months, ...numberWords, ...ordinals.slice(0, 4)]), () => [], () => [])).toEqual(new Map([
      ['c1', ['6 more day ordinals']],
      ['c2', ['weekday names', 'hundre', 'tusen', '9 more of the numbers 11 to 19', '8 more of the tens', 'og']],
    ]));
    // Eight of the ten number words settled is enough, once the other two have been started.
    const eight = [...months, ...numberWords.slice(0, 8), ...ordinals];
    expect(missingByCard(cards, notes, known(eight, [...months, ...numberWords, ...ordinals]), () => [], () => []).has('c1')).toBe(false);
    expect(missingByCard(cards, notes, known(eight), () => [], () => []).get('c1')).toEqual(['2 more of the number words']);
    expect(missingByCard(cards, notes, known([...months, ...numberWords, ...ordinals, ...weekdays, ...yearWords]), () => [], () => [])).toEqual(new Map());
  });

  it('never count a word known in another language\'s deck, or one seen only once', () => {
    const settled = { sched: { state: 2, scheduledDays: 30 } };
    const all = [note('g1', 'Deutsch::Tier 1', 'Januar'), note('g2', 'Deutsch', 'Februar'), note('g3', 'Deutsch', 'März'), note('s1', 'Norsk::Tier 1', 'januar'), note('s2', 'Norsk::Skills', 'mars', ['skill']), note('s3', 'Norsk', 'februar'), note('s4', 'Norsk', 'april'), note('s5', 'Norsk', 'mai')];
    const cards = all.map((n) => ({ noteId: n.id, ...settled }));
    // Seen but not settled: still learning, a short review, or a card the learner retired.
    cards[5] = { noteId: 's3', sched: { state: 1, scheduledDays: 0 } };
    cards[6] = { noteId: 's4', sched: { state: 2, scheduledDays: 6 } };
    cards[7] = { noteId: 's5', sched: { state: 2, scheduledDays: 30 }, retired: true } as never;
    const norwegian = knownHeadwords(all as never, cards, skillLanguageDeck('Norsk::Skills'));
    expect(norwegian).toEqual(['januar']);
    const skillNote = note('k', 'Norsk::Skills', '', ['skill', 'skill::drill::dates-day', 'skill::lang::nb']);
    expect(missingByCard([{ id: 'c', noteId: 'k' }], new Map([['k', skillNote]]), knownIn(all as never, cards), () => [], () => [])).toEqual(new Map([['c', ['2 more month names', '10 more of the number words', '10 more day ordinals']]]));
    expect(skillLanguageDeck('A::B::Skills')).toBe('A::B');
    expect(skillLanguageDeck('A::B')).toBe('A::B');
  });

  it('release a first step once its words are known, started or not, but never in a paused deck', () => {
    const first = { id: 'a', stepId: 'dates-day', language: 'nb' as const, suspended: true, settled: false };
    expect(releasable([{ ...first, missing: ['2 more month names'] }])).toEqual([]);
    expect(releasable([{ ...first, missing: [] }])).toEqual(['a']);
    expect(releasable([first])).toEqual(['a']);
    expect(releasable([{ ...first, suspended: false }])).toEqual([]);
    expect(releasable([{ ...first, paused: true }])).toEqual([]);
    // A step with nothing to wait for and nothing before it isn't released this way.
    expect(releasable([{ ...first, stepId: 'time-hours', language: 'en' }])).toEqual([]);
  });

  it('release a later step only while its deck is not paused', () => {
    const before = { id: 'a', stepId: 'numbers-10', language: 'nb' as const, suspended: false, settled: true };
    const next = { id: 'b', stepId: 'numbers-99', language: 'nb' as const, suspended: true, settled: false };
    expect(releasable([before, next])).toEqual(['b']);
    expect(releasable([{ ...before, paused: true }, { ...next, paused: true }])).toEqual([]);
  });

  it('hold back a live card that lacks its words, started or not, and nothing else', () => {
    const live = { id: 'a', stepId: 'dates-day', language: 'nb' as const, suspended: false, settled: false, missing: ['3 month names'] };
    expect(holdable([live])).toEqual(['a']);
    expect(holdable([{ ...live, settled: true }])).toEqual(['a']);
    expect(holdable([{ ...live, suspended: true }])).toEqual([]);
    expect(holdable([{ ...live, paused: true }])).toEqual([]);
    expect(holdable([{ ...live, missing: [] }])).toEqual([]);
    expect(holdable([{ ...live, stepId: 'time-hours', language: 'en' }])).toEqual([]);
  });

  it('need the words their steps say', () => {
    const labels = (step: string) => stepNeeds(step, 'nb').map((n) => n.label);
    expect(labels('dates-day')).toEqual(['month names', 'number words', 'day ordinals']);
    expect(labels('dates-year')).toEqual(['month names', 'weekday names', 'hundred', 'thousand', 'numbers 11 to 19', 'tens', 'and']);
    expect(labels('numbers-99')).toEqual(['numbers 11 to 19', 'tens']);
    expect(labels('time-quarters')).toEqual(['quarter', 'past', 'to']);
    expect(labels('time-five')).toEqual(['twenty']);
    expect(labels('time-any')).toEqual(['numbers 11 to 19', 'minute']);
    expect(labels('money-100')).toEqual(['number words', 'hundred', 'currency', 'numbers 11 to 19', 'tens']);
    expect(labels('money-1000')).toEqual(['hundred', 'thousand', 'and']);
    expect(stepNeeds('time-any', 'en')).toEqual([]);
  });

  it('ask only about the days known', () => {
    const step = drillStep('dates-day')!;
    let state = 5;
    const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
    let previous: ReturnType<typeof drawQuestion> | undefined;
    for (let i = 0; i < 100; i++) {
      const q = drawQuestion(step, previous, random, 'nb', { days: [1, 2, 23] });
      expect(q.kind === 'date' && [1, 2, 23].includes(q.date.day)).toBe(true);
      previous = q;
    }
  });

  it('ask only about the months known', () => {
    const step = drillStep('dates-day')!;
    let state = 3;
    const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
    let previous: ReturnType<typeof drawQuestion> | undefined;
    for (let i = 0; i < 100; i++) {
      const q = drawQuestion(step, previous, random, 'nb', { months: [2, 11] });
      expect(q.kind === 'date' && [2, 11].includes(q.date.month)).toBe(true);
      previous = q;
    }
    for (const q of drawRound(step, random, 'nb', { months: [7] })) expect(q.kind === 'date' && q.date.month).toBe(7);
  });
});

describe('counting things drills', () => {
  const draw = (step: (typeof COUNT_STEPS)[number], language: 'pl' | 'ru') => {
    const q = drawQuestion(step, undefined, Math.random, language);
    if (q.kind !== 'count') throw new Error('not a count');
    return q.question;
  };

  it('is offered in Polish and Russian only, as four steps each waiting on the one before', () => {
    expect(COUNT_STEPS.map((s) => s.title)).toEqual(['1 with the noun', '2 to 4', '5 and up', 'Any number to 100']);
    expect(hasDrills('counting', 'pl')).toBe(true);
    expect(hasDrills('counting', 'ru')).toBe(true);
    // German has counting nouns but no case to learn from the number.
    expect(hasDrills('counting', 'de')).toBe(false);
    expect(hasDrills('counting', 'th')).toBe(false);
    expect(skillGroups('ru').find((g) => g.id === 'counting')).toMatchObject({ title: 'Counting things', count: 4 });
    expect(skillGroups('de').some((g) => g.id === 'counting')).toBe(false);
  });

  it('draws a number within each step, and a noun of the language', () => {
    for (const language of ['pl', 'ru'] as const) {
      for (let k = 0; k < 300; k++) {
        expect(draw(COUNT_STEPS[0], language).n).toBe(1);
        const few = draw(COUNT_STEPS[1], language);
        expect(countEnding(few.n)).toBe('2-4');
        const many = draw(COUNT_STEPS[2], language);
        expect(many.n).toBeGreaterThanOrEqual(5);
        expect(['many', 'teen']).toContain(countEnding(many.n));
        const any = draw(COUNT_STEPS[3], language);
        expect(any.n).toBeGreaterThanOrEqual(1);
        expect(any.n).toBeLessThanOrEqual(100);
        for (const q of [few, many, any]) expect(q.noun).toBeLessThan(COUNTING[language]!.nouns.length);
      }
    }
  });

  it('reaches 22 and 21 only in the last step', () => {
    const seen = (step: (typeof COUNT_STEPS)[number]) => new Set(Array.from({ length: 2000 }, () => draw(step, 'pl').n));
    expect(seen(COUNT_STEPS[1]).has(22)).toBe(true);
    expect(seen(COUNT_STEPS[2]).has(21)).toBe(false);
    expect(seen(COUNT_STEPS[2]).has(22)).toBe(false);
    expect(seen(COUNT_STEPS[3]).has(21)).toBe(true);
  });

  it('shows the count with its noun, says it as the tool does, and gives the rule', () => {
    const q = { kind: 'count' as const, question: { noun: 0, n: 5 } };
    expect(questionText(q, 'pl')).toBe('5 kot');
    expect(questionText(q, 'ru')).toBe('5 кот');
    expect(questionNote(q, 'pl')).toBe('cat\nmasculine');
    expect(questionNote(q, 'ru')).toBe('kot\ncat\nmasculine');
    expect(questionNote({ kind: 'money', amount: 100 }, 'pl')).toBeUndefined();
    expect(drillAnswer(q, 'pl')?.everyday.text).toBe('pięć kotów');
    expect(drillAnswer(q, 'ru')?.everyday.text).toBe('пять котов');
    expect(drillAnswer(q, 'pl')?.last?.title).toBe('Rule');
    expect(drillAnswer({ kind: 'count', question: { noun: 5, n: 2 } }, 'pl')?.everyday.text).toBe('dwie książki');
    expect(drillAnswer(q, 'en')).toBeUndefined();
  });

  it('takes a spoken count said in words or with the number as digits', () => {
    const q = { kind: 'count' as const, question: { noun: 0, n: 5 } };
    expect(heardRight(q, 'pięć kotów', 'pl')).toBe(true);
    expect(heardRight(q, '5 kotów', 'pl')).toBe(true);
    expect(heardRight(q, '5 koty', 'pl')).toBe(false);
    expect(heardRight(q, 'pięć koty', 'pl')).toBe(false);
  });

  it('writes one card per step, all suspended (the first waits for the numbers one to ten), and none for other languages', () => {
    const drafts = skillDrafts('pl', 'Polish', ['counting']);
    expect(drafts.map((d) => d.suspended)).toEqual([true, true, true, true]);
    expect(drafts[0].tags).toEqual([SKILL_TAG, 'skill::drill::counting-one', 'skill::lang::pl']);
    expect(drafts[0].fields.Front).toContain('Polish · Counting things: 1 with the noun');
    expect(skillDrafts('de', 'German', ['counting'])).toEqual([]);
    // Counting says the numbers (one to ten, the teens, the tens and sto), never the nouns it counts.
    const counting = skillWordDrafts('pl', ['counting']).map((d) => d.fields.Entry);
    expect(counting).toEqual(expect.arrayContaining(['jeden', 'dziesięć', 'jedenaście', 'dwadzieścia', 'sto']));
    expect(counting).not.toContain('kot');
  });

  it('lists the steps in Skills under Counting things', () => {
    const sections = skillSections([{ tags: ['skill', 'skill::drill::counting-one', 'skill::lang::pl'], suspended: false, started: false, settled: false, dueInDays: 0 }]);
    expect(sections).toEqual([{ title: 'Counting things', rows: [{ title: '1 with the noun', detail: 'Not started yet', locked: false }] }]);
  });
});

describe('Which word fits skill cards', () => {
  const jon = 'contrast-th-jon';
  const cards = skillDrafts('th', 'Thai', ['contrast']);

  it('writes one card per Thai set, suspended until the deck knows its words, with the rules on its back', () => {
    expect(cards).toHaveLength(CONTRAST_STEPS.filter((s) => (s as { language: string }).language === 'th').length);
    expect(cards.every((c) => c.suspended)).toBe(true);
    const first = cards.find((c) => c.tags.includes(`${SKILL_TAG}::drill::${jon}`))!;
    expect(first.fields.Front).toContain('Thai · Which word fits: จน / จนกว่า');
    expect(first.fields.Back).toContain('<b>จนกว่า</b> (jon-gwàa)');
    expect(skillGroups('th').find((g) => g.id === 'contrast')?.count).toBe(cards.length);
    expect(skillDrafts('nb', 'Norwegian', ['contrast'])).toEqual([]);
    expect(skillWordDrafts('th', ['contrast'])).toEqual([]);
  });

  it('waits for each of the set\'s words, and is released once they are known', () => {
    expect(stepNeeds(jon, 'th').map((n) => n.words)).toEqual([['จน'], ['จนกว่า']]);
    expect(stepNeeds(jon, 'ru')).toEqual([]);
    // A set of particles waits for nothing: few decks have a note for は.
    expect(stepNeeds('contrast-ja-wa-ga', 'ja')).toEqual([]);
    expect(stepWaits(drillStep('contrast-ja-wa-ga')!, 'ja')).toBe(false);
    expect(stepNeeds('contrast-es-be', 'es').map((n) => n.words)).toEqual([['ser'], ['estar']]);
    expect(stepWaits(drillStep(jon)!, 'th')).toBe(true);
    const state = { id: 'c1', stepId: jon, language: 'th' as const, suspended: true, settled: false };
    expect(releasable([{ ...state, missing: ['จนกว่า'] }])).toEqual([]);
    expect(releasable([state])).toEqual(['c1']);
    expect(holdable([{ ...state, suspended: false, missing: ['จน'] }])).toEqual(['c1']);
  });

  it('is found from its tags, asks a sentence of its own set with a gap, and answers with it filled in and the rule', () => {
    const found = drillOfTags(cards[0].tags)!;
    expect(found.step.id).toBe(jon);
    const q = drawQuestion(found.step, undefined, seq([0]), 'th');
    expect(q).toEqual({ kind: 'contrast', setId: 'th-jon', index: 0 });
    expect(questionKey(q)).toBe('th-jon:0');
    expect(questionText(q, 'th')).toBe('ฉันจะรอ＿＿＿เขาจะมา');
    const answer = drillAnswer(q, 'th')!;
    expect(answer.everyday).toEqual({ text: 'ฉันจะรอจนกว่าเขาจะมา', roman: 'chǎn jà raaw jon-gwàa khǎo jà maa' });
    expect(answer.last?.title).toBe('จนกว่า');
    // Never the same sentence twice in a row.
    for (let i = 0; i < 20; i++) expect(drawQuestion(found.step, q, Math.random, 'th')).not.toEqual(q);
  });

  it('starts its round with the sentences missed on an earlier day, however lately they were asked', () => {
    const { step } = drillOfTags(cards[0].tags)!;
    const count = contrastSet('th-jon')!.set.sentences.length;
    const recent = Array.from({ length: count }, (_, i) => `th-jon:${i}`);
    const round = (missed: string[]) => drawRound(step, Math.random, 'th', undefined, recent, [], [], false, missed).map(questionKey);
    for (let i = 0; i < 20; i++) {
      const got = round(['th-jon:5', 'th-jon:2']);
      expect(got.slice(0, 2)).toEqual(['th-jon:5', 'th-jon:2']);
      expect(new Set(got).size).toBe(DRILL_QUESTIONS);
    }
    expect(round(['th-jon:4', 'th-jon:3', 'th-jon:2', 'th-jon:1'])).toEqual(['th-jon:4', 'th-jon:3', 'th-jon:2']);
    // One no longer in the set, or written for the other speaker (the ninth is a man's), is passed over.
    expect(round(['th-jon:99', 'th-jon:8', 'th-jon:3'])[0]).toBe('th-jon:3');
    setSpeakerForms('masculine');
    try { expect(round(['th-jon:8'])[0]).toBe('th-jon:8'); } finally { setSpeakerForms(null); }
  });

  it('shows on Skills under Which word fits, saying which words it waits for', () => {
    const info: SkillCardInfo = { tags: cards[0].tags, suspended: true, started: false, settled: false, dueInDays: 0, missing: ['จนกว่า'] };
    expect(skillSections([info])).toEqual([{ title: 'Which word fits', rows: [{ title: 'จน / จนกว่า', detail: 'Starts once you know จนกว่า well', locked: true }] }]);
  });
});

describe('Sentence frames skill cards', () => {
  const goTo = 'frames-th-go-to';
  const cards = skillDrafts('th', 'Thai', FRAME_THEMES.map((t) => `frames-${t.id}` as const));
  const goToTags = cards.find((d) => d.tags.includes(`${SKILL_TAG}::drill::${goTo}`))!.tags;
  const place = (id: string, text: string, meaning: string, tags: string[] = ['cat::place']) => ({ id, deck: 'Thai', model: 'Omnilanguage', fields: { Entry: text, Meaning: meaning, Transliteration: `r-${id}` }, tags: [...tags, 'en::count'] });
  const settled = (noteId: string) => ({ noteId, sched: { state: 2, scheduledDays: 30 } });

  it('writes one card per frame Thai says, each suspended and with its pattern on the back', () => {
    expect(cards).toHaveLength(FRAMES_STEPS.filter((s) => s.language === 'th' && !frameStepPoint(s)).length);
    expect(cards.every((c) => c.suspended)).toBe(true);
    const first = cards.find((c) => c.tags.includes(`${SKILL_TAG}::drill::${goTo}`))!;
    expect(first.fields.Front).toContain('Thai · Sentence frames: I want to go to ___');
    expect(first.fields.Back).toContain('<b>อยากไป___</b> (yàak bpai ___)');
    expect(skillGroups('th').filter((g) => g.id.startsWith('frames-')).reduce((n, g) => n + g.count, 0)).toBe(cards.length);
    expect(skillDrafts('en', 'English', ['frames'])).toEqual([]);
    expect(skillWordDrafts('th', ['frames'])).toEqual([]);
  });

  it('writes only the cards of a theme that is on, and names a theme from its group', () => {
    const go = skillDrafts('th', 'Thai', ['frames-go']);
    expect(go).toHaveLength(FRAMES_STEPS.filter((s) => s.language === 'th' && s.theme === 'go').length);
    expect(go.every((d) => d.fields.Front.includes('Thai · Sentence frames: '))).toBe(true);
    expect(frameGroupTheme('frames-go')).toBe('go');
    expect(frameGroupTheme('time')).toBeUndefined();
    expect(skillDrafts('th', 'Thai', [])).toEqual([]);
  });

  it('waits for words of the slot kind, not for named words', () => {
    expect(stepWaits(drillStep(goTo)!, 'th')).toBe(true);
    expect(stepNeeds(goTo, 'pl')).toEqual([]);
    expect(drillOfTags(goToTags)?.step.id).toBe(goTo);
  });

  it('finds the words of a deck that carry a cat:: tag and are known, with meaning and romanization', () => {
    const notes = [
      place('1', 'ธนาคาร', 'bank; to bank'), place('2', 'ตลาด', 'market'), place('3', 'น้ำ', 'water', ['cat::food']),
      place('4', 'โรงเรียน', 'school'), place('5', 'สวน', 'park', ['cat::place', 'skill']), place('6', 'วัด', 'temple', ['cat::place']), place('7', 'บ้าน', '', ['cat::place']),
      place('8', 'รถ', 'car', []), { ...place('9', 'ร้าน', 'shop'), deck: 'Polski' },
    ];
    const cardsOf = [...['1', '2', '3', '4', '5', '7', '8', '9'].map(settled), { noteId: '6', sched: { state: 1, scheduledDays: 0 } }];
    const found = frameFillers(notes as never, cardsOf as never, 'Thai');
    // A word counts once its next review is `SENTENCE_WORD_DAYS` away, sooner than the week a settled word takes.
    const at = (scheduledDays: number, state = 2) => [{ noteId: '1', sched: { state, scheduledDays } }];
    expect([SENTENCE_WORD_DAYS - 1, SENTENCE_WORD_DAYS].map((d) => frameFillers(notes as never, at(d) as never, 'Thai').length)).toEqual([0, 1]);
    expect(frameFillers(notes as never, at(SENTENCE_WORD_DAYS, 3) as never, 'Thai')).toEqual([]);
    // A suspended card doesn't make its word known; another card of the word still can.
    const suspended = { ...at(30)[0], suspended: true };
    expect(frameFillers(notes as never, [suspended] as never, 'Thai')).toEqual([]);
    expect(frameFillers(notes as never, [suspended, ...at(30)] as never, 'Thai').length).toBe(1);
    // Skill-tagged, not yet known, no meaning, no category, and another language's deck are all left out.
    expect(found.map((f) => f.text)).toEqual(['ธนาคาร', 'ตลาด', 'น้ำ', 'โรงเรียน']);
    expect(found[0]).toEqual({ id: '1', text: 'ธนาคาร', meaning: 'bank; to bank', categories: ['place'], roman: 'r-1', noun: 'count' });
    expect(fillersIn(notes as never, cardsOf as never)('Thai').length).toBe(4);
  });

  it("gives a Spanish noun its plural: its Plural field's, or the rule's", () => {
    const noun = (id: string, fields: Record<string, string>) => ({ id, deck: 'Spanish', model: 'Omnilanguage', fields: { Meaning: 'thing', Language: 'Spanish', Gender: 'm', ...fields }, tags: ['cat::thing', 'en::count'] });
    const notes = [noun('1', { Entry: 'el limón' }), noun('2', { Entry: 'pez', Plural: 'los peces' }), noun('3', { Entry: 'sol', Plural: '-' })];
    const found = frameFillers(notes as never, ['1', '2', '3'].map(settled) as never, 'Spanish');
    expect(found.map((f) => f.forms?.plural?.text)).toEqual(['limones', 'peces', undefined]);
  });

  it('reads a Japanese word\'s reading in kana from KanaReading, and a Thai word\'s from Transliteration', () => {
    const jp = { id: 'j', deck: '日本語', model: 'Omnilanguage', fields: { Entry: '銀行', Meaning: 'bank', KanaReading: 'ぎんこう', Transliteration: 'x' }, tags: ['cat::place'] };
    const th = { id: 't', deck: 'Thai', model: 'Omnilanguage', fields: { Entry: 'ธนาคาร', Meaning: 'bank', KanaReading: 'x', Transliteration: 'thá-naa-khaan' }, tags: ['cat::place'] };
    expect(frameFillers([jp] as never, [settled('j')] as never, '日本語')[0].roman).toBe('ぎんこう');
    expect(frameFillers([th] as never, [settled('t')] as never, 'Thai')[0].roman).toBe('thá-naa-khaan');
    expect(skillGroups('ja').filter((g) => g.id.startsWith('frames-')).length).toBeGreaterThan(0);
  });

  it("reads a Thai word's classifier from its Classifier field, with its romanization when the app knows it", () => {
    const th = (id: string, entry: string, classifier: string) => ({ id, deck: 'Thai', model: 'Omnilanguage', fields: { Entry: entry, Meaning: entry, Transliteration: 'x', Classifier: classifier }, tags: ['cat::food'] });
    const [coffee, tea, rice] = frameFillers([th('c', 'กาแฟ', 'แก้ว'), th('t', 'ชา', ''), th('r', 'ข้าว', 'จาน, ถ้วย')] as never, [settled('c'), settled('t'), settled('r')] as never, 'Thai');
    expect(coffee.classifier).toEqual({ text: 'แก้ว', roman: 'gâaeo' });
    expect(tea.classifier).toBeUndefined();
    expect(rice.classifier?.text).toBe('จาน'); // the first, when it names several
  });

  it('is released once the deck has enough words of the kind its slot takes', () => {
    const skill = { id: 'k', deck: 'Thai::Skills', model: 'Basic', fields: {}, tags: goToTags };
    const all = new Map<string, unknown>([['k', skill]]);
    const few = [place('1', 'ธนาคาร', 'bank'), place('2', 'ตลาด', 'market')];
    for (const n of few) all.set(n.id, n);
    const cs = few.map((n) => settled(n.id));
    expect(missingByCard([{ id: 'c', noteId: 'k' }], all as never, () => ({ settled: [], started: [] }), fillersIn(few as never, cs as never), () => [])).toEqual(new Map([['c', ['3 more place words']]]));
    const more = [...few, ...['3', '4', '5'].map((i) => place(i, `w${i}`, `m${i}`))];
    expect(missingByCard([{ id: 'c', noteId: 'k' }], all as never, () => ({ settled: [], started: [] }), fillersIn(more as never, more.map((n) => settled(n.id)) as never), () => []).size).toBe(0);
  });

  it('releases frames a couple at a time, in course order, as the ones started take their place', () => {
    // The course's own frames in its order, then the rest in the order of `FRAMES`.
    const taught = COURSES.th!.flatMap((u) => u.frames ?? []).map((f) => frameStepId('th', f));
    const ids = [...taught, ...FRAMES_STEPS.filter((x) => x.language === 'th').map((x) => x.id).filter((id) => !taught.includes(id))];
    const state = (stepId: string, over: Partial<{ suspended: boolean; fresh: boolean; language: 'th' | 'pl' }> = {}) => ({ id: stepId, stepId, language: 'th' as const, suspended: true, settled: false, fresh: true, ...over });
    // None started: the first two in order come out, the rest wait, whatever order the cards are given in.
    const all = [...ids].reverse().map((id) => state(id));
    expect(releasable(all)).toEqual([ids[1], ids[0]]);
    // One the course doesn't teach waits for the ones it does.
    const last = ids[ids.length - 1];
    expect(taught).not.toContain(last);
    expect(releasable([state(last), state(taught[5]), state(taught[4])])).toEqual([taught[5], taught[4]]);
    // Two released and still new: nothing more. One of them reviewed: its place goes to the next.
    const live = (id: string, fresh: boolean) => state(id, { suspended: false, fresh });
    const rest = ids.slice(2).map((id) => state(id));
    expect(releasable([live(ids[0], true), live(ids[1], true), ...rest])).toEqual([]);
    expect(releasable([live(ids[0], false), live(ids[1], true), ...rest])).toEqual([ids[2]]);
    expect(releasable([live(ids[0], false), live(ids[1], false), ...rest])).toEqual([ids[2], ids[3]]);
    // A card held back, set aside or in a paused deck holds no place, and other skills are not paced.
    expect(releasable([{ ...live(ids[0], true), paused: true }, { ...live(ids[1], true), setAside: 'stopped' as const }, ...rest])).toEqual([ids[2], ids[3]]);
    const time = { id: 'time', stepId: 'time-quarters', language: 'th' as const, suspended: true, settled: false, fresh: true };
    const done = { id: 'hours', stepId: 'time-hours', language: 'th' as const, suspended: false, settled: true, fresh: false };
    expect(releasable([live(ids[0], true), live(ids[1], true), time, done])).toEqual(['time']);
  });

  it('counts the words frames use by kind, the ones left out, and the nouns and verbs nobody has looked at', () => {
    const word = (id: string, text: string, pos: string, tags: string[], deck = 'Thai') => ({ id, deck, model: 'Omnilanguage', fields: { Entry: text, Meaning: 'm', PartOfSpeech: pos }, tags });
    const notes = [
      word('1', 'ก', 'noun', ['cat::place']), word('2', 'ข', 'noun', ['CAT::Place']), word('3', 'ค', 'noun', ['cat::thing', 'cat::food']),
      word('4', 'ง', 'noun', ['cat::none']), word('5', 'จ', 'verb', []), word('6', 'ฉ', 'noun', ['travel']), word('7', 'ช', 'adjective', []),
      word('8', 'ซ', 'noun', [], 'Polski'), word('9', 'ฌ', 'noun', ['skill']),
    ];
    // 1 and 3 are known; 2 is only seen.
    const cardsOf = [settled('1'), { noteId: '2', sched: { state: 1, scheduledDays: 0 } }, settled('3')];
    const counts = frameWordCounts(notes as never, cardsOf as never, 'Thai');
    expect(counts.byCategory.place).toEqual({ known: 1, tagged: 2 });
    expect(counts.byCategory.thing).toEqual({ known: 1, tagged: 1 });
    expect(counts.byCategory.food).toEqual({ known: 1, tagged: 1 });
    expect(counts.byCategory.quality).toEqual({ known: 0, tagged: 0 });
    expect(counts.none).toBe(1);
    // A verb and a noun with no cat:: tag (even a travel one); not an adjective, another language's word, or a skill card.
    expect(counts.untagged).toEqual([{ id: '5', text: 'จ' }, { id: '6', text: 'ฉ' }]);
  });

  it('holds a card back below release only once it falls under what a round needs', () => {
    const skill = { id: 'k', deck: 'Thai::Skills', model: 'Basic', fields: {}, tags: goToTags };
    const four = Array.from({ length: 4 }, (_, i) => place(String(i + 1), `w${i}`, `m${i}`));
    const two = four.slice(0, 2);
    const run = (words: typeof four, suspended: boolean | undefined) => {
      const all = new Map<string, unknown>([['k', skill], ...words.map((n) => [n.id, n] as [string, unknown])]);
      return missingByCard([{ id: 'c', noteId: 'k', suspended }], all as never, () => ({ settled: [], started: [] }), fillersIn(words as never, words.map((n) => settled(n.id)) as never), () => []);
    };
    // Four words: a waiting card needs five, a running one keeps going.
    expect(run(four, true)).toEqual(new Map([['c', ['1 more place word']]]));
    expect(run(four, undefined)).toEqual(new Map([['c', ['1 more place word']]]));
    expect(run(four, false).size).toBe(0);
    // Two words is under a round: it is held back, and told how many more bring it to release.
    expect(run(two, false)).toEqual(new Map([['c', ['3 more place words']]]));
  });

  it('a contrast round never repeats a sentence, even when the set has all been asked lately', () => {
    const step = drillStep(`${CONTRAST_STEP_PREFIX}th-gaw`)!;
    const set = contrastSet('th-gaw')!.set;
    const recent = set.sentences.map((_, i) => `th-gaw:${i}`);
    for (let t = 0; t < 50; t++) {
      const keys = drawRound(step, Math.random, 'th', undefined, recent).map(questionKey);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('asks for each word in turn, shows the English, and answers in the language with the learner\'s ending', () => {
    const words = ['ธนาคาร', 'ตลาด', 'โรงเรียน'].map((text, i) => ({ id: String(i), text, roman: `r${i}`, meaning: `m${i}`, categories: ['place' as const], noun: 'count' as const }));
    // A frame that takes its word as written asks one sentence; one that asks for a form of the verb asks three, each verb forming it its own way.
    const round = drawRound(drillStep(goTo)!, seq([0.1, 0.5, 0.9]), 'th', undefined, [], [], words);
    expect(round).toHaveLength(1);
    expect(drillQuestions(drillStep(goTo)!)).toBe(1);
    expect(drillQuestions(drillStep('frames-ja-go-to')!)).toBe(1);
    expect(drillQuestions(drillStep('frames-ja-could-you')!)).toBe(DRILL_QUESTIONS);
    expect(drillQuestions(DATE_STEPS[0])).toBe(DRILL_QUESTIONS);
    // Over many showings every word comes up, never the same one twice running.
    const asked = new Set<string>();
    let last: ReturnType<typeof drawQuestion> | undefined;
    for (let i = 0; i < 30; i++) { const next = drawQuestion(drillStep(goTo)!, last, undefined, 'th', undefined, undefined, words); if (last) expect(questionKey(next)).not.toBe(questionKey(last)); asked.add(questionKey(next)); last = next; }
    expect(asked.size).toBe(3);
    const q = round[0];
    expect(questionText(q, 'th')).toMatch(/^I want to go to the m\d\.$/);
    expect(drillAnswer(q, 'th')?.everyday.text).toMatch(/^อยากไป.+ครับ$/);
    expect(drillAnswer(q, 'th', 'kha')?.everyday.text).toMatch(/^อยากไป.+ค่ะ$/);
    expect(heardRight(q, drillAnswer(q, 'th', 'kha')!.everyday.text, 'th', 'kha')).toBe(true);
  });
});

describe('Sentence frames in every language', () => {
  afterEach(() => applyUserFrames());
  const MISS: UserFrame = {
    id: 'u-i-often-think-of', theme: 'people', english: 'I often think of {}.', slot: ['person'], kind: 'statement',
    patterns: { ru: { text: 'Я часто думаю о _', roman: 'Ya chasto dumayu o _' } },
  };

  it('gives every language deck but English the Sentence frames row', () => {
    expect(FRAME_LANGUAGES).toEqual(LANGUAGE_ORDER.filter((l) => l !== 'en'));
    for (const l of FRAME_LANGUAGES) expect(framesRowDetail(l)).toBeDefined();
    expect(framesRowDetail('en')).toBeUndefined();
    expect(framesRowDetail('th')).toMatch(/^\d+ frames in 7 themes$/);
    expect(framesRowDetail('pl')).toMatch(/^\d+ frames in 7 themes$/);
  });

  it('adds a frame the learner writes to its theme group, with its card', () => {
    const drafted = skillDrafts('ru', 'Russian', ['frames-people']).length;
    applyUserFrames({ frames: [MISS], patterns: {} });
    const drafts = skillDrafts('ru', 'Russian', ['frames-people']);
    expect(drafts).toHaveLength(drafted + 1);
    const own = drafts.find((d) => d.fields.Front.includes('Russian · Sentence frames: I often think of ___'))!;
    expect(own.fields.Back).toContain('Я часто думаю о ___');
    // A word that fits its slot is found the same way as for the app's own frames: a known note tagged with its kind.
    const note = { id: '1', deck: 'Russian', model: 'Omnilanguage', fields: { Entry: 'мама', Meaning: 'mom', Transliteration: 'mama' }, tags: ['cat::person'] };
    expect(frameFillers([note] as never, [{ noteId: '1', sched: { state: 2, scheduledDays: 30 } }] as never, 'Russian')[0]).toMatchObject({ text: 'мама', roman: 'mama', categories: ['person'] });
  });
});

describe('formsOf', () => {
  const forms = 'polite · present: 食べます / たべます\nte-form · plain: 食べて / たべて\npast · plain: 食べた / たべた\nnegative · plain: 食べない / たべない';
  it('reads the forms asked for from a verb note, with the reading', () => {
    expect(formsOf(forms, new Set(['te-form · plain', 'past · plain']))).toEqual({ 'te-form · plain': { text: '食べて', roman: 'たべて' }, 'past · plain': { text: '食べた', roman: 'たべた' } });
  });
  it('has none when no form is asked for, or the note lacks it', () => {
    expect(formsOf(forms, new Set())).toBeUndefined();
    expect(formsOf('', new Set(['te-form · plain']))).toBeUndefined();
  });
  it('shows the first way a line writes a form, with the reading of that one', () => {
    const negative = 'negative · plain: 静かじゃない / 静かではない / しずかじゃない / しずかではない';
    expect(formsOf(negative, new Set(['negative · plain']))).toEqual({ 'negative · plain': { text: '静かじゃない', roman: 'しずかじゃない' } });
  });
  it('reads a form written in kana as it is', () => {
    expect(formsOf('negative · plain: おいしくない', new Set(['negative · plain']))).toEqual({ 'negative · plain': { text: 'おいしくない', roman: 'おいしくない' } });
    expect(formsOf('negative · plain: きれいじゃない / きれいではない', new Set(['negative · plain']))).toEqual({ 'negative · plain': { text: 'きれいじゃない', roman: 'きれいじゃない' } });
  });
  it('takes no other way of saying a form for its reading', () => {
    expect(formsOf('imperfect subjunctive · yo: esperara / esperase', new Set(['imperfect subjunctive · yo']))).toEqual({ 'imperfect subjunctive · yo': { text: 'esperara' } });
  });
});

describe('skill cards drawn natively', () => {
  const noteOf = (language: Language, group: SkillGroup, index: number, fields?: Partial<{ Front: string; Back: string }>) => {
    const d = skillDrafts(language, LANGUAGES[language].name, [group])[index];
    return { id: 'n', deck: 'Thai::Skills', model: 'Basic', fields: { ...d.fields, ...fields }, tags: d.tags };
  };

  it('draws a consonant as its letter, with the class as the answer in the class color', () => {
    const card = skillCardOf(noteOf('th', 'consonants', 1))!;
    expect(card.front.blocks.map((b) => b.role ?? 'text')).toEqual(['chips', 'text', 'sense']);
    expect(card.front.blocks[2]).toMatchObject({ text: 'Which class?', askOnly: true });
    expect(card.back.blocks[0].role).toBe('answerPill');
    expect(Object.values(CLASS_COLORS)).toContain(card.back.blocks[0].color);
    expect(card.speechLang).toBe(LANGUAGES.th.speech);
  });

  it('speaks only on the back, so the learner thinks how it is said before flipping', () => {
    const consonant = skillCardOf(noteOf('th', 'consonants', 0))!;
    expect(consonant.front.speak).toBeUndefined();
    expect(consonant.back.speak).toBeTruthy();
    const vowel = skillCardOf(noteOf('th', 'vowels', 0))!;
    expect(vowel.front.speak).toBeUndefined();
    expect(vowel.back.speak).toBeTruthy();
  });

  it('says the syllable the vowel card shows, not its example word', () => {
    const drafts = skillDrafts('th', 'Thai', ['vowels']);
    expect(drafts.length).toBe(VOWELS.length);
    drafts.forEach((d, i) => {
      expect(d.face!.backSpeak, VOWELS[i].shown).toBe(VOWELS[i].shown);
      expect(d.fields.Back, VOWELS[i].shown).toContain(`[anki:tts lang=th_TH]${VOWELS[i].shown}[/anki:tts]`);
    });
  });

  it('keeps the page for a card whose Front was rewritten, or a drill card', () => {
    expect(skillCardOf(noteOf('th', 'consonants', 0, { Front: '<div>my own</div>' }))).toBeUndefined();
    const drill = skillDrafts('th', 'Thai', ['time'])[0];
    expect(skillCardOf({ id: 'd', deck: 'Thai::Skills', model: 'Basic', fields: drill.fields, tags: drill.tags })).toBeUndefined();
  });

  it('has a native face for every card of the four fixed groups', () => {
    for (const language of LANGUAGE_ORDER) {
      for (const group of ['consonants', 'vowels', 'letters', 'classifiers', 'cases'] as const) {
        skillDrafts(language, LANGUAGES[language].name, [group]).forEach((d, i) => expect(d.face, `${language} ${group} ${i}`).toBeDefined());
      }
    }
  });
});

describe('months and weekdays in order', () => {
  it('is one card each, in every language', () => {
    expect(ORDER_STEPS.map((s) => s.id)).toEqual(['order-months', 'order-weekdays']);
    for (const language of LANGUAGE_ORDER.filter((l) => l !== 'en')) expect(skillGroups(language).some((g) => g.id === 'order')).toBe(true);
  });

  it('shows the reading of each Thai and Japanese name, and no other language\'s', () => {
    for (const language of ['th', 'ja'] as const) {
      for (const list of ['months', 'weekdays'] as const) {
        expect(orderReadings(list, language)).toHaveLength(orderWords(list, language).length);
        expect(orderReadings(list, language).every(Boolean)).toBe(true);
      }
    }
    expect(orderReadings('months', 'th')[0]).toBe('mók-gà-raa-khom');
    expect(orderReadings('weekdays', 'th')[0]).toBe('wan aa-thít');
    expect(orderReadings('months', 'ja')[6]).toBe('しちがつ');
    expect(orderReadings('weekdays', 'ja')[1]).toBe('げつようび');
    expect(orderReadings('months', 'pl')).toEqual([]);
  });

  it('starts the week where the language\'s calendar does', () => {
    expect(orderWords('weekdays', 'th')[0]).toBe('วันอาทิตย์');
    expect(orderWords('weekdays', 'ja')[0]).toBe('日曜日');
    expect(orderWords('weekdays', 'pl')[0]).toBe('poniedziałek');
    expect(questionNote({ kind: 'order', list: 'weekdays' }, 'ja')).toBe('Say all 7 in order, starting with Sunday.');
    expect(questionNote({ kind: 'order', list: 'months' }, 'pl')).toBe('Say all 12 in order, starting with January.');
  });

  it('asks the whole list as one question, so the card is answered like any flashcard', () => {
    for (const step of ORDER_STEPS) {
      expect(drillQuestions(step)).toBe(1);
      expect(drawRound(step, undefined, 'pl')).toEqual([{ kind: 'order', list: step.list }]);
    }
  });

  it('answers with the names in order, January and Monday first', () => {
    const months = drillAnswer({ kind: 'order', list: 'months' }, 'pl');
    expect(months?.everyday.text.split(', ')).toHaveLength(12);
    expect(months?.everyday.text.startsWith('styczeń, luty, marzec')).toBe(true);
    expect(months?.everyday.text.endsWith('listopad, grudzień')).toBe(true);
    expect(orderWords('weekdays', 'pl')).toEqual(['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela']);
    expect(orderWords('weekdays', 'de')[0]).toBe('Montag');
    expect(orderWords('weekdays', 'de')[6]).toBe('Sonntag');
  });

  it('waits until all twelve months are known, not just the three a date needs', () => {
    expect(stepNeeds('order-months', 'pl')[0].min).toBe(12);
    expect(stepNeeds('order-weekdays', 'pl')[0].min).toBe(7);
    expect(stepNeeds('dates-day', 'pl').find((n) => n.label === 'month names')?.min).toBe(3);
  });
});

describe('hearing numbers', () => {
  const ear = NUMBER_STEPS.find((s) => 'ear' in s)!;

  it('plays a number to 99 and never the one before it', () => {
    let previous = drawQuestion(ear);
    for (let k = 0; k < 300; k++) {
      const next = drawQuestion(ear, previous);
      if (next.kind !== 'heard') throw new Error('not heard');
      expect(next.n).toBeGreaterThanOrEqual(1);
      expect(next.n).toBeLessThanOrEqual(99);
      expect(questionKey(next)).not.toBe(questionKey(previous));
      previous = next;
    }
  });

  it('waits for the 11 to 99 card, and for the number words', () => {
    expect(ear.after).toBe('numbers-99');
    expect(stepNeeds('numbers-ear', 'pl').some((n) => n.label === 'number words')).toBe(true);
  });

  it('answers with the number in words, and is not a shown number', () => {
    const answer = drillAnswer({ kind: 'heard', n: 17 }, 'pl');
    expect(answer?.everyday.text).toBe('siedemnaście');
    expect(questionKey({ kind: 'heard', n: 17 })).not.toBe(questionKey({ kind: 'number', question: { kind: 'number', n: 17 } }));
  });
});

describe('an order card said one name at a time', () => {
  it('names the first one on the button, then what comes next', () => {
    expect(orderNextLabel('months', 'th', 0)).toBe('Show January');
    expect(orderNextLabel('months', 'th', 3)).toBe('Next month');
    expect(orderNextLabel('weekdays', 'th', 0)).toBe('Show Sunday');
    expect(orderNextLabel('weekdays', 'pl', 0)).toBe('Show Monday');
    expect(orderNextLabel('weekdays', 'pl', 1)).toBe('Next day');
  });

  it('outlines Good with nothing missed, Hard with one and Again with more', () => {
    const rating = (missed: number[], hardShown = true) => suggestedRating(orderResults(12, missed), [], 'order', hardShown, []);
    expect(rating([])).toBe(3);
    expect(rating([4])).toBe(2);
    expect(rating([4], false)).toBe(1);
    expect(rating([4, 9])).toBe(1);
  });
});

describe('knownHeadwords', () => {
  it('leaves out a word whose only settled card is suspended', () => {
    const note = { id: 'n', deck: 'Thai', model: 'Basic', tags: [], fields: { Front: 'น้ำ' } };
    const card = { noteId: 'n', sched: { state: 2 as const, scheduledDays: 30 } };
    expect(knownHeadwords([note], [card])).toEqual(['น้ำ']);
    expect(knownHeadwords([note], [{ ...card, suspended: true }])).toEqual([]);
  });
});
