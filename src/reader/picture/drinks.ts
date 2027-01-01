// The glasses at the bar (bar.ts, foodParts.ts), each standing on y 0. See parts.ts who may draw.
import { E, F, INK, L, P } from './ink';

/** What one stands on. */
export const MAT = E(0, 0, 20, 6, '#f6ead0', 2) + `<ellipse cx="0" cy="0" rx="12" ry="3.4" fill="none" stroke="#d9c397" stroke-width="1.6"/>`;
const ICE = '<rect x="-7" y="-31" width="8" height="8" fill="#fff" opacity=".65" transform="rotate(-12 -3 -27)"/><rect x="0" y="-22" width="8" height="8" fill="#fff" opacity=".5" transform="rotate(14 4 -18)"/>';
const LIME = E(-13, -42, 7.5, 7.5, '#7fbf4d', 2) + E(-13, -42, 5, 5, '#dff0b8', 0) + L('M-13,-46.5 V-37.5 M-17.5,-42 H-8.5', '#9ccf6c', 1.2);
/** A tall glass with ice and a straw. */
const tumbler = (color: string, shade: string, more = '') => F('M-11.5,-32 L-9,-2 H9 L11.5,-32Z', color) + F('M4,-32 H11.5 L9,-2 H4Z', shade) + ICE + L('M5,-30 L11,-54', INK, 5) + L('M5,-30 L11,-54', '#fbf3e2', 2.4)
  + `<path d="M-13.5,-42 L-10.5,-2.5 Q-10,0 -7,0 H7 Q10,0 10.5,-2.5 L13.5,-42" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="0" cy="-42" rx="13.5" ry="3.6" fill="#ffffff55" stroke="${INK}" stroke-width="2"/>` + more;
export const DRINKS = {
  lime: tumbler('#9ad3c2', '#6fb8a5', LIME),
  orange: tumbler('#f0a13c', '#d9822a', LIME),
  cola: tumbler('#6b3a2a', '#4d281d'),
  beer: L('M11,-32 C23,-33 23,-10 10,-11', INK, 6.6) + L('M11,-32 C23,-33 23,-10 10,-11', '#fbf3e2', 2.6) + P('M-12.5,-36 L-11,-2.5 Q-10.5,0 -7.5,0 H7.5 Q10.5,0 11,-2.5 L12.5,-36Z', '#f0b23e') + F('M5,-35 H11.3 L10,-2.4 Q9.6,-1.2 7.5,-1.2 H5Z', '#d8932a') + L('M-7,-28 L-6.2,-8', '#fbdc8f', 2.4)
    + P('M-15,-36 C-17,-42 -11,-45 -8,-42.5 C-6,-47 2,-47 4,-43 C8,-46 16,-43 15,-37 C14,-33 9,-33 7,-35 C4,-32 -1,-32 -3,-35 C-6,-32 -13,-31 -15,-36Z', '#fffdf6', 2.2),
  wine: L('M0,-22 V-3', INK, 5) + L('M0,-22 V-3', '#fbf3e2', 2) + E(0, -2, 10, 3, '#fbf3e2', 2) + F('M-12,-37 C-12,-26 -7,-20.5 0,-20.5 C7,-20.5 12,-26 12,-37Z', '#9c2f45') + F('M4,-37 H12 C12,-26 8,-21.5 2.5,-20.7 C5.5,-25 5.5,-31 4,-37Z', '#7a2033')
    + `<path d="M-10.5,-50 C-13,-42 -14,-20 0,-20 C14,-20 13,-42 10.5,-50" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="0" cy="-50" rx="10.5" ry="2.8" fill="#ffffff55" stroke="${INK}" stroke-width="2"/>`,
} as const;
export type DrinkId = keyof typeof DRINKS;
