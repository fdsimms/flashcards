// The sounds people make while they think ("um", "อ่า"), as speech recognition writes them. Hands-free
// (turnTaking.ts) doesn't send a line that is only these: the learner is still working out what to say.
// A word that also means something by itself isn't here (Thai อ๋อ, "oh, I see"; Polish "no", "well").
// Pure, so it's tested.

/** One sound, whole, in Latin, Cyrillic or Greek letters: um, uh, er, hmm, euh, ähm, øh, yyy, eee, эм, εμ. */
const SPACED = /^(?:[ue]+[hr]*m+|[ue]+h+m*|e+r+m*|a+h+m+|h+m+|m+h*m+|e+u+h*|h+e+u+|[äöø]+h*m*|e{3,}|y{2,}|э+м*|м{2,}|хм+|[εέ]+μ*|χμ+)$/iu;

/** The same with no spaces between them, in Thai, and in Japanese (えっと, ええと, うーん, んー). */
const UNSPACED = /^(?:อ่+า+|อา+|เอ่+อ+|เอ้+อ+|เออ{2,}|อื+ม+|อือ+|เอ่|ฮึ+ม+|え[えーっ]*と[ーぉお]*|う[ーう]+ん[ーん]*|うんー+|ん[ーん]+|エ[エーッ]*ト[ー]*)+$/u;

/** Whether a line is nothing but thinking sounds. An empty one is too: nothing has been said yet. */
export function onlyHesitation(line: string): boolean {
  const pieces = line.replace(/[.,!?…·、。~-]+/gu, ' ').split(/\s+/).filter(Boolean);
  return pieces.every((p) => SPACED.test(p) || UNSPACED.test(p));
}
