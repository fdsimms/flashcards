// Turns a drawing written with ink.ts (groups, ellipses, rectangles) into the shapes a note keeps (src/core/noteIcon.ts):
// every path in the 120 by 120 box's own coordinates, with nothing left to move, turn or scale. Throws on what a note
// can't hold, so a drawing never loses a part without saying so.
import { INK, SHAPES_BOX } from '../src/core/noteIcon';

/** a, b, c, d, e, f, as in SVG's matrix(). */
type Matrix = readonly [number, number, number, number, number, number];

const times = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix =>
  [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];

function matrixOf(transform: string): Matrix {
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  for (const [, name, list] of transform.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [x = 0, y] = list!.split(/[\s,]+/).filter(Boolean).map(Number);
    if (name === 'translate') m = times(m, [1, 0, 0, 1, x, y ?? 0]);
    else if (name === 'scale') m = times(m, [x, 0, 0, y ?? x, 0, 0]);
    else if (name === 'rotate') { const r = (x * Math.PI) / 180; m = times(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); }
    else throw new Error(`A drawing can't use ${name}().`);
  }
  return m;
}

/** How much a matrix enlarges: the same both ways, or an arc and an outline would come out wrong. */
function scaleOf([a, b, c, d]: Matrix): number {
  const across = Math.hypot(a, b), down = Math.hypot(c, d);
  if (Math.abs(across - down) > 0.001) throw new Error('A drawing is only scaled the same amount both ways.');
  return across;
}

const short = (n: number) => String(Math.round(n * 10) / 10 || 0);
const COUNT: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** `d` with every point where `m` puts it. */
export function placed(d: string, m: Matrix): string {
  const [a, b, c, e, tx, ty] = m;
  const at = (x: number, y: number) => `${short(a * x + c * y + tx)},${short(b * x + e * y + ty)}`;
  const turned = Math.abs(b) > 1e-9 || Math.abs(c) > 1e-9;
  let out = '', x = 0, y = 0, startX = 0, startY = 0, last = '';
  for (const [, letter, list] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const command = letter!.toUpperCase(), rel = letter !== command;
    const numbers = (list!.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const n = COUNT[command];
    if (n === undefined || (n ? !numbers.length || numbers.length % n : numbers.length)) throw new Error(`Can't read "${letter}${list}".`);
    if (command === 'Z') { out += 'Z'; x = startX; y = startY; last = 'Z'; continue; }
    for (let i = 0; i < numbers.length; i += n) {
      const v = numbers.slice(i, i + n);
      // More pairs after a move are lines.
      let name = command === 'M' && i ? 'L' : command;
      let points: string;
      if (name === 'H' || name === 'V') {
        const nx = name === 'H' ? v[0]! + (rel ? x : 0) : x, ny = name === 'V' ? v[0]! + (rel ? y : 0) : y;
        x = nx; y = ny;
        if (turned) { name = 'L'; points = at(x, y); } else points = name === 'H' ? short(a * x + tx) : short(e * y + ty);
      } else if (name === 'A') {
        const s = scaleOf(m), turn = (v[2]! * Math.PI) / 180, flips = a * e - b * c < 0;
        const angle = v[0] === v[1] ? 0 : (Math.atan2(b * Math.cos(turn) + e * Math.sin(turn), a * Math.cos(turn) + c * Math.sin(turn)) * 180) / Math.PI;
        x = v[5]! + (rel ? x : 0); y = v[6]! + (rel ? y : 0);
        points = `${short(v[0]! * s)} ${short(v[1]! * s)} ${short(angle)} ${v[3]} ${flips ? 1 - v[4]! : v[4]} ${at(x, y)}`;
      } else {
        const pairs: string[] = [];
        for (let j = 0; j < v.length; j += 2) pairs.push(at(v[j]! + (rel ? x : 0), v[j + 1]! + (rel ? y : 0)));
        x = v[n - 2]! + (rel ? x : 0); y = v[n - 1]! + (rel ? y : 0);
        points = pairs.join(' ');
      }
      if (name === 'M') { startX = x; startY = y; }
      out += (name === last && name !== 'M' ? ' ' : name) + points;
      last = name;
    }
  }
  return out;
}

const ovalPath = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx},${cy} A${rx} ${ry} 0 1 1 ${cx + rx},${cy} A${rx} ${ry} 0 1 1 ${cx - rx},${cy}Z`;

/** `#aabbcc` as `#abc`, which is the same color. */
const color = (hex: string) => { const s = hex.toLowerCase(); return /^#(.)\1(.)\2(.)\3$/.test(s) ? `#${s[1]}${s[3]}${s[5]}` : s; };

/** `svg`, from ink.ts, as the value an Icon field keeps. `left` and `top` are the box's corner in the drawing's coordinates. */
export function flatten(svg: string, left: number, top: number): string {
  const shapes: string[] = [];
  const stack: Matrix[] = [[1, 0, 0, 1, -left, -top]];
  let read = 0;
  for (const tag of svg.matchAll(/<(\/?)(\w+)([^>]*?)\/?>/g)) {
    if (svg.slice(read, tag.index).trim()) throw new Error(`A drawing has only shapes: "${svg.slice(read, tag.index)}".`);
    read = tag.index + tag[0].length;
    const [, closes, name, list] = tag;
    if (closes) { stack.pop(); continue; }
    const at: Record<string, string> = Object.fromEntries([...list!.matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1]!, x[2]!]));
    const m = stack[stack.length - 1]!;
    if (name === 'g') { stack.push(times(m, matrixOf(at.transform ?? ''))); continue; }
    if (at.opacity || at.transform) throw new Error('Only a group can be moved, and nothing can be see-through.');
    const num = (key: string) => Number(at[key] ?? 0);
    const d = name === 'path' ? at.d! : name === 'ellipse' ? ovalPath(num('cx'), num('cy'), num('rx'), num('ry')) : name === 'circle' ? ovalPath(num('cx'), num('cy'), num('r'), num('r'))
      : name === 'rect' ? `M${num('x')},${num('y')} h${num('width')} v${num('height')} h${-num('width')}Z` : undefined;
    if (!d) throw new Error(`A drawing can't use <${name}>.`);
    const width = at.stroke && at.stroke !== 'none' ? short(Number(at['stroke-width'] ?? 1) * scaleOf(m)) : '';
    const fill = at.fill && at.fill !== 'none' ? color(at.fill) : '';
    if (!fill && !width) continue;
    shapes.push(`${fill}${width ? `~${width}${color(at.stroke!) === INK ? '' : color(at.stroke!)}` : ''} ${placed(d, m)}`);
  }
  if (stack.length !== 1) throw new Error('A group is never closed.');
  return shapes.join('|');
}

/** A drawing stands on 0,0, with the box this far to its left and above it. */
export const flat = (svg: string): string => flatten(svg, -SHAPES_BOX / 2, -112);
