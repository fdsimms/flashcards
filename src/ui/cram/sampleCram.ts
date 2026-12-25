import type { Cram, CramLine } from '../../core/cram';
import { dayKeyOf } from '../../core/day';
import { ghostWords } from '../../core/ghost';

const line = (length: number): CramLine => ({ text: ghostWords(length), english: ghostWords(length + 6) });

/** A cram for a lesson in two days, with a talking point and a few questions, for the skeletons of a cram's screens (`CramSaid`). */
export function sampleCram(now = new Date()): Cram {
  return {
    id: '',
    name: ghostWords(18),
    date: dayKeyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2)),
    createdAt: '',
    addNew: false,
    rounds: [],
    themes: [{
      title: ghostWords(20),
      says: [line(38), line(24), line(44)],
      expects: [{ question: line(30), answer: line(26) }, { question: line(22), answer: line(36) }],
      questions: [line(28), line(34)],
    }],
    phrases: [{ text: ghostWords(18), english: ghostWords(24) }, { text: ghostWords(26), english: ghostWords(20) }],
    questions: [ghostWords(40), ghostWords(28), ghostWords(34)].map((text, i) => ({ id: String(i), text })),
  };
}
