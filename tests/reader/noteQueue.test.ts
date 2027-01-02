import { describe, expect, it } from 'vitest';
import type { QueuedNote } from '../../src/reader/api';
import { adoptionFor, alreadyInDeck, approvalDraft, wordInDeck, bannerOf, droppedNotice, counts, firstReady, hasDraft, isRetrying, isWorking, needsChoice, notWorthKeeping, queuedFieldNames, queuedFor, quickAddDecks, reviewTarget, wordQueued } from '../../src/reader/noteQueue';
import { createNoteQueueStore } from '../../src/reader/noteQueueStore';
import type { Note } from '../../src/core/types';

const note = (over: Partial<QueuedNote> = {}): QueuedNote => ({
  id: 1, language: 'fr', deck: 'Languages::Français', entry: 'ricane', meaning: '', state: 'ready', fields: {}, error: '', ...over,
});

describe('the queue', () => {
  const items = [note({ id: 1, state: 'failed' }), note({ id: 2 }), note({ id: 3, state: 'waiting' }), note({ id: 4 })];

  it('counts each state and finds the first ready word', () => {
    expect(counts(items)).toEqual({ ready: 2, waiting: 1, check: 0, failed: 1 });
    expect(firstReady(items)?.id).toBe(2);
    expect(firstReady([note({ state: 'waiting' })])).toBeUndefined();
  });

  it('counts a failed word the server will retry as waiting, not failed', () => {
    const again = note({ id: 5, state: 'failed', retrying: true });
    expect(isRetrying(again)).toBe(true);
    expect(isRetrying(note({ state: 'failed' }))).toBe(false);
    expect(isWorking(again) && isWorking(note({ state: 'waiting' })) && !isWorking(note({ state: 'failed' }))).toBe(true);
    expect(counts([again, ...items])).toEqual({ ready: 2, waiting: 2, check: 0, failed: 1 });
    expect(bannerOf({ available: true, items: [again] })).toMatchObject({ tone: 'working', message: 'Filling in 1 note' });
  });

  it('counts a failed word with a draft apart from the failed, and says so on Today', () => {
    const drafted = note({ id: 6, state: 'failed', draft: { romanization: 'Khao jueng', transliteration: 'jueng' } });
    expect(hasDraft(drafted) && !hasDraft(note({ state: 'failed' })) && !hasDraft(note())).toBe(true);
    expect(counts([drafted, ...items])).toEqual({ ready: 2, waiting: 1, check: 1, failed: 1 });
    expect(bannerOf({ available: true, items: [drafted] })).toMatchObject({ tone: 'waiting', message: '1 note needs a look' });
    expect(bannerOf({ available: true, items: [drafted, { ...drafted, id: 7 }] })).toMatchObject({ message: '2 notes need a look' });
  });

  it("starts a note from the entry and what Claude wrote, in the word's own deck", () => {
    expect(reviewTarget(note({ fields: { Meaning: 'sniggers', Context: 'Il <b>ricane</b>.' } }))).toEqual({
      deck: 'Languages::Français',
      model: 'Omnilanguage',
      fields: { Entry: 'ricane', Meaning: 'sniggers', Context: 'Il <b>ricane</b>.' },
    });
  });

  it("leaves a noun's article off the Entry when its Gender gives it, and on when it doesn't", () => {
    const noun = (entry: string, language: string, gender: string) => reviewTarget(note({ entry, language: language as never, fields: { Gender: gender } })).fields.Entry;
    expect(noun('der Tisch', 'de', 'm')).toBe('Tisch');
    expect(noun("l'amertume", 'fr', 'f')).toBe('amertume');
    expect(noun('el agua', 'es', 'f')).toBe('el agua');
  });

  it("leaves å off a Norwegian verb's Entry, since the card puts it before a verb", () => {
    const entry = (word: string, language: string, part: string) => reviewTarget(note({ entry: word, language: language as never, fields: { PartOfSpeech: part } })).fields.Entry;
    expect(entry('å huske', 'nb', 'verb')).toBe('huske');
    expect(entry('å gå seg vill', 'nb', 'phrase')).toBe('å gå seg vill');
    expect(entry('huske', 'nb', 'verb')).toBe('huske');
  });

  it('does not repeat the part of speech in the tags, which the PartOfSpeech field holds', () => {
    expect(reviewTarget(note({ fields: { PartOfSpeech: 'verb' } })).tags).toBeUndefined();
    // The kind of word a sentence frame can take comes with it, and a value that isn't one is left out.
    expect(reviewTarget(note({ fields: { PartOfSpeech: 'noun' }, category: 'place' })).tags).toEqual(['cat::place']);
    expect(reviewTarget(note({ fields: { PartOfSpeech: 'noun' }, category: 'none' })).tags).toEqual(['cat::none']);
    expect(reviewTarget(note({ fields: { PartOfSpeech: 'noun' }, category: 'building' })).tags).toBeUndefined();
    expect(reviewTarget(note({ fields: { PartOfSpeech: 'noun' }, category: '' })).tags).toBeUndefined();
    expect(approvalDraft(note({ fields: { PartOfSpeech: 'noun' }, category: 'food' }), ['Entry'], ['cram::x']).tags).toEqual(['cat::food', 'cram::x']);
    expect(reviewTarget(note()).tags).toBeUndefined();
  });

  it('tags a Russian or Polish verb with the aspect Claude gave it', () => {
    const verb = { PartOfSpeech: 'verb', AspectPartner: 'krzyknąć' };
    expect(reviewTarget(note({ fields: verb, aspect: 'imperfective' })).tags).toEqual(['imperfective']);
    expect(reviewTarget(note({ fields: verb, category: 'action', aspect: 'perfective' })).tags).toEqual(['cat::action', 'perfective']);
    expect(approvalDraft(note({ fields: verb, aspect: 'perfective' }), ['Entry'], ['cram::x']).tags).toEqual(['perfective', 'cram::x']);
    expect(reviewTarget(note({ fields: verb, aspect: 'both' })).tags).toBeUndefined();
    expect(reviewTarget(note({ fields: verb, aspect: '' })).tags).toBeUndefined();
  });

  it('tags a word heard in a show with where it was heard', () => {
    const heard = { source: 'Il <b>ricane</b>.<br>Le Podcast', text_id: 3, line: 0, tag: 'source::le-podcast' };
    expect(reviewTarget(note({ fields: { PartOfSpeech: 'verb' }, heard })).tags).toEqual(['source::le-podcast']);
    expect(reviewTarget(note({ heard: { ...heard, tag: '' } })).tags).toBeUndefined();
  });

  it('never lets a written field replace the entry', () => {
    expect(reviewTarget(note({ fields: { Entry: 'other' } })).fields.Entry).toBe('other');
  });
});

