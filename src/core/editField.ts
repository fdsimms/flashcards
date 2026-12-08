import { hasMarks } from './formatting';
import { htmlToText, textToHtml } from './html';
import { editTextToField, fieldToEditText } from './noteEditing';

/** The note fields a card lets you edit in place: what you wrote about the word, not what the word is. */
export type EditableField = 'Mnemonic' | 'Notes';

/**
 * The note's fields with `name` set to `text`. Text equal to what the card already shows changes nothing
 * (the field keeps its markup); a blank text clears the field, so its block leaves the card.
 */
export function withFieldText(fields: Record<string, string>, name: EditableField, text: string): Record<string, string> {
  const next = text.trim();
  // A field with bold, italic or underline is edited as its markup (what the card's box starts with), so saving keeps the tags.
  if (hasMarks(fields[name] ?? '')) {
    if (next === fieldToEditText(fields[name]).trim()) return fields;
    return { ...fields, [name]: editTextToField(next) };
  }
  if (next === htmlToText(fields[name] ?? '')) return fields;
  return { ...fields, [name]: textToHtml(next) };
}
