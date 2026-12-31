// How a picture's drawings are written: flat shapes with one ink outline, as SVG. Only path, ellipse, circle, rect
// and g are used, which react-native-svg draws. Colors are the drawings' own, the same in light and dark.

import { INK } from '../../core/noteIcon';
export { INK };

/** A filled shape with an outline. */
export const P = (d: string, fill: string, width = 2.4) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
/** A filled shape with none: a shade or a light on another. */
export const F = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
export const L = (d: string, color = INK, width = 2) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** An ellipse, outlined unless its width is 0. */
export const E = (cx: number, cy: number, rx: number, ry: number, fill: string, width = 2.4) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${width ? ` stroke="${INK}" stroke-width="${width}"` : ''}/>`;
export const G = (transform: string, body: string) => `<g transform="${transform}">${body}</g>`;
export const R = (x: number, y: number, width: number, height: number, fill: string) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`;
