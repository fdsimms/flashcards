import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { ApiError, createApi, readerAddress, settingsFromServer, SPEAKER_PATHS, withSpeaker, type Shelf } from '../../src/reader/api';

type Call = { url: string; init: RequestInit };

function fakeFetch(response: Response | Error) {
  const calls: Call[] = [];
  const impl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (response instanceof Error) throw response;
    return response;
  };
  return { impl, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('sends the passphrase and the body to the right route', async () => {
  const { impl, calls } = fakeFetch(json({ id: 1, name: 'Taxi', ready: 0 }));
  const api = createApi('https://anki.example.com/reader/', 'open sesame', impl);

  const topic = await api.addTopic('Taxi');

  expect(topic.name).toBe('Taxi');
  expect(calls[0].url).toBe('https://anki.example.com/reader/api/topics');
  expect(calls[0].init.method).toBe('POST');
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer open sesame');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'Taxi' });
});

test('a 204 resolves with nothing', async () => {
  const { impl } = fakeFetch(new Response(null, { status: 204 }));
  await expect(createApi('https://x', 'p', impl).check()).resolves.toBeUndefined();
});

test("the server's own sentence becomes the error message", async () => {
  const { impl } = fakeFetch(json({ detail: 'The server has no Claude API key yet.' }, 503));
  const error = await createApi('https://x', 'p', impl).nextText(1).catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error.message).toBe('The server has no Claude API key yet.');
  expect(error.status).toBe(503);
});

test("a validation refusal's list of reasons names the first one", async () => {
  const detail = [{ type: 'string_too_long', loc: ['body', 'name'], msg: 'String should have at most 150 characters' }];
  const { impl } = fakeFetch(json({ detail }, 422));
  await expect(createApi('https://x', 'p', impl).writeAbout('x', 'dialogue')).rejects.toThrow(
    "The server couldn't accept that (name: String should have at most 150 characters). Change it and try again.",
  );
});

test('a server from before a Situations game says it has to be updated', async () => {
  const detail = [{ type: 'literal_error', loc: ['body', 'picture', 'game'], msg: "Input should be 'tell' or 'move'" }];
  const { impl } = fakeFetch(json({ detail }, 422));
  await expect(createApi('https://x', 'p', impl).situationTurn({} as never)).rejects.toThrow("Your server hasn't been updated for this yet.");
  // The bar, from when a friend always walked in.
  const friend = fakeFetch(json({ detail: [{ type: 'missing', loc: ['body', 'picture', 'meeting', 'friend'], msg: 'Field required' }] }, 422));
  await expect(createApi('https://x', 'p', friend.impl).situationTurn({} as never)).rejects.toThrow("Your server hasn't been updated for this yet.");
});

test('a wrong passphrase says so', async () => {
  const { impl } = fakeFetch(json({ detail: 'Wrong passphrase.' }, 401));
  await expect(createApi('https://x', 'p', impl).check()).rejects.toThrow("That passphrase isn't right.");
});

test('a non-JSON error and a network failure still read plainly', async () => {
  const html = fakeFetch(new Response('<html>', { status: 500 }));
  await expect(createApi('https://x', 'p', html.impl).shelf()).rejects.toThrow(
    'Something went wrong on the server (500). Try again.',
  );
  const offline = fakeFetch(new TypeError('Network request failed'));
  await expect(createApi('https://x', 'p', offline.impl).shelf()).rejects.toThrow(
    "The server can't be reached. Check your connection, then try again.",
  );
});

test('a text still being written comes back as null', async () => {
  const { impl } = fakeFetch(json({ writing: true }, 202));
  await expect(createApi('https://x', 'p', impl).nextText(1)).resolves.toBeNull();
});

test('a 202 keeps its body, so starting a transcription says whether it is under way', async () => {
  const { impl } = fakeFetch(json({ state: 'transcribing' }, 202));
  expect(await createApi('https://x', 'p', impl).transcribePodcast('th', 'https://feed', 'g1')).toEqual({ state: 'transcribing' });
});

