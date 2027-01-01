// Keeping the line being spoken on screen: where to scroll, or null when it's already in view.
// Lines are measured in the scroll view's content, so their `y` and the scroll offset compare; `height` is the
// scroll view's own. It lies under the header (Reader's page), so at the top the offset is 0.
export type Box = { y: number; height: number };

export function scrollTarget(line: Box, scrollY: number, height: number, margin = 16): number | null {
  const fits = line.y >= scrollY && line.y + line.height <= scrollY + height;
  return fits ? null : Math.max(line.y - margin, 0);
}

/**
 * Which way the line lies from what's on screen: 'above' when it starts above the visible top,
 * 'below' otherwise when it runs past the bottom, null when it's fully in view. Drives the
 * "Line 7" button that scrolls back to it, and agrees with `scrollTarget` on what "in view" means.
 */
export function lineSide(line: Box, scrollY: number, height: number): 'above' | 'below' | null {
  if (scrollTarget(line, scrollY, height) === null) return null;
  return line.y < scrollY ? 'above' : 'below';
}

/**
 * Whether the lines scroll on to the next one as it's said: not while a finger or a flick is moving them, and not
 * once the line said before it was scrolled out of view (`side`, where it lies). They stay there until the button
 * goes back to the line (the owner's choice, 1 January 2027, over being pulled back at every new line), or until
 * the audio reaches what's on screen.
 */
export const scrollsOn = (moving: boolean, side: 'above' | 'below' | null): boolean => !moving && side === null;

/**
 * The row to hold still on screen while every row's height changes at once (English shown or hidden): the
 * current one while any of it is in view, else the first that isn't above the view, else the last, with the
 * end of the text on screen. `rows` has nothing for a row that isn't drawn. -1 when none is.
 */
export function heldRow(rows: readonly (Box | undefined)[], current: number, scrollY: number, height: number): number {
  const row = rows[current];
  if (row && row.y + row.height > scrollY && row.y < scrollY + height) return current;
  const first = rows.findIndex((r) => !!r && r.y + r.height > scrollY);
  return first >= 0 ? first : rows.findLastIndex((r) => !!r);
}
