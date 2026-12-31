// Words that sound identical (ซ่อม and ส้อม, 分 and 文): a listening card that plays one alone can't say which is
// meant. Such a card plays an example sentence where it can (reader/heardSentence.ts), and its answer names the
// others. The owner's choice (28 December 2026): both, over the answer's line alone. Pure, so it's tested.
import { accentsOf, type AccentDictionary } from './accentDictionary';
import { speechLangFor } from './cards';
import { headword } from './forms';
import { htmlToText } from './html';
import { toHiragana } from './kana';
import { morae } from './pitchAccent';
import { allReadings } from './readings';
import { withoutNumber } from './senseMarks';
import { atOnce } from './slices';
import type { Note, RenderedCard } from './types';

/**
 * How a note's word is said, as strings two words that sound the same share. Japanese goes by its kana reading;
 * every other language by the Pronunciation field's IPA, which carries Thai's tones and vowel lengths. A note
 * with neither matches nothing.
 */
function soundsOf(note: Note): string[] {
  const lang = speechLangFor(note)?.slice(0, 2);
  if (!lang || !headword(note)) return [];
  if (lang === 'ja') return allReadings(note.fields.KanaReading).map((r) => `ja ${toHiragana(r)}`);
  const field = htmlToText(note.fields.Pronunciation ?? '').normalize('NFC').trim();
  const marked = field.match(/\/[^/]+\/|\[[^\]]+\]/g) ?? (field ? [field] : []);
  return marked.map((ipa) => `${lang} ${ipa.slice(/^[/[]/.test(ipa) ? 1 : 0, /[/\]]$/.test(ipa) ? -1 : undefined)}`);
}

const read = new WeakMap<Note, string[]>();

/** For each note that sounds like another word, the notes it sounds like, by note id. A second note of the same word isn't another word. */
export const soundAlikeIndex = (notes: Iterable<Note>): Map<string, Note[]> => atOnce(soundAlikeIndexSteps(notes));

/** `soundAlikeIndex` a note at a time (`inSlices`). */
export function* soundAlikeIndexSteps(notes: Iterable<Note>): Generator<void, Map<string, Note[]>> {
  const bySound = new Map<string, Note[]>();
  for (const n of notes) {
    if (!read.has(n)) { read.set(n, soundsOf(n)); yield; }
    for (const sound of read.get(n)!) {
      const at = bySound.get(sound);
      if (at) at.push(n);
      else bySound.set(sound, [n]);
    }
  }
  const index = new Map<string, Note[]>();
  for (const same of bySound.values()) {
    for (const n of same) {
      for (const other of same) {
        if (headword(other).normalize('NFC') === headword(n).normalize('NFC')) continue;
        const found = index.get(n.id) ?? [];
        if (!found.includes(other)) index.set(n.id, [...found, other]);
      }
    }
  }
  return index;
}

/**
 * The notes `note` sounds like. With the Japanese accent dictionary downloaded, two words with one reading whose
 * pitch it says differs (箸 and 橋) are left out; one it has no accent for stays in. A drop after the last mora is
 * on the particle that follows, so a word said alone can't be told from a flat one (日 and 火, 端 and 橋).
 */
export function soundAlikesOf(index: ReadonlyMap<string, readonly Note[]>, note: Note, accents: AccentDictionary | null | undefined): readonly Note[] {
  const others = index.get(note.id) ?? [];
  if (!accents || !speechLangFor(note)?.startsWith('ja')) return others;
  // As heard with nothing after it.
  const pitch = (n: Note, reading: string) => accentsOf(accents, htmlToText(n.fields.Entry ?? ''), reading).map((a) => (a === morae(reading).length ? 0 : a));
  return others.filter((other) => allReadings(note.fields.KanaReading).some((reading) => {
    if (!allReadings(other.fields.KanaReading).some((r) => toHiragana(r) === toHiragana(reading))) return false;
    const mine = pitch(note, reading);
    const theirs = pitch(other, reading);
    return !mine.length || !theirs.length || mine.some((a) => theirs.includes(a));
  }));
}

/** A Meaning on one line: its senses without their numbers. */
function oneLine(meaning: string): string {
  return htmlToText(meaning).split('\n').map(withoutNumber).filter(Boolean).join('; ');
}

/** A listening card with the words its own sounds like named on its answer, under the meaning. Any other card as it is. */
export function withSoundAlikes(card: RenderedCard, kind: string, others: readonly Note[]): RenderedCard {
  if (kind !== 'audio' || !others.length) return card;
  const rows = others.map((n) => ({ label: headword(n), value: oneLine(n.fields.Meaning ?? '') }));
  const blocks = card.back.blocks;
  const meaning = blocks.findIndex((b) => b.role === 'gloss');
  const after = meaning < 0 ? blocks.length : blocks[meaning + 1]?.role === 'sense' ? meaning + 2 : meaning + 1;
  const block = { text: rows.map((r) => `${r.label}: ${r.value}`).join('\n'), role: 'soundAlikes' as const, rows };
  return { ...card, back: { ...card.back, blocks: [...blocks.slice(0, after), block, ...blocks.slice(after)] } };
}
