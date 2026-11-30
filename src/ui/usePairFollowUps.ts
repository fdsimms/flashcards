import { useCallback } from 'react';
import { Alert } from 'react-native';
import { saveNote } from '../anki/noteService';
import { failureText } from '../core/failure';
import { readerLanguageOf } from '../core/leechHint';
import type { Note } from '../core/types';
import type { Language } from '../reader/api';
import { pairFollowUp, type PairFollowUp } from '../reader/mining';
import { useApp } from './AppContext';
import { useNoteQueue } from './useNoteQueue';

type Link = Extract<PairFollowUp, { kind: 'link' }>;

/** Links a partner already in the deck back to the verb just saved (the "Link them" tap is the approval). */
export async function linkPartner(repo: Parameters<typeof saveNote>[0], offer: Link): Promise<void> {
  try {
    await saveNote(repo, { id: offer.note.id, deck: offer.note.deck, model: offer.note.model, fields: offer.fields, tags: offer.tags });
  } catch (e) {
    Alert.alert(`Couldn't link ${offer.partner} to ${offer.word}`, failureText(e, { next: 'Try again from the note.' }));
  }
}

const names = (offers: { partner: string }[]) => offers.map((o) => o.partner).join(', ');

/**
 * After verbs from the note queue are saved (Approve all, or one opened in the editor), makes each aspect
 * pair whole the way Add to deck does for a verb saved from the editor (`pairFollowUp`): one alert offering
 * to queue the partners the deck lacks, so Claude writes them for review, and one offering to link back the
 * partners it has that don't list the verb. Both are the owner's to decline; nothing is added unasked.
 * Waits for the editor or the result to close first, since iOS won't show an alert over a screen that's leaving.
 */
export function usePairFollowUps(): (saved: Note[]) => Promise<void> {
  const { repo, reader } = useApp();
  const queue = useNoteQueue(reader.api);

  return useCallback(async (saved) => {
    let offers: { offer: PairFollowUp; language: Language | undefined }[];
    try {
      const notes = await repo.listNotes();
      offers = saved.flatMap((n) => {
        const offer = n.fields.AspectPartner ? pairFollowUp(n, notes) : null;
        return offer ? [{ offer, language: readerLanguageOf(n) }] : [];
      });
    } catch {
      return; // Only an offer: the verbs themselves are saved.
    }
    // A partner can only be queued for a language Read & Listen writes notes in.
    const adds = offers.flatMap(({ offer, language }) => (offer.kind === 'add' && language ? [{ ...offer, language }] : []));
    const links = offers.flatMap(({ offer }) => (offer.kind === 'link' ? [offer] : []));
    if (!adds.length && !links.length) return;
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (adds.length) {
      await new Promise<void>((resolve) => Alert.alert(
        adds.length === 1 ? `Add ${adds[0].partner}?` : `Add ${adds.length} partner verbs?`,
        adds.length === 1
          ? `${adds[0].partner} is the aspect pair of ${adds[0].target.fields.AspectPartner}. Claude writes its note for you to review.`
          : `${names(adds)} are the aspect pairs of the verbs you just added. Claude writes their notes for you to review.`,
        [
          { text: 'Not now', style: 'cancel', onPress: () => resolve() },
          {
            text: adds.length === 1 ? `Add ${adds[0].partner}` : 'Add them',
            onPress: () => {
              void (async () => {
                for (const a of adds) {
                  try {
                    await queue.add(a.language, a.target.deck, [{ entry: a.partner, meaning: '' }]);
                  } catch (e) {
                    Alert.alert(`Couldn't add ${a.partner} to the queue`, failureText(e, { next: 'Add it again from the verb.' }));
                  }
                }
                resolve();
              })();
            },
          },
        ],
      ));
    }
    if (links.length) {
      Alert.alert(
        links.length === 1 ? `Link ${links[0].partner} to ${links[0].word}?` : `Link ${links.length} verbs to their pairs?`,
        links.length === 1
          ? `${links[0].partner} is in your deck but doesn't list ${links[0].word} as its aspect pair.`
          : `${names(links)} are in your deck but don't list the verbs you just added as their aspect pair.`,
        [{ text: 'Not now', style: 'cancel' }, { text: 'Link them', onPress: () => { for (const l of links) void linkPartner(repo, l); } }],
      );
    }
  }, [repo, queue]);
}
