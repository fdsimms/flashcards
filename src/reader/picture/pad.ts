// A lesson's picture (lesson.ts): the tutor across a table, with a notepad between you. What's written on the pad is drawn over
// it by PadView.tsx, in `PAGE`. Pure.
import { bust, PIM } from './faces';
import { F, G, INK, L, P, R } from './ink';
import type { Mood } from './people';

export const PAD_WIDTH = 340, PAD_HEIGHT = 240;
/** Where the pad's heading starts, and the page under its line, as parts of the picture. */
export const HEADING = { left: 0.08, top: 0.463 } as const, PAGE = { left: 0.05, right: 0.05, top: 0.535, bottom: 0.04 } as const;
/** What the pad is written in, the same in light and dark as the drawings are. */
export const PAPER = { ink: '#2a1c0b', quiet: '#5f5237', tile: '#f6e8c2', gold: '#eeb83e', onGold: '#3a2b0a', gap: '#8d7f5f', unsure: '#4279b6', fix: '#7a4f12', fixFill: 'rgba(153,101,26,0.13)', link: '#6d500d', option: '#ffffff', sheet: '#fffdf6', line: '#ead9ad', ring: '#6b7280', rule: '#e7b7ae', own: '#2a6642' } as const;

/** Where the picture starts when there's only room for the pad. */
export const PAD_TOP = 97;
/** The table's far edge: where it starts, and how deep it is. */
export const EDGE = { top: 94, deep: 6 } as const;
/** What the table and the wall go on as, where the page is wider than the picture. */
export const BANDS = { wall: '#a9cfc6', edge: '#9c6636', table: '#c98b54' } as const;

const ROOM = R(0, 0, PAD_WIDTH, PAD_HEIGHT, BANDS.wall)
  + P('M22,12 H84 a4,4 0 0 1 4,4 V70 a4,4 0 0 1 -4,4 H22 a4,4 0 0 1 -4,-4 V16 a4,4 0 0 1 4,-4Z', '#dff1f5', 2) + L('M53,12 V74 M18,43 H88', INK, 1.8)
  + L('M280,80 H336', '#8a5a34', 6)
  + P('M300,60 C292,44 296,30 304,24 C308,38 308,48 304,60Z', '#5f9c76', 1.8) + P('M306,60 C310,46 320,38 330,38 C328,50 320,58 308,62Z', '#7ab58d', 1.8) + P('M294,60 H318 L315,80 H297Z', '#d98b5f', 2);
const round = (x: number, y: number, w: number, h: number, r: number) => `M${x + r},${y} H${x + w - r} a${r},${r} 0 0 1 ${r},${r} V${y + h - r} a${r},${r} 0 0 1 -${r},${r} H${x + r} a${r},${r} 0 0 1 -${r},-${r} V${y + r} a${r},${r} 0 0 1 ${r},-${r}Z`;
const TABLE = R(0, 97, PAD_WIDTH, 143, BANDS.table) + R(0, EDGE.top, PAD_WIDTH, EDGE.deep, BANDS.edge);
const PAD = F(round(17, 108, 310, 130, 7), '#b2763f') + P(round(14, 104, 312, 129, 7), PAPER.sheet, 2.2) + L('M15,128 H325', PAPER.rule, 1.4)
  + Array.from({ length: 13 }, (_, i) => L(`M${33 + i * 22.8},106 v-7 a2.6,2.6 0 0 1 5.2,0 v7`, PAPER.ring, 2.2)).join('');

/** `only`: just the pad. */
export const padSvg = (mood: Mood, only = false): string => `<svg viewBox="0 ${only ? PAD_TOP : 0} ${PAD_WIDTH} ${PAD_HEIGHT - (only ? PAD_TOP : 0)}" xmlns="http://www.w3.org/2000/svg">${ROOM}${G('translate(170,97) scale(0.84)', bust(PIM, mood))}${TABLE}${PAD}</svg>`;
