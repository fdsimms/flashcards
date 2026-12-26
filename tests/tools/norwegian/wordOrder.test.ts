import { describe, expect, it } from 'vitest';
import { norwegianOrder } from '../../../src/tools/norwegian/wordOrder';

const put = (finite: boolean) => (pattern: string, slot: string): string => {
  const [before, after] = pattern.split('_');
  const parts = norwegianOrder({ before, slot, after }, finite);
  return `${parts.before}${parts.slot}${parts.after}`;
};
/** A pattern said with a verb's form that goes with a person. */
const said = put(true);
/** The same with its infinitive or participle, after another verb. */
const saidWhole = put(false);

describe("a Norwegian verb's own words", () => {
  it('come after who does it when that follows the verb', () => {
    expect(said('Nå _ jeg.', 'står opp')).toBe('Nå står jeg opp.');
    expect(said('Først _ jeg.', 'legger seg')).toBe('Først legger jeg meg.');
    expect(said('_ du tidlig?', 'kler på seg')).toBe('kler du på deg tidlig?');
    expect(said('Hvor _ du?', 'går på ski')).toBe('Hvor går du på ski?');
  });

  it('come after ikke, også and fortsatt, but seg and det before them', () => {
    expect(said('Jeg _ ikke i går.', 'laget mat')).toBe('Jeg laget ikke mat i går.');
    expect(said('Jeg _ også.', 'lager mat')).toBe('Jeg lager også mat.');
    expect(said('Jeg _ fortsatt.', 'går på ski')).toBe('Jeg går fortsatt på ski.');
    expect(said('Jeg _ ikke.', 'la seg')).toBe('Jeg la meg ikke.');
    expect(said('Jeg _ ikke.', 'kledde på seg')).toBe('Jeg kledde ikke på meg.');
    expect(said('Jeg _ ikke i går.', 'hadde det gøy')).toBe('Jeg hadde det ikke gøy i går.');
  });

  it('stay together when nothing has to go between them', () => {
    expect(said('Jeg _ i går.', 'sto opp')).toBe('Jeg sto opp i går.');
    expect(said('Hvis jeg _, sier jeg fra.', 'lager mat')).toBe('Hvis jeg lager mat, sier jeg fra.');
    expect(saidWhole('Jeg skal _ i kveld.', 'lage mat')).toBe('Jeg skal lage mat i kveld.');
    expect(said('Jeg _ ikke.', 'sover')).toBe('Jeg sover ikke.');
  });

  it('have "it" before one like opp and med, and after one like etter', () => {
    expect(said('Jeg _ det.', 'tar med')).toBe('Jeg tar det med.');
    expect(said('Jeg _ det.', 'slår på')).toBe('Jeg slår det på.');
    expect(said('Jeg _ det.', 'leter etter')).toBe('Jeg leter etter det.');
    expect(said('Jeg _ det ikke.', 'venter på')).toBe('Jeg venter ikke på det.');
    expect(saidWhole('Jeg vil _ det.', 'ta med')).toBe('Jeg vil ta det med.');
  });
});

describe('seg', () => {
  it('is meg, deg or oss when the sentence is about me, you or us', () => {
    expect(saidWhole('Jeg skal _.', 'legge seg')).toBe('Jeg skal legge meg.');
    expect(saidWhole('Skal vi _?', 'sette seg')).toBe('Skal vi sette oss?');
    expect(saidWhole('Jeg vil at du skal _.', 'bestemme seg')).toBe('Jeg vil at du skal bestemme deg.');
    expect(saidWhole('Hvis du har tid, kan vi _.', 'kose seg')).toBe('Hvis du har tid, kan vi kose oss.');
    expect(saidWhole('Jeg har allerede _.', 'lagt seg')).toBe('Jeg har allerede lagt meg.');
  });

  it('stays seg for anyone else', () => {
    expect(saidWhole('Her kan man _.', 'sette seg')).toBe('Her kan man sette seg.');
    expect(said('Hun _ tidlig.', 'legger seg')).toBe('Hun legger seg tidlig.');
  });

  it('is deg in a command, which names nobody', () => {
    expect(said('Ikke _!', 'legg seg')).toBe('Ikke legg deg!');
    expect(said('_, er du snill.', 'skynd seg')).toBe('skynd deg, er du snill.');
  });
});
