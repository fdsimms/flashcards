import type { Tone } from '../core/toneColors';
import type { Colors } from './theme';

/** The color a Thai tone is written in, on a card's romanization and under a pitch line. Mid keeps the text's own. */
export const toneColor = (c: Colors, t: Tone) => (t === 'low' ? c.toneLow : t === 'falling' ? c.toneFalling : t === 'high' ? c.toneHigh : c.toneRising);
