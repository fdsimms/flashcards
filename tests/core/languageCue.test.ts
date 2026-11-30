import { describe, expect, it } from 'vitest';
import { cueLanguageFor, languageCue } from '../../src/core/languageCue';

describe('the language cue', () => {
  it('names the word\'s language, then English, on a forward card', () => {
    expect(languageCue('forward', 'ru-RU')).toEqual({ from: 'Russian', to: 'English' });
  });

  it('says the same for an audio card, which plays the word and asks for the meaning', () => {
    expect(languageCue('audio', 'pl-PL')).toEqual({ from: 'Polish', to: 'English' });
  });

  it('turns around on a reverse card, which shows the meaning and asks for the word', () => {
    expect(languageCue('reverse', 'de-DE')).toEqual({ from: 'English', to: 'German' });
  });

  it('shows nothing when the language is unknown or English, or for another card kind', () => {
    expect(languageCue('forward', undefined)).toBeUndefined();
    expect(languageCue('forward', 'en-US')).toBeUndefined();
    expect(languageCue('t1', 'ru-RU')).toBeUndefined();
  });

  it('names Toki Pona, which has no phone voice, from its Language field or its deck', () => {
    expect(languageCue('reverse', 'tok')).toEqual({ from: 'English', to: 'Toki Pona' });
    expect(languageCue('forward', 'tok')).toEqual({ from: 'Toki Pona', to: 'English' });
    const note = (deck: string, Language?: string) => ({ deck, fields: Language ? { Language } : {} }) as never;
    expect(cueLanguageFor(note('Toki Pona', 'Toki Pona'), undefined)).toBe('tok');
    expect(cueLanguageFor(note('toki pona'), undefined)).toBe('tok');
    expect(cueLanguageFor(note('toki pona', 'None'), undefined)).toBeUndefined();
    // The phone reads it in Finnish, and the cue still says Toki Pona.
    expect(cueLanguageFor(note('Toki Pona', 'Toki Pona'), 'fi-FI')).toBe('tok');
    expect(cueLanguageFor(note('Polish'), 'pl-PL')).toBe('pl-PL');
  });
});
