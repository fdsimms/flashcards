import { particleOf, type Particle } from '../reader/lessons';
import { speakerPref } from './speakerPref';

/** The polite ending Thai lessons are made for, following Speaking about yourself (Settings, Speaking). */
export function useParticle(): Particle {
  return particleOf(speakerPref.use() ?? null);
}
