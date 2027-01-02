// How it went with someone met at the bar before (regulars.ts): what the learner remembered of them and what was
// different. Pure, so it's tested; nothing here grades a card.
import { upper, type Evening } from './meeting';
import { asBefore, FACTS, factOf, isChanged, they, type Fact, type Meeting } from './strangers';

/** One of the five, and how well it was remembered. */
export interface RememberedRow {
  fact: Fact;
  /** As it is now: "Loves dogs". */
  title: string;
  isNew: boolean;
  said: string;
}
export interface Remembered {
  title: string;
  rows: RememberedRow[];
}

/** What the learner said from memory and had right, before they were told. */
export const rememberedOf = (now: Pick<Evening, 'recalled'>): Fact[] => FACTS.filter((f) => now.recalled[f]?.right);

const titleOf = (m: Meeting, fact: Fact): string => ({ name: `${upper(they(m).their)} name is ${m.name}`, from: `From ${factOf(m, 'from')}`, work: upper(factOf(m, 'work')), loves: `Loves ${factOf(m, 'loves')}`, hates: `Can't stand ${factOf(m, 'hates')}` })[fact];

/** What was so last time, of something that isn't anymore: "She was a nurse." */
export function wasSaid(m: Meeting, fact: Fact): string {
  const one = upper(they(m).they), then = factOf(asBefore(m), fact);
  return fact === 'work' ? `${one} was ${then}.` : fact === 'loves' ? `${one} loved ${then}.` : `${one} couldn't stand ${then}.`;
}

function howSaid(now: Evening, m: Meeting, fact: Fact): string {
  const recall = now.recalled[fact], one = upper(they(m).they), { them } = they(m);
  if (recall?.right) return recall.first ? `You said “${recall.first}” first, then remembered.` : 'You remembered.';
  if (!now.known.has(fact)) return isChanged(m, fact) ? "You didn't find out what's new." : `You didn't ask ${them} about this.`;
  return recall?.first ? `You said “${recall.first}”, and ${m.name} corrected you.` : isChanged(m, fact) ? `${one} told you what's new.` : `${one} told you again.`;
}

export function wentAgain(now: Evening, m: Meeting): Remembered {
  const right = rememberedOf(now).length;
  return {
    title: right === FACTS.length ? `You remembered all ${FACTS.length}` : right ? `You remembered ${right} of ${FACTS.length}` : `You talked with ${m.name} again`,
    rows: FACTS.map((fact) => { const isNew = isChanged(m, fact), said = howSaid(now, m, fact); return { fact, title: titleOf(m, fact), isNew, said: isNew ? `${wasSaid(m, fact)} ${said}` : said }; }),
  };
}