describe('queuedFor', () => {
  it("finds a cram request's note by the text sent, a ready one first, and nothing for a word not queued", () => {
    const items = [note({ id: 1, entry: 'เนิน', state: 'waiting' }), note({ id: 2, entry: 'เขา', state: 'failed' }), note({ id: 3, entry: 'เขา' })];
    expect(queuedFor(items, 'เขา')?.id).toBe(3);
    expect(queuedFor(items, 'เนิน')?.state).toBe('waiting');
    expect(queuedFor(items, 'ภูเขา')).toBeUndefined();
    // The server stores what was sent with its spaces collapsed.
    expect(queuedFor([note({ id: 4, entry: 'na razie' })], ' na  razie ')?.id).toBe(4);
  });
});

describe('approvalDraft', () => {
  const names = ['Entry', 'Meaning', 'Context', 'Audio'];

  it('saves what the editor would: stored fields in the note type\'s order, blanks filled in', () => {
    const draft = approvalDraft(note({ fields: { Meaning: 'sniggers', Context: 'Il ricane.\nElle aussi.' } }), names, []);
    expect(draft).toEqual({
      deck: 'Languages::Français',
      model: 'Omnilanguage',
      fields: { Entry: 'ricane', Meaning: 'sniggers', Context: 'Il ricane.<br>Elle aussi.', Audio: '' },
      tags: [],
    });
    expect(Object.keys(draft.fields)).toEqual(names);
  });

  it("drops a field the note type doesn't have", () => {
    expect(approvalDraft(note({ fields: { Meaning: 'sniggers', Mystery: 'x' } }), names, []).fields).not.toHaveProperty('Mystery');
  });

  it('tags the note with its category and a running cram, once each', () => {
    const draft = approvalDraft(note({ fields: { PartOfSpeech: 'verb' }, category: 'action' }), [...names, 'PartOfSpeech'], ['cat::action', 'cram::trip-2026-11-20']);
    expect(draft.tags).toEqual(['cat::action', 'cram::trip-2026-11-20']);
  });
});

