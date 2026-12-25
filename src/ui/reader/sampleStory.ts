import { ghostWords } from '../../core/ghost';
import type { GlossLanguage, StoryListItem } from '../../reader/api';

/** A series with its next episode written, for the skeletons its book is on (the Read tab, its own page). */
export const sampleStory = (language: GlossLanguage): StoryListItem => ({
  id: 0,
  title: ghostWords(24),
  about: '',
  read: 0,
  season: 1,
  last_recap: '',
  next: { id: 0, title: ghostWords(10, language), title_english: ghostWords(18), topic: '', topic_id: 0, form: 'story', lines: 15, stretch: [], reason: 'story', coverage: 1, episode: 1 },
  writing: false,
  failed: null,
  running: true,
  pinned: true,
});
