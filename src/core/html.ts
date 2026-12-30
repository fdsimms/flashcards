const NAMED: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * HTML's character references as text: the named ones Anki's editor writes, and any numeric one
 * (`&#39;`, `&#x27;`, which Anki's CSV import writes for an apostrophe in a plain-text file).
 */
export function decodeEntities(s: string): string {
  return s.replace(/&(?:(nbsp|amp|lt|gt|quot|apos)|#(\d+)|#[xX]([0-9a-fA-F]+));/g, (m, name?: string, dec?: string, hex?: string) => {
    if (name) return NAMED[name];
    const code = dec !== undefined ? Number(dec) : parseInt(hex!, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });
}

/** Plain text as an Anki field holds it: escaped, with each line break a `<br>` (the inverse of `htmlToText` for text with no markup). */
export function textToHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

/** Anki fields are HTML. Reduce to readable plain text, keeping line breaks. */
export function htmlToText(html: string): string {
  return html
    // A script's or style's contents are code, not text a person reads (an Anki template can carry both).
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[sound:[^\]]*\]/g, '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|tr)>/gi, '\n')
    .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol\s*>/gi, (_m, items: string) => {
      // A numbered list keeps its numbers (a Meaning's numbered senses are read from them, senseMarks.ts).
      let n = 0;
      return items.replace(/<li[^>]*>/gi, () => `${++n}. `);
    })
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&[^;\s]+;/g, decodeEntities)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A field's text on one line, for a row in a list. */
export function htmlToLine(html: string): string {
  return htmlToText(html).replace(/\s+/g, ' ').trim();
}

/** The media files a field's [sound:...] tags name, in order. */
export function soundFiles(field: string | undefined): string[] {
  return [...(field ?? '').matchAll(/\[sound:([^\]]+)\]/g)].map((m) => m[1].trim()).filter(Boolean);
}
