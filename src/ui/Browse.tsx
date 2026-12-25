import { Stack, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, ScrollView, useWindowDimensions, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';
import type { NoteStore } from '../anki/noteService';
import { deleteNotesRecorded } from '../anki/changeUndo';
import { browseProblem, parseSearch, readsAnswers } from '../core/ankiSearch';
import { DAY_STARTS_AT_HOUR } from '../core/config';
import { cardHomeDeck } from '../core/deckTree';
import { browseSearch } from '../core/filteredDeck';
import { ghostWords, nothing } from '../core/ghost';
import { retrievability } from '../core/order';
import { paramsForDeck } from '../core/scheduler';
import { answersFrom } from '../core/stats';
import type { AnkiLink } from '../db/ankiLink';
import { failureText } from '../core/failure';
import { deckChipRows, deleteNotesWarning, deleteNoteWarning, matchesNoteFilter, NOTE_FILTERS, noteDeckLabel, notePreview, notesStillThere, searchNotes, type NoteFilter } from '../core/noteEditing';
import { deleteNotesTitle } from '../core/selection';
import { markerText, noteMarkers, type NoteMarker } from '../core/noteMarkers';
import type { Card, Note } from '../core/types';
import { reviewWrites } from '../core/writeQueue';
import type { NoteEditorResult, NoteEditorTarget } from './AppContext';
import { Ghost, Real } from './Ghost';
import { Chip, Divider, EmptyState, ErrorNote, Icon, Loading, Screen, SwipeAction, SwipeToReveal, Text } from './kit';
import { haptic } from './haptics';
import { headerDone } from './headerDone';
import { OnPaper } from './look';
import { SelectBar } from './SelectBar';
import { sheetFooter } from './SheetScroll';
import { SHEET_PAD, SheetEnd, SheetTop } from './TableSheet';
import { useSelection } from './useSelection';
import { radius, readable, space, type, usePaper, useTheme } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';
import { HoverPressable } from './hover';
import { BrowseNotePanel } from './BrowseNotePanel';
import { useBrowseActions } from './BrowseActions';
import { HoldStrip } from './HoldUndo';
import { undoMenu } from './UndoMenu';
import { keepBrowseScope, scopeLabel } from './browseScope';
import type { UndoState } from './useUndo';
import { useLasting } from './useLasting';
import { SIDE_PANEL_WIDTH, sidePanelFits } from '../core/wide';

/** What the empty list says the search box takes, besides words. */
const SYNTAX_HINT = 'Search also takes Anki\'s syntax, e.g. deck:Polski, tag:verb, note:Basic, is:new, flag:1, added:7, Front:kot*, "or", "-" for not, and parentheses.';

/** Notes to stand in for the list while it's read, each in a deck of its own for the chips over it. */
const SAMPLE_NOTES: Note[] = [[9, 14], [6, 20], [12, 9], [7, 24], [10, 16], [5, 12], [11, 18], [8, 22], [6, 10], [9, 17]].map(([word, meaning], i) => ({
  id: String(i), deck: `${ghostWords(6 + (i % 4))}::${ghostWords(6)}`, model: '', fields: { Entry: ghostWords(word), Meaning: ghostWords(meaning) }, tags: [],
}));

/**
 * Every note, searchable and narrowed to a deck or any of its subdecks, and to a state its cards
 * are in (new, due today, a leech, suspended, flagged); tap one to edit it, or Add a new one. A swipe
 * on a row deletes the note (after asking), as the editor's Delete does.
 * Search reads Anki's syntax (deck:, tag:, is:due, flag:1, or, -; src/core/ankiSearch.ts), and a
 * plain word matches in any field, a tag or the deck name, closest matches first (a word on the
 * front, then in the meaning, then elsewhere; src/core/noteEditing.ts). A search that can't be
 * read says why where the list would be. A row says when its
 * cards are suspended, buried, flagged or the note is a leech (src/core/noteMarkers.ts).
 *
 * On a window wide enough for a panel beside the list (`sidePanelFits`), a tap picks the note and
 * shows it there instead (BrowseNotePanel.tsx), with Edit note to open the editor.
 */
export function Browse({ repo, undo, onEditNote, onCardInfo, initialDeck, initialQuery }: { repo: NoteStore & Pick<AnkiLink, 'ankiReviewLog' | 'ankiDecks'>; /** The app's Undo (useUndo.ts): deletes made here join it, and it shows in the header. */ undo: UndoState; onEditNote: (target: NoteEditorTarget, onClose: (result?: NoteEditorResult) => void) => void; /** Opens Card info on one of the picked note's cards (the wide window's panel). */ onCardInfo: (cardId: string) => void; initialDeck: string | null; /** A search to open with (the Tags page's Browse notes). */ initialQuery?: string }) {
  const { bottomPadding } = useKeyboardScroll();
  const c = useTheme();
  const paper = usePaper();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const router = useRouter();
  const [cards, setCards] = useState<{ byNote: Map<string, Card[]>; now: Date; dayStartsAtHour: number; flagLabels?: Record<string, string>; retrievabilityOf: (card: Card) => number | undefined } | null>(null);
  // Every card's answers, read only once a search asks for them (`rated:`): Anki's review log and Franki's own.
  const [answers, setAnswers] = useState<Map<string, { at: number; ease: number }[]> | null>(null);
  const [query, setQuery] = useState(initialQuery ?? '');
  const searchBar = useRef<SearchBarCommands>(null);
  // The search it opened with shows in the bar too.
  useEffect(() => { if (initialQuery) searchBar.current?.setText(initialQuery); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [scope, setScope] = useState<string | null>(initialDeck);
  const [filter, setFilter] = useState<NoteFilter | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      // After the answers Review has shown but not yet written (src/core/writeQueue.ts).
      await reviewWrites.idle();
      const [loaded, all, { dayStartsAtHour, flagLabels }, params] = await Promise.all([repo.listNotes(), repo.listCards(), repo.collectionSettings(), repo.listDeckParams()]);
      const byNote = new Map<string, Card[]>();
      for (const card of all) byNote.set(card.noteId, [...(byNote.get(card.noteId) ?? []), card]);
      const now = new Date();
      const deckOfNote = new Map(loaded.map((n) => [n.id, n.deck]));
      // `prop:r`: by FSRS with the weights of the card's own deck.
      const retrievabilityOf = (card: Card) => retrievability(card, now, paramsForDeck(cardHomeDeck(card, deckOfNote.get(card.noteId) ?? ''), params)?.weights ?? []);
      setCards({ byNote, now, dayStartsAtHour, flagLabels, retrievabilityOf });
      setAnswers(null);
      setNotes(notesStillThere(loaded, all));
    } catch (e) {
      setError(failureText(e, { what: "Couldn't load your notes.", next: 'Try again.' }));
    }
  }, [repo]);
  // Loaded again after an Undo or Redo, which may put notes back or take them away.
  useEffect(() => { load(); }, [load, undo.version]);
  // Back from a tool that changed notes (Find and Replace, Find Duplicates, Tags), it's read again.
  const shown = useRef(false);
  useFocusEffect(useCallback(() => {
    if (shown.current) load();
    shown.current = true;
  }, [load]));

  const parsedQuery = useMemo(() => parseSearch(query), [query]);
  const wantsAnswers = parsedQuery.ok && readsAnswers(parsedQuery.node);
  useEffect(() => {
    if (!notes || !wantsAnswers || answers) return;
    let live = true;
    (async () => {
      const [reviews, revlog, all] = await Promise.all([repo.listReviews(new Date(0)), repo.ankiReviewLog(new Date(0)), repo.listCards()]);
      const byCard = new Map<string, { at: number; ease: number }[]>();
      for (const a of answersFrom({ revlog, reviews, cards: all })) (byCard.get(a.cardId) ?? byCard.set(a.cardId, []).get(a.cardId)!).push({ at: a.at.getTime(), ease: a.rating });
      if (live) setAnswers(byCard);
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't load your answers for rated:.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [notes, wantsAnswers, answers, repo]);
  const loading = !notes && !error;
  const chipRows = useMemo(
    () => deckChipRows(notes ?? (loading ? [...SAMPLE_NOTES, ...(scope ? [{ ...SAMPLE_NOTES[0], deck: scope }] : [])] : []), scope),
    [notes, loading, scope],
  );
  // A search on answers (`rated:`) has found nothing yet while they're being read, which isn't finding nothing.
  const readingAnswers = wantsAnswers && !answers;
  const found = useMemo(() => {
    if (!notes || !cards || readingAnswers) return [];
    const matched = searchNotes(notes, query, scope, { ...cards, answersOf: answers ? (card) => answers.get(card.id) ?? [] : undefined });
    if (!filter) return matched;
    return matched.filter((n) => matchesNoteFilter(filter, n, cards.byNote.get(n.id) ?? [], cards.now, cards.dayStartsAtHour));
  }, [notes, cards, query, scope, filter, readingAnswers, answers]);
  const searchProblem = useMemo(() => (parsedQuery.ok ? browseProblem(parsedQuery.node) ?? null : parsedQuery.error), [parsedQuery]);
  // The editor is a sheet over this screen; a saved or deleted note means the list is out of date.
  // The row slid open on its Delete action; one at a time.
  const [openNote, setOpenNote] = useState<string | null>(null);
  const confirmDelete = (note: Note) => Alert.alert('Delete this note?', deleteNoteWarning(cards?.byNote.get(note.id)?.length ?? 2), [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete', style: 'destructive',
      onPress: async () => {
        try {
          const { result, change } = await deleteNotesRecorded(repo, [note.id]);
          if (result.failed.length) throw result.error;
          undo.record(change, { strip: true });
          setNotes((all) => (all ? all.filter((n) => n.id !== note.id) : all));
        } catch (e) {
          Alert.alert("Couldn't delete the note", failureText(e, { next: 'Try again.' }));
        }
      },
    },
  ]);
  const foundIds = useMemo(() => found.map((n) => n.id), [found]);
  const sel = useSelection(foundIds);
  const [deleting, setDeleting] = useState(false);
  const deletingShown = useLasting(deleting);
  const deleteSelected = () => {
    if (deleting) return;
    const picked = [...sel.selected];
    const cardCount = picked.reduce((n, id) => n + (cards?.byNote.get(id)?.length ?? 0), 0);
    Alert.alert(deleteNotesTitle(picked.length), deleteNotesWarning(cardCount), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          // Notes deleted can't have the last action undone on them.
          actions.selectionChanged();
          setDeleting(true);
          try {
            const { result: { deleted, failed, error }, change } = await deleteNotesRecorded(repo, picked);
            undo.record(change, { strip: true });
            const gone = new Set(deleted);
            setNotes((all) => (all ? all.filter((n) => !gone.has(n.id)) : all));
            if (failed.length) Alert.alert(`Couldn't delete ${failed.length === 1 ? '1 note' : `${failed.length} notes`}`, failureText(error, { next: 'They are still selected. Try again.' }));
            else sel.stop();
          } catch (e) {
            Alert.alert(`Couldn't delete ${picked.length === 1 ? '1 note' : `${picked.length} notes`}`, failureText(e, { next: 'They are still selected. Try again.' }));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };
  // Suspend, Tags and More (src/ui/BrowseActions.tsx), on the notes picked in the list's order.
  const pickedIds = useMemo(() => foundIds.filter((id) => sel.selected.has(id)), [foundIds, sel.selected]);
  const actions = useBrowseActions({ repo, undo, flagLabels: cards?.flagLabels, picked: pickedIds, cardsOf: (id) => cards?.byNote.get(id) ?? [], dayStartsAtHour: cards?.dayStartsAtHour ?? DAY_STARTS_AT_HOUR, reload: load });
  const pick = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { actions.selectionChanged(); f(...a); };
  const edit = (target: NoteEditorTarget) => onEditNote(target, (result) => {
    if (!result) return;
    // The editor put an edit or a delete on Undo already; the strip shows it here.
    if ('change' in result && result.change) undo.show(result.change);
    load();
  });
  // A wide window: the note picked shows beside the list, while it's still among those found.
  const wide = sidePanelFits(useWindowDimensions().width);
  const [picked, setPicked] = useState<string | null>(null);
  const pickedNote = wide && picked ? found.find((n) => n.id === picked) : undefined;

  return (
    <Screen
      title="Browse"
      floating={undo.offer && !sel.selecting ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}
      {...sheetFooter(paper, sel.selecting ? (
        <>
          {actions.dueDateSheet}
          {actions.repositionPanel ?? (
            <SelectBar
              count={pickedIds.length}
              total={found.length}
              onSelectAll={pick(() => sel.selectAll(foundIds))}
              onClear={pick(sel.clear)}
              status={actions.status}
              actions={[...actions.barActions, { label: 'Delete notes', icon: 'trash', hint: 'Asks first', destructive: true, busy: deletingShown, onPress: deleteSelected }]}
            />
          )}
        </>
      ) : null)}
      toolbar={
        <Stack.Toolbar placement="right">
          {sel.selecting ? null : undoMenu(undo)}
          {sel.selecting ? <Stack.Toolbar.Button {...headerDone(c)} accessibilityLabel="Done selecting" onPress={pick(sel.stop)}>Done</Stack.Toolbar.Button> : null}
          {!sel.selecting && found.length ? <Stack.Toolbar.Button accessibilityLabel="Select notes" onPress={sel.start}>Select</Stack.Toolbar.Button> : null}
          {!sel.selecting && !searchProblem && (query.trim() || scope || filter) ? (
            <Stack.Toolbar.Button
              icon="line.3.horizontal.decrease.circle"
              accessibilityLabel="Make a filtered deck from this search"
              onPress={() => { haptic.tap(); router.push({ pathname: '/filtered-deck', params: { search: browseSearch(query, scope, filter) } }); }}
            />
          ) : null}
          {!sel.selecting ? (
            <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Browse tools">
              <Stack.Toolbar.MenuAction icon="magnifyingglass" disabled={!found.length} onPress={() => router.push({ pathname: '/find-replace', params: { scope: keepBrowseScope(foundIds, scopeLabel(found.length, false)) } })}>Find and replace</Stack.Toolbar.MenuAction>
              <Stack.Toolbar.MenuAction icon="square.on.square" disabled={!found.length} onPress={() => router.push({ pathname: '/find-duplicates', params: { scope: keepBrowseScope(foundIds, scopeLabel(found.length, false)) } })}>Find duplicates</Stack.Toolbar.MenuAction>
              <Stack.Toolbar.MenuAction icon="tag" onPress={() => router.push('/tags')}>Tags</Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>
          ) : null}
          {!sel.selecting ? <Stack.Toolbar.Button icon="plus" accessibilityLabel="Add a note" onPress={() => edit({ deck: scope })} /> : null}
        </Stack.Toolbar>
      }
    >
      <Stack.SearchBar ref={searchBar} placeholder="Words, or e.g. deck:Polski is:due" autoCapitalize="none" barTintColor={paper.surface} textColor={paper.text} onChangeText={(e) => setQuery(e.nativeEvent.text)} />
      <FlatList
        data={found}
        keyExtractor={(n) => n.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={wide ? { marginRight: SIDE_PANEL_WIDTH } : undefined}
        contentContainerStyle={{ ...readable, paddingBottom: bottomPadding }}
        // The paper goes on past the last note, so the table never shows under it.
        ListFooterComponent={SheetEnd}
        ListHeaderComponent={
          <>
            {/* Narrowing the list is put away while notes are being picked: one picked and then filtered out can't be seen. */}
            {sel.selecting ? <View style={{ height: space.s }} /> : (
              <View style={{ gap: space.s, paddingTop: space.xs, paddingBottom: space.m }}>
                {chipRows.map((row, i) => (
                  <ScrollView key={i} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l }} keyboardShouldPersistTaps="handled">
                    <Chips loading={loading}>
                      {row.map((chip) => {
                        const pill = <Chip key={chip.deck ?? '*'} label={chip.label} selected={chip.selected} onPress={() => setScope(chip.deck)} />;
                        // Only the deck the screen is on is known before the notes are read.
                        return chip.deck === null || scope === chip.deck || scope?.startsWith(`${chip.deck}::`) ? <Real key={chip.deck ?? '*'}>{pill}</Real> : pill;
                      })}
                    </Chips>
                  </ScrollView>
                ))}
              </View>
            )}
            <SheetTop>
              <View style={{ gap: space.m, paddingBottom: space.xs }}>
                {sel.selecting ? null : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingHorizontal: SHEET_PAD }} keyboardShouldPersistTaps="handled">
                    {[{ value: null, label: 'Any' }, ...NOTE_FILTERS].map((f) => (
                      <Chip key={f.value ?? '*'} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
                    ))}
                  </ScrollView>
                )}
                {notes && !readingAnswers ? (
                  <Text style={{ ...type.footnote, fontWeight: '600', color: paper.textSecondary, paddingHorizontal: SHEET_PAD }}>
                    {found.length.toLocaleString()} {found.length === 1 ? 'note' : 'notes'}
                  </Text>
                ) : !error ? (
                  <Ghost quiet style={{ paddingHorizontal: SHEET_PAD }}><Text style={{ ...type.footnote, fontWeight: '600' }}>1,234 notes</Text></Ghost>
                ) : null}
              </View>
            </SheetTop>
          </>
        }
        ListEmptyComponent={(!notes || readingAnswers) && !error ? (
          <OnPaper>
            <Ghost>
              {SAMPLE_NOTES.map((note, i) => <NoteRow key={note.id} note={note} markers={[]} first={i === 0} scope={null} selecting={false} selected={false} shows={wide} open={false} onOpenChange={nothing} onDelete={nothing} onPress={nothing} />)}
            </Ghost>
          </OnPaper>
        ) : (
          <OnPaper>
            <View style={{ backgroundColor: paper.bg, paddingHorizontal: SHEET_PAD, paddingTop: notes ? space.xl : space.m }}>
              {!notes || readingAnswers ? <Loading error={error} onRetry={load} />
                : searchProblem ? <ErrorNote message={`Couldn't read the search. ${searchProblem}`} />
                : query.trim() || filter ? (
                  <Text style={{ ...type.subhead, color: paper.textSecondary, textAlign: 'center' }}>
                    {query.trim() ? `No notes match "${query.trim()}".\n${SYNTAX_HINT}` : 'No notes here match this filter.'}
                  </Text>
                ) : <EmptyState icon="rectangle.stack" title="No notes yet" body="Tap + to add one." />}
            </View>
          </OnPaper>
        )}
        renderItem={({ item, index }) => (
          <OnPaper>
            <NoteRow
              note={item}
              markers={cards ? noteMarkers(item, cards.byNote.get(item.id) ?? [], cards.now, cards.dayStartsAtHour, cards.flagLabels) : []}
              first={index === 0}
              scope={scope}
              selecting={sel.selecting}
              selected={sel.selecting ? sel.selected.has(item.id) : pickedNote?.id === item.id}
              shows={wide}
              open={openNote === item.id}
              onOpenChange={(o) => setOpenNote(o ? item.id : null)}
              onDelete={() => confirmDelete(item)}
              // Tapping a row that's slid open closes it, rather than opening the note.
              onPress={() => (sel.selecting ? pick(sel.toggle)(item.id) : openNote === item.id ? setOpenNote(null) : wide ? setPicked(item.id) : edit({ noteId: item.id }))}
            />
          </OnPaper>
        )}
      />
      {wide && cards ? (
        <OnPaper>
          <BrowseNotePanel
            repo={repo}
            note={pickedNote}
            cards={pickedNote ? cards.byNote.get(pickedNote.id) ?? [] : []}
            now={cards.now}
            dayStartsAtHour={cards.dayStartsAtHour}
            onEdit={() => { if (pickedNote) edit({ noteId: pickedNote.id }); }}
            onDelete={() => { if (pickedNote) confirmDelete(pickedNote); }}
            onCardInfo={onCardInfo}
          />
        </OnPaper>
      ) : null}
    </Screen>
  );
}

/** A row of deck chips, whose names are only samples until the notes are read. */
function Chips({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return loading ? <Ghost quiet style={{ flexDirection: 'row', gap: space.s }}>{children}</Ghost> : <>{children}</>;
}

/** A note on the sheet, which it crosses from edge to edge: its word and meaning, and at the right its deck and the state of its cards. */
function NoteRow({ note, scope, markers, first, selecting, selected, shows, open, onOpenChange, onDelete, onPress }: {
  note: Note; /** The deck picked in the chips, which the row's deck is named within. */ scope: string | null; markers: NoteMarker[]; first: boolean; /** Select mode: a circle leads the row, and the swipe is off. */ selecting: boolean; /** Checked in select mode; otherwise the note showing beside the list. */ selected: boolean; /** A tap shows the note beside the list (a wide window) rather than opening it. */ shows: boolean; open: boolean; onOpenChange: (open: boolean) => void; onDelete: () => void; onPress: () => void;
}) {
  const c = useTheme();
  const { front, back } = notePreview(note);
  const deck = noteDeckLabel(note.deck, scope);
  const row = (
    <HoverPressable
      onPress={onPress}
      accessibilityRole={selecting ? 'checkbox' : 'button'}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityLabel={[front || 'Empty note', back, note.deck, ...markers.map(markerText)].filter(Boolean).join(', ')}
      accessibilityHint={selecting ? undefined : shows ? 'Shows the note beside the list' : 'Opens the note to edit'}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 76, paddingVertical: space.m, paddingHorizontal: SHEET_PAD, backgroundColor: pressed || selected ? c.fill : c.bg })}
    >
      {first ? null : <Divider inset={0} end={0} />}
      {selecting ? <Icon name={selected ? 'checkmark.circle.fill' : 'circle'} size={24} color={selected ? c.text : c.textTertiary} weight="regular" /> : null}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ ...type.reading, fontWeight: '600', color: c.text }}>{front || '(empty)'}</Text>
        {back ? <Text numberOfLines={1} style={{ ...type.callout, color: c.textSecondary }}>{back}</Text> : null}
      </View>
      <View style={{ maxWidth: '46%', alignItems: 'flex-end', gap: 2 }}>
        {deck.parent ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{deck.parent}</Text> : null}
        <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{deck.name}</Text>
        {markers.map((m) => <Marker key={`${m.kind}${m.flag ?? ''}`} marker={m} />)}
      </View>
    </HoverPressable>
  );
  return selecting ? row : (
    <SwipeToReveal
      open={open}
      onOpenChange={onOpenChange}
      onFullSwipe={onDelete}
      action={<SwipeAction destructive icon="trash" label="Delete" accessibilityLabel={`Delete ${front || 'empty note'}`} onPress={() => { onOpenChange(false); onDelete(); }} />}
    >
      {row}
    </SwipeToReveal>
  );
}

/** One state of a note's cards: a dot and its words, so color is never the only signal. A flag's dot is the flag's own color. */
function Marker({ marker }: { marker: NoteMarker }) {
  const c = useTheme();
  const ink = marker.kind === 'leech' ? c.danger : marker.kind === 'suspended' ? c.warningInk : c.text;
  const dot = marker.kind === 'flag' ? c.flags[marker.flag ?? 0] : marker.kind === 'buried' ? c.violet : marker.kind === 'marked' ? c.accent : ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
      <View style={{ width: 7, height: 7, borderRadius: radius.pill, backgroundColor: dot }} />
      <Text style={{ ...type.footnote, fontWeight: '600', color: ink, flexShrink: 1, textAlign: 'right' }}>{markerText(marker)}</Text>
    </View>
  );
}
