import { readFileSync } from 'node:fs';

/** Reads a font file far enough to say which letters it places a combining accent on, for one script: its character map, and its GPOS "mark" lookups (mark to base). */
export function placesAccent(path: string, accent: number, script: string): (letter: string) => boolean {
  const file = readFileSync(path);
  const u16 = (at: number) => file.readUInt16BE(at);
  const u32 = (at: number) => file.readUInt32BE(at);
  const list = (at: number, count: number, size = 2) => Array.from({ length: count }, (_, i) => at + i * size);
  const tables = new Map(list(12, u16(4), 16).map((at) => [file.toString('latin1', at, at + 4), u32(at + 8)]));

  const cmap = tables.get('cmap')!;
  const maps = list(cmap + 4, u16(cmap + 2), 8).map((at) => cmap + u32(at + 4)).filter((at) => u16(at) === 4);
  /** A character's glyph, by the format 4 table every one of these fonts has. */
  const glyph = (code: number): number => {
    const at = maps[0];
    const size = u16(at + 6);
    const [ends, starts, deltas, offsets] = [at + 14, at + 16 + size, at + 16 + 2 * size, at + 16 + 3 * size];
    for (let i = 0; i < size; i += 2) {
      if (code > u16(ends + i)) continue;
      if (code < u16(starts + i)) return 0;
      const offset = u16(offsets + i);
      const found = offset ? u16(offsets + i + offset + 2 * (code - u16(starts + i))) : code;
      return found ? (found + u16(deltas + i)) & 0xffff : 0;
    }
    return 0;
  };
  /** A glyph's place in a coverage table, or -1. */
  const covered = (at: number, wanted: number): number => {
    if (u16(at) === 1) return list(at + 4, u16(at + 2)).findIndex((g) => u16(g) === wanted);
    const range = list(at + 4, u16(at + 2), 6).find((r) => wanted >= u16(r) && wanted <= u16(r + 2));
    return range === undefined ? -1 : u16(range + 4) + wanted - u16(range);
  };

  const gpos = tables.get('GPOS')!;
  const [scripts, features, lookups] = [4, 6, 8].map((at) => gpos + u16(gpos + at));
  const tagged = (at: number) => list(at + 2, u16(at), 6).map((r) => ({ tag: file.toString('latin1', r, r + 4), at: at + u16(r + 4) }));
  // The script's own features, or the default's where the font names no such script, as a phone reads them.
  const own = tagged(scripts).find((s) => s.tag === script) ?? tagged(scripts).find((s) => s.tag === 'DFLT') ?? tagged(scripts).find((s) => s.tag === 'latn');
  const system = own ? own.at + u16(own.at) : 0;
  const used = own ? list(system + 6, u16(system + 4)).map((f) => tagged(features)[u16(f)]).filter((f) => f.tag === 'mark') : [];
  const placing = used.flatMap((f) => list(f.at + 4, u16(f.at + 2)).map((l) => lookups + u16(lookups + 2 + 2 * u16(l)))).flatMap((lookup) =>
    list(lookup + 6, u16(lookup + 4)).map((s) => lookup + u16(s)).flatMap((sub) => {
      const type = u16(lookup);
      if (type === 9) return u16(sub + 2) === 4 ? [sub + u32(sub + 4)] : [];
      return type === 4 ? [sub] : [];
    }));

  const mark = glyph(accent);
  return (letter) => {
    const base = glyph(letter.codePointAt(0)!);
    return !!mark && !!base && placing.some((sub) => {
      const [m, b] = [covered(sub + u16(sub + 2), mark), covered(sub + u16(sub + 4), base)];
      if (m < 0 || b < 0) return false;
      const [classes, marks, bases] = [u16(sub + 6), sub + u16(sub + 8), sub + u16(sub + 10)];
      return u16(bases + 2 + 2 * (b * classes + u16(marks + 2 + 4 * m))) !== 0;
    });
  };
}
