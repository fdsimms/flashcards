import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, ScrollView, useWindowDimensions, View } from 'react-native';
import { showActionSheet } from './actionSheet';
import { saveNote, setCardStates, type NoteStore } from '../anki/noteService';
import { AGENT_FLAG, flagNoteOf, flagReasonOf, withFlagReason, withoutFlag } from '../core/agentFlag';
import { checkFix, fixRequest, withFix, type FixRequest, type FixResponse } from '../core/fixCard';
import { cardTypeName } from '../core/cardInfo';
import { ghostWords, nothing } from '../core/ghost';
import { failureText, NOT_IN_ANKI, Refusal } from '../core/failure';
import { canAddMnemonic, mnemonicQuestion, withMnemonic, type MnemonicQuestion } from '../core/leechHint';
import { notePreview } from '../core/noteEditing';
import { answersFrom, calendarStart, type Answer } from '../core/stats';
import { RECENT_DAYS, troubleCards, type TroubleMode, type TroubleRow } from '../core/trouble';
import type { Card, Note, NoteType } from '../core/types';
import { reviewWrites } from '../core/writeQueue';
import type { AppRepo, NoteEditorResult, NoteEditorTarget } from './AppContext';
import { AgentFlagSheet } from './AgentFlagSheet';
import { Ghost, Real } from './Ghost';
import { haptic } from './haptics';
import { Chip, Divider, Help, Icon, Loading, Screen, SectionTitle, Segments, Text } from './kit';
import { LeechHintSheet } from './LeechHintSheet';
import { OnPaper } from './look';
import { SHEET_PAD, SheetEnd, SheetTop } from './TableSheet';
import { readable, space, type, usePaper, useTheme } from './theme';
import { HoverPressable } from './hover';

type Data = { notes: Note[]; cards: Card[]; answers: Answer[]; noteTypes: Map<string, NoteType>; now: Date; dayStartsAtHour: number };

const MODES: { value: TroubleMode; label: string }[] = [
  { value: 'most', label: 'Most missed' },
  { value: 'lately', label: 'Missed recently' },
];

/**
 * The cards being studied that are forgotten most (src/core/trouble.ts), opened from Stats: all
 * time, or over the last 30 study days. Tapping one offers what can be done about it: a memory
 * hint, a flag for an agent, the note editor, Card Info, or suspending it.
 */