describe('bannerOf', () => {
  const queue = (...items: QueuedNote[]) => ({ available: true, items });

  it('says nothing for an empty or unloaded queue', () => {
    expect(bannerOf(null)).toBeNull();
    expect(bannerOf(queue())).toBeNull();
  });

  it('offers a review as soon as one word is ready, whatever else is waiting', () => {
    expect(bannerOf(queue(note({ id: 1 }), note({ id: 2, state: 'waiting' })))).toEqual({
      tone: 'ready', message: '1 new note written by Claude', hint: 'Tap to review and add',
    });
    expect(bannerOf(queue(note({ id: 1 }), note({ id: 2 })))?.message).toBe('2 new notes written by Claude');
  });

  it('says it is filling in while nothing is ready yet', () => {
    expect(bannerOf(queue(note({ state: 'waiting' }), note({ id: 2, state: 'failed' })))).toMatchObject({ tone: 'working', message: 'Filling in 1 note' });
  });

  it('says what failed when that is all there is', () => {
    expect(bannerOf(queue(note({ state: 'failed' })))).toMatchObject({ tone: 'failed', message: "Couldn't fill in 1 note" });
  });

  it('counts the words held offline, even before the queue has loaded', () => {
    expect(bannerOf(null, { waiting: 2, refused: 0 })).toEqual({
      tone: 'waiting', message: '2 words waiting for Claude', hint: "They'll be sent when you're back online",
    });
    expect(bannerOf(queue(note({ state: 'waiting' })), { waiting: 2, refused: 1 })).toMatchObject({ tone: 'failed', message: "Couldn't send 1 word to Claude" });
    expect(bannerOf(null, { waiting: 1, refused: 0 }, true)?.hint).toBe("They'll be sent once your server answers");
    // A ready note still comes first: it's the one thing to do now.
    expect(bannerOf(queue(note({ id: 1 })), { waiting: 2, refused: 0 })?.tone).toBe('ready');
  });
});

describe('the store', () => {
  it('tells listeners about each change and forgets on clear', () => {
    const store = createNoteQueueStore();
    let calls = 0;
    const off = store.subscribe(() => { calls++; });
    store.set({ queue: { available: true, items: [note()] }, error: null });
    expect(store.get().queue?.items).toHaveLength(1);
    store.set({ dropped: [{ entry: 'kot', deck: 'Polski' }] });
    store.set({ queue: null, error: null });
    expect(store.get().dropped).toEqual([{ entry: 'kot', deck: 'Polski' }]);
    store.clear();
    expect(store.get()).toEqual({ queue: null, error: null, dropped: [], pictures: new Map() , removing: [] });
    off();
    store.set({ queue: null, error: 'x' });
    expect(calls).toBe(4);
  });
});

describe('quickAddDecks', () => {
  const decks = { th: 'ภาษาไทย', fr: 'Languages::Français', pl: 'Polski' };

  it('offers only the languages whose deck is in the collection', () => {
    expect(quickAddDecks(decks, ['Polski', 'Languages', 'Languages::Français', 'Trivia'])).toEqual([
      { deck: 'Languages::Français', language: 'fr' },
      { deck: 'Polski', language: 'pl' },
    ]);
  });

  it('offers nothing when no language deck is in the collection, or the settings have no decks', () => {
    expect(quickAddDecks(decks, ['Trivia'])).toEqual([]);
    expect(quickAddDecks(undefined, ['Polski'])).toEqual([]);
  });

  it('puts the language being read first', () => {
    expect(quickAddDecks(decks, ['Polski', 'Languages::Français', 'ภาษาไทย'], 'pl').map((d) => d.language)).toEqual(['pl', 'th', 'fr']);
  });
});

