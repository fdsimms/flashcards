import { describe, expect, it } from 'vitest';
import { whyForm } from '../../../src/tools/grammarBook/why';

/** `sentence` split as the server splits a line, and the word tapped in it. */
function why(sentence: string, word: string, id: string, helper?: string) {
  const pieces = sentence.split(/(\s+|[.,!?])/).filter(Boolean);
  return whyForm('ru', { form: { id, helper }, word, sentence: pieces, at: pieces.indexOf(word) });
}
const reason = (...a: Parameters<typeof why>) => why(...a)?.reason;
const pages = (...a: Parameters<typeof why>) => why(...a)?.pages.map((p) => p.id);

describe('a word a preposition or a verb governs', () => {
  it('says which, and links the case and the words that take one', () => {
    expect(reason('Чай без сахара.', 'сахара', 'genitive', 'без')).toBe('**Без** takes the genitive.');
    expect(pages('Чай без сахара.', 'сахара', 'genitive', 'без')).toEqual(['ru.genitive', 'ru.book.governors']);
  });
  it('says what each case means after one that takes two', () => {
    expect(reason('Книга лежит на столе.', 'столе', 'prepositional', 'на')).toBe("**На** takes two cases. Here it's the prepositional, for where something is. The accusative is for where it's going.");
    expect(reason('Я иду со школы.', 'школы', 'genitive', 'со')).toContain('Here it\'s the genitive, for "from" or "off".');
  });
});

describe('a genitive with nothing before it that the server names', () => {
  it('is put down to what isn\'t there', () => {
    expect(reason('У меня нет времени.', 'времени', 'genitive')).toContain('**Нет** ("there isn\'t"');
    expect(pages('У меня нет времени.', 'времени', 'genitive')).toEqual(['ru.there_isnt', 'ru.genitive']);
    expect(reason('У меня нет свободного времени.', 'времени', 'genitive')).toContain('**Нет**');
    expect(reason('Здесь не было воды.', 'воды', 'genitive')).toContain('**Не было**');
    expect(reason('Завтра не будет дождя.', 'дождя', 'genitive')).toContain('**Не будет**');
  });
  it('is put down to a number or an amount', () => {
    expect(reason('У меня пять билетов.', 'билетов', 'genitive')).toContain('After five and up');
    expect(reason('У меня 12 билетов.', 'билетов', 'genitive')).toContain('After five and up');
    expect(reason('У меня два билета.', 'билета', 'genitive')).toContain('After two, three and four');
    expect(reason('Здесь много людей.', 'людей', 'genitive')).toContain('**Много** says how much');
    expect(reason('У него много хороших друзей.', 'друзей', 'genitive')).toContain('**Много** says how much');
  });
  it('is put down to a comparison', () => {
    expect(reason('Она старше брата.', 'брата', 'genitive')).toBe("After **старше**, the genitive is who or what you're comparing with.");
    // How much of it, or more than it: the sentence doesn't say which.
    expect(reason('Дай мне больше воды.', 'воды', 'genitive')).toBeUndefined();
  });
  it('is not put down to a number that leaves the noun as it is', () => {
    expect(reason('Это книга брата.', 'брата', 'genitive')).toBeUndefined();
    expect(why('Это книга брата.', 'брата', 'genitive')?.uses?.map((u) => u.text)).toContain('книга брата');
  });
});

describe('an instrumental', () => {
  it('is what someone was or became, or works as', () => {
    expect(reason('Он стал врачом.', 'врачом', 'instrumental')).toBe('What someone was, will be or became comes after **стал** in the instrumental.');
    expect(reason('Она работает учителем.', 'учителем', 'instrumental')).toContain('works as');
  });
  it('is not that when it says when', () => {
    expect(reason('Он был дома вечером.', 'вечером', 'instrumental')).toBeUndefined();
    expect(reason('Он был вечером дома.', 'вечером', 'instrumental')).toBeUndefined();
  });
});

describe('a dative', () => {
  it('is who feels it, or needs it', () => {
    expect(reason('Мне холодно.', 'Мне', 'dative')).toBe('Before **холодно**, the dative is who feels it.');
    expect(pages('Мне надо идти.', 'Мне', 'dative')?.[0]).toBe('ru.impersonal');
  });
  it('is whose age it is', () => {
    expect(reason('Ей двадцать лет.', 'Ей', 'dative')).toContain('how old someone is');
    expect(reason('Ей двадцать один год.', 'Ей', 'dative')).toContain('how old someone is');
  });
});