export function TroubleCards({ repo, agentFlags, onEditNote, onCardInfo, suggestHints, fixFlaggedCard }: {
  repo: AppRepo;
  /** Whether a card can be flagged for Claude to check: only with sync on, which is how the MCP reaches the collection. */
  agentFlags: boolean;
  onEditNote: (target: NoteEditorTarget, onClose: (result?: NoteEditorResult) => void) => void;
  onCardInfo: (cardId: string) => void;
  /** Read & Listen's hint ideas, while it's signed in. */
  suggestHints?: (q: MnemonicQuestion) => Promise<string[]>;
  /** Read & Listen's fix for a flagged card, while it's signed in. */
  fixFlaggedCard?: (request: FixRequest) => Promise<FixResponse>;
}) {
  const paper = usePaper();
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<string>();
  const [reloads, setReloads] = useState(0);
  const [scope, setScope] = useState<string | null>(null);
  const [mode, setMode] = useState<TroubleMode>('most');
  const [hintFor, setHintFor] = useState<TroubleRow | null>(null);
  const [flagFor, setFlagFor] = useState<TroubleRow | null>(null);
  const busy = useRef(false);
  const store = repo as NoteStore;

  useEffect(() => {
    setError(undefined);
    (async () => {
      // After the answers Review has shown but not yet written (src/core/writeQueue.ts).
      await reviewWrites.idle();
      const now = new Date();
      const { dayStartsAtHour } = await repo.collectionSettings();
      const since = calendarStart(now, dayStartsAtHour, RECENT_DAYS);
      const [notes, cards, reviews, revlog, noteTypes] = await Promise.all([
        repo.listNotes(), repo.listCards(), repo.listReviews(since), repo.ankiReviewLog(since), repo.listNoteTypes(),
      ]);
      setData({ notes, cards, answers: answersFrom({ revlog, reviews, cards }), noteTypes, now, dayStartsAtHour });
    })().catch((e) => setError(failureText(e, { what: "Couldn't load your cards.", next: 'Try again.' })));
  }, [repo, reloads]);
  const reload = useCallback(() => setReloads((n) => n + 1), []);

  const tops = useMemo(() => [...new Set((data?.notes ?? []).map((n) => n.deck.split('::')[0]))].sort((a, b) => a.localeCompare(b)), [data]);
  const rows = useMemo(() => (data ? troubleCards({ ...data, deck: scope, mode }) : []), [data, scope, mode]);

  // Suspend or flag in Franki first, then in the kept collection, as Review's menu does.
  const setState = async (card: Card, change: Parameters<typeof setCardStates>[2]) => {
    if (!data) return;
    const { ankiError } = await setCardStates(repo, [card], change, new Date(), data.dayStartsAtHour);
    if (ankiError) Alert.alert("Couldn't save this change for Anki", failureText(ankiError, { next: NOT_IN_ANKI }));
    haptic.success();
  };

  // One change at a time, and the list reloaded after it, since the row it was about may have moved or gone.
  const act = async (what: string, run: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await run();
    } catch (e) {
      Alert.alert(what, failureText(e, { next: 'Nothing was changed. Try again.' }));
    } finally {
      busy.current = false;
      reload();
    }
  };

  // The flag for an agent: AgentFlagSheet asks for the reason and note (and can ask Claude for a fix), then this writes the note's changes and the purple flag. The sheet closes itself afterwards.
  const saveFlag = async (row: TroubleRow, flag: number, edit?: { tags: string[]; fields?: Record<string, string> }) => {
    if (busy.current) throw new Refusal('Another change is still saving. Try again in a moment.');
    busy.current = true;
    try {
      const { note } = row;
      if (edit) await saveNote(store, { id: note.id, deck: note.deck, model: note.model, fields: edit.fields ?? note.fields, tags: edit.tags });
      await setState(row.card, (s) => ({ ...s, flag }));
    } finally {
      busy.current = false;
      reload();
    }
  };

  const open = (row: TroubleRow) => {
    const options = [
      ...(canAddMnemonic(row.note) ? ['Write a mnemonic'] : []),
      ...(agentFlags ? ['Flag for Claude to check'] : []), 'Edit note', 'Card info', 'Suspend card', 'Cancel',
    ];
    const at = (label: string) => options.indexOf(label);
    showActionSheet({
      title: notePreview(row.note).front || undefined,
      options, cancelButtonIndex: at('Cancel'), destructiveButtonIndex: at('Suspend card'),
    }, (i) => {
      if (i === at('Write a mnemonic')) setHintFor(row);
      if (i === at('Flag for Claude to check')) setFlagFor(row);
      if (i === at('Edit note')) onEditNote({ noteId: row.note.id }, (result) => { if (result) reload(); });
      if (i === at('Card info')) onCardInfo(row.card.id);
      if (i === at('Suspend card')) act("Couldn't suspend this card", () => setState(row.card, (s) => ({ ...s, suspended: true })));
    });
  };

  const hintNote = hintFor?.note;
  const question = hintNote ? mnemonicQuestion(hintNote) : undefined;
  const preview = hintNote ? notePreview(hintNote) : undefined;

  const summary = !data ? '' : rows.length === 0
    ? (mode === 'most' ? 'No card here has been forgotten yet.' : `Nothing here was answered Again in the last ${RECENT_DAYS} days.`)
    : mode === 'most'
      ? `${rows.length.toLocaleString()} ${rows.length === 1 ? 'card has' : 'cards have'} been forgotten at least once. Suspended cards aren't listed.`
      : `${rows.length.toLocaleString()} ${rows.length === 1 ? 'card was' : 'cards were'} answered Again in the last ${RECENT_DAYS} days.`;

  return (
    <>
      {hintFor && hintNote && preview ? (
        <LeechHintSheet
          word={preview.front}
          gloss={preview.back}
          misses={hintFor.misses}
          suggest={suggestHints && question ? () => suggestHints(question) : undefined}
          onSkip={() => setHintFor(null)}
          onSave={async (hint) => {
            await saveNote(store, { id: hintNote.id, deck: hintNote.deck, model: hintNote.model, fields: withMnemonic(hintNote.fields, hint), tags: hintNote.tags });
            setHintFor(null);
            haptic.success();
            reload();
          }}
        />
      ) : null}
      {flagFor ? (
        <AgentFlagSheet
          word={notePreview(flagFor.note).front}
          reason={flagFor.card.flag === AGENT_FLAG ? flagReasonOf(flagFor.note.tags) : null}
          note={flagFor.card.flag === AGENT_FLAG ? flagNoteOf(flagFor.note.tags) : ''}
          onSave={(reason, text) => saveFlag(flagFor, AGENT_FLAG, { tags: withFlagReason(flagFor.note.tags, reason, text) })}
          onRemove={flagFor.card.flag === AGENT_FLAG ? () => saveFlag(flagFor, 0) : undefined}
          fix={fixFlaggedCard ? async (reason, text, thread) => checkFix(flagFor.note, await fixFlaggedCard(fixRequest(flagFor.note, reason, text, thread))) : undefined}
          onApply={(proposal) => saveFlag(flagFor, 0, { tags: withoutFlag(flagFor.note.tags), fields: withFix(flagFor.note.fields, proposal) })}
          onClose={() => setFlagFor(null)}
        />
      ) : null}
      <Screen title="Trouble cards">
        {!data && error ? (
          <Loading error={error} onRetry={reload} />
        ) : !data ? (
          <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={readable}>
            <Ghost>
              <View style={{ gap: space.m, paddingTop: space.xs, paddingBottom: space.l }}>
                <View style={{ flexDirection: 'row', gap: space.s, paddingHorizontal: space.l }}>
                  <Real><Chip label="All decks" selected onPress={nothing} /></Real>
                  {['German', 'Polish', 'Russian'].map((d) => <Chip key={d} label={d} selected={false} onPress={nothing} />)}
                </View>
                <Real><View style={{ paddingHorizontal: space.l }}><Segments options={MODES} value={mode} onChange={setMode} /></View></Real>
              </View>
              <SheetTop>
                <View style={{ paddingHorizontal: SHEET_PAD, paddingBottom: space.s, gap: space.xs }}>
                  <SectionTitle>Times forgotten</SectionTitle>
                  <Help>{ghostWords(78)}</Help>
                </View>
              </SheetTop>
              <OnPaper>
                <View style={{ backgroundColor: paper.bg }}>{SAMPLE_ROWS.map((row, i) => <RowFace key={i} {...row} first={i === 0} />)}</View>
              </OnPaper>
              <SheetEnd />
            </Ghost>
          </ScrollView>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(r) => r.card.id}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={readable}
            // The paper goes on past the last card, so the table never shows under it.
            ListFooterComponent={SheetEnd}
            ListHeaderComponent={
              <>
                <View style={{ gap: space.m, paddingTop: space.xs, paddingBottom: space.l }}>
                  {tops.length > 1 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l }}>
                      {[null, ...tops].map((d) => <Chip key={d ?? '*'} label={d ?? 'All decks'} selected={scope === d} onPress={() => setScope(d)} />)}
                    </ScrollView>
                  ) : null}
                  <View style={{ paddingHorizontal: space.l }}><Segments options={MODES} value={mode} onChange={setMode} /></View>
                </View>
                <SheetTop>
                  <View style={{ paddingHorizontal: SHEET_PAD, paddingBottom: space.s, gap: space.xs }}>
                    {rows.length ? <SectionTitle>{mode === 'most' ? 'Times forgotten' : 'Times answered Again'}</SectionTitle> : null}
                    <Help>{summary}</Help>
                  </View>
                </SheetTop>
              </>
            }
            renderItem={({ item, index }) => (
              <OnPaper><Row row={item} mode={mode} noteType={data.noteTypes.get(item.note.model)} first={index === 0} onPress={() => open(item)} /></OnPaper>
            )}
          />
        )}
      </Screen>
    </>
  );
}

