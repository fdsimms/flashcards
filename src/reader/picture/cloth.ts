// The colors anything in a picture can be said to be (things.ts), as they're painted.
import type { Color } from './things';

/** Each color as its own, its shade and its light. */
export const CLOTH: Record<Color, readonly [string, string, string]> = {
  red: ['#dd4b3e', '#b5362c', '#f08f85'], orange: ['#f08a35', '#cb6a1b', '#f9bd86'], yellow: ['#f5c63c', '#d9a21c', '#fbe28f'], green: ['#4fa35a', '#38814a', '#8fcb97'],
  blue: ['#3a62b8', '#294a91', '#86a3e0'], purple: ['#8a5cc4', '#69419f', '#b898e2'], pink: ['#f29ab8', '#d97497', '#fbcfde'], brown: ['#94603a', '#6f452a', '#bf8f69'],
  black: ['#4a4650', '#312e37', '#77727f'], gray: ['#a3a8b0', '#7f858e', '#ccd0d6'], white: ['#fdfaf2', '#dcd5c4', '#ffffff'],
};
