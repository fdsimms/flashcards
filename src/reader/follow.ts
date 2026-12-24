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
