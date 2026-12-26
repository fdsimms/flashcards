import { describe, expect, it } from 'vitest';
import { germanOrder } from '../../../src/tools/german/wordOrder';

/** A pattern said with a verb's form that goes with a person, as the sentence reads. */
const said = (pattern: string, form: string, infinitive: string): string => {
  const [before, after] = pattern.split('_');
  const parts = germanOrder({ before, slot: form, after }, { infinitive, finite: true });
  return `${parts.before}${parts.slot}${parts.after}`;
};

/** The same with its infinitive, as its pronoun was put in for the person; `ich` is its form for I. */
const saidWhole = (pattern: string, slot: string, ich?: string): string => {
  const [before, after] = pattern.split('_');
  const parts = germanOrder({ before, slot, after }, { infinitive: slot, finite: false, ich });
  return `${parts.before}${parts.slot}${parts.after}`;
};

describe("a German verb's parts", () => {
  it('go to the end of a plain sentence and of a question', () => {
    expect(said('Ich _ früh.', 'stehe auf', 'aufstehen')).toBe('Ich stehe früh auf.');
    expect(said('_ du früh?', 'stehst auf', 'aufstehen')).toBe('stehst du früh auf?');
    expect(said('Früher _ ich es.', 'rief an', 'anrufen')).toBe('Früher rief ich es an.');
    expect(said('Ich _ gerade nicht.', 'gehe spazieren', 'spazieren gehen')).toBe('Ich gehe gerade nicht spazieren.');
    expect(said('_ es nicht!', 'mach zu', 'zumachen')).toBe('mach es nicht zu!');
    expect(said('Ich _ gern.', 'schwimme', 'schwimmen')).toBe('Ich schwimme gern.');
    expect(said('Ich _.', 'stehe auf', 'aufstehen')).toBe('Ich stehe auf.');
  });

  it('leave the pronoun right after the verb, or after who does it', () => {
    expect(said('Ich _ jeden Tag.', 'wasche mich', 'sich waschen')).toBe('Ich wasche mich jeden Tag.');
    expect(said('Zuerst _ ich.', 'ziehe mich an', 'sich anziehen')).toBe('Zuerst ziehe ich mich an.');
    expect(said('_ bitte.', 'zieh dich an', 'sich anziehen')).toBe('zieh dich bitte an.');
    expect(said('_ du oft?', 'ruhst dich aus', 'sich ausruhen')).toBe('ruhst du dich oft aus?');
  });

  it('come together at the end after a word that sends the verb there', () => {
    expect(said('Jemand rief an, während ich _.', 'zog mich an', 'sich anziehen')).toBe('Jemand rief an, während ich mich anzog.');
    expect(said('Ich hoffe, dass du _.', 'kommst mit', 'mitkommen')).toBe('Ich hoffe, dass du mitkommst.');
    expect(said('Danke, dass du es _.', 'machst auf', 'aufmachen')).toBe('Danke, dass du es aufmachst.');
    expect(said('Wenn ich _, sage ich Bescheid.', 'gehe ins Bett', 'ins Bett gehen')).toBe('Wenn ich ins Bett gehe, sage ich Bescheid.');
    expect(said('Ich weiß, wie man _.', 'zieht sich an', 'sich anziehen')).toBe('Ich weiß, wie man sich anzieht.');
    expect(said('Ich hoffe, dass du _.', 'kommst', 'kommen')).toBe('Ich hoffe, dass du kommst.');
  });
});

describe('a German infinitive', () => {
  it('takes zu before it, or inside it when it splits', () => {
    expect(saidWhole('Ich spare, um zu _.', 'reisen')).toBe('Ich spare, um zu reisen.');
    expect(saidWhole('Ich habe vergessen, zu _.', 'einkaufen')).toBe('Ich habe vergessen, einzukaufen.');
    expect(saidWhole('Ich habe vergessen, es zu _.', 'zumachen')).toBe('Ich habe vergessen, es zuzumachen.');
    expect(saidWhole('Ich habe vor, zu _.', 'mich ausruhen')).toBe('Ich habe vor, mich auszuruhen.');
    expect(saidWhole('Ich habe vor, zu _.', 'spazieren gehen')).toBe('Ich habe vor, spazieren zu gehen.');
    expect(saidWhole('Ich habe vor, zu _.', 'zurückkommen')).toBe('Ich habe vor, zurückzukommen.');
  });

  it("stays whole when it doesn't split, though it starts like one that does", () => {
    for (const verb of ['antworten', 'wiederholen', 'übersetzen', 'unterrichten', 'beginnen', 'essen', 'einigen']) expect(saidWhole('Ich habe vergessen, zu _.', verb)).toBe(`Ich habe vergessen, zu ${verb}.`);
  });

  it("is split as its note's ich form is, where that says", () => {
    expect(saidWhole('Ich habe vor, zu _.', 'untergehen', 'gehe unter')).toBe('Ich habe vor, unterzugehen.');
    expect(saidWhole('Ich habe vor, zu _.', 'umfahren', 'umfahre')).toBe('Ich habe vor, zu umfahren.');
  });

  it('has its pronoun before nicht and gern', () => {
    expect(saidWhole('Ich möchte nicht _.', 'mich ausruhen')).toBe('Ich möchte mich nicht ausruhen.');
    expect(saidWhole('Ich würde gern _.', 'mich hinlegen')).toBe('Ich würde mich gern hinlegen.');
    expect(saidWhole('Hier darf man nicht _.', 'sich hinlegen')).toBe('Hier darf man sich nicht hinlegen.');
    expect(saidWhole('Ich muss _.', 'mich beeilen')).toBe('Ich muss mich beeilen.');
    expect(saidWhole('Ich möchte nicht _.', 'ins Bett gehen')).toBe('Ich möchte nicht ins Bett gehen.');
  });
});
