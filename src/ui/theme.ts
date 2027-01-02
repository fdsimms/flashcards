import { createContext, useContext } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { READABLE_WIDTH } from '../core/wide';
import type { Aspect } from '../core/aspectTags';
import type { FormHue } from '../tools/formBand';

/** The Practice tools' colors as a symbol drawn straight on a card: lighter in dark mode, where a tile's color is too dark to show without the tile. */
const toolInksLight = {
  indigo: '#4a55b0',
  rose: '#b23a6a',
  teal: '#2f7d7a',
  orange: '#b0601e',
  hard: '#8a5a14',
  good: '#2f7a4c',
  easy: '#4279b6',
  again: '#b8453a',
  violet: '#7a4fb5',
};

const toolInksDark: typeof toolInksLight = {
  indigo: '#aab3f5',
  rose: '#efa0c0',
  teal: '#7fcfca',
  orange: '#f0b072',
  hard: '#e9bd78',
  good: '#86d3a1',
  easy: '#8dbdf5',
  again: '#f5a297',
  violet: '#c6aef0',
};

/**
 * Ear training's colors, one for each number of the key from 1 to 7, the same as Tinpan's, where they were learned: a
 * step's fill, light enough in both modes for `onNumber` on it, and the outline of a flat one.
 */
const numberBlock = { 1: '#ffa647', 2: '#ee8bff', 3: '#6aa0ff', 4: '#ffa3c4', 5: '#a285ff', 6: '#ff7059', 7: '#afb9cb' };
const numberLineLight = { 1: '#b05c00', 2: '#a630c0', 3: '#2465d6', 4: '#c93a73', 5: '#6a45e0', 6: '#cf3a22', 7: '#4a5568' };

/** A tense's or a case's color (`formHue`): the fill of its box (`FormBand`), the same in both themes, with `onFormBand` on it. */
const formBands: Record<FormHue, string> = {
  slate: '#4c5a72',
  orange: '#a84a0c',
  blue: '#1d5fa8',
  teal: '#1f6f6a',
  indigo: '#3f4f9e',
  violet: '#6b35b0',
  magenta: '#a3246e',
  wine: '#8c2f39',
  black: '#0e0b06',
  olive: '#5c641a',
};

/** The same colors for the blank being filled in: lighter in dark mode, where the fills don't show on a card. */
const formInksDark: typeof formBands = {
  slate: '#a9b8d4',
  orange: '#f0a268',
  blue: '#85b8f0',
  teal: '#72cbc4',
  indigo: '#aab3f5',
  violet: '#c6a6f5',
  magenta: '#ee8cc4',
  wine: '#f0959e',
  black: '#fbf1d9',
  olive: '#c3cc6e',
};

/**
 * The design tokens. Screens take every color, gap, corner and text size from here, never a
 * literal: a hard-coded '#fff' is the one that stays white on a dark background.
 *
 * Warm paper and gold in light mode, near-black and the same gold in dark. Card counts follow
 * Anki's colors so they read the same at a glance: new is blue, due green, learning red. The deck
 * list counts learning cards in due; Review shows them apart, in `countLearn`.
 */