test('a rejected passphrase tells the app, so it can ask again', async () => {
  const { impl } = fakeFetch(json({ detail: 'Wrong passphrase.' }, 401));
  const onUnauthorized = vi.fn();
  await createApi('https://x', 'p', impl, onUnauthorized).shelf().catch(() => {});
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test("other errors don't log the app out", async () => {
  const { impl } = fakeFetch(json({ detail: 'The server has no Claude API key yet.' }, 503));
  const onUnauthorized = vi.fn();
  await createApi('https://x', 'p', impl, onUnauthorized).nextText(1).catch(() => {});
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('changing a setting sends only that field', async () => {
  const { impl, calls } = fakeFetch(json({ stretch_words: 'any' }));
  const settings = await createApi('https://x', 'p', impl).updateSettings({ stretch_words: 'any' });
  expect(settings.stretch_words).toBe('any');
  expect(calls[0].url).toBe('https://x/api/settings');
  expect(calls[0].init.method).toBe('PATCH');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ stretch_words: 'any' });
});

test('clearing a marked word posts it, and skipping a text posts to it', async () => {
  const { impl, calls } = fakeFetch(new Response(null, { status: 204 }));
  const api = createApi('https://x', 'p', impl);
  await api.clearWord('ทอน');
  await api.skip(3);
  expect(calls[0].url).toBe('https://x/api/words/clear');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ word: 'ทอน' });
  expect(calls[1].url).toBe('https://x/api/texts/3/skip');
  expect(calls[1].init.method).toBe('POST');
});

test("a story episode's pick for what happens next is sent as an index", async () => {
  const { impl, calls } = fakeFetch(new Response(null, { status: 204 }));
  const api = createApi('https://x', 'p', impl);
  await api.chooseNext(7, 1);
  expect(calls[0].url).toBe('https://x/api/texts/7/choice');
  expect(calls[0].init.method).toBe('POST');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ choice: 1 });
});

test('the shelf writes a typed topic, starts a story and lists a story\'s episodes', async () => {
  const { impl, calls } = fakeFetch(new Response(null, { status: 202 }));
  const api = createApi('https://x', 'p', impl);
  await api.writeAbout('Haggling', 'story');
  await api.startStory('');
  expect(calls[0].url).toBe('https://x/api/shelf/write');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'Haggling', form: 'story' });
  await api.writeAbout('Haggling', 'dialogue', 'claude-haiku-5-5');
  expect(JSON.parse(calls[2].init.body as string)).toEqual({ name: 'Haggling', form: 'dialogue', model: 'claude-haiku-5-5' });
  expect(calls[1].url).toBe('https://x/api/story');
  expect(JSON.parse(calls[1].init.body as string)).toEqual({ about: '' });
  const past = fakeFetch(json([]));
  await createApi('https://x', 'p', past.impl).pastTexts(4);
  expect(past.calls[0].url).toBe('https://x/api/texts?story=4');
});

test('the server is under /reader beside the sync server', () => {
  expect(readerAddress('https://anki.example.com/')).toBe('https://anki.example.com/reader');
  expect(readerAddress('https://anki.example.com')).toBe('https://anki.example.com/reader');
});

test("says so when the reader isn't running on the server", async () => {
  const { impl } = fakeFetch(new Response('', { status: 502 }));
  await expect(createApi('https://anki.example.com/reader', 'p', impl).shelf()).rejects.toThrow("Reading and listening isn't running on your sync server");
});

test('asks for a text practicing chosen words, and sends no body without them', async () => {
  const { impl, calls } = fakeFetch(new Response(null, { status: 202 }));
  const api = createApi('https://anki.example.com/reader', 'p', impl);
  expect(await api.nextText(3, ['กิน', 'ครับ'])).toBeNull();
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ words: ['กิน', 'ครับ'] });
  await api.nextText(3);
  await api.nextText(3, []);
  expect(calls[1].init.body).toBeUndefined();
  expect(calls[2].init.body).toBeUndefined();
});

test('asks for memory hints for a word and returns the list', async () => {
  const { impl, calls } = fakeFetch(json({ hints: ['one', 'two', 'three'] }));
  const api = createApi('https://x/reader', 'p', impl);
  const hints = await api.mnemonics({ language: 'th', entry: 'ทุก', meaning: 'every; all' });
  expect(hints).toEqual(['one', 'two', 'three']);
  expect(calls[0].url).toBe('https://x/reader/api/mnemonics');
  expect(calls[0].init.method).toBe('POST');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ language: 'th', entry: 'ทุก', meaning: 'every; all' });
});

test('asks Claude about a card with the conversation and returns the answer', async () => {
  const { impl, calls } = fakeFetch(json({ answer: 'It is perfective.' }));
  const api = createApi('https://x/reader', 'p', impl);
  const turns = [{ role: 'user' as const, content: 'Why wyjść?' }];
  expect(await api.askCard({ language: 'pl', front: 'wyjść', back: 'to go out' }, turns)).toBe('It is perfective.');
  expect(calls[0].url).toBe('https://x/reader/api/ask-card');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ language: 'pl', front: 'wyjść', back: 'to go out', turns });
});

