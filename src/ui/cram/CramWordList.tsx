import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { showActionSheet } from '../actionSheet';
import { youSaidText } from '../../core/cramMissed';
import { cramLanguageOf, cramLines, cramNotes, hasTalkLines, meaningOf, MISSED_MAX, pendingRequests, withoutRequest, wordState, type Cram, type CramPhrase, type WordState } from '../../core/cram';
import { hasFrames } from '../../core/cramFrames';
import { lineWordsReport } from '../../core/cramLines';
import { phraseIsUsed, withoutPhrase } from '../../core/cramPhrases';
import { failureText } from '../../core/failure';
import { headword } from '../../core/forms';
import { ghostWords } from '../../core/ghost';
import { deleteNotesWarning } from '../../core/noteEditing';
import { deleteNotesTitle } from '../../core/selection';
import { USES_SERVER } from '../../core/serverCopy';
import type { Card, Note } from '../../core/types';
import type { Api, Language, QueuedNote } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { hasDraft, isRetrying, queuedFor } from '../../reader/noteQueue';
import type { AppRepo } from '../AppContext';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { HoldStrip } from '../HoldUndo';
import { CheckboxRow, ErrorNote, Group, Help, NavRow, Screen, SwipeAction, SwipeToReveal } from '../kit';
import { GhostRows } from '../Skeleton';
import { SelectBar } from '../SelectBar';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { type Colors, space, usePaper } from '../theme';
import { capCramCards, deleteCramWords, saveCram, setCramTag, useCollection, useCrams } from '../useCrams';
import type { UndoState } from '../useUndo';
import { useRecordedVoice } from '../useRecordedVoice';
import { useSelection } from '../useSelection';
import { Pill } from './CramBits';
import { LineWordsSection, LineWordsSkeleton } from './LineWords';
import { useMissedLately } from './useMissedLately';

/** How many words the list shows before Show all. */
const WORDS_SHOWN = 12;

/**
 * A cram's words and phrases, one list (its page's Your plan): Suggest words and phrases, Sentences
 * from frames where the language has them, Add, and a pill to bring in the words missed lately; then
 * the words with how practice is going, the phrases (a frame's sentence marked Frame), and the cards
 * being written for it. A tap on a word opens its menu; swiping one left, or Select in its menu,
 * starts selecting words to take out or delete. A tap on a phrase opens its menu. Once the cram is
 * finished, the words it kept, used first.
 */