const light = {
  bg: '#f6f4ef',
  surface: '#ffffff',
  /** The card table in Review behind a skill card, a new card and one whose answer won't count (ReviewTable.tsx). The table's inks read on each. */
  practiceTable: '#aab2ee',
  newTable: '#93c6ee',
  previewTable: '#c4c2bc',
  /** A quieter fill inside a surface: chips and inputs. */
  fill: '#efebe2',
  /** What stands in for words and pictures while they load (`Ghost`): a shade past `fill`, since it goes faint as it pulses. */
  ghost: '#e6e1d4',
  /** Something floating over a surface (the hold strip over the review card): set apart from it by its fill and edge, not only its shadow. */
  raised: '#f1ede4',
  raisedEdge: '#d6d0c2',
  text: '#1b1b1b',
  textSecondary: '#5f636b',
  /** Reading text on a card's back (an example sentence, a note, a mnemonic): between `text` and `textSecondary`, so it stays easy to read without competing with the word. */
  textBody: '#3b3e45',
  /** Icons, chevrons and a count of zero: things meant to recede, at 3:1 (WCAG's floor for icons). Words that carry information use textSecondary. */
  textTertiary: '#898c95',
  /** Words that are quiet but still say something (a count of zero, an unselected wheel value), at 4.5:1 on the screen and its wells. Not for icons: those use textTertiary. */
  textDim: '#656972',
  /** The edge of a control whose fill alone is too faint to show its shape (a secondary button): about 3:1 on the screen and on a card, WCAG's floor for a control's boundary. */
  controlEdge: '#8c887c',
  border: '#e3dfd4',
  /** The dimming behind a centered modal (the confused-word link). */
  scrim: 'rgba(0, 0, 0, 0.35)',
  /** Behind a video, where it doesn't fill its box: black in both themes, as a player's is. */
  videoBack: '#000000',
  /** Over a video (Watch's theater mode): white ink, a glass button fill, the dark fade behind the bars and the scrubber's track. The same in both themes, since they sit on the picture, not on the app. */
  videoInk: '#ffffff',
  videoGlass: 'rgba(255, 255, 255, 0.16)',
  videoScrim: 'rgba(0, 0, 0, 0.6)',
  videoTrack: 'rgba(255, 255, 255, 0.3)',
  videoAccent: '#d4b46a',
  accent: '#876a1e',
  /** Text in the accent's gold on `accentFill` (a HeaderAction, a marked word, a practice word's pill): the accent itself is 4:1 there in light mode. */
  accentInk: '#765c18',
  /** Text and icons drawn on an accent-colored fill. */
  onAccent: '#ffffff',
  /** A screen's main button and its label. The accent, except on the table, where gold on gold wouldn't show. */
  button: '#876a1e',
  onButton: '#ffffff',
  /** A button that asks you to speak (Say it, Hold to talk, the big microphone): violet, so it's told from a gold one at a glance. `speakEdge` is its thick bottom edge on the table. */
  speak: '#7a4fb5',
  onSpeak: '#ffffff',
  speakEdge: '#4f2f7d',
  /** Type it where it's the main button: teal, so it's told from a gold one as Say it is. `writeEdge` is its thick bottom edge on the table. */
  write: '#2f7d7a',
  onWrite: '#ffffff',
  writeEdge: '#1b504e',
  danger: '#b3443b',
  warning: '#99651a',
  countNew: '#2f6db5',
  /** A quiet fill behind a new card's chip, in the new count's blue. */
  countNewFill: 'rgba(47, 109, 181, 0.12)',
  /** A quiet fill behind a learning card's chip, in the learning count's red. */
  countLearnFill: 'rgba(181, 71, 63, 0.12)',
  countLearn: '#b5473f',
  countDue: '#3d7a52',
  again: '#c35249',
  hard: '#c98a3a',
  good: '#43835a',
  easy: '#4279b6',
  /** Text on the rating buttons. Hard's amber is too light for white (2.9:1), so it has its own. */
  onRating: '#ffffff',
  onHard: '#1b1407',
  /** A settings tile with no rating color to borrow (WaniKani's), white on it as on the rating tiles. */
  violet: '#7a4fb5',
  /** More settings or Practice tiles with no rating color to borrow (Numbers', Counting things', Reading the script's, Similar words'), white on them too. */
  orange: '#b0601e',
  teal: '#2f7d7a',
  rose: '#b23a6a',
  indigo: '#4a55b0',
  toolInks: toolInksLight,
  formBands,
  formInks: formBands,
  onFormBand: '#ffffff',
  numberBlock,
  numberLine: numberLineLight,
  onNumber: '#16130f',
  /** A grammar point being practiced: its chip's text and fill, in the Grammar tool's violet. */
  violetInk: '#6b43a3',
  violetFill: 'rgba(122, 79, 181, 0.12)',
  /**
   * Text in the good or the warning color, on its fill or on a surface (a known or a not-known grammar point's tag, the right letters of a typed answer).
   * `good` is a button's fill, under 4.5:1 as text in dark mode, and `warning` is under it on `warningFill` in light mode.
   */
  goodInk: '#2f6a45',
  warningInk: '#7a4f12',
  /**
   * The soft tile behind a deck's emoji on the deck list, one per deck (`deckTint`): the tile colors
   * above (orange, rose, blue, teal, indigo, red, violet, green, cyan, lime, magenta, slate), faint enough that the emoji reads on any of them.
   */
  deckTints: [
    'rgba(176, 96, 30, 0.15)', 'rgba(178, 58, 106, 0.15)', 'rgba(66, 121, 182, 0.15)', 'rgba(47, 125, 122, 0.15)',
    'rgba(74, 85, 176, 0.15)', 'rgba(195, 82, 73, 0.15)', 'rgba(122, 79, 181, 0.15)', 'rgba(67, 131, 90, 0.15)',
    'rgba(36, 138, 168, 0.15)', 'rgba(116, 140, 40, 0.15)', 'rgba(170, 64, 150, 0.15)', 'rgba(96, 110, 130, 0.15)',
  ],
  /** The covers of the books on the Read tab (texts, series, books), one of them each (`useCoverColor`): dark enough for white words in both modes. */
  covers: ['#8f3b30', '#2f6f6b', '#2c5c96', '#6b4a94', '#8a5a14', '#3f6b3d', '#93395f', '#4c5a72'],
  /** A book's spine: a shade over the left edge of its cover. */
  coverSpine: 'rgba(0, 0, 0, 0.18)',
  /**
   * A chart's bars (Stats): the accent's gold, stepped to pass the dataviz checks for a data mark
   * (lightness band, chroma floor, 3:1 against the surface) in each mode.
   */
  chart: '#9a7210',
  /** The second part of a bar that has two (listening, after reading), checked beside `chart` the same way. */
  chartSecond: '#4279b6',
  /**
   * A heatmap's shades, fewest to most (the Stats calendar); a day with none is `fill`. One gold
   * ramp, stepped light to dark here and dark to light in dark mode, each step at 2:1 or more
   * against the surface (checked with the dataviz skill's ordinal ramp validator).
   */
  heat: ['#d2ae52', '#b8922c', '#8f6a0e', '#5f4504'],
  /**
   * Counting money's banknotes, largest first, and its coins: plain tints with the amount on,
   * never a picture of a real note. `onCash` is the amount's color on any of them.
   */
  cashNotes: ['#d9cdf0', '#f3c6bf', '#c4d7f2', '#c8e6cf', '#f2deb0', '#e3d6c6', '#d6e3e6'],
  cashCoin: '#dcd8cf',
  onCash: '#1b1b1b',
  /** A quiet accent fill: a chosen word, a practice word's chip, speaker A in Read & Listen. */
  accentFill: 'rgba(138, 109, 31, 0.13)',
  /** Quiet fills for a right and a wrong choice once it's marked (the vocabulary check). */
  goodFill: 'rgba(67, 131, 90, 0.15)',
  dangerFill: 'rgba(179, 68, 59, 0.12)',
  /** The edge of a card on `dangerFill` (an error note). */
  dangerEdge: 'rgba(179, 68, 59, 0.35)',
  /** A quiet amber fill: a note that something is off but not wrong (a line that sounds stiff). */
  warningFill: 'rgba(153, 101, 26, 0.13)',
  /** Speaker B's badge in Read & Listen, and the text on it. */
  speakerB: '#d2e6db',
  onSpeakerB: '#24563f',
  /**
   * Read & Listen's drawn characters (reader/characters.ts): a face and clothes in a softer tone
   * of the speaker's color, opaque so they read the same on any row, and the white-ish of an apron
   * or a stethoscope. The strongest tone (hair, details) is the badge's own text color.
   */
  speakerAFace: '#c3b48f',
  speakerABody: '#ac9763',
  speakerBFace: '#90afa0',
  speakerBBody: '#668d7a',
  characterWhite: '#ffffff',
  /** Behind a word that isn't in the deck, when Read & Listen highlights them. */
  highlight: '#fbe2b0',
  /** Behind a name in a Read & Listen text (Mali, Kasia), when names are marked. */
  nameFill: '#cfe3f2',
  /** Behind the word being spoken as a Read & Listen line plays. */
  spoken: '#e4ddcb',
  /** The same word on Watch, whose line being said is shaded with `accentFill`. */
  spokenOnLine: 'rgba(138, 109, 31, 0.32)',
  /**
   * WaniKani's three kinds of subject, each a solid fill: a card is filled with its own kind's
   * color, and a "Made of" tile with its part's kind. White (`onWk`) is on all of them.
   */
  wkRadical: '#0b6fc4',
  wkKanji: '#c8157f',
  wkVocab: '#8a2be2',
  onWk: '#ffffff',
  /** Quieter white on those fills (labels, secondary text), and the lines and wells drawn on them. */
  onWkSoft: 'rgba(255, 255, 255, 0.92)',
  wkLine: 'rgba(255, 255, 255, 0.3)',
  wkWell: 'rgba(0, 0, 0, 0.2)',
  /**
   * The band across a WaniKani card's foot that says what's asked: light for the meaning, dark for
   * the reading, as on wanikani.com and its iOS clients, so the kind of question reads at a glance.
   * Light and dark in both themes, since the convention is the cue; cream and ink, as the cards in the pile are.
   */
  wkMeaningBand: '#fdf0cf',
  onWkMeaningBand: '#1b1407',
  wkReadingBand: '#1b1407',
  onWkReadingBand: '#fff9ea',
  /** Grammatical gender, as the color of a word's article (and a dot on its chip): masculine, feminine, neuter. Text colors, so none is red, green or blue like a card count. */
  genderM: '#4a55b0',
  genderF: '#b23a6a',
  genderN: '#2f7d7a',
  /** Thai tones, as the color of a syllable in a romanization (mid has none): low, falling, high, rising. */
  toneLow: '#2f6db5',
  toneFalling: '#b5473f',
  toneHigh: '#b0601e',
  toneRising: '#3d7a52',
  /** A Russian or Polish verb's aspect, as its chip and its partner's form on the answer: perfective, imperfective. Neither is a gender's or a count's color. */
  aspectPerfective: '#6b43a3',
  aspectImperfective: '#984f12',
  /** Behind the aspect's name on a card's front. */
  aspectPerfectiveFill: 'rgba(107, 67, 163, 0.12)',
  aspectImperfectiveFill: 'rgba(152, 79, 18, 0.12)',
  /** A soft drop shadow under a raised surface (the review card). Near-invisible on dark, so it's heavier there. */
  shadow: '#2a2113',
  shadowOpacity: 0.08,
  /** Anki's card flags, 1 to 7: red, orange, green, blue, pink, turquoise, purple (index 0 unused). */
  flags: ['', '#d0453f', '#d8792a', '#3e9354', '#3a78c9', '#cc5fae', '#22999a', '#8656c8'],
  /** Set on the card table and the paper on it (`Look`), and nowhere else: what a pile of cards and a button's edge are drawn with. */
  cards: undefined as CardColors | undefined,
  /** A small button's fill where `fill` is opaque and boxes are drawn in it (the paper): see `controlFill`. */
  controlWash: undefined as string | undefined,
};