test("asks for every language's grammar choices", async () => {
  const { impl, calls } = fakeFetch(json({ choices: { 'es.preterite': 'practice' } }));
  const got = await createApi('https://x/reader', 'p', impl).grammarChoices();
  expect(calls[0].url).toBe('https://x/reader/api/grammar/choices');
  expect(calls[0].init.method).toBe('GET');
  expect(got.choices['es.preterite']).toBe('practice');
});

test("an explanation comes with the line's grammar, and none from an older server", async () => {
  const grammar = [{ id: 'es.preterite', name: 'Preterite', note: 'Finished past events', state: 'practice' }];
  const { impl, calls } = fakeFetch(json({ points: [{ phrase: 'fuimos', note: 'we went' }], grammar }));
  const got = await createApi('https://x/reader', 'p', impl).explainLine(3, 1, false);
  expect(calls[0].url).toBe('https://x/reader/api/texts/3/lines/1/explain');
  expect(got).toEqual({ points: [{ phrase: 'fuimos', note: 'we went' }], grammar });
  const older = fakeFetch(json({ points: [] }));
  expect((await createApi('https://x', 'p', older.impl).explainLine(3, 1, false)).grammar).toEqual([]);
});

test('a question about a phrase posts the phrase, its last line and the conversation, and returns the answer text', async () => {
  const { impl, calls } = fakeFetch(json({ answer: 'It introduces someone new.' }));
  const turns = [{ role: 'user' as const, content: 'Why หนึ่ง here?' }];
  const got = await createApi('https://x/reader', 'p', impl).askPhrase(3, 1, 2, 'ผู้หญิงคนหนึ่ง', turns, true);
  expect(got).toBe('It introduces someone new.');
  expect(calls[0].url).toBe('https://x/reader/api/texts/3/lines/1/ask');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ phrase: 'ผู้หญิงคนหนึ่ง', turns, in_language: true, to_line: 2 });
});

test('a phrase is explained from its first line, with its last line in the body', async () => {
  const { impl, calls } = fakeFetch(json({ meaning: 'm', literal: '', points: [] }));
  await createApi('https://x/reader', 'p', impl).explainPhrase(3, 1, 1, 'ya lo sé', true);
  expect(calls[0].url).toBe('https://x/reader/api/texts/3/lines/1/phrase');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ phrase: 'ya lo sé', simple: true, in_language: false, to_line: 1 });
});

test('the kept conversation about a phrase is read by its line and phrase', async () => {
  const turns = [{ role: 'user', content: 'Why?' }, { role: 'assistant', content: 'Because.' }];
  const { impl, calls } = fakeFetch(json({ turns }));
  expect(await createApi('https://x/reader', 'p', impl).phraseChat(3, 1, 'คน หนึ่ง')).toEqual(turns);
  expect(calls[0].init.method).toBe('GET');
  expect(calls[0].url).toBe(`https://x/reader/api/texts/3/lines/1/ask?phrase=${encodeURIComponent('คน หนึ่ง')}`);
});

test('the deck list totals are put to the counts route', async () => {
  const { impl, calls } = fakeFetch(new Response(null, { status: 204 }));
  await createApi('https://x', 'p', impl).reportCounts({ due: 12, new: 8 });
  expect(calls[0].url).toBe('https://x/api/franki-counts');
  expect(calls[0].init.method).toBe('PUT');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ due: 12, new: 8 });
});

test('WaniKani as dundundun counts it is put to the wanikani route, in the server\'s field names', async () => {
  const { impl, calls } = fakeFetch(new Response(null, { status: 204 }));
  await createApi('https://x', 'p', impl).reportWaniKani({ reviewsNow: 12, upcoming: [{ availableAt: '2026-12-17T14:00:00.000Z', count: 3 }], lessonsNow: 7, lessonsDone: 4, apprentice: 30 });
  expect(calls[0].url).toBe('https://x/api/franki-wanikani');
  expect(calls[0].init.method).toBe('PUT');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ reviews_now: 12, upcoming: [{ at: '2026-12-17T14:00:00.000Z', count: 3 }], lessons_now: 7, lessons_done: 4, apprentice: 30 });
});

test('the open crams are put to the crams route, as a list under `crams`', async () => {
  const { impl, calls } = fakeFetch(new Response(null, { status: 204 }));
  const cram = { id: 'thai-lesson-2026-11-20', name: 'Thai lesson', date: '2026-11-20', ends_at: '2026-11-21T09:00:00.000Z', practiced_at: null, finished_at: null, next_step: { kind: 'rehearse' as const, text: 'Rehearse with Claude', on: '2026-11-19', tomorrow: null } };
  await createApi('https://x', 'p', impl).reportCrams([cram]);
  expect(calls[0].url).toBe('https://x/api/franki-crams');
  expect(calls[0].init.method).toBe('PUT');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ crams: [cram] });
});

