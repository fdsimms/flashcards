import { Stack, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LISTENING_SETTING } from '../../core/serverCopy';
import { steadyBuild, type SteadyCache } from '../../core/steady';
import { ScrollView, View } from 'react-native';
import { ApiError, type Api, type GlossLanguage, type PastText, type Settings, type Shelf, type ShelfText, type StoryListItem } from '../../reader/api';
import { pastMeta, readBefore, seasonProgress, storyCoverMeta } from '../../reader/browse';
import { flaggedName, glossInfo, isGlossOnly, isKnownLanguage } from '../../reader/languages';
import { FLAG_IMAGES } from '../flagImages';
import { SAVED_LABEL, savedState, type SavedState } from '../../reader/downloads';
import { ReadInputTime } from './ReadInputTime';
import { ReadGrammarRotation } from './ReadGrammarRotation';
import { ReadFromZero } from './ReadFromZero';
import { ReadReviewFirst } from './ReadReviewFirst';
import { ReadStoryTop } from './ReadStoryTop';
import { cardDetail, makingByTab, ownByTab, playMinutes, playOrder, reasonLabel, upNextOrder, upNextSummary } from '../../reader/shelf';
import { storyName } from '../../reader/stories';
import { useApp } from '../AppContext';
import { haptic } from '../haptics';
import { Chip, ErrorNote, Group, Help, Icon, NavRow, Screen, Tappable, Text } from '../kit';
import { AddCover, Cover, CoverRow, WritingCover, useCoverColor } from './Cover';
import { ReadBooksRow } from './ReadBooksRow';
import { ReadShelfSkeleton } from './ReadShelfSkeleton';
import { SheetBody, TableSheet } from '../TableSheet';
import { radius, readable, smooth, space, type, useTheme } from '../theme';
import { useConnectionProblem } from '../connection';
import { prefs } from '../../reader/storage';
import { useDownloads, useSaving } from './readerDownloads';
import { pastItem, shelfItem } from '../../reader/audioQueue';
import { useQueueMenu } from '../useQueueMenu';
import { useNoteQueueBanner } from '../NoteQueueBanner';
import { usePullToSearch } from '../spotlight/usePullToSearch';
import { PlayerRoom } from './tabPlayerStore';

/**
 * The Read tab, Read & Listen's home: one language's texts as books (docs/read-and-listen/architecture.md,
 * Shelf, Browse). On the table, the story pinned to it with its next episode (ReadStoryTop); on the sheet,
 * rows that scroll sideways: the texts written and not yet read (with Play all), your own texts, books,
 * texts read before, and the other stories. Videos, podcast
 * episodes and texts to hear again are on Listen (ListenMedia). Nothing is
 * written unasked, so opening a text never waits, since it's written already; the header's + has a
 * text added (`onNew`, a sheet of the kinds). The language is a menu in the header, and its
 * settings are behind the gear button.
 *
 * A text is written in the background after it's asked for, so this asks again while something is
 * being written, to show it as it lands.
 */

// While something is being written, check back this often.
const POLL_MS = 10_000;

export type OpenText = { textId: number; order: number[]; playAll?: boolean };

