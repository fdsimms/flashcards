/**
 * "Read & Listen" is what the code and docs call the part of the server that writes texts. No screen
 * has the name, so a message with it sends people looking for something that isn't there: it says
 * "your server" instead, from `src/core/serverCopy.ts` where the wording is there already. "Read and
 * listen" in lowercase is the ordinary words (a book chapter's button).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const NAME = /Read (&|&amp;|and) Listen/;

const sources = (dir: string, ext: RegExp) => readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).filter((f) => ext.test(f)).map((f) => join(ROOT, dir, f));

/** The lines of `text` with the name in a string, a template or JSX text; one in a comment is fine. */
function shown(text: string, file = 'a.tsx'): number[] {
  if (!NAME.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const lines: number[] = [];
  const visit = (node: ts.Node) => {
    const said = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node) || ts.isJsxText(node);
    if (said && NAME.test(node.text)) lines.push(source.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

describe("the server's old name", () => {
  it('is found where it would show, and not in a comment', () => {
    expect(shown("const a = 'Turn on Read & Listen.';")).toEqual([1]);
    expect(shown('const a = (n: number) => `${n} to send to Read & Listen`;')).toEqual([1]);
    expect(shown('const a = <Help>Uses Read &amp; Listen.</Help>;')).toEqual([1]);
    expect(shown("// Read & Listen's server\nconst a = 'Read and listen';")).toEqual([]);
  });

  it('is in nothing the app shows', () => {
    const files = sources('src', /\.tsx?$/);
    expect(files.some((f) => f.endsWith('ReadSettings.tsx'))).toBe(true);
    expect(files.flatMap((f) => shown(readFileSync(f, 'utf8'), f).map((line) => `${relative(ROOT, f)}:${line}`))).toEqual([]);
  });

  it("is in nothing the share sheet, the lock screen or the server's refusals show", () => {
    const swift = ['targets', 'modules'].flatMap((d) => sources(d, /\.swift$/)).flatMap((f) =>
      readFileSync(f, 'utf8').split('\n').flatMap((line, i) => (new RegExp(`"[^"]*${NAME.source}`).test(line.replace(/(^|\s)\/\/.*$/, '')) ? [`${relative(ROOT, f)}:${i + 1}`] : [])));
    const refusals = sources('server/reader/src', /\.py$/).filter((f) => new RegExp(`HTTPException\\([^)]*${NAME.source}`).test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
    expect([...swift, ...refusals]).toEqual([]);
  });
});