test("the owner's writing is posted to be checked", async () => {
  const answer = { verdict: 'almost', corrected: 'Potrzebuję narzędzia.', english: 'I need a tool.', notes: ['Genitive.'] };
  const { impl, calls } = fakeFetch(json(answer));
  const api = createApi('https://x/reader', 'p', impl);
  const request = { kind: 'translate' as const, language: 'pl' as const, attempt: 'Potrzebuję narzędzie.', english: 'I need a tool.', reference: 'Potrzebuję narzędzia.' };
  expect(await api.checkWriting(request)).toEqual(answer);
  expect(calls[0].url).toBe('https://x/reader/api/production/check');
  expect(JSON.parse(String(calls[0].init.body))).toEqual(request);
});

test('sentences are asked for by language and count', async () => {
  const { impl, calls } = fakeFetch(json({ sentences: [], writing: true }));
  expect(await createApi('https://x', 'p', impl).sentences('de', 10)).toEqual({ sentences: [], writing: true });
  expect(calls[0].url).toBe('https://x/api/sentences');
  expect(JSON.parse(String(calls[0].init.body))).toEqual({ language: 'de', count: 10 });
});

test('a situation turn posts the whole conversation, and its clip is fetched with the passphrase', async () => {
  const turn = { line: 'รับอะไรดีคะ', english: 'What would you like?', words: [], unknown: [], done: false, audio: 'abc' };
  const { impl, calls } = fakeFetch(json(turn));
  const api = createApi('https://x/reader', 'p', impl);
  const conversation = { language: 'th' as const, scene: 'Ordering street food', roles: null, lines: [] };
  expect(await api.situationTurn(conversation)).toEqual(turn);
  expect(calls[0].url).toBe('https://x/reader/api/situations/turn');
  expect(JSON.parse(String(calls[0].init.body))).toEqual({ ...conversation, speak: true });
  expect(api.situationAudio('abc')).toEqual({ uri: 'https://x/reader/api/situations/audio/abc', headers: { Authorization: 'Bearer p' } });
});

test("a turn asks for no recording when the phone's own voices are reading the lines", async () => {
  const { impl, calls } = fakeFetch(json({}));
  const api = createApi('https://x/reader', 'p', impl);
  const conversation = { language: 'th' as const, scene: 'Ordering street food', roles: null, lines: [] };
  await api.situationTurn(conversation, false);
  expect(JSON.parse(String(calls[0].init.body))).toEqual({ ...conversation, speak: false });
});

test("a line's slow clip is asked for by its words, language and speaker's gender", async () => {
  const { impl, calls } = fakeFetch(json({ audio: 'def' }));
  const api = createApi('https://x/reader', 'p', impl);
  expect(await api.situationSlow('th', 'female', 'รับอะไรดีคะ')).toEqual({ audio: 'def' });
  expect(calls[0].url).toBe('https://x/reader/api/situations/slow');
  expect(JSON.parse(String(calls[0].init.body))).toEqual({ language: 'th', gender: 'female', line: 'รับอะไรดีคะ' });
});

test("the slow recording of a text's line is asked for with a speed, the normal one without", () => {
  const api = createApi('https://x/reader', 'p', fakeFetch(json({})).impl);
  expect(api.audioSource(3, 1).uri).toBe('https://x/reader/api/texts/3/lines/1/audio');
  expect(api.audioSource(3, 1, 0.8).uri).toBe('https://x/reader/api/texts/3/lines/1/audio?speed=slow');
});

test('a story character sample and scene are asked for by language, voice and pitch', async () => {
  const mp3 = () => new Response(new Uint8Array([73, 68, 51]), { status: 200 });
  const sample = fakeFetch(mp3());
  expect(await createApi('https://x/reader/', 'p', sample.impl).castSample('ru', 'ru-RU-DariyaNeural', 18, 'female')).toEqual(new Uint8Array([73, 68, 51]));
  expect(sample.calls[0].url).toBe('https://x/reader/api/cast/sample');
  expect(JSON.parse(sample.calls[0].init.body as string)).toEqual({ language: 'ru', voice: 'ru-RU-DariyaNeural', pitch: 18, gender: 'female' });
  const scene = fakeFetch(mp3());
  await createApi('https://x/reader/', 'p', scene.impl).castScene('ru');
  expect(scene.calls[0].url).toBe('https://x/reader/api/cast/scene');
  expect(JSON.parse(scene.calls[0].init.body as string)).toEqual({ language: 'ru' });
});

