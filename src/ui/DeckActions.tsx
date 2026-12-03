import { useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { ActionSheetIOS, Alert } from 'react-native';
import { deckDeletionPreview, DeckRefused, moveDeck, renameDeck } from '../anki/deckService';
import { deleteDeckRecorded, setCardStatesRecorded } from '../anki/changeUndo';
import { emptyFilteredDeckRecorded, rebuildFilteredDeckRecorded } from '../anki/optionsUndo';
import { canPackageDeck, refreshFromKeptCollection } from '../anki/transfer';
import { deckDeletionWarning } from '../core/deckNames';
import { deckSuspension, deckSuspensionWarning } from '../core/deckSuspension';
import { reviewWrites } from '../core/writeQueue';
import type { DeckMove } from '../core/deckOrder';
import { isInDeck } from '../core/deckTree';
import { useApp } from './AppContext';
import type { DeckAction } from './DeckList';
import { shareDeckNotes, shareDeckPackage } from './exportDeck';
import { haptic } from './haptics';
import { failureText, NOT_IN_ANKI } from '../core/failure';

/**
 * Making, renaming, moving and deleting decks from the deck list (src/anki/deckService.ts): "New
 * deck" in the toolbar (a sheet of its own, NewDeck.tsx), a menu on each deck's row (Deck counts, Suspend all and Unsuspend all included), and dragging a row (DeckDrag.tsx). A new name is asked for in the system's text prompt;
 * a name that's refused (taken, empty, inside the deck itself) asks again, saying why.
 */
export function useDeckActions(onOptions: (deck: string) => void) {
  const { repo, decks, refresh, openNoteEditor, collapse, undo } = useApp();
  const router = useRouter();
  // One change at a time: a second tap while one is being written does nothing.
  const busy = useRef(false);

  const run = useCallback(async (failed: string, work: () => Promise<unknown>, askAgain?: (problem: string) => void) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
      haptic.success();
    } catch (e) {
      if (e instanceof DeckRefused && askAgain) askAgain(e.message);
      else Alert.alert(failed, failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      await refresh();
    }
  }, [refresh]);

  // After a change in Anki's collection, Franki reads its decks from it again.
  const fromAnki = useCallback(() => refreshFromKeptCollection(repo), [repo]);

  // New deck is a sheet of its own (NewDeck.tsx): a name, and the language its notes are in.
  const create = useCallback(() => { router.push('/deck-new'); }, [router]);

  const rename = useCallback((deck: string, problem?: string, typed = deck) => {
    Alert.prompt(`Rename "${deck}"`, problem ?? 'Its subdecks move with it. To put it inside another deck, use "::".', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Rename', isPreferred: true,
        onPress: (value?: string) => run("Couldn't rename the deck", () => renameDeck(repo, deck, value ?? '', fromAnki), (p) => rename(deck, p, value ?? '')),
      },
    ], 'plain-text', typed);
  }, [repo, run, fromAnki]);

  const remove = useCallback(async (deck: string) => {
    let preview;
    try {
      preview = await deckDeletionPreview(repo, deck);
    } catch (e) {
      Alert.alert("Couldn't delete the deck", failureText(e, { next: 'Try again.' }));
      return;
    }
    const subdecks = decks.filter((r) => r.deck !== deck && isInDeck(r.deck, deck)).length;
    Alert.alert(`Delete "${deck}"?`, deckDeletionWarning(preview, subdecks), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: () => run("Couldn't delete the deck", async () => {
          const { change } = await deleteDeckRecorded(repo, deck, preview.cards, fromAnki);
          undo.record(change, { strip: true });
        }),
      },
    ]);
  }, [repo, decks, run, fromAnki, undo.record]);

  /** Suspends or unsuspends every card of a deck and its subdecks, after saying how many and which subdecks. */
  const setSuspended = useCallback(async (deck: string, suspend: boolean) => {
    const verb = suspend ? 'Suspend' : 'Unsuspend';
    let plan;
    let dayStartsAtHour;
    try {
      // After the answers Review has shown but not yet written (src/core/writeQueue.ts).
      await reviewWrites.idle();
      const [notes, cards, settings] = await Promise.all([repo.listNotes(), repo.listCards(), repo.collectionSettings()]);
      plan = deckSuspension(notes, cards, deck, suspend);
      dayStartsAtHour = settings.dayStartsAtHour;
    } catch (e) {
      Alert.alert(`Couldn't ${verb.toLowerCase()} the cards`, failureText(e, { next: 'Try again.' }));
      return;
    }
    if (!plan.cards.length) {
      Alert.alert(suspend ? 'Nothing to suspend' : 'Nothing to unsuspend', `Every card in "${deck}" and its subdecks is already ${suspend ? 'suspended' : 'unsuspended'}.`);
      return;
    }
    const targets = plan.cards;
    Alert.alert(`${verb} all cards in "${deck}"?`, deckSuspensionWarning(plan, suspend), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: verb, style: suspend ? 'destructive' : 'default',
        onPress: () => run(`Couldn't ${verb.toLowerCase()} the cards`, async () => {
          const count = `${targets.length.toLocaleString('en-US')} ${targets.length === 1 ? 'card' : 'cards'}`;
          const { result: { ankiError }, change } = await setCardStatesRecorded(repo, targets, (s) => ({ ...s, suspended: suspend }), {
            now: new Date(), dayStartsAtHour, label: `${verb} all`, summary: `${suspend ? 'Suspended' : 'Unsuspended'} ${count} in "${deck}".`,
          });
          undo.record(change, { strip: true });
          if (ankiError) Alert.alert("Couldn't save this change for Anki", failureText(ankiError, { next: NOT_IN_ANKI }));
        }),
      },
    ]);
  }, [repo, run, undo.record]);

  /** A deck dragged to a new place. Dropped into a collapsed deck, that deck opens to show it there. */
  const move = useCallback((m: DeckMove) => {
    run("Couldn't move the deck", async () => {
      await moveDeck(repo, m, fromAnki);
      if (m.parent !== null && collapse.collapsed.has(m.parent)) collapse.toggle(m.parent);
    });
  }, [repo, run, fromAnki, collapse]);

  const isFiltered = useCallback((deck: string) => !!decks.find((r) => r.deck === deck)?.filtered, [decks]);

  /** A filtered deck gathered again, or its cards sent home; said when Rebuild found nothing. */
  const rebuild = useCallback((deck: string) => run("Couldn't rebuild the filtered deck", async () => {
    const { result: count, change } = await rebuildFilteredDeckRecorded(repo, deck, fromAnki);
    undo.record(change, { strip: true });
    if (count === 0) Alert.alert('No cards match', `"${deck}" is empty: no cards match its searches now. Change them in its options, or rebuild it later.`);
  }), [repo, run, fromAnki, undo.record]);
  const empty = useCallback((deck: string) => run("Couldn't empty the filtered deck", async () => {
    const { change } = await emptyFilteredDeckRecorded(repo, deck, fromAnki);
    undo.record(change, { strip: true });
  }), [repo, run, fromAnki, undo.record]);

  /**
   * Export: a deck in the Anki collection can go as a deck package, with or without its study history,
   * or as text; any other deck only as text (exportDeck.ts), so the sheet offers only what works.
   */
  const exportDeck = useCallback(async (deck: string) => {
    const failed = (e: unknown) => Alert.alert("Couldn't export the deck", failureText(e, { next: 'Try again.' }));
    const text = () => { shareDeckNotes(repo, deck).catch(failed); };
    if (!(await canPackageDeck(repo, deck).catch(() => false))) { text(); return; }
    ActionSheetIOS.showActionSheetWithOptions({
      title: `Export "${deck}"`,
      message: 'Images and sounds go with a package.',
      options: ['Anki deck package', 'Package without study history', 'Notes as text', 'Cancel'],
      cancelButtonIndex: 3,
    }, (i) => {
      if (i === 0 || i === 1) shareDeckPackage(repo, deck, i === 0).catch(failed);
      if (i === 2) text();
    });
  }, [repo]);

  /** One thing done to a deck, from the long-press menu or the ⋯ sheet. */
  const act = useCallback((deck: string, action: DeckAction) => {
    if (action === 'rebuild') rebuild(deck);
    if (action === 'empty') empty(deck);
    // A filtered deck's options are its searches (FilteredDeckEditor.tsx).
    if (action === 'options' && isFiltered(deck)) { router.push({ pathname: '/filtered-deck', params: { deck } }); return; }
    if (action === 'overview') router.push({ pathname: '/deck-overview', params: { deck } });
    if (action === 'quick') router.push({ pathname: '/quick-add', params: { deck } });
    // The note editor starts in this deck, which may have no notes yet (one just made).
    if (action === 'note') openNoteEditor({ deck }, (result) => {
      if (!result) return;
      // The editor put the note on Undo already; the strip shows it here.
      if ('change' in result && result.change) undo.show(result.change);
      refresh();
    });
    if (action === 'rename') rename(deck);
    if (action === 'options') onOptions(deck);
    if (action === 'export') exportDeck(deck);
    if (action === 'counts') router.push({ pathname: '/deck-counts', params: { deck } });
    if (action === 'suspend') setSuspended(deck, true);
    if (action === 'unsuspend') setSuspended(deck, false);
    if (action === 'delete') remove(deck);
  }, [router, openNoteEditor, refresh, rename, onOptions, remove, setSuspended, repo, rebuild, empty, isFiltered, undo.show, exportDeck]);

  /** The sheet the ⋯ button on a deck's row opens: the same choices as the long-press menu. */
  const menu = useCallback((deck: string) => {
    haptic.tap();
    if (isFiltered(deck)) {
      const filteredOptions = ['Overview', 'Rebuild', 'Empty', 'Options', 'Rename', 'Delete', 'Cancel'];
      const filteredActions: DeckAction[] = ['overview', 'rebuild', 'empty', 'options', 'rename', 'delete'];
      ActionSheetIOS.showActionSheetWithOptions({ title: deck, options: filteredOptions, cancelButtonIndex: 6, destructiveButtonIndex: 5 }, (i) => {
        if (i < filteredActions.length) act(deck, filteredActions[i]);
      });
      return;
    }
    const options = ['Overview', 'Quick add', 'Add note', 'Rename', 'Deck options', 'Export', 'Deck counts', 'Suspend all', 'Unsuspend all', 'Delete', 'Cancel'];
    const actions: DeckAction[] = ['overview', 'quick', 'note', 'rename', 'options', 'export', 'counts', 'suspend', 'unsuspend', 'delete'];
    ActionSheetIOS.showActionSheetWithOptions({ title: deck, options, cancelButtonIndex: 10, destructiveButtonIndex: 9 }, (i) => {
      if (i < actions.length) act(deck, actions[i]);
    });
  }, [act, isFiltered]);

  return { create: () => create(), menu, act, move };
}
