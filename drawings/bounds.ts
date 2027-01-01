import { drawingShapes } from '../src/core/noteIcon';

// What a card's drawing covers of its box, so a picture card (src/tools/pictureCard) can stand it on the ground at a size
// of its own. Only for writing the drawings out (`npm run catalog:cast`): the phone is given the answer.

export interface Bounds { x: number; y: number; width: number; height: number }

/** How finely a curve is followed: closer than a tenth of a unit in the 120 a drawing has. */
const STEPS = 40;
/** An outline is drawn half outside its path. */
const OUTLINE = 1.2;

type Point = [number, number];

/** Points along an arc of `A`, from `a` to `b` (the SVG specification's conversion to a center and angles). */
function arc([x1, y1]: Point, [rx0, ry0, turn, large, sweep, x2, y2]: number[]): Point[] {
  if (!rx0 || !ry0) return [[x2!, y2!]];
  const phi = (turn! * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2!) / 2, dy = (y1 - y2!) / 2, x = cos * dx + sin * dy, y = -sin * dx + cos * dy;
  const grow = Math.max(1, Math.sqrt((x * x) / (rx0 * rx0) + (y * y) / (ry0 * ry0))), rx = rx0 * grow, ry = ry0 * grow;
  const over = Math.max(0, rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x || 1);
  const k = (large === sweep ? -1 : 1) * Math.sqrt(over), cx = (k * rx * y) / ry, cy = (-k * ry * x) / rx;
  const from = Math.atan2((y - cy) / ry, (x - cx) / rx);
  let by = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - from;
  if (sweep && by < 0) by += 2 * Math.PI;
  if (!sweep && by > 0) by -= 2 * Math.PI;
  return Array.from({ length: STEPS }, (_, i): Point => {
    const t = from + (by * (i + 1)) / STEPS, px = rx * Math.cos(t), py = ry * Math.sin(t);
    return [cos * px - sin * py + cx + (x1 + x2!) / 2, sin * px + cos * py + cy + (y1 + y2!) / 2];
  });
}

const TAKES: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Every point a path passes, curves followed closely. A drawing's paths are absolute, and use only these commands (flatten.ts). */
function points(d: string): Point[] {
  const out: Point[] = [];
  let at: Point = [0, 0], start: Point = [0, 0];
  // The last curve's handle, which S and T carry on from, and which kind it was.
  let handle: Point | undefined, last = '';
  for (const [, letter, list] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const takes = TAKES[letter!];
    if (takes === undefined) throw new Error(`A drawing's path uses ${letter}, which isn't measured`);
    if (!takes) { at = start; continue; }
    const numbers = (list!.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    for (let i = 0; i + takes <= numbers.length; i += takes) {
      const n = numbers.slice(i, i + takes);
      if ('CSQT'.includes(letter!)) {
        // Every curve as a cubic: S and T begin with the last curve's handle turned about, and a quadratic's one handle is two.
        const cubic = letter === 'C' || letter === 'S', [x0, y0] = at, [x, y] = n.slice(-2) as Point;
        const on = (cubic ? 'CS' : 'QT').includes(last) && handle ? [2 * x0 - handle[0], 2 * y0 - handle[1]] as Point : at;
        const first = letter === 'S' || letter === 'T' ? on : [n[0]!, n[1]!] as Point;
        const second: Point = letter === 'C' ? [n[2]!, n[3]!] : letter === 'S' ? [n[0]!, n[1]!] : first;
        const toward = (from: number, to: number) => (cubic ? to : from + ((to - from) * 2) / 3);
        const [x1, y1, x2, y2] = [toward(x0, first[0]), toward(y0, first[1]), toward(x, second[0]), toward(y, second[1])];
        const at3 = (t: number, a: number, b: number, c: number, e: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e;
        for (let s = 1; s <= STEPS; s++) out.push([at3(s / STEPS, x0, x1, x2, x), at3(s / STEPS, y0, y1, y2, y)]);
        handle = second;
        at = [x, y];
      } else if (letter === 'A') {
        out.push(...arc(at, n));
        at = [n[5]!, n[6]!];
      } else {
        at = letter === 'H' ? [n[0]!, at[1]] : letter === 'V' ? [at[0], n[0]!] : [n[0]!, n[1]!];
        out.push(at);
        if (letter === 'M' && !i) start = at;
      }
      last = letter!;
    }
  }
  return out;
}

/** What a drawing covers, its outline included, to a tenth of a unit. */
export function boundsOf(drawing: string): Bounds {
  const all = drawingShapes(drawing)!.flatMap((s) => points(s.d));
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), round = (n: number) => Math.round(n * 10) / 10;
  const x = Math.min(...xs) - OUTLINE, y = Math.min(...ys) - OUTLINE;
  return { x: round(x), y: round(y), width: round(Math.max(...xs) + OUTLINE - x), height: round(Math.max(...ys) + OUTLINE - y) };
}
