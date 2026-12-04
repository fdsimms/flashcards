/**
 * Naming presets on the Presets page (DeckPresets.tsx): what's refused, and how a preset's decks are
 * counted. Names are compared ignoring case, as Anki's collation compares them.
 */

/** Why `name` can't be used for a preset (`except`: the one being renamed), or undefined when it can. */
export function presetNameProblem(name: string, presets: { id: number; name: string }[], except?: number): string | undefined {
  const t = name.trim();
  if (!t) return 'Enter a name for the preset.';
  const taken = presets.find((p) => p.id !== except && p.name.trim().toLowerCase() === t.toLowerCase());
  return taken ? `A preset called "${taken.name}" already exists.` : undefined;
}

/** "No decks", "1 deck", "3 decks": under a preset's name. */
export const deckCount = (n: number) => (n === 0 ? 'No decks' : n === 1 ? '1 deck' : `${n} decks`);

/** The line under the Preset row on Anki options: who else a change reaches. */
export function presetShareLine(decks: number): string {
  return decks <= 1 ? 'Only this deck uses it.' : `Used by ${deckCount(decks)}, including this one. Changes here apply to all of them.`;
}

/**
 * What Remove asks before removing a preset: its decks move to Default, and the change reaches the other
 * devices only by replacing their collection, since it changes the collection's schema, as in Anki.
 */
export function removeQuestion(name: string, decks: number): { title: string; message: string } {
  const moved = decks === 0 ? '' : `${decks === 1 ? 'Its deck' : `Its ${decks} decks`} will use Default. `;
  return {
    title: `Remove "${name}"?`,
    message: `${moved}Your other devices can only get this by replacing their collection: sync them first, then sync here and choose Upload Franki's, then download on each of them. This can't be undone.`,
  };
}

/**
 * What choosing another preset (or making one, using one for subdecks, removing one) asks when it would
 * work out `count` review cards' memory states again: Anki's "Reschedule cards on change", asked once.
 */
export function moveRescheduleQuestion(count: number): { title: string; message: string } {
  const one = count === 1;
  return {
    title: `Reschedule ${count} ${one ? 'card' : 'cards'}?`,
    message: `The new preset's weights or retention apply to ${one ? 'this card' : 'these cards'}. Reschedule moves ${one ? 'its due date' : 'their due dates'} to match, as Anki's "Reschedule cards on change" does. If you keep ${one ? 'its date' : 'their dates'}, ${one ? 'it follows' : 'each card follows'} the new preset from its next review.`,
  };
}
