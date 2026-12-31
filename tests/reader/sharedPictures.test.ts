import { describe, expect, it } from 'vitest';
import type { Note } from '../../src/core/types';
import type { QueuedNote } from '../../src/reader/api';
import { createNoteQueueStore } from '../../src/reader/noteQueueStore';
import { sharedPictures, withPictures } from '../../src/reader/sharedPictures';
import { omniNote } from '../support/fixtures';

const HOODIE = 'M8 7C7 3 9 2 12 2s5 1 4 5|M9 19l1-4h4l1 4z';
const MINE = 'M3 3h18v18H3z';
const card = (deck: string, Entry: string, Meaning: string, Icon = HOODIE): Note => ({ ...omniNote({ Entry, Meaning, Icon }), id: `${deck} ${Entry}`, deck: `Languages::${deck}` });
const queued = (over: Partial<QueuedNote> = {}, Icon = MINE, Meaning = 'hoodie'): QueuedNote => ({ id: 1, language: 'pl', deck: 'Languages::Polski', entry: 'bluza z kapturem', meaning: '', state: 'ready', fields: { Meaning, ...(Icon ? { Icon } : {}) }, error: '', ...over });
const picture = (q: QueuedNote, ...notes: Note[]) => sharedPictures([q], notes).get(q.id);

describe('one picture for a thing in every language', () => {
  it("is the one on another language's card with the same first meaning", () => {
    expect(picture(queued(), card('Español', 'sudadera', 'a hoodie; sweatshirt'))).toBe(HOODIE);
    expect(picture(queued({}, MINE, 'the <b>Hoodie</b>, sweatshirt'), card('Español', 'sudadera', 'hoodie'))).toBe(HOODIE);
    expect(picture(queued(), card('Español', 'sudadera', 'hoodie', '🧥'))).toBe('🧥');
    expect(picture(queued(), card('Español', 'sudadera', 'hoodie'), card('Deutsch', 'Kapuzenpulli', 'hoodie', MINE))).toBe(HOODIE);
  });

  it('is found by the first of several numbered meanings', () => {
    expect(picture(queued({}, MINE, '1. hoodie<br>2. sweatshirt'), card('Español', 'sudadera', 'hoodie'))).toBe(HOODIE);
    expect(picture(queued(), card('Español', 'sudadera', '1. a hoodie<br>2. sweatshirt'))).toBe(HOODIE);
    expect(picture(queued(), card('Español', 'chaqueta', '1. jacket<br>2. hoodie'))).toBeUndefined();
  });

  it('goes by the word itself in English', () => {
    expect(picture(queued(), card('English', 'hoodie', 'a sweater with a hood'))).toBe(HOODIE);
    expect(picture(queued({ language: 'en', deck: 'Languages::English', entry: 'hoodie' }, MINE, 'a sweater with a hood'), card('Español', 'sudadera', 'hoodie'))).toBe(HOODIE);
  });

  it("isn't another thing's: a later meaning, one narrowed by a bracket, or a value that's no picture", () => {
    expect(picture(queued(), card('Español', 'chaqueta', 'jacket; hoodie'))).toBeUndefined();
    expect(picture(queued({}, MINE, 'glass'), card('Ελληνικά', 'γυαλί', 'glass (material, clear)'))).toBeUndefined();
    expect(picture(queued({}, MINE, 'glass (material, clear)'), card('Ελληνικά', 'γυαλί', 'glass (material, clear); lens'))).toBe(HOODIE);
    expect(picture(queued(), card('Español', 'sudadera', 'hoodie', 'a hoodie'))).toBeUndefined();
    expect(picture(queued({}, MINE, ''), card('Español', 'sudadera', ''))).toBeUndefined();
  });

  it('leaves an emoji, and a word with no picture, as they are', () => {
    expect(picture(queued({}, '🧥'), card('Español', 'sudadera', 'hoodie'))).toBeUndefined();
    // The color, whose picture Claude left out, and not the fruit.
    expect(picture(queued({ entry: 'pomarańczowy' }, '', 'orange'), card('Español', 'naranja', 'orange', '🍊'))).toBeUndefined();
  });

  it('is a drawing in color before any other kind, and takes the place of an emoji', () => {
    const color = '#e0604e~2.4 M10,10H110V110Z';
    expect(picture(queued({}, '🧥'), card('Español', 'sudadera', 'hoodie'), card('Deutsch', 'Kapuzenpulli', 'hoodie', color))).toBe(color);
    expect(picture(queued(), card('Español', 'sudadera', 'hoodie'), card('Deutsch', 'Kapuzenpulli', 'hoodie', color))).toBe(color);
    expect(picture(queued({}, '#fff M0,0H9Z'), card('Español', 'sudadera', 'hoodie', color), card('Deutsch', 'Kapuzenpulli', 'hoodie', '#000 M0,0H9Z'))).toBe(color);
    expect(picture(queued({ entry: 'pomarańczowy' }, '', 'orange'), card('Español', 'naranja', 'orange', color))).toBeUndefined();
  });

  it("stays on the queue when the server's next answer comes", () => {
    const store = createNoteQueueStore();
    const other = queued({ id: 2 });
    store.set({ pictures: new Map([[1, HOODIE]]) });
    for (let i = 0; i < 2; i++) {
      store.set({ queue: { available: true, items: [queued(), other] } });
      expect(store.get().queue!.items.map((n) => n.fields.Icon)).toEqual([HOODIE, MINE]);
      expect(store.get().queue!.items[1]).toBe(other);
    }
    store.clear();
    expect(store.get().pictures.size).toBe(0);
    const queue = { available: true, items: [other] };
    expect(withPictures(queue, new Map([[1, HOODIE]]))).toBe(queue);
  });
});