/** The card table's own colors: the cards under the top one, and the thick bottom edge of its buttons. */
export interface CardColors {
  /** The card at the back of the pile. */
  back: string;
  /** What reads on `back`: a finished step's mark and name. */
  onBack: string;
  /** A card in a pile, and every second one under it, so the edges tell apart. */
  face: string;
  under: string;
  /** The line around a card. */
  edge: string;
  /** A drill's card once it's answered right, and the line around it. */
  rightFace: string;
  rightEdge: string;
  /** What a finger drags along a player's line: pale in both modes, where a dark card's `face` would be lost on the table. */
  thumb: string;
  /** The bottom edge of the main button, and of Again and Good. */
  buttonEdge: string;
  againEdge: string;
  goodEdge: string;
}

const dark: typeof light = {
  controlWash: undefined,
  bg: '#0f1115',
  practiceTable: '#262b63',
  newTable: '#0d4470',
  previewTable: '#33363d',
  surface: '#1a1d24',
  fill: '#242833',
  ghost: '#2d323f',
  raised: '#272b36',
  raisedEdge: '#3a3f4c',
  text: '#f1f1f1',
  textSecondary: '#a2a8b3',
  textBody: '#ccd0d7',
  textTertiary: '#6c727d',
  textDim: '#8a909b',
  controlEdge: '#6e7480',
  border: '#2a2e38',
  scrim: 'rgba(0, 0, 0, 0.55)',
  videoBack: '#000000',
  /** Over a video (Watch's theater mode): white ink, a glass button fill, the dark fade behind the bars and the scrubber's track. The same in both themes, since they sit on the picture, not on the app. */
  videoInk: '#ffffff',
  videoGlass: 'rgba(255, 255, 255, 0.16)',
  videoScrim: 'rgba(0, 0, 0, 0.6)',
  videoTrack: 'rgba(255, 255, 255, 0.3)',
  videoAccent: '#d4b46a',
  accent: '#d4b46a',
  accentInk: '#d4b46a',
  // Gold is light in dark mode, so what sits on it is dark.
  onAccent: '#1b1407',
  button: '#d4b46a',
  onButton: '#1b1407',
  speak: '#7a4fb5',
  onSpeak: '#ffffff',
  speakEdge: '#4f2f7d',
  write: '#2f7d7a',
  onWrite: '#ffffff',
  writeEdge: '#1b504e',
  danger: '#e0766c',
  warning: '#e0a85a',
  countNew: '#6fa8ec',
  countNewFill: 'rgba(111, 168, 236, 0.16)',
  countLearnFill: 'rgba(224, 118, 108, 0.16)',
  countLearn: '#e0766c',
  countDue: '#6cc08a',
  again: '#b5473f',
  hard: '#9d6c2c',
  good: '#3d7a52',
  easy: '#3a6ea5',
  onRating: '#ffffff',
  onHard: '#ffffff',
  violet: '#694595',
  orange: '#9a521a',
  teal: '#2a6e6b',
  rose: '#9c3560',
  indigo: '#434c9c',
  toolInks: toolInksDark,
  formBands,
  formInks: formInksDark,
  onFormBand: '#ffffff',
  numberBlock,
  numberLine: numberBlock,
  onNumber: '#16130f',
  violetInk: '#c4a6f0',
  violetFill: 'rgba(150, 110, 210, 0.24)',
  goodInk: '#6cc08a',
  warningInk: '#e0a85a',
  deckTints: [
    'rgba(176, 96, 30, 0.3)', 'rgba(178, 58, 106, 0.3)', 'rgba(66, 121, 182, 0.3)', 'rgba(47, 125, 122, 0.3)',
    'rgba(74, 85, 176, 0.3)', 'rgba(195, 82, 73, 0.3)', 'rgba(122, 79, 181, 0.3)', 'rgba(67, 131, 90, 0.3)',
    'rgba(36, 138, 168, 0.3)', 'rgba(116, 140, 40, 0.3)', 'rgba(170, 64, 150, 0.3)', 'rgba(96, 110, 130, 0.3)',
  ],
  covers: light.covers,
  coverSpine: light.coverSpine,
  chart: '#b88d32',
  chartSecond: '#4a80be',
  heat: ['#614e20', '#87692a', '#b38f3e', '#e6c270'],
  cashNotes: ['#4b3f66', '#6a3f38', '#34496a', '#365a40', '#665a33', '#5a4b3c', '#3b5357'],
  cashCoin: '#4a4e57',
  onCash: '#f1f1f1',
  accentFill: 'rgba(212, 180, 106, 0.18)',
  goodFill: 'rgba(95, 176, 124, 0.18)',
  dangerFill: 'rgba(224, 118, 108, 0.16)',
  dangerEdge: 'rgba(224, 118, 108, 0.4)',
  warningFill: 'rgba(224, 168, 90, 0.16)',
  speakerB: '#22392f',
  onSpeakerB: '#9fd6bb',
  speakerAFace: '#70613f',
  speakerABody: '#96814f',
  speakerBFace: '#517564',
  speakerBBody: '#6f9a86',
  characterWhite: '#e9e6df',
  highlight: '#4d3a14',
  nameFill: '#1f3a4f',
  spoken: '#3b4252',
  spokenOnLine: 'rgba(212, 180, 106, 0.35)',
  wkRadical: '#0a5a9e',
  wkKanji: '#a3106a',
  wkVocab: '#6b25b8',
  onWk: '#ffffff',
  onWkSoft: 'rgba(255, 255, 255, 0.92)',
  wkLine: 'rgba(255, 255, 255, 0.3)',
  wkWell: 'rgba(0, 0, 0, 0.22)',
  wkMeaningBand: '#fbf1d9',
  onWkMeaningBand: '#1b1407',
  wkReadingBand: '#0d0a05',
  onWkReadingBand: '#fbf1d9',
  genderM: '#8f9bf0',
  genderF: '#e486a8',
  genderN: '#5fc4bf',
  toneLow: '#6fa8ec',
  toneFalling: '#e0766c',
  toneHigh: '#f0984f',
  toneRising: '#6cc08a',
  aspectPerfective: '#c4a6f0',
  aspectImperfective: '#f0984f',
  aspectPerfectiveFill: 'rgba(196, 166, 240, 0.18)',
  aspectImperfectiveFill: 'rgba(240, 152, 79, 0.18)',
  shadow: '#000000',
  shadowOpacity: 0.45,
  flags: ['', '#ee6b63', '#f0984f', '#62bd7b', '#6ba2ec', '#e486cb', '#4cc4c4', '#a989e6'],
  cards: undefined,
};