// The server updates itself as soon as a change merges, so it can name a language added after the
// app on the phone was built; looking that one up crashed the Read & Listen screen.
test("a language this build doesn't know is left out of the settings", () => {
  const settings = settingsFromServer({
    stretch_words: 'topic', lines: 8, form: 'dialogue', language: 'xx' as never,
    decks: { th: 'Thai', tok: 'Toki Pona', xx: 'New' },
    voices: { th: { male: 'a', male2: 'b', female: 'c', female2: 'd' }, xx: { male: 'e' } } as never,
    common: { es: 10000, xx: 250 } as never,
    daily_tasks: { th: 'rotate', tok: 'off', xx: 'rotate' } as never,
    cast: { xx: {} } as never,
  });
  expect(settings.language).toBe('th');
  expect(settings.decks).toEqual({ th: 'Thai' });
  expect(settings.glossOnlyDecks).toEqual({ tok: 'Toki Pona' });
  expect(Object.keys(settings.voices)).toEqual(['th']);
  expect(settings.common).toEqual({ es: 10000 });
  expect(settings.daily_tasks).toEqual({ th: 'rotate', tok: 'off' });
  expect(settings.cast).toEqual({});
});

const shelf = (language: string): Shelf => ({
  language: language as Shelf['language'],
  languages: [{ code: 'th', name: 'Thai', ready: 1 }, { code: 'xx' as never, name: 'New', ready: 2 }],
  texts: [], writing: [], story: null,
});

test("the shelf's language menu leaves out a language this build doesn't know", async () => {
  const { impl } = fakeFetch(json(shelf('th')));
  const out = await createApi('https://x', 'p', impl).shelf();
  expect(out.languages.map((l) => l.code)).toEqual(['th']);
});

test("a reader's language this build doesn't know opens the fallback language's shelf", async () => {
  const calls: string[] = [];
  const impl = async (url: string) => {
    calls.push(url);
    return json(shelf(url.endsWith('?language=th') ? 'th' : 'xx'));
  };
  const out = await createApi('https://x', 'p', impl).shelf();
  expect(out.language).toBe('th');
  expect(calls).toEqual(['https://x/api/shelf', 'https://x/api/shelf?language=th']);
});

test("lessons, stories and input time leave out a language this build doesn't know", async () => {
  const lessons = fakeFetch(json({ languages: ['th', 'xx'], lessons: [] }));
  expect((await createApi('https://x', 'p', lessons.impl).lessons()).languages).toEqual(['th']);
  const stories = fakeFetch(json({ language: 'xx', stories: [{ id: 1 }] }));
  expect(await createApi('https://x', 'p', stories.impl).stories()).toEqual({ language: 'th', stories: [] });
  const time = fakeFetch(json({ days: 7, languages: [{ language: 'xx', reading_seconds: 1, listening_seconds: 0, last_read_at: null }] }));
  expect((await createApi('https://x', 'p', time.impl).inputTime()).languages).toEqual([]);
});

test('the learner\'s speaker goes with a request that writes or checks their own words, once chosen', async () => {
  expect(withSpeaker('/api/journal/check', { language: 'pl' }, 'feminine')).toEqual({ language: 'pl', speaker: 'feminine' });
  expect(withSpeaker('/api/journal/check', { language: 'pl' }, null)).toEqual({ language: 'pl' });
  expect(withSpeaker('/api/topics', { name: 'Taxi' }, 'feminine')).toEqual({ name: 'Taxi' });

  const calls: Call[] = [];
  const impl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return json({ id: 1, name: 'Taxi', ready: 0, items: [] });
  };
  const api = createApi('https://x', 'p', impl, undefined, async () => 'masculine');
  await api.addTopic('Taxi');
  await api.queueNotes('pl', 'Polski', [{ entry: 'być', meaning: '' }]);
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'Taxi' });
  expect(JSON.parse(calls[1].init.body as string).speaker).toBe('masculine');
});

test('every speaker path is a route the server takes it on', () => {
  const schema = readFileSync(join(__dirname, '../../server/reader/openapi.json'), 'utf8');
  const paths = JSON.parse(schema).paths as Record<string, { post?: { requestBody?: { content: { 'application/json': { schema: { $ref: string } } } } } }>;
  const schemas = JSON.parse(schema).components.schemas as Record<string, { properties?: Record<string, unknown> }>;
  for (const path of SPEAKER_PATHS) {
    const ref = paths[path]?.post?.requestBody?.content['application/json'].schema.$ref ?? '';
    expect(schemas[ref.split('/').pop() ?? '']?.properties, path).toHaveProperty('speaker');
  }
});
