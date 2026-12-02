import { describe, expect, it } from 'vitest';
import { sha1Hex } from '../../src/anki/sha1';
import type { QueueEntry } from '../../src/reader/api';
import { WaniKaniError } from '../../src/wanikani/api';
import { makeProductionNotes, NEEDS_READER, PRODUCTION_BATCH, type ProductionDeps } from '../../src/wanikani/productionService';
import { parseAssignment, parseSubject } from '../../src/wanikani/subjects';
import { assignmentResource, kanaVocabResource, vocabResource } from './fixtures';

function setup(opts: { passed?: number[]; download?: () => Promise<Uint8Array>; notes?: { tags: string[] }[] } = {}) {
  const files = new Map<string, Uint8Array>();
  const pending = new Map<string, string>();
  const queued: QueueEntry[][] = [];
  const passed = (opts.passed ?? [2467, 9001]).map((id, i) => parseAssignment(assignmentResource(i + 1, id, {
    srs_stage: 5, passed_at: `2026-11-0${i + 1}T00:00:00Z`, subject_type: id === 9001 ? 'kana_vocabulary' : 'vocabulary',
  }))!);
  const subjects = [parseSubject(vocabResource)!, parseSubject(kanaVocabResource)!];
  const deps: ProductionDeps = {
    api: {
      passedVocabulary: async () => passed,
      subjects: async (ids) => subjects.filter((s) => ids.includes(s.id)),
      download: opts.download ?? (async () => new Uint8Array([1, 2, 3])),
    },
    notes: async () => opts.notes ?? [],
    media: {
      exists: (n) => files.has(n),
      read: async (n) => files.get(n),
      write: async (n, b) => { files.set(n, b); },
      recorded: async () => undefined,
      setPending: async (n, s) => { pending.set(n, s); },
    },
    queue: async (entries) => { queued.push(entries); },
  };
  return { deps, files, pending, queued };
}

const run = (deps: ProductionDeps, made: number[] = [], inQueue = 0) => makeProductionNotes(deps, { maxLevel: 60, made: new Set(made), inQueue });

describe('handing words off at Guru', () => {
  it("sends each word at Guru to the note queue with WaniKani's fields and its recording", async () => {
    const { deps, files, pending, queued } = setup();
    expect(await run(deps)).toEqual({ made: [2467, 9001], waiting: 0 });
    expect(queued).toHaveLength(1); // one request for the batch
    const [adult, juice] = queued[0];
    expect(adult).toEqual({
      entry: '大人',
      meaning: 'adult; grown up',
      wanikani: { subject_id: 2467, given: expect.objectContaining({ KanaReading: 'おとな', Audio: '[sound:wanikani-2467-1.mp3]' }) },
    });
    expect(juice.entry).toBe('ジュース');
    expect(files.get('wanikani-2467-1.mp3')).toEqual(new Uint8Array([1, 2, 3]));
    // On the list the next sync sends already, so the recording is on every device when the note is saved.
    expect(pending.get('wanikani-2467-1.mp3')).toBe(sha1Hex(new Uint8Array([1, 2, 3])));
  });

  it('sends nothing twice: not a word with a note tagged for it, nor one remembered as sent', async () => {
    const tagged = setup({ notes: [{ tags: ['wanikani', 'wanikani::2467'] }] });
    expect((await run(tagged.deps)).made).toEqual([9001]);
    const fresh = setup();
    expect(await run(fresh.deps, [2467, 9001])).toEqual({ made: [], waiting: 0 });
    expect(fresh.queued).toEqual([]);
  });

  it('sends the word without a recording when the download fails', async () => {
    const { deps, queued, pending } = setup({ passed: [2467], download: async () => { throw new WaniKaniError('unavailable'); } });
    expect((await run(deps)).made).toEqual([2467]);
    expect(queued[0][0].wanikani?.given.Audio).toBeUndefined();
    expect(pending.size).toBe(0);
  });

  it('remembers a word WaniKani no longer has, so it is not asked for again', async () => {
    const { deps, queued } = setup({ passed: [12345] });
    expect(await run(deps)).toEqual({ made: [12345], waiting: 0 });
    expect(queued).toEqual([]);
  });

  it("remembers nothing when the queue refuses the batch, so the next run sends it again", async () => {
    const { deps } = setup();
    deps.queue = async () => { throw new Error('offline'); };
    await expect(run(deps)).rejects.toThrow('offline');
  });

  it('says why nothing is sent while Read & Listen is off, and sends nothing', async () => {
    const { deps } = setup();
    delete deps.queue;
    expect(await run(deps)).toEqual({ made: [], waiting: 2, refused: NEEDS_READER });
  });

  it('works in batches, counting the WaniKani words already waiting in the queue', async () => {
    const ids = Array.from({ length: PRODUCTION_BATCH + 3 }, (_, i) => 100000 + i);
    const { deps } = setup({ passed: ids });
    const result = await run(deps);
    expect(result.made).toHaveLength(PRODUCTION_BATCH);
    expect(result.waiting).toBe(3);
    const busy = setup({ passed: ids });
    expect(await run(busy.deps, [], PRODUCTION_BATCH)).toEqual({ made: [], waiting: PRODUCTION_BATCH + 3 });
    expect(busy.queued).toEqual([]);
  });
});

describe('numbering the senses of a word', () => {
  const twoSenses = { glosses: [[0], [1]], sentences: [0, 0], labels: ['adult', 'grown up'] };

  it('asks once for the batch, only about words with two or more glosses, and keeps one line when the answer does not fit', async () => {
    const { deps, queued } = setup();
    const asked: unknown[] = [];
    // One sentence can't show two senses, so this answer doesn't fit: the word keeps its one line.
    deps.senses = async (body) => { asked.push(body); return { words: [{ id: 2467, ...twoSenses }] }; };
    await run(deps);
    expect(asked).toEqual([{ words: [expect.objectContaining({ id: 2467, glosses: ['adult', 'grown up'] })] }]);
    expect(queued[0][0].wanikani?.given.Meaning).toBe('adult; grown up');
  });

  it('sends the words as one line of glosses when the server fails', async () => {
    const { deps, queued } = setup();
    deps.senses = async () => { throw new Error('offline'); };
    expect((await run(deps)).made).toEqual([2467, 9001]);
    expect(queued[0][0].wanikani?.given.Meaning).toBe('adult; grown up');
  });
});
