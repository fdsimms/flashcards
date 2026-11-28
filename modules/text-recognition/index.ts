import { requireOptionalNativeModule } from 'expo';
import type { TextBox } from '../../src/reader/photoText';

const mod = requireOptionalNativeModule<{
  supportedLanguages(): Promise<string[]>;
  recognize(uri: string, languages: string[]): Promise<TextBox[]>;
}>('TextRecognition');

/**
 * The languages this iPhone can read in a photo, as Vision names them ("th-TH", "ja-JP", "zh-Hans").
 * Null in a build made before this module was added.
 */
export async function photoLanguages(): Promise<string[] | null> {
  if (!mod) return null;
  return mod.supportedLanguages();
}

/**
 * The text in a photo on the phone, each piece with its box (src/reader/photoText.ts puts them in
 * reading order). `languages` are Vision's names, best first. Null in a build made before this module
 * was added; throws when the file can't be read.
 */
export async function recognizeText(uri: string, languages: string[]): Promise<TextBox[] | null> {
  if (!mod) return null;
  return mod.recognize(uri, languages);
}
