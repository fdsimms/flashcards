import { describe, expect, it } from 'vitest';
import type { Note } from '../../src/core/types';
import { aspectMissing, aspectRound, aspectSentences } from '../../src/tools/aspectExamples';
import { contrastOf, showSentence } from '../../src/tools/contrasts';
import { isDrillQuestion } from '../../src/tools/drillRound';
import { drillOfTags, drillStep, skillDrafts, stepWaits } from '../../src/tools/skills';
import { tenseVerbOf, type TenseVerb } from '../../src/tools/tenseCards';

const verb = (id: string, fields: Record<string, string>): TenseVerb =>
  tenseVerbOf({ id, deck: 'Русский', model: 'Omnilanguage', fields: { PartOfSpeech: 'verb', Meaning: id, ...fields }, tags: [] } as Note)!;

const dobavlyat = verb('add', {
  Entry: 'добавлять', AspectPartner: 'добавить',
  Context: 'Он всегда <b>добавлял</b> что-то новое.<br>Она <b>добавила</b> соль в суп.',
  ContextTranslation: 'He always added something new.<br>She added salt to the soup.',
  ContextLabels: 'imperfective<br>perfective',
  Forms: 'present · я: добавляю<br>past · он: добавлял',
});
// A perfective entry, told by KeyForms' pattern since neither bold word is among its forms.
const kupit = verb('buy', {
  Entry: 'купить', AspectPartner: 'покупать',
  Context: 'Я <b>покупаю</b> хлеб каждый день.<br>Вчера я <b>купил</b> молоко.',
  ContextTranslation: 'I buy bread every day.<br>Yesterday I bought milk.',
  ContextLabels: 'Imperfective<br>Perfective',
  KeyForms: 'pattern: Perfective. Endings -лю, -ишь.',
  Forms: 'future · я: куплю',
});
const noPartner = verb('read', { Entry: 'читать', Context: 'Я <b>читаю</b> книгу.', ContextLabels: 'imperfective', ContextTranslation: 'I am reading a book.', Forms: 'present · я: читаю' });
const unlabeled = verb('write', { Entry: 'писать', AspectPartner: 'написать', Context: 'Я <b>пишу</b> письмо.', ContextTranslation: 'I am writing a letter.', Forms: 'present · я: пишу' });

describe('aspect in the learner\'s own examples', () => {
  it('takes each labeled example, the bold word out, and the pair as the choices, imperfective first', () => {
    const sets = aspectSentences('ru', [dobavlyat, kupit, noPartner, unlabeled]);
    expect(sets.map((s) => s.words.map((w) => w.word))).toEqual([['добавлять', 'добавить'], ['добавлять', 'добавить'], ['покупать', 'купить'], ['покупать', 'купить']]);
    expect(sets.map((s) => s.sentences[0].answer)).toEqual([0, 1, 0, 1]);
    expect(showSentence(sets[1], 0, 'ru')).toMatchObject({ before: 'Она ', after: ' соль в суп.', filled: 'Она добавила соль в суп.', english: 'She added salt to the soup.' });
    expect(new Set(sets.map((s) => s.id)).size).toBe(4);
    expect(aspectSentences('de', [dobavlyat])).toEqual([]);
  });

  it('gives a sentence once when both verbs of the pair are notes', () => {
    const pokupat = verb('buy2', { ...kupit.note!.fields, Entry: 'покупать', AspectPartner: 'купить', KeyForms: 'pattern: Imperfective.' });
    expect(aspectSentences('ru', [kupit, pokupat])).toHaveLength(2);
  });

  it('asks a round of different verbs first, each question carrying its set', () => {
    const round = aspectRound('ru', [dobavlyat, kupit], () => 0.5, 2);
    expect(new Set(round.map((s) => s.id.split(':')[1])).size).toBe(2);
    const q = { kind: 'contrast' as const, setId: round[0].id, index: 0, set: round[0] };
    expect(contrastOf(q)?.language).toBe('ru');
    // Kept in the day's round and read back whole.
    expect(isDrillQuestion(JSON.parse(JSON.stringify(q)))).toBe(true);
    expect(isDrillQuestion({ ...q, set: { ...q.set, sentences: [] } })).toBe(false);
  });

  it('starts a round with the sentences missed on an earlier day, two of one verb included, and fills it with others', () => {
    const [first, second] = aspectSentences('ru', [dobavlyat, kupit]).map((s) => `${s.id}:0`);
    const round = (missed: string[], count?: number) => aspectRound('ru', [dobavlyat, kupit], () => 0.5, count, missed).map((s) => `${s.id}:0`);
    expect(round([second, first], 3).slice(0, 2)).toEqual([second, first]);
    expect(new Set(round([second, first])).size).toBe(4);
    // One missed: the next is of the other verb. A sentence no longer among the examples is passed over.
    expect(round(['ru-aspect-own:gone:0:0', second], 2)[0]).toBe(second);
    expect(round([second], 2)[1]).toContain('buy');
    expect(round([second, first], 1)).toEqual([second]);
  });

  it('is a card in Russian and Polish that waits for examples', () => {
    const step = drillStep('contrast-ru-aspect-own')!;
    expect(stepWaits(step, 'ru')).toBe(true);
    const card = skillDrafts('ru', 'Russian', ['contrast']).find((d) => drillOfTags(d.tags)?.step.id === step.id)!;
    expect(card.suspended).toBe(true);
    expect(card.fields.Back).toContain('Perfective: one whole action');
    expect(drillStep('contrast-pl-aspect-own')).toBeDefined();
    expect(aspectMissing('ru', [dobavlyat, kupit], false)).toBe('2 more examples of a verb with its aspect partner, labeled imperfective or perfective');
    expect(aspectMissing('ru', [dobavlyat, kupit], true)).toBeUndefined();
  });
});
