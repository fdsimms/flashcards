import { widthInEms } from './headwordSize';

/** What a bubble leaves its words, next to its play button: 88% of a page inside the screen's margins, less its padding and the button. Past this width, a page has room to spare. */
const room = (width: number): number => Math.min(width, 600) * 0.88 - 120;

/**
 * Whether a line's words, drawn one by one to be tapped, take more than one row in a bubble that hugs them. Such a bubble
 * is given its full width instead: iOS measures its height before the button has taken its place beside the words, so the
 * last row was left out of it and drawn over what's under it. `fontSize` is the size once iOS's Text size has grown it.
 */
export const needsFullWidth = (line: string, fontSize: number, width: number): boolean => widthInEms(line) * fontSize > room(width);