const cardsLight: CardColors = {
  back: '#c48a18',
  onBack: '#1b1407',
  face: '#fff9ea',
  under: '#fdf0cf',
  edge: '#d9bf7c',
  rightFace: '#d8efd6',
  rightEdge: '#5f9f70',
  thumb: '#fff9ea',
  buttonEdge: 'rgba(27, 20, 7, 0.35)',
  againEdge: '#872f27',
  goodEdge: '#205a36',
};

const cardsDark: CardColors = {
  back: '#7a5a1c',
  onBack: '#fbf1d9',
  face: '#2c2416',
  under: '#3a2f1c',
  edge: '#5b4924',
  rightFace: '#1f3d2a',
  rightEdge: '#3f8a5c',
  thumb: '#fbf1d9',
  buttonEdge: '#b9821a',
  againEdge: '#7a2a23',
  goodEdge: '#1d4a2d',
};

/**
 * The card table: a gold table in light mode and a dark brown one in dark, holding the one thing to do
 * next (Today's card, the card or WaniKani item being reviewed). Everything on it has to read both on the table and on a
 * `surface` card, since a warning or a group of rows can sit straight on it, so its inks are darker than
 * `light`'s. Its quiet fills are opaque in light mode: a translucent red over gold is only a darker gold.
 */