describe('a word typed the way it sounds', () => {
  const typed = (over: Partial<QueuedNote>) => note({ language: 'ru', deck: 'Languages::Русский', entry: 'ogurets', fields: { Meaning: 'cucumber' }, ...over });

  it('opens on how the word is really written, saying what was typed', () => {
    expect(reviewTarget(typed({ spelling: 'огурец' }))).toEqual({
      deck: 'Languages::Русский',
      model: 'Omnilanguage',
      fields: { Entry: 'огурец', Meaning: 'cucumber' },
      fieldNotes: { Entry: 'You typed ogurets.' },
    });
  });

  it('asks which word was meant when it could be more than one, the filled-in one first', () => {
    const bit = typed({ entry: 'bit', spelling: 'быть', fields: { Meaning: 'to be' }, alternatives: [{ spelling: 'бить', meaning: 'to beat' }] });
    expect(needsChoice(bit)).toBe(true);
    expect(reviewTarget(bit).choice).toEqual({
      typed: 'bit',
      words: [{ entry: 'быть', meaning: 'to be' }, { entry: 'бить', meaning: 'to beat' }],
    });
    expect(reviewTarget(bit).fields.Entry).toBe('быть');
  });

  it('has nothing to choose or say for a word typed as it is written, or from an older server', () => {
    expect(needsChoice(note())).toBe(false);
    expect(needsChoice(note({ alternatives: [] }))).toBe(false);
    expect(needsChoice(note({ state: 'failed', alternatives: [{ spelling: 'x', meaning: 'y' }] }))).toBe(false);
    expect(reviewTarget(note({ spelling: '' }))).not.toHaveProperty('fieldNotes');
  });

  it('is approved under its spelling', () => {
    expect(approvalDraft(typed({ spelling: 'огурец' }), ['Entry', 'Meaning'], []).fields).toEqual({ Entry: 'огурец', Meaning: 'cucumber' });
  });
});

describe('alreadyInDeck', () => {
  const types = new Map([['Omnilanguage', { fields: ['Entry', 'Meaning', 'Context'] }]]);
  const thai = 'Languages::ภาษาไทย';
  const inDeck = (entry: string, over: Partial<Note> = {}): Note => ({ id: `n-${entry}`, deck: thai, model: 'Omnilanguage', fields: { Entry: entry, Meaning: '', Context: '' }, tags: [], ...over });
  const queued = (id: number, entry: string, over: Partial<QueuedNote> = {}) => note({ id, entry, language: 'th', deck: thai, ...over });

  it('finds a ready word whose Entry the deck already has, with the deck that has it', () => {
    const notes = [inDeck('เลือก'), inDeck('ตอนนั้น')];
    const found = alreadyInDeck([queued(1, 'เลือก'), queued(2, 'ตอนนั้น'), queued(3, 'ใหม่')], notes, types);
    expect(found.map((f) => [f.note.id, f.deck])).toEqual([[1, thai], [2, thai]]);
  });

  it('checks the word as it will be saved: its real spelling, not what was typed', () => {
    expect(alreadyInDeck([queued(1, 'leuak', { spelling: 'เลือก' })], [inDeck('เลือก')], types)).toHaveLength(1);
  });

  it('leaves out words still being filled in, failed ones, and ones that could be another word', () => {
    const notes = [inDeck('เลือก')];
    expect(alreadyInDeck([
      queued(1, 'เลือก', { state: 'waiting' }),
      queued(2, 'เลือก', { state: 'failed' }),
      queued(3, 'leuak', { spelling: 'เลือก', alternatives: [{ spelling: 'เหลือ', meaning: 'to remain' }] }),
    ], notes, types)).toEqual([]);
  });

  it("doesn't count a note of another type", () => {
    expect(alreadyInDeck([queued(1, 'เลือก')], [inDeck('เลือก', { model: 'Basic', fields: { Front: 'เลือก', Back: '' } })], types)).toEqual([]);
  });

  it("falls back to the fields Claude wrote when the collection doesn't have the note type", () => {
    expect(queuedFieldNames(queued(1, 'เลือก', { fields: { Meaning: 'to choose' } }), new Map())).toEqual(['Entry', 'Meaning']);
    expect(alreadyInDeck([queued(1, 'เลือก')], [inDeck('เลือก')], new Map())).toHaveLength(1);
  });
});

describe('wordInDeck', () => {
  const note = (id: string, deck: string, entry: string, model = 'Omnilanguage'): Note => ({ id, deck, model, fields: { Entry: entry, Meaning: '' }, tags: [] });
  const notes = [note('1', 'Languages::ภาษาไทย', 'เลือก'), note('2', 'Languages::Polski', 'kot'), note('3', 'Trivia', 'ตอนนั้น', 'Basic')];

  it('finds a word the deck already has, as a queued note would be checked', () => {
    expect(wordInDeck(notes, 'Languages::ภาษาไทย', 'เลือก')).toBe('Languages::ภาษาไทย');
    expect(wordInDeck(notes, 'Languages::Polski', 'Kot')).toBe('Languages::Polski');
  });

  it("doesn't count another type's note or a new word", () => {
    expect(wordInDeck(notes, 'Languages::ภาษาไทย', 'ตอนนั้น')).toBeUndefined();
    expect(wordInDeck(notes, 'Languages::ภาษาไทย', 'ใหม่')).toBeUndefined();
  });
});