export function ReadShelf({ api, knownLanguage, onPlayWord, onOpen, onGrammarLesson, onNew, onBook, onAddBook, onNewSeries, onNewKind, onSettings, onPast, onReadAgain, onStory, onStories, onWords, onLanguage, onReview, openLanguage, onOpenedLanguage }: {
  api: Api;
  /** The language the settings already name, so the header shows it while the shelf loads. */
  knownLanguage?: GlossLanguage;
  /** Says a practice word aloud from its popover. */
  onPlayWord: (word: string, language: GlossLanguage, say?: string) => void;
  onOpen: (open: OpenText) => void;
  /** A grammar point's lesson, from the notice when practiced grammar rotates. */
  onGrammarLesson: (id: string) => void;
  /** Opens the sheet for adding a text: a series, dialogue or story written, or a pasted text, photo or book. */
  onNew: () => void;
  /** A book in Your books, and adding one (ReadBooksRow). */
  onBook: (id: number) => void;
  onAddBook: () => void;
  /** Opens having a series written, past the choice of kind. */
  onNewSeries: () => void;
  /** Opens a dialogue, a story, a pasted text or a photo, past the choice of kind (the new-text row's chips). */
  onNewKind: (kind: Exclude<NewTextKind, 'series' | 'book'>) => void;
  onSettings: () => void;
  /** Every text read before, from the Reread row's See all. */
  onPast: () => void;
  /** Opens a text read before, to read or listen to again. */
  onReadAgain: (text: PastText) => void;
  /** A story's own page: its episodes, Last time, and pinning or ending it. */
  onStory: (storyId: number) => void;
  /** Every story in the language, running and ended, from the stories row's See all. */
  onStories: () => void;
  onWords: () => void;
  /** The language was changed here; the app-wide settings become the ones the server answered the switch with. */
  onLanguage: (settings: Settings) => void;
  /** A link's language (franki://read?language=de, from a dundundun task): the shelf switches to it. */
  openLanguage?: string;
  /** The link's language was handled (switched to, or not one the server has), so the route clears it. */
  onOpenedLanguage?: () => void;
  /** Opens a deck's review: the language's deck, from the card shown while its reviews are due. */
  onReview: (deck: string) => void;
}) {
  const pullToSearch = usePullToSearch();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Undefined when the count couldn't be read (offline), so the row stops waiting for it.
  const [markedCount, setMarkedCount] = useState<number | null | undefined>(null);
  const noteQueue = useNoteQueueBanner();
  // The stories besides the one at the top and the texts read before; both need the server, and
  // are left empty when it can't be reached.
  const [stories, setStories] = useState<StoryListItem[]>([]);
  const [past, setPast] = useState<PastText[]>([]);
  // Offline the shelf is the texts kept on the phone (reader/offlineApi.ts), and what needs the server is left out.
  const problem = useConnectionProblem();
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  const kept = useDownloads();
  const saving = useSaving().texts;
  const markOf = (id: number): SavedState | null => {
    const state = savedState(kept, id, saving);
    // With downloads off, only what's already kept is marked.
    return state === 'saved' || prefs().offlineDownloads !== 'off' ? state : null;
  };
  const [actionError, setActionError] = useState<string | null>(null);
  // The language just picked, shown in the header while its shelf loads.
  const [picked, setPicked] = useState<GlossLanguage | null>(null);

  // Bumped when the language changes, so a load started before it is dropped rather than shown.
  const loadSeq = useRef(0);
  // Language switches sent to the server and not yet answered. The server answers every read for
  // its language at the moment it's asked, so a load begun in that window (the tab regaining focus
  // as a link opens it) gets the old language's shelf under the new loadSeq, and the later reads
  // (past texts) the new one: half one language, half the other.
  const switchesPending = useRef(0);
  const load = useCallback(async () => {
    if (switchesPending.current > 0) return;
    const started = loadSeq.current;
    // The language this load's shelf is for, once it's known.
    let shelfLanguage: GlossLanguage | null = null;
    try {
      const loaded = await api.shelf();
      if (started !== loadSeq.current) return;
      shelfLanguage = loaded.language;
      setShelf(loaded);
      setError(null);
    } catch (e) {
      if (started !== loadSeq.current) return;
      setError(e instanceof ApiError ? e.message : "Couldn't load your texts.");
    }
    // The server answers for its language at the moment it's asked, so a request that crossed a
    // language switch comes back for the old one: it's dropped, not shown under the new shelf.
    api.stories().then((r) => { if (started === loadSeq.current && (!shelfLanguage || r.language === shelfLanguage)) setStories(r.stories); }, () => { if (started === loadSeq.current) setStories([]); });
    api.pastTexts().then((r) => { if (started === loadSeq.current) setPast(r); }, () => { if (started === loadSeq.current) setPast([]); });
    api.markedWords().then((ws) => { if (started === loadSeq.current) setMarkedCount(ws.length); }, () => { if (started === loadSeq.current) setMarkedCount(undefined); });
  }, [api]);
  const busy = !!shelf && (shelf.writing.length > 0 || !!shelf.story?.writing || stories.some((s) => s.writing));
  useEffect(() => {
    if (!shelf || !busy) return;
    const id = setTimeout(load, POLL_MS);
    return () => clearTimeout(id);
  }, [shelf, busy, load]);

  // Switches are sent one after another, so the server ends on the language picked last, and only
  // the last one shows its outcome: picking A, then B before A's answer, leaves B on screen.
  const switchSeq = useRef(0);
  const switching = useRef<Promise<unknown>>(Promise.resolve());
  const changeLanguage = async (language: GlossLanguage) => {
    if (language === shelf?.language) return;
    const mine = ++switchSeq.current;
    loadSeq.current++;
    setPicked(language);
    setShelf(null);
    setStories([]);
    setPast([]);
    setError(null);
    setActionError(null);
    const update = switching.current.then(() => api.updateSettings({ language }));
    switching.current = update.catch(() => undefined);
    switchesPending.current++;
    try {
      // The switch's own answer, not a separate read: one started before the switch landed can come back
      // still in the old language, after this one, and the phone's language would follow it back.
      const saved = await update;
      if (mine === switchSeq.current) onLanguage(saved);
    } catch (e) {
      // Not `error`: the reload below clears that once the shelf (still the old language's) loads.
      if (mine === switchSeq.current) setActionError(e instanceof ApiError ? e.message : "Couldn't switch the language. Try again.");
    }
    switchesPending.current--;
    if (mine !== switchSeq.current) return;
    await load();
    setPicked(null);
  };

  // A link names a language: switch to it as soon as it arrives, then tell the route, so the same
  // link opened again later (after switching by hand) is handled again. It doesn't wait for the
  // shelf: loading the old language's whole shelf first, only to throw it away, left the old
  // language on screen for seconds. Once a shelf is here, a code the server doesn't list is
  // ignored rather than sent as a settings change it would refuse; before one, a code the app
  // knows is sent, and a refusal says so (changeLanguage). Declared before the focus load below,
  // so on a link's first render the switch is already pending and that load waits for it.
  useEffect(() => {
    if (!openLanguage) return;
    const current = shelf?.language ?? picked ?? knownLanguage;
    const wanted = shelf ? shelf.languages.find((l) => l.code === openLanguage)?.code : isKnownLanguage(openLanguage) ? openLanguage : undefined;
    if (wanted && wanted !== current) changeLanguage(wanted);
    onOpenedLanguage?.();
  }, [openLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Not only on mount: the reader opens on top of this screen, so what was just finished (the story's
  // next episode, the texts left on the shelf) is only known to the server until this asks again.
  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const order = shelf ? playOrder(shelf) : [];
  const summary = shelf ? upNextSummary(shelf) : null;
  const others = stories.filter((s) => s.id !== shelf?.story?.id);
  const readBeforeTexts = readBefore(past, READ_BEFORE);
  const open = (textId: number) => onOpen({ textId, order });
  // Up next's texts only: the story's episode is played from its own card.
  const playAll = () => {
    const texts = shelf ? upNextOrder(shelf) : [];
    if (texts.length > 0) onOpen({ textId: texts[0], order: texts, playAll: true });
  };

  // A text's long-press: Up Next's Play Now, Play Next and Play Later (useQueueMenu), and Remove.
  const queueMenu = useQueueMenu();
  const textActions = (text: ShelfText) => {
    if (!shelf) return;
    // Remove needs the server; Up Next plays a downloaded text offline.
    queueMenu(shelfItem(text, shelf.language), problem ? [] : [{
      label: 'Remove',
      destructive: true,
      onPress: async () => {
        setActionError(null);
        try {
          await api.skip(text.id);
        } catch (e) {
          setActionError(e instanceof ApiError ? e.message : "Couldn't change that. Try again.");
        }
        load();
      },
    }]);
  };

  const language = shelf?.language ?? picked ?? knownLanguage;
  const name = language ? glossInfo(language).name : 'Read';
  // Kept while what it shows is the same (src/core/steady.ts): the tab stays mounted under every pushed
  // screen and re-renders on each change to the shared state, and a new toolbar rebuilds its native header.
  const toolbar = steadyBuild(toolbarCache.current, {
    language, name, languages: shelf?.languages ?? [], offline: !!problem, changeLanguage, onNew, onSettings,
  }, (p) => (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Menu icon={p.language ? FLAG_IMAGES[p.language] : 'globe'} iconRenderingMode="original" accessibilityLabel={`Language: ${p.name}. Change the language`}>
          {p.languages.map((l) => (
            <Stack.Toolbar.MenuAction
              key={l.code}
              isOn={l.code === p.language}
              subtitle={l.ready > 0 ? `${l.ready} ready` : undefined}
              onPress={() => p.changeLanguage(l.code)}
            >
              {flaggedName(l.code)}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        {/* Writing needs the server, so offline there's no +. */}
        {p.offline ? null : <Stack.Toolbar.Button icon="plus" accessibilityLabel={`Add a ${p.name} text`} onPress={p.onNew} />}
        <Stack.Toolbar.Button icon="gearshape" accessibilityLabel="Reading and listening settings" onPress={p.onSettings} />
      </Stack.Toolbar>
    </>
  ));

  return (
    <Screen
      title="Read"
      toolbar={toolbar}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={readable} refreshControl={pullToSearch}>
        {error || actionError ? (
          <View style={{ paddingHorizontal: space.l, paddingBottom: space.l, gap: space.m }}>
            {error ? <ErrorNote message={error} onRetry={load} /> : null}
            {actionError ? <ErrorNote message={actionError} /> : null}
          </View>
        ) : null}
        {!shelf && !error ? <ReadShelfSkeleton api={api} language={language} /> : null}

        {shelf ? (
          <>
            <View style={{ paddingHorizontal: space.l, gap: space.m }}>
              <ReadGrammarRotation api={api} onOpenLesson={onGrammarLesson} />
              <ReadFromZero language={shelf.language} />
              <ReadReviewFirst language={shelf.language} onReview={onReview} />
            </View>
            <ReadStoryTop api={api} shelf={shelf} saved={shelf.story?.next ? markOf(shelf.story.next.id) : null} onPlayWord={onPlayWord} onOpen={(id) => open(id)} onStory={onStory} onNew={onNewSeries} offline={!!problem} />

            <TableSheet>
              {/* The rows of books run to the sheet's edges, so they're in from them by themselves. */}
              <View style={{ gap: space.xl }}>
                {shelf.texts.length > 0 || written(shelf).length > 0 ? (
                  <CoverRow
                    title={problem ? 'Downloaded' : 'Texts'}
                    // Toki Pona has no voices, so there is nothing to play through.
                    action={summary && !isGlossOnly(shelf.language) ? { label: `Play all (${playMinutes(shelf)} min)`, accessibilityLabel: `Play all: ${summary}`, onPress: playAll } : null}
                  >
                    {shelf.texts.map((t) => <QuickTextCover key={t.id} text={t} saved={markOf(t.id)} onPress={() => open(t.id)} onLongPress={() => textActions(t)} />)}
                    {written(shelf).map((w, i) => (
                      <WritingCover key={`${w.topic}:${i}`} title={w.reason === 'asked' ? w.topic : 'A new text'} kind={w.form === 'story' ? 'Story' : 'Dialogue'} stage={w.stage} />
                    ))}
                    {/* Writing needs the server, so offline there's nothing to add. */}
                    {problem ? null : <AddCover label="Add a text" onPress={onNew} />}
                  </CoverRow>
                ) : (
                  <SheetBody>
                    {problem ? (
                      <Help>{`No ${glossInfo(shelf.language).name} texts are on this iPhone yet. They download when you're back online (${LISTENING_SETTING}).`}</Help>
                    ) : (
                      <>
                        <SheetHeading>Texts</SheetHeading>
                        <NewCover onPress={onNew} onKind={(kind) => (kind === 'series' ? onNewSeries() : kind === 'book' ? onAddBook() : onNewKind(kind))} />
                      </>
                    )}
                  </SheetBody>
                )}

                {/* A video's or an episode's text is on Listen (ListenMedia), not here. */}
                {ownByTab(shelf).read.length > 0 || makingByTab(shelf).read.length > 0 ? (
                  <CoverRow title="Your texts">
                    {ownByTab(shelf).read.map((t) => <QuickTextCover key={t.id} text={t} saved={markOf(t.id)} onPress={() => open(t.id)} onLongPress={() => textActions(t)} />)}
                    {makingByTab(shelf).read.map((w, i) => <WritingCover key={`${w.topic}:${i}`} title={w.topic} kind="Your text" stage={w.stage} />)}
                  </CoverRow>
                ) : null}

                <ReadBooksRow api={api} language={shelf.language} onBook={onBook} onAdd={onAddBook} />

                {readBeforeTexts.length > 0 ? (
                  <CoverRow title="Reread" action={{ label: 'See all', accessibilityLabel: 'See all texts read before', onPress: onPast }}>
                    {readBeforeTexts.map((t) => <PastCover key={t.id} text={t} onPress={() => onReadAgain(t)} onLongPress={() => queueMenu(pastItem(t, shelf.language))} />)}
                  </CoverRow>
                ) : null}

                {others.length > 0 ? (
                  <CoverRow bars title="Your series" action={{ label: 'See all', accessibilityLabel: 'See all series', onPress: onStories }}>
                    {others.map((s) => <StoryCover key={s.id} story={s} onPress={() => onStory(s.id)} />)}
                  </CoverRow>
                ) : null}

                <SheetBody gap={space.xl}>
                  <Group>
                    {/* Words added while reading go to the note queue: reviewed here too, not only from Today's card. */}
                    {noteQueue ? <NavRow first icon={{ name: 'tray' }} label="Queued notes" detail={noteQueue.message} onPress={noteQueue.open} /> : null}
                    <NavRow first={!noteQueue} icon={{ name: 'flag' }} label="Marked words" loading={markedCount === null} detail={markedCount == null ? undefined : `${markedCount} marked as unknown`} onPress={onWords} />
                  </Group>
                  <ReadInputTime api={api} />
                </SheetBody>
              </View>
            </TableSheet>
          </>
        ) : null}
        <PlayerRoom />
      </ScrollView>
    </Screen>
  );
}

// How many texts read before the home shows; See all lists the rest.
const READ_BEFORE = 10;

function QuickTextCover({ text, saved, onPress, onLongPress }: { text: ShelfText; saved: SavedState | null; onPress: () => void; onLongPress?: () => void }) {
  const reason = reasonLabel(text);
  const { form, length } = cardDetail(text);
  return (
    <Cover
      color={useCoverColor(text.id)}
      tall={text.form === 'story'}
      kind={form}
      title={text.title}
      subtitle={text.title_english}
      meta={reason}
      length={length}
      saved={saved}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={`"${text.title}". ${text.title_english ? `"${text.title_english}". ` : ''}${form}. ${length}. ${reason}${saved ? `. ${SAVED_LABEL[saved]}` : ''}`}
    />
  );
}

function SheetHeading({ children }: { children: string }) {
  return <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: useTheme().text }}>{children}</Text>;
}

// Texts being written for the shelf; pasted texts being translated and recorded are `makingByTab` (Your texts).
const written = (shelf: Shelf) => shelf.writing.filter((w) => w.reason !== 'own');

/**
 * With nothing on the shelf: the way to add a text, where the covers would be. A full-width row,
 * since it names every kind the sheet offers. The row opens that sheet (`onPress`); a chip skips it
 * and goes straight to its kind (`onKind`).
 */
function NewCover({ onPress, onKind }: { onPress: () => void; onKind: (kind: NewTextKind) => void }) {
  const c = useTheme();
  return (
    <View style={{ padding: space.m + 2, gap: space.m, borderRadius: radius.l, ...smooth, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.controlEdge }}>
      <Tappable
        onPress={() => { haptic.tap(); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel="Add a text. Choose what kind."
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}
      >
        <Icon name="plus" size={24} color={c.text} weight="semibold" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...type.headline, color: c.text }}>Add a text</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>Have one written, or add your own.</Text>
        </View>
      </Tappable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {NEW_TEXT_KINDS.map((k) => <Chip key={k.kind} label={k.label} onPress={() => onKind(k.kind)} />)}
      </View>
    </View>
  );
}

/** The kinds of text the new-text row's chips go straight to; Pasted text is the sheet's Your own text. */
export type NewTextKind = 'series' | 'dialogue' | 'story' | 'own' | 'photo' | 'book';
const NEW_TEXT_KINDS: { kind: NewTextKind; label: string }[] = [
  { kind: 'series', label: 'Series' },
  { kind: 'dialogue', label: 'Dialogue' },
  { kind: 'story', label: 'Story' },
  { kind: 'own', label: 'Pasted text' },
  { kind: 'photo', label: 'Photo' },
  { kind: 'book', label: 'Book' },
];

function StoryCover({ story, onPress }: { story: StoryListItem; onPress: () => void }) {
  return (
    <Cover
      color={useCoverColor(`story:${story.id}`)}
      kind={story.running ? 'Series' : 'Ended series'}
      title={storyName(story)}
      meta={storyCoverMeta(story)}
      progress={seasonProgress(story)}
      onPress={onPress}
    />
  );
}

function PastCover({ text, onPress, onLongPress }: { text: PastText; onPress: () => void; onLongPress?: () => void }) {
  const { reader } = useApp();
  return (
    <Cover
      color={useCoverColor(text.id)}
      tall={text.form === 'story'}
      kind={text.form === 'story' ? 'Story' : 'Dialogue'}
      title={text.title}
      meta={pastMeta(text, new Date(), reader.dayStartsAtHour)}
      onPress={onPress}
      onLongPress={onLongPress}
    />
  );
}