const tableLight: Colors = {
  ...light,
  bg: '#eeb83e',
  surface: '#fff9ea',
  fill: 'rgba(27, 20, 7, 0.13)',
  ghost: 'rgba(27, 20, 7, 0.16)',
  raised: '#fdf0cf',
  raisedEdge: '#d9bf7c',
  text: '#1b1407',
  textSecondary: '#4e3b0d',
  textBody: '#3a2b0a',
  textTertiary: '#7a5c17',
  textDim: '#62490f',
  controlEdge: '#7a5c17',
  border: '#c48a18',
  accent: '#1b1407',
  accentInk: '#1b1407',
  accentFill: 'rgba(27, 20, 7, 0.13)',
  onAccent: '#ffe6a8',
  button: '#1b1407',
  onButton: '#ffe6a8',
  danger: '#7d2018',
  warning: '#5c3a05',
  warningInk: '#5c3a05',
  goodInk: '#1e4d31',
  countNew: '#17477f',
  countLearn: '#7d2018',
  countDue: '#1e4d31',
  countNewFill: '#e3ebee',
  countLearnFill: '#fbd9c0',
  goodFill: '#e3e8bf',
  dangerFill: '#fbd9c0',
  dangerEdge: '#b8453a',
  warningFill: '#fdeec4',
  violetInk: '#4e2c80',
  violetFill: '#ebe1ef',
  again: '#b8453a',
  good: '#2f7a4c',
  shadow: '#5c3a05',
  cards: cardsLight,
};

