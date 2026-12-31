const TAGS = new Set(['svg', 'g', 'path', 'ellipse', 'circle', 'rect']);

/** The tags still open at a drawing's end, and any that react-native-svg isn't asked to draw: empty when it can be drawn. */
export function drawingProblems(xml: string): string[] {
  const open: string[] = [], bad: string[] = [];
  for (const [, close, tag, self] of xml.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (!TAGS.has(tag!)) bad.push(tag!);
    if (close) { if (open.pop() !== tag) bad.push(`</${tag}>`); } else if (!self) open.push(tag!);
  }
  if (/NaN|undefined|\[object/.test(xml)) bad.push('a value that is not a number');
  return [...bad, ...open];
}