export function CramWordList(props: {
  repo: AppRepo;
  /** The app's Undo (useUndo.ts): words deleted here join it, with the strip right after. */
  undo: UndoState;
  id: string;
  readerApi: Api | null;
  onEditNote: (noteId: string, onClose: () => void) => void;
  /** The note queue as the server last said it, so a card asked for shows whether it's ready, still being written or failed. */
  queued?: QueuedNote[];
  /** Opens a queued note in the note editor and takes it off the queue once saved; true when it was saved. */
  approve?: (note: QueuedNote) => Promise<boolean>;
  /** Asks Claude again for a note that couldn't be filled in. */
  retry?: (id: number) => Promise<void>;
  /** Makes a word's draft (its note written but for the romanization) its note, ready to review, and returns it (`hasDraft`). */
  acceptDraft?: (id: number) => Promise<QueuedNote | undefined>;
}) {
  const { repo, id } = props;
  const c = usePaper();
  const router = useRouter();
  const { crams } = useCrams(repo);
  const collection = useCollection(repo);
  // Read again after an Undo or Redo, which may put deleted words back.
  useEffect(() => { if (props.undo.version) collection.reload(); }, [props.undo.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const cram = crams.find((x) => x.id === id);
  const notes = useMemo(() => (cram ? cramNotes(cram, collection.notes) : []), [cram, collection.notes]);
  const cardsOf = useMemo(() => {
    const m = new Map<string, Card[]>();
    for (const card of collection.cards) if (!card.retired) m.set(card.noteId, [...(m.get(card.noteId) ?? []), card]);
    return m;
  }, [collection.cards]);
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const inCram = useMemo(() => new Set(notes.map((n) => n.id)), [notes]);
  const missed = useMissedLately(repo, cram && !cram.finishedAt ? language : undefined).filter((nid) => !inCram.has(nid)).slice(0, MISSED_MAX);
  const voice = useRecordedVoice(repo);
  const [showAll, setShowAll] = useState(false);
  const [openWord, setOpenWord] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  const approving = useRef(false);
  const noteIds = useMemo(() => notes.map((n) => n.id), [notes]);
  const sel = useSelection(noteIds);
  // A cram practiced by its lines shows its lines' words first (`lineWordsReport`), the same report its page tags them from.
  const report = useMemo(
    () => (cram && !cram.finishedAt && hasTalkLines(cram) && language ? lineWordsReport({ cram, lines: cramLines(cram), notes: collection.notes, cards: collection.cards, language }) : undefined),
    [cram, language, collection.notes, collection.cards],
  );
  const go = (pathname: string, params: Record<string, string> = {}) => { haptic.tap(); router.push({ pathname: pathname as never, params: { id, ...params } }); };
  if (!cram || !collection.loaded) {
    const byLine = !!cram && !cram.finishedAt && hasTalkLines(cram);
    return (
      <Screen title="Words and phrases" largeTitle={false}>
        <SheetScroll>
          {cram?.finishedAt ? null : <AddRows server={!!props.readerApi} language={cram?.language} reading byLine={byLine} go={go} />}
          <Ghost style={{ gap: space.l }}>
            {byLine ? <LineWordsSkeleton /> : null}
            <GhostRows names={[9, 6, 12, 8, 7]} language={cram?.language} row={(i) => ({ detail: ghostWords(14 + (i % 3) * 5), badge: i % 4 === 2 ? undefined : { text: 'Got it', color: c.goodInk, fill: c.goodFill } })} />
          </Ghost>
        </SheetScroll>
      </Screen>
    );
  }

  const phrases = cram.phrases ?? [];
  const pending = pendingRequests(cram, notes);
  const listed = cram.finishedAt ? finishedNotes(cram, collection.notes) : notes;
  const shown = showAll ? listed : listed.slice(0, WORDS_SHOWN);
  const keep = (next: Cram, what: string) => saveCram(repo, next).catch((e) => setProblem(failureText(e, { what, next: 'Try again.' })));

  const addMissed = () => {
    haptic.tap();
    setProblem(undefined);
    setCramTag(repo, cram, missed, true).then(
      () => { collection.reload(); capCramCards(repo).catch(() => undefined); },
      (e) => setProblem(failureText(e, { what: "Couldn't add the words.", next: 'Try again.' })),
    );
  };
  const takeOutSelected = () => {
    setProblem(undefined);
    setCramTag(repo, cram, sel.selected, false).then(
      () => { collection.reload(); sel.stop(); },
      (e) => { collection.reload(); setProblem(failureText(e, { what: "Couldn't take the words out.", next: 'Try again.' })); },
    );
  };
  const deleteSelected = () => {
    const picked = [...sel.selected];
    const cardCount = picked.reduce((n, nid) => n + (cardsOf.get(nid)?.length ?? 0), 0);
    haptic.tap();
    Alert.alert(deleteNotesTitle(picked.length), deleteNotesWarning(cardCount), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          setProblem(undefined);
          const { result: { failed, error }, change } = await deleteCramWords(repo, picked);
          props.undo.record(change, { strip: true });
          collection.reload();
          if (failed.length) setProblem(failureText(error, { what: `Couldn't delete ${failed.length === 1 ? '1 note' : `${failed.length} notes`}.`, next: 'They are still selected. Try again.' }));
          else sel.stop();
        },
      },
    ]);
  };
  // Select mode with `nid` already picked: what swiping a word left does, and what Select in its menu does.
  const selectWord = (nid: string) => { setOpenWord(null); setProblem(undefined); sel.start(); sel.toggle(nid); };
  const wordMenu = (note: Note) => {
    haptic.tap();
    showActionSheet(
      { title: headword(note), options: ['Edit note', 'Select', 'Take out of this cram', 'Cancel'], destructiveButtonIndex: 2, cancelButtonIndex: 3 },
      (i) => {
        if (i === 0) props.onEditNote(note.id, collection.reload);
        if (i === 1) selectWord(note.id);
        if (i === 2) setCramTag(repo, cram, [note.id], false).then(collection.reload, (e) => setProblem(failureText(e, { what: "Couldn't take the word out.", next: 'Try again.' })));
      },
    );
  };
  // Saving in the note editor is the approval; the note then joins the cram (a new note in its language gets its tag).
  const approveRequest = async (note: QueuedNote) => {
    if (!props.approve || approving.current) return;
    approving.current = true;
    haptic.tap();
    setProblem(undefined);
    try {
      if (await props.approve(note)) { haptic.success(); collection.reload(); capCramCards(repo).catch(() => undefined); }
    } catch (e) {
      setProblem(failureText(e, { what: `Couldn't add ${note.entry}.`, next: 'Try again.' }));
    } finally {
      approving.current = false;
    }
  };
  const retryRequest = (note: QueuedNote) => {
    setProblem(undefined);
    props.retry?.(note.id).catch((e) => setProblem(failureText(e, { what: `Couldn't ask Claude again for ${note.entry}.`, next: 'Try again.' })));
  };
  /** Uses the draft as Claude wrote it (it then shows as ready to review), or, with `edit`, opens it in the editor to fix. */
  const useDraft = async (note: QueuedNote, edit: boolean) => {
    setProblem(undefined);
    try {
      const ready = await props.acceptDraft?.(note.id);
      if (ready && edit) await approveRequest(ready);
    } catch (e) {
      setProblem(failureText(e, { what: `Couldn't use the romanization for ${note.entry}.`, next: 'Try again.' }));
    }
  };
  const stopShowing = (text: string) => void keep(withoutRequest(cram, text), "Couldn't change the cram.");
  const requestMenu = (text: string, note?: QueuedNote) => {
    haptic.tap();
    if (note?.state === 'ready' && props.approve) { void approveRequest(note); return; }
    if (note && hasDraft(note) && props.approve && props.acceptDraft) {
      const romanized = [note.draft?.transliteration, note.draft?.romanization].map((x) => x || 'Missing').join('\n');
      showActionSheet(
        { title: text, message: `${note.error.replace(/ Try again\.$/, '')}\n${romanized}`, options: ['Use it', 'Edit', ...(props.retry ? ['Try again'] : []), 'Stop showing it here', 'Cancel'], destructiveButtonIndex: props.retry ? 3 : 2, cancelButtonIndex: props.retry ? 4 : 3 },
        (i) => {
          if (i === 0) void useDraft(note, false);
          else if (i === 1) void useDraft(note, true);
          else if (props.retry && i === 2) retryRequest(note);
          else if (i === (props.retry ? 3 : 2)) stopShowing(text);
        },
      );
      return;
    }
    if (note?.state === 'failed' && !isRetrying(note) && props.approve) {
      showActionSheet(
        { title: text, message: note.error || "Claude couldn't write a card for this.", options: ['Fill in by hand', ...(props.retry ? ['Try again'] : []), 'Stop showing it here', 'Cancel'], destructiveButtonIndex: props.retry ? 2 : 1, cancelButtonIndex: props.retry ? 3 : 2 },
        (i) => {
          if (i === 0) void approveRequest(note);
          else if (props.retry && i === 1) retryRequest(note);
          else if (i === (props.retry ? 2 : 1)) stopShowing(text);
        },
      );
      return;
    }
    showActionSheet(
      { title: text, message: 'Claude is writing a card for this. It shows here as ready to review when it is done, and saving it adds it to the cram.', options: ['Stop showing it here', 'Cancel'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (i) => { if (i === 0) stopShowing(text); },
    );
  };
  const phraseMenu = (phrase: CramPhrase) => {
    haptic.tap();
    const card = !!props.readerApi;
    showActionSheet(
      { title: phrase.text, message: phrase.english, options: ['Listen', 'Edit', ...(card ? ['Make a card'] : []), 'Remove', 'Cancel'], destructiveButtonIndex: card ? 3 : 2, cancelButtonIndex: card ? 4 : 3 },
      (i) => {
        if (i === 0 && language) void voice.say(phrase.text, LANGUAGES[language].speech);
        if (i === 1) go('/cram-phrase', { text: phrase.text });
        if (card && i === 2) go('/cram-words', { q: phrase.text, card: '1' });
        if (i === (card ? 3 : 2)) void keep(withoutPhrase(cram, phrase.text), "Couldn't remove the phrase.");
      },
    );
  };

  const open = !cram.finishedAt;
  return (
    <Screen
      title="Words and phrases"
      largeTitle={false}
      floating={props.undo.offer && !sel.selecting ? <HoldStrip offer={props.undo.offer} onUndo={props.undo.onOffer} /> : undefined}
      {...sheetFooter(c, sel.selecting ? (
        <SelectBar
          count={sel.selected.size}
          total={listed.length}
          onSelectAll={() => sel.selectAll(noteIds)}
          onClear={sel.clear}
          actions={[
            { label: 'Take out of cram', hint: 'Words stay in your deck', onPress: takeOutSelected },
            { label: 'Delete notes', hint: 'Asks first', destructive: true, onPress: deleteSelected },
          ]}
        />
      ) : null)}
      toolbar={sel.selecting ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button accessibilityLabel="Done selecting" onPress={sel.stop}>Done</Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : undefined}
    >
      <SheetScroll>
        {open && missed.length && !sel.selecting ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            <Pill label={`Add ${missed.length} missed recently`} icon="plus" ink={c.danger} fill={c.dangerFill} onPress={addMissed} />
          </View>
        ) : null}
        {open && !sel.selecting ? <AddRows server={!!props.readerApi} language={language} byLine={!!report} go={go} /> : null}
        {report && !sel.selecting ? (
          <LineWordsSection
            report={report}
            onEditNote={(nid) => props.onEditNote(nid, collection.reload)}
            onMakeCard={props.readerApi ? (word) => go('/cram-words', { q: word, card: '1' }) : undefined}
            onTakeOut={(ids) => {
              haptic.tap();
              setProblem(undefined);
              setCramTag(repo, cram, ids, false).then(collection.reload, (e) => setProblem(failureText(e, { what: "Couldn't take the words out.", next: 'Try again.' })));
            }}
          />
        ) : null}
        {sel.selecting ? (
          <Group>
            {listed.map((note, i) => (
              <CheckboxRow key={note.id} first={i === 0} label={headword(note) || 'Untitled'} detail={meaningOf(note) || undefined} checked={sel.selected.has(note.id)} onPress={() => { haptic.select(); sel.toggle(note.id); }} />
            ))}
          </Group>
        ) : listed.length || phrases.length || pending.length ? (
          <Group>
            {shown.map((note, i) => {
              const state = wordState(cram, note.id, (cardsOf.get(note.id) ?? []).every((x) => x.sched.state === 0));
              const row = (
                <NavRow
                  first={i === 0}
                  label={headword(note) || 'Untitled'}
                  detail={meaningOf(note) || undefined}
                  badge={badgeFor(cram, note.id, state, c)}
                  // A row slid open closes on a tap, rather than opening its menu.
                  onPress={() => (cram.finishedAt ? props.onEditNote(note.id, collection.reload) : openWord === note.id ? setOpenWord(null) : wordMenu(note))}
                />
              );
              return cram.finishedAt ? <React.Fragment key={note.id}>{row}</React.Fragment> : (
                <SwipeToReveal
                  key={note.id}
                  open={openWord === note.id}
                  onOpenChange={(o) => setOpenWord(o ? note.id : null)}
                  onFullSwipe={() => selectWord(note.id)}
                  action={<SwipeAction icon="checkmark.circle" label="Select" accessibilityLabel={`Select ${headword(note) || 'word'}`} onPress={() => selectWord(note.id)} />}
                >
                  {row}
                </SwipeToReveal>
              );
            })}
            {listed.length > WORDS_SHOWN ? (
              <NavRow label={showAll ? 'Show fewer' : `Show all ${listed.length}`} onPress={() => { haptic.tap(); setShowAll(!showAll); }} />
            ) : null}
            {phrases.map((phrase, i) => (
              <NavRow
                key={`phrase-${phrase.text}`}
                first={!shown.length && i === 0}
                label={phrase.text}
                detail={[phrase.reading, phrase.english, youSaidText(phrase)].filter(Boolean).join('\n')}
                badge={phraseIsUsed(cram, phrase) ? { text: 'Said', color: c.goodInk, fill: c.goodFill } : phrase.youSaid ? { text: 'To get right', color: c.accentInk, fill: c.accentFill } : phrase.frame ? { text: 'Frame', color: c.accentInk, fill: c.accentFill } : { text: 'Phrase', color: c.textSecondary, fill: c.fill }}
                onPress={() => phraseMenu(phrase)}
              />
            ))}
            {pending.map((r, i) => {
              const note = queuedFor(props.queued ?? [], r.text);
              const badge = note?.state === 'ready' ? { text: 'Ready to review', color: c.accentInk, fill: c.accentFill }
                : note && isRetrying(note) ? { text: 'Trying again', color: c.textSecondary, fill: c.fill }
                : note && hasDraft(note) ? { text: 'Check romanization', color: c.warningInk, fill: c.warningFill }
                : note?.state === 'failed' ? { text: "Couldn't write", color: c.danger, fill: c.dangerFill }
                : { text: 'Being written', color: c.textSecondary, fill: c.fill };
              return <NavRow key={`asked-${r.text}`} first={!shown.length && !phrases.length && i === 0} label={r.text} detail={r.english} badge={badge} onPress={() => requestMenu(r.text, note)} />;
            })}
          </Group>
        ) : (
          <Help>No words or phrases yet. Suggest some, or add your own.</Help>
        )}
        {problem ? <ErrorNote message={problem} /> : null}
      </SheetScroll>
    </Screen>
  );
}