const tableDark: Colors = {
  ...dark,
  bg: '#17120a',
  surface: '#2c2416',
  fill: '#3a2f1c',
  ghost: '#3a2f1c',
  raised: '#3a2f1c',
  raisedEdge: '#5b4924',
  text: '#fbf1d9',
  textSecondary: '#c5b48c',
  textBody: '#e3d6b6',
  textTertiary: '#8d7d58',
  textDim: '#a5946b',
  controlEdge: '#8d7d58',
  border: '#43371f',
  accent: '#eeb83e',
  accentInk: '#eeb83e',
  accentFill: 'rgba(238, 184, 62, 0.18)',
  button: '#eeb83e',
  onButton: '#1b1407',
  danger: '#f5a297',
  warning: '#f0b072',
  warningInk: '#f0b072',
  goodInk: '#86d3a1',
  countNew: '#8dbdf5',
  countLearn: '#f5a297',
  countDue: '#86d3a1',
  again: '#b8453a',
  good: '#2f7a4c',
  cards: cardsDark,
};

/** The cream paper of a card on the table, and of the sheet under it: `bg` is the paper, `surface` a box on it. */
const paperLight: Colors = {
  ...light,
  bg: '#fff9ea',
  surface: '#fffdf7',
  fill: '#f6e8c2',
  controlWash: 'rgba(214, 158, 10, 0.25)',
  ghost: '#efdfb4',
  raised: '#fdf0cf',
  raisedEdge: '#d9bf7c',
  text: '#1b1407',
  textSecondary: '#5f5237',
  textBody: '#3f351f',
  textTertiary: '#8d7f5f',
  textDim: '#6b5d3e',
  controlEdge: '#8c7f5c',
  border: '#ead9ad',
  accent: '#7a5a10',
  accentInk: '#6d500d',
  accentFill: 'rgba(238, 184, 62, 0.28)',
  button: '#1b1407',
  onButton: '#ffe6a8',
  danger: '#a63c31',
  warning: '#7f4d0c',
  warningInk: '#7f4d0c',
  goodInk: '#2a6642',
  countNew: '#2560a3',
  countLearn: '#a63c31',
  countDue: '#2a6642',
  again: '#b8453a',
  good: '#2f7a4c',
  toneLow: '#2560a3',
  toneFalling: '#a63c31',
  toneHigh: '#9c4f0c',
  toneRising: '#2a6642',
  // Behind a word in a text: each shows on the paper and on `fill`, the band of the line playing.
  highlight: '#fad4b0',
  spoken: '#f2d791',
  spokenOnLine: 'rgba(238, 170, 30, 0.62)',
  shadow: '#5c3a05',
  cards: cardsLight,
};

