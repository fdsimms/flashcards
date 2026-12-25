import type { FramePattern } from '../frames';

/*
 * Norwegian's frames (src/tools/frames.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword,
 * which is its infinitive, so nothing is conjugated. A grammar point's own sentences (`point`, grammarCards.ts) may ask for a
 * form of the word (`form`), read from the note's Forms field as Forms practice reads it.
 * Everyday speech in the first person. Hand-written, and not checked against a live source: a native speaker's look is worth
 * more than the tests here.
 */

// After a modal the infinitive has no å, as in Jeg kan komme.
export const NORWEGIAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Jeg skal _', point: 'nb.future', withObject: { text: 'Jeg skal _ det' } },
  'can': { text: 'Jeg kan _', lesson: 'After **kan**, the next verb stays in its infinitive with no **å** (**Jeg kan hjelpe**).\n\nNorwegian verbs do not change with who is speaking: **kan** is the same for everyone.', withObject: { text: 'Jeg kan _ det' } },
  'need-to': { text: 'Jeg må _', lesson: 'After **må**, the next verb stays in its infinitive with no **å** (**Jeg må gå**). **Må** is the same for everyone.', withObject: { text: 'Jeg må _ det' } },
  'want-to': { text: 'Jeg vil _', lesson: 'After **vil**, the next verb stays in its infinitive with no **å** (**Jeg vil spise**). **Vil** is the same for everyone.', withObject: { text: 'Jeg vil _ det' } },
  'should': { text: 'Du bør _', lesson: 'After **bør**, the next verb stays in its infinitive with no **å** (**Du bør hvile**). **Bør** is the same for everyone.', withObject: { text: 'Du bør _ det' } },
  'i-did': { text: 'Jeg _', form: 'past · jeg', point: 'nb.past', withObject: { text: 'Jeg _ det' } },
  'i-have': { text: 'Jeg har _', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Jeg har _ det' } },
  'i-had': { text: 'Jeg hadde _', form: 'perfect · participle', point: 'nb.pluperfect', withObject: { text: 'Jeg hadde _ det' } },
  // Favoritten min whatever the word's gender, so no agreeing.
  'favorite': { text: '_ er favoritten min', lesson: 'In Norwegian, **min** comes after the noun: **favoritten min** is "my favorite".' },
};
