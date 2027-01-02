import type { SFSymbol } from 'expo-symbols';
import type { QueueItem } from '../../reader/audioQueue';
import { SKIP_SECONDS } from '../../reader/lessons';
import { EPISODE_BACK_SECONDS, EPISODE_FORWARD_SECONDS } from '../../reader/podcasts';

type Skip = { icon: SFSymbol; label: string };

/** What a player's two skip buttons are for `kind` (useReaderPlayer's `skip`): seconds in a recording, lines in a text. */
export function playerSkips(kind: QueueItem['kind']): { back: Skip; forward: Skip } {
  if (kind === 'episode') return {
    back: { icon: 'gobackward.15', label: `Back ${EPISODE_BACK_SECONDS} seconds` },
    forward: { icon: 'goforward.30', label: `Forward ${EPISODE_FORWARD_SECONDS} seconds` },
  };
  if (kind === 'lesson') return {
    back: { icon: 'gobackward.15', label: `Back ${SKIP_SECONDS} seconds` },
    forward: { icon: 'goforward.15', label: `Forward ${SKIP_SECONDS} seconds` },
  };
  return { back: { icon: 'chevron.left', label: 'Previous line' }, forward: { icon: 'chevron.right', label: 'Next line' } };
}