const paperDark: Colors = {
  ...dark,
  bg: '#2c2416',
  surface: '#3a2f1c',
  fill: '#43371f',
  controlWash: 'rgba(238, 184, 62, 0.16)',
  ghost: '#4a3d23',
  raised: '#43371f',
  raisedEdge: '#5b4924',
  text: '#fbf1d9',
  textSecondary: '#c5b48c',
  textBody: '#e3d6b6',
  textTertiary: '#978660',
  textDim: '#ae9d74',
  controlEdge: '#978660',
  border: '#4d3f24',
  accent: '#eeb83e',
  accentInk: '#eeb83e',
  accentFill: 'rgba(238, 184, 62, 0.18)',
  button: '#eeb83e',
  onButton: '#1b1407',
  danger: '#f5a297',
  warning: '#f0b072',
  warningInk: '#f0b072',
  goodInk: '#86d3a1',
  countNew: '#8dbdf5',
  countLearn: '#f5a297',
  countDue: '#86d3a1',
  again: '#b8453a',
  good: '#2f7a4c',
  toneLow: '#8dbdf5',
  toneFalling: '#f5a297',
  toneHigh: '#f0b072',
  toneRising: '#86d3a1',
  highlight: '#6a4020',
  nameFill: '#234560',
  spoken: '#5f4a20',
  spokenOnLine: 'rgba(238, 184, 62, 0.35)',
  cards: cardsDark,
};

/** What's on a choice filled in the good or the again color once it's marked (AnswerChoice): white, and a fill for its play button that shows on both. */
const onMark = {
  fill: 'rgba(255, 255, 255, 0.2)',
  controlWash: undefined,
  text: '#ffffff',
  textSecondary: '#ffffff',
  textBody: '#ffffff',
  textTertiary: '#ffffff',
  textDim: '#ffffff',
  border: 'rgba(255, 255, 255, 0.35)',
  accent: '#ffffff',
  accentInk: '#ffffff',
  accentFill: 'rgba(255, 255, 255, 0.2)',
} as const;

/** What's on a book's cover (`BookShape`): white words, a darker well for a pill, and a cream button. */
const onCover = {
  ...onMark,
  fill: 'rgba(0, 0, 0, 0.2)',
  accentFill: 'rgba(0, 0, 0, 0.2)',
  button: '#fff9ea',
  onButton: '#1b1407',
  cards: { ...cardsLight, buttonEdge: 'rgba(0, 0, 0, 0.35)' },
} as const;

const coverLight: Colors = { ...paperLight, ...onCover };
const coverDark: Colors = { ...paperDark, ...onCover };

const markedLight: Colors = { ...paperLight, ...onMark };
const markedDark: Colors = { ...paperDark, ...onMark };

export type Colors = typeof light;

/**
 * What a small button or a pill you press is filled with. On the paper it's see-through, so it still shows as a button
 * inside a box filled with `fill` (a drill's result, a card's note); everywhere else `fill` already does.
 */
export const controlFill = (c: Colors): string => c.controlWash ?? c.fill;

/** One of the tools' colors (`TOOL_SCREENS`): the theme has each as a tile's fill, and in `toolInks` as a symbol's. */
export type ToolColor = keyof Colors['toolInks'];

/**
 * What the screen is drawn as from here down: `plain`, or the card `table`, the `paper` on it, a book's `cover`, and
 * what's on a choice `marked` right or wrong. It is a context `useTheme` reads, so a shared piece (a warning, a deck's row,
 * a card's text) takes the colors of where it's put without knowing where that is. Set it with `OnTable` and
 * `OnPaper` (look.tsx); `cover` is `BookShape`'s own, and `marked` AnswerChoice's.
 */
export type Look = 'plain' | 'table' | 'paper' | 'cover' | 'marked';
export const LookContext = createContext<Look>('plain');

const PALETTES: Record<Look, { light: Colors; dark: Colors }> = {
  plain: { light, dark },
  table: { light: tableLight, dark: tableDark },
  paper: { light: paperLight, dark: paperDark },
  cover: { light: coverLight, dark: coverDark },
  marked: { light: markedLight, dark: markedDark },
};

/** What this is drawn on, for a shared piece whose shape differs there and not only its colors (a `Group` has no box on paper). */
export const useLook = (): Look => useContext(LookContext);

export function useTheme(): Colors {
  const look = useLook();
  return PALETTES[look][useColorScheme() === 'dark' ? 'dark' : 'light'];
}

/**
 * The paper's colors from a screen on the table, for the box of what lies on it that the screen itself colors: its
 * footer, the native search field, the space of an empty list. Off the table, the screen's own.
 */
export function usePaper(): Colors {
  const look = useLook();
  return PALETTES[look === 'table' ? 'paper' : look][useColorScheme() === 'dark' ? 'dark' : 'light'];
}

