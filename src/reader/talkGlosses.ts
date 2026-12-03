// Word meanings on a cram's talking-point lines: each line split and glossed by Read & Listen's
// server as a card's example sentence is (cardGlosses.ts), so each word can be tapped for the
// reader's popover. Only reads: nothing here grades or writes a card. Pure, so it's tested;
// ui/cram/useTalkGlosses.ts asks the server and ui/cram/TalkLine.tsx draws the words.
import type { CramTalk } from '../core/cram';
import type { GlossLanguage, Word } from './api';
import { glossKey, MAX_SENTENCES, type GlossRequest } from './cardGlosses';

/** Every line a talking point shows, in the order it shows them, each once. */
export function talkLines(talk: CramTalk): { text: string; english: string }[] {
  const all = [
    ...(talk.says ?? []),
    ...(talk.expects ?? []).flatMap((e) => [e.question, e.answer]),
    ...talk.questions,
  ];
  const seen = new Set<string>();
  return all.filter((l) => {
    if (!l.text.trim() || seen.has(l.text)) return false;
    seen.add(l.text);
    return true;
  }).map((l) => ({ text: l.text, english: l.english }));
}

/** The lines to ask the server about: those not in `have` (by `glossKey`), at most `MAX_SENTENCES`. Null when there is nothing to ask. */
export function talkGlossRequest(language: GlossLanguage, talk: CramTalk, have: ReadonlyMap<string, Word[]>): GlossRequest | null {
  const sentences = talkLines(talk).filter((l) => !have.has(glossKey(language, l.text))).slice(0, MAX_SENTENCES);
  return sentences.length ? { language, sentences } : null;
}
