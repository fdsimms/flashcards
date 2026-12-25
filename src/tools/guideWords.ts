import type { Language } from '../reader/api';
import { IPA_GUIDES } from './ipaGuide';
import { SOUND_GUIDES } from './soundGuides';

/** Every word How it sounds plays for a language, its Spelling and IPA tabs together, each once: what's recorded when the guide opens (src/ui/useGuideVoice.ts). Pure. */
export function guideWords(language: Language): string[] {
  return [...new Set([
    ...(SOUND_GUIDES[language]?.rows ?? []).map((r) => r.example),
    ...(IPA_GUIDES[language]?.sounds ?? []).map((s) => s.example),
  ])];
}