/** The ways to add to the cram, over its words. They work while its words are still being read (`reading`), when a cram may have no language yet. */
function AddRows({ server, language, reading, byLine, go }: { server: boolean; language: Language | undefined; reading?: boolean; byLine: boolean; go: (pathname: string, params?: Record<string, string>) => void }) {
  const noLanguage = !language && !reading;
  const frames = hasFrames(language) || (!language && !!reading);
  return (
    <Group>
      {/* A cram practiced by its lines gets its words from them: a suggested word no line used would only be listed as Not in any line. */}
      {byLine ? null : (
        <NavRow
          first
          icon={{ name: 'sparkles' }}
          label="Suggest words and phrases"
          detail={!server ? USES_SERVER : noLanguage ? "Choose the cram's language first (Edit)." : 'Claude picks some for this cram, from your deck and new ones.'}
          disabled={!server || noLanguage}
          onPress={() => go('/cram-suggest')}
        />
      )}
      {frames ? (
        <NavRow first={byLine} icon={{ name: 'list.bullet' }} label="Sentences from frames" detail="Your sentence frames, with this cram's words in the slot." onPress={() => go('/cram-plan-words', { frames: '1' })} />
      ) : null}
      <NavRow first={byLine && !frames} icon={{ name: 'plus' }} label="Add a word or phrase" detail="Search your deck, or type something to say." onPress={() => go('/cram-words')} />
    </Group>
  );
}

/** A finished cram's words, which no longer carry its tag: the ones it kept, used first. */
function finishedNotes(cram: Cram, all: Note[]): Note[] {
  const byId = new Map(all.map((n) => [n.id, n]));
  return [...(cram.used ?? []), ...(cram.unused ?? [])].map((nid) => byId.get(nid)).filter((n): n is Note => !!n);
}

function badgeFor(cram: Cram, noteId: string, state: WordState, c: Colors) {
  if (cram.finishedAt) return cram.used?.includes(noteId) ? { text: 'Used', color: c.goodInk, fill: c.goodFill } : { text: 'Not used', color: c.textSecondary, fill: c.fill };
  switch (state) {
    case 'missed': return { text: 'Missed', color: c.danger, fill: c.dangerFill };
    case 'got': return { text: 'Got it', color: c.goodInk, fill: c.goodFill };
    case 'carried': return { text: 'From last time', color: c.accentInk, fill: c.accentFill };
    case 'new': return { text: 'New', color: c.countNew, fill: c.countNewFill };
    default: return undefined;
  }
}