describe('droppedNotice', () => {
  it('says which words were taken off, one line per deck', () => {
    expect(droppedNotice([{ entry: 'เลือก', deck: 'ภาษาไทย' }])).toEqual(['เลือก was already in ภาษาไทย, so it was taken off the queue.']);
    expect(droppedNotice([
      { entry: 'เลือก', deck: 'ภาษาไทย' }, { entry: 'ตอนนั้น', deck: 'ภาษาไทย' }, { entry: 'kot', deck: 'Polski' }, { entry: 'ได้', deck: 'ภาษาไทย' }, { entry: 'เลือก', deck: 'ภาษาไทย' },
    ])).toEqual([
      'เลือก, ตอนนั้น and ได้ were already in ภาษาไทย, so they were taken off the queue.',
      'kot was already in Polski, so it was taken off the queue.',
    ]);
    expect(droppedNotice([])).toEqual([]);
  });
});


describe('a word handed off from WaniKani', () => {
  const wk = (over: Partial<QueuedNote> = {}) => note({
    language: 'ja', deck: '日本語', entry: '四日', wanikani_id: 1, keep: 'word',
    fields: { Meaning: 'fourth of the month', KanaReading: 'よっか', Pronunciation: '/jokka/', Audio: '[sound:wanikani-1-1.mp3]' },
    ...over,
  });
  const types = new Map([['Omnilanguage', { fields: ['Entry', 'Meaning', 'KanaReading', 'Pronunciation', 'Audio'] }]]);

  it('is saved tagged with its subject, so WaniKani finds its note', () => {
    expect(reviewTarget(wk()).tags).toEqual(['wanikani', 'wanikani::1']);
    expect(reviewTarget(note()).tags).toBeUndefined();
  });

  it('is left out of Review and Approve all when Claude judged it not worth keeping', () => {
    const unwanted = wk({ id: 7, keep: 'no' });
    expect(notWorthKeeping(unwanted)).toBe(true);
    expect(notWorthKeeping(wk({ keep: 'kanji' }))).toBe(false);
    expect(firstReady([unwanted, wk({ id: 8 })])?.id).toBe(8);
  });

  it("adopts the note the collection already has for it, and nothing for another word or one with no note", () => {
    const mine: Note = { id: 'n1', deck: '日本語::Skills', model: 'Omnilanguage', tags: ['skill::words'], fields: { Entry: '四日', Meaning: 'fourth', KanaReading: '', Pronunciation: '/jonɲitɕi/', Audio: '' } };
    const found = adoptionFor(wk(), [mine], types);
    expect(found?.existing.id).toBe('n1');
    expect(found?.adoption.changes).toEqual({ reading: 'よっか', ipa: '/jokka/', recording: true });
    expect(adoptionFor(wk(), [], types)).toBeUndefined();
    expect(adoptionFor(note({ language: 'ja', entry: '四日' }), [mine], types)).toBeUndefined();
  });
});

describe('wordQueued', () => {
  const held = [{ language: 'fr' as const, entries: [{ entry: 'chat  noir' }] }];

  it('finds a word waiting in the queue, by its text or its dictionary form', () => {
    expect(wordQueued([note({ entry: 'ricane' })], [], 'fr', ['ricane'])).toBe(true);
    expect(wordQueued([note({ entry: 'ricaner' })], [], 'fr', ['ricane', 'ricaner'])).toBe(true);
  });

  it('finds a word held on the phone, spaces collapsed', () => {
    expect(wordQueued([], held, 'fr', ['chat noir'])).toBe(true);
  });

  it('ignores another language and an unqueued word', () => {
    expect(wordQueued([note({ entry: 'ricane' })], [], 'de', ['ricane'])).toBe(false);
    expect(wordQueued([note({ entry: 'ricane' })], held, 'fr', ['chien', undefined])).toBe(false);
    expect(wordQueued([note()], held, 'fr', [undefined])).toBe(false);
  });
});
