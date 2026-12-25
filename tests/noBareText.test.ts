/**
 * Screens draw text with kit's `Text` and `TextInput` (`src/ui/kit.tsx`), never react-native's. Most
 * `type.*` sizes set no line height or iOS's own, which clips Thai's tone marks, lower vowels and ฎ/ฏ
 * tails, and kit's give Thai the room it needs wherever a deck word turns up or is typed. Fixed one
 * screen at a time, it kept coming back on the next screen.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const UI = join(ROOT, 'src', 'ui');
const APP = join(ROOT, 'src', 'app');
// `Text` among a value import's names from react-native (`Text as Label` too; `TextInput` and `type TextStyle` aren't it).
const BARE_TEXT = /import\s*\{[^}]*(?<![\w.]|type\s)Text(?![\w])[^}]*\}\s*from\s*'react-native'/;
// The same for `TextInput` (`type TextInputInstance` and `type TextInputProps` aren't it).
const BARE_INPUT = /import\s*\{[^}]*(?<![\w.]|type\s)TextInput(?![\w])[^}]*\}\s*from\s*'react-native'/;
// kit's `Text` is what draws react-native's, and `GhostText` is what it hands its words to while a screen loads, the room for Thai already in their style.
const DRAWS_TEXT = ['src/ui/kit.tsx', 'src/ui/Ghost.tsx'];
// Comments may quote such an import (AppFont.tsx explains its patch with one).
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('text in screens', () => {
  const files = [UI, APP].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f)));
  const rel = (f: string) => relative(ROOT, f).split('\\').join('/');

  it('scans the screens', () => {
    expect(files.length).toBeGreaterThan(5);
    expect(files.some((f) => rel(f) === 'src/ui/tools/TimeTool.tsx')).toBe(true);
  });

  it('matches what it is meant to catch', () => {
    expect(BARE_TEXT.test("import { ScrollView, Text, View } from 'react-native';")).toBe(true);
    expect(BARE_TEXT.test("import {\n  Text,\n  View,\n} from 'react-native';")).toBe(true);
    expect(BARE_TEXT.test("import { Text as Label } from 'react-native';")).toBe(true);
    expect(BARE_TEXT.test("import { TextInput, View, type TextStyle } from 'react-native';")).toBe(false);
    expect(BARE_TEXT.test("import { type Text } from 'react-native';")).toBe(false);
    expect(BARE_TEXT.test("import { Button, Text } from './kit';")).toBe(false);
    expect(BARE_INPUT.test("import { ScrollView, TextInput, View } from 'react-native';")).toBe(true);
    expect(BARE_INPUT.test("import {\n  TextInput as Input,\n} from 'react-native';")).toBe(true);
    expect(BARE_INPUT.test("import { View, type TextInputInstance, type TextInputProps } from 'react-native';")).toBe(false);
    expect(BARE_INPUT.test("import { Text, TextInput } from './kit';")).toBe(false);
  });

  it("imports Text from kit, not react-native, so Thai isn't clipped", () => {
    const hits = files.map(rel).filter((f) => !DRAWS_TEXT.includes(f) && BARE_TEXT.test(code(readFileSync(join(ROOT, f), 'utf8'))));
    expect(hits, "Import Text from src/ui/kit.tsx instead: it gives Thai the taller line a type.* style doesn't, so tone marks and lower vowels aren't clipped").toEqual([]);
  });

  it("imports TextInput from kit, not react-native, so typed Thai isn't clipped", () => {
    const hits = files.map(rel).filter((f) => f !== 'src/ui/kit.tsx' && BARE_INPUT.test(code(readFileSync(join(ROOT, f), 'utf8'))));
    expect(hits, "Import TextInput from src/ui/kit.tsx instead: it gives typed Thai the room a type.* style doesn't, and takes keyboardLanguage for the field's keyboard").toEqual([]);
  });
});