/** Room for a count in the hundreds, at the text's normal size, so every row's words start at the same place. */
const COUNT_WIDTH = 56;

/** As long as a list's first rows are, for the skeleton: a leech or two at the top, then the rest. */
const SAMPLE_ROWS = [[14, 38, 9, true], [11, 29, 12, true], [9, 31, 10, false], [8, 22, 8, false], [7, 26, 14, false], [7, 19, 9, false], [6, 21, 11, false], [6, 17, 8, false]]
  .map(([misses, answers, word, leech]) => ({ misses: misses as number, answers: answers as number, front: ghostWords(word as number), back: ghostWords(10), kind: 'Thai to English', leech: leech as boolean, flagged: false }));

/** One card on the sheet: how often it was missed, large, then the word and what kind of card it is. */
function Row({ row, mode, noteType, first, onPress }: { row: TroubleRow; mode: TroubleMode; noteType: NoteType | undefined; first: boolean; onPress: () => void }) {
  const c = useTheme();
  const { front, back } = notePreview(row.note);
  const flagged = row.card.flag === AGENT_FLAG;
  const kind = cardTypeName(row.card, noteType);
  const missed = mode === 'most'
    ? `Forgotten ${row.misses.toLocaleString()} ${row.misses === 1 ? 'time' : 'times'} in ${row.answers.toLocaleString()} ${row.answers === 1 ? 'answer' : 'answers'}`
    : `Again ${row.misses.toLocaleString()} of ${row.answers.toLocaleString()} ${row.answers === 1 ? 'review' : 'reviews'}`;
  return (
    <HoverPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[front || 'Empty note', back, kind, missed, row.leech ? 'Leech' : '', flagged ? 'Flagged for Claude' : ''].filter(Boolean).join(', ')}
      accessibilityHint="Shows what you can do about this card"
      style={({ pressed }) => ({ backgroundColor: pressed ? c.fill : c.bg })}
    >
      <RowFace misses={row.misses} answers={row.answers} front={front} back={back} kind={kind} leech={row.leech} flagged={flagged} first={first} />
    </HoverPressable>
  );
}

function RowFace({ misses, answers, front, back, kind, leech, flagged, first }: { misses: number; answers: number; front: string; back: string; kind: string; leech: boolean; flagged: boolean; first: boolean }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: SHEET_PAD }}>
      {first ? null : <Divider inset={SHEET_PAD} end={SHEET_PAD} />}
      <View style={{ minWidth: COUNT_WIDTH * fontScale, alignItems: 'center' }}>
        <Text style={{ ...type.deckCount, fontSize: 28, lineHeight: 34, color: c.danger, fontVariant: ['tabular-nums'] }}>{misses.toLocaleString()}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`of ${answers.toLocaleString()}`}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ ...type.headline, color: c.text }}>
          {front || '(empty)'}{back ? <Text style={{ ...type.body, fontWeight: '400', color: c.textSecondary }}>{`  ${back}`}</Text> : null}
        </Text>
        {kind ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{kind}</Text> : null}
        {leech ? <Text style={{ ...type.footnote, fontWeight: '600', color: c.danger }}>Leech</Text> : null}
        {flagged ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <Icon name="flag.fill" size={13} color={c.flags[AGENT_FLAG]} />
            <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>Flagged for Claude</Text>
          </View>
        ) : null}
      </View>
      <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />
    </View>
  );
}