/** Spacing, doubling-ish from 4. Use these for padding, margin and gap. */
/** The widest the tabs' player is drawn, on an iPad or a Mac. */
export const READABLE_PLAYER = 520;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;

export const radius = { s: 8, m: 12, l: 16, xl: 22, /** A playing card on the table, and the sheet under it. */ card: 28, pill: 999 } as const;

/**
 * Spread into any rounded box. iOS's own corners are continuous curves, not circular arcs; the
 * difference is small and is the first thing that makes a rounded rectangle look hand-made.
 */
export const smooth = { borderCurve: 'continuous' } as const;

/** The thinnest line the screen can draw: a row separator or the edge of a group. */
export const hairline = StyleSheet.hairlineWidth;

/** A raised surface's shadow, from the theme's two shadow tokens. */
/** A verb aspect's color: its chip and its partner on a card's answer, and the right choice once the aspect check is answered. */
export const aspectColor = (c: Colors, aspect: Aspect): string => (aspect === 'perfective' ? c.aspectPerfective : c.aspectImperfective);

/** The tint behind a verb aspect's name (`aspectColor` is the words' color). */
export const aspectFill = (c: Colors, aspect: Aspect): string => (aspect === 'perfective' ? c.aspectPerfectiveFill : c.aspectImperfectiveFill);

export function lift(c: Colors, depth: 'low' | 'high' = 'low') {
  return {
    shadowColor: c.shadow,
    shadowOpacity: c.shadowOpacity * (depth === 'high' ? 1.5 : 1),
    shadowRadius: depth === 'high' ? 18 : 8,
    shadowOffset: { width: 0, height: depth === 'high' ? 6 : 2 },
  } as const;
}

/** How thick a button's bottom edge is on the table. It's drawn outside the button's box, so leave it room underneath. */
export const LEDGE = 5;

/** A large button's corners. On the table it's drawn on a `Backing` (shapes.tsx) with a thick bottom edge (`ledge`), so it looks like something to press. */
export const buttonShape = (c: Colors) => ({ borderRadius: c.cards ? radius.l + 2 : radius.m + 2, ...smooth });

/** A popup's box over the text it's about (a word's meaning, a phrase's explanation). Its shadow is `lift`'s. */
export const popupBox = (c: Colors) => ({
  backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: c.cards ? radius.xl : radius.l, ...smooth,
});

/** Between two rows of buttons at a screen's foot: wider on the table, where the upper one's thick edge takes some of it. */
export const footerGap = (c: Colors) => (c.cards ? space.m : space.s);

/**
 * Text sizes, after iOS's own text styles. Text still grows with the system text size, so a
 * box holding text never gets a fixed height: give it padding or a minHeight instead.
 * Their line boxes are too short for Thai, so text is kit's `Text` and a field kit's `TextInput`, which add the room (`tests/noBareText.test.ts`).
 */
export const type = {
  largeTitle: { fontSize: 34, fontWeight: '700', letterSpacing: 0.4 },
  title: { fontSize: 22, fontWeight: '700' },
  /** What's on Today's card: one or two words, or (`heroLong`) a text's or a drill's whole title. */
  hero: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.6 },
  heroLong: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3 },
  /** A heading on the sheet under the table, a deck's name on it, and that deck's count. */
  sheetTitle: { fontSize: 20, lineHeight: 28, fontWeight: '700' },
  deckName: { fontSize: 19, lineHeight: 26, fontWeight: '700' },
  deckCount: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  /** What's due and new today in a deck, on its own page. */
  figure: { fontSize: 52, lineHeight: 58, fontWeight: '700', letterSpacing: -1 },
  // The sizes below carry iOS's own line heights, so wrapped text isn't set at the font's default leading.
  // A style that spreads one and changes `fontSize` has to set its own `lineHeight` too, or the lines overlap.
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 },
  callout: { fontSize: 16, lineHeight: 21 },
  subhead: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16 },
  /** A small all-caps label over a group or a field on a card. */
  overline: { fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  /** The word or question on a card. */
  cardFront: { fontSize: 34, fontWeight: '600' },
  cardBack: { fontSize: 26, fontWeight: '600' },
  /** Text the learner reads or writes in a sentence-length answer (typed or checked), a size up from the body. */
  reading: { fontSize: 20, lineHeight: 28 },
} as const;

/**
 * A screen's content column on a wide display (iPad): spread into a ScrollView's
 * `contentContainerStyle`. On an iPhone the screen is narrower than this, so nothing changes; on an
 * iPad the rows stop at a readable width, centered, as Review's card already does.
 */
export const readable = { width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' } as const;

/** The smallest a tap target gets, per Apple's guidelines. */
export const MIN_TAP = 44;
