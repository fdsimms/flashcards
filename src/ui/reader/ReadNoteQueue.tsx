import React, { useRef, useState } from 'react';
import { Alert, LayoutAnimation, View } from 'react-native';
import { failureText } from '../../core/failure';
import { ghostWords, nothing } from '../../core/ghost';
import { notePictures } from '../../core/noteIcon';
import { noClaudeKey } from '../../core/serverCopy';
import { type NoteQueue, type QueuedNote } from '../../reader/api';
import type { HeldWords } from '../../reader/heldNotes';
import { htmlToLine } from '../../core/html';
import { droppedNotice, firstReady, hasDraft, isRetrying, isWorking, needsChoice, notWorthKeeping } from '../../reader/noteQueue';
import type { DroppedWord } from '../../reader/noteQueueStore';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import type { Approval } from '../useApproveQueued';
import { Button, Card, CloseButton, Divider, EmptyState, ErrorNote, Group, HeaderAction, Help, Icon, Screen, SectionTitle, Tappable, Text } from '../kit';
import { NoteIcon } from '../NoteIcon';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { hairline, MIN_TAP, radius, smooth, space, type, usePaper, useTheme } from '../theme';

/** Time for one note editor to finish closing before the next opens over it. */
const BETWEEN_EDITORS_MS = 400;

const STATUS = {
  ready: { icon: 'checkmark.circle.fill', label: 'Ready' },
  waiting: { icon: 'clock', label: 'Waiting' },
  failed: { icon: 'exclamationmark.triangle.fill', label: 'Failed' },
} as const;

/** A failed word the server will try again by itself: no button, since there's nothing to do yet. */
const RETRYING = { icon: 'clock', label: 'Trying again' } as const;

/** A failed word whose note is written but for its romanization: the owner decides what to do with it. */
const CHECK = { icon: 'exclamationmark.triangle.fill', label: 'Check romanization' } as const;

/** A ready note the deck refused when it was approved (a duplicate): shown on its row. */
const REFUSED = { icon: 'exclamationmark.triangle.fill', label: 'Not added' } as const;

/** A ready word that could be more than one word: opened to choose, and left out of Approve all. */
const CHOOSE = { icon: 'questionmark.circle.fill', label: 'Choose a word' } as const;

/** A note "Approve all" has saved, while the list holds still until the approval ends. */
const ADDED = { icon: 'checkmark.circle.fill', label: 'Added' } as const;

/** Words taken off the queue because the deck already had them: a card the owner can close once read. */
function DroppedCard({ line, onDismiss }: { line: string; onDismiss: () => void }) {
  const c = useTheme();
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingRight: space.xs }}>
      <Icon name="info.circle" size={22} color={c.accent} />
      <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{line}</Text>
      <CloseButton label="Dismiss" onPress={onDismiss} />
    </Card>
  );
}

function NoteRow({ note, first, refusal, added, locked, pending, adopting, onOpen, onRetry, onUseDraft, onEditDraft, onRemove, onStopReviewing }: {
  note: QueuedNote;
  first: boolean;
  /** Why the deck refused this note the last time it was approved; it stays queued, marked, until it's opened or removed. */
  refusal?: string;
  /** Saved by "Approve all" while the list is held still: shown as "Added" until the approval ends and the row leaves. */
  added?: boolean;
  /** An approval is running: nothing on the row can be tapped. */
  locked?: boolean;
  /** A retry or removal for this word is waiting on the server: its buttons show it and can't be tapped again. */
  pending?: boolean;
  /** For a WaniKani word the collection already has a note for: what saving changes in that note (`adoptionLine`). */
  adopting?: string;
  onOpen: () => void;
  onRetry: () => void;
  /** A word with a draft: use it as Claude wrote it (it moves to Ready to review), or open it in the editor to fix. */
  onUseDraft: () => void;
  onEditDraft: () => void;
  onRemove: () => void;
  /** A WaniKani word judged not worth a card: skip it in WaniKani and take it off the queue. */
  onStopReviewing?: () => void;
}) {
  const c = useTheme();
  const choose = needsChoice(note);
  // A word not worth keeping sits in its own section, which says so: no status beside it, and its two buttons below.
  const unwanted = notWorthKeeping(note);
  const retrying = isRetrying(note);
  const draft = hasDraft(note) ? note.draft : null;
  const { icon, label } = added ? ADDED : refusal ? REFUSED : choose ? CHOOSE : draft ? CHECK : retrying ? RETRYING : STATUS[note.state];
  const color = refusal ? c.danger : choose || draft ? c.warningInk : note.state === 'ready' ? c.good : note.state === 'failed' && !retrying ? c.danger : c.textSecondary;
  const meaning = htmlToLine(note.fields.Meaning ?? note.meaning);
  // A word typed the way it sounds shows how it's really written beside it.
  const word = note.spelling ? `${note.entry} → ${note.spelling}` : note.entry;
  // Approve all saves a note without opening it, so its picture has to be seen here.
  const pictures = notePictures(note.fields.Icon ?? '', note.fields.PartOfSpeech ?? '');
  // A ready note's section already says so. "Added" takes the deck's place, so no row grows during an approval.
  const status = unwanted || label === STATUS.ready.label ? null : (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      <Icon name={icon} size={14} color={color} />
      <Text style={{ ...type.footnote, color, flexShrink: 1 }}>{label}</Text>
    </View>
  );
  return (
    <View style={{ opacity: added ? 0.55 : 1 }}>
      {first ? null : <Divider inset={space.l} />}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Tappable
          onPress={() => { haptic.tap(); onOpen(); }}
          disabled={note.state === 'waiting' || retrying || !!draft || locked || pending || unwanted}
          accessibilityRole="button"
          accessibilityLabel={`${note.spelling ? `${note.entry}, written ${note.spelling}` : note.entry}. ${meaning ? `${meaning}. ` : ''}${label}. ${note.state === 'ready' ? 'Review' : note.state === 'failed' && !retrying && !draft ? 'Fill in by hand' : ''}`}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP + space.l, paddingVertical: space.m, paddingLeft: space.l }}
        >
          <View style={{ flex: 1, gap: space.xs }}>
            <Text style={{ ...type.headline, color: c.text }}>{word}</Text>
            {meaning ? <Text numberOfLines={1} style={{ ...type.subhead, color: c.textSecondary }}>{meaning}</Text> : null}
            {added ? null : <Text numberOfLines={1} style={{ ...type.footnote, color: c.textTertiary }}>{note.wanikani_id ? `${note.deck} (WaniKani)` : note.deck}</Text>}
            {status}
          </View>
          {pictures.map((picture, k) => <NoteIcon key={k} picture={picture} size="row" label="Its picture" box={{ width: 76, height: 76, borderRadius: radius.l, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, backgroundColor: c.surface }} />)}
        </Tappable>
        <CloseButton label={`Remove ${note.entry} from the queue`} onPress={onRemove} disabled={locked} busy={pending} />
      </View>
      {refusal ? (
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.m }}>
          <Text style={{ ...type.footnote, color: c.danger }}>{refusal}</Text>
        </View>
      ) : null}
      {note.state === 'ready' && (adopting || note.keep === 'kanji' || unwanted) ? (
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.m, gap: space.s, alignItems: 'flex-start' }}>
          {adopting ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{adopting}</Text>
            : note.keep === 'kanji' ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Kanji aid: gets its front card only.${note.keep_reason ? ` ${note.keep_reason}` : ''}`}</Text>
              : note.keep_reason ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{note.keep_reason}</Text> : null}
          {unwanted ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <HeaderAction label="Stop reviewing" onPress={() => { if (!locked) onStopReviewing?.(); }} busy={pending} />
              <HeaderAction label="Keep it" onPress={() => { if (!locked && !pending) onOpen(); }} />
            </View>
          ) : null}
        </View>
      ) : null}
      {draft ? (
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.m, gap: space.s, alignItems: 'flex-start' }}>
          <DraftLine label="Word" value={draft.transliteration} />
          <DraftLine label="Sentence" value={draft.romanization} />
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{note.error.replace(/ Try again\.$/, '')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            <HeaderAction label="Use it" onPress={onUseDraft} busy={pending} />
            <HeaderAction label="Edit" onPress={onEditDraft} busy={pending} />
            <HeaderAction label="Try again" onPress={onRetry} busy={pending} />
            <HeaderAction label="Remove" onPress={onRemove} busy={pending} />
          </View>
        </View>
      ) : retrying ? (
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.m, gap: space.s, alignItems: 'flex-start' }}>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{note.error ? `${note.error.replace(/ Try again\.$/, '')} Claude will try again in a few minutes.` : 'Claude will try again in a few minutes.'}</Text>
          <HeaderAction label="Try again now" onPress={onRetry} busy={pending} />
        </View>
      ) : note.state === 'failed' ? (
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.m, gap: space.s, alignItems: 'flex-start' }}>
          <Text style={{ ...type.footnote, color: c.danger }}>{note.error || "Couldn't fill this one in."}</Text>
          <HeaderAction label="Try again" onPress={onRetry} busy={pending} />
        </View>
      ) : null}
    </View>
  );
}

/** One of a draft's two romanizations, as Claude wrote it, in a quiet box; "Missing" when it wrote none. */
function DraftLine({ label, value }: { label: string; value: string }) {
  const c = useTheme();
  return (
    <View style={{ alignSelf: 'stretch', backgroundColor: c.fill, borderRadius: radius.m, paddingHorizontal: space.m, paddingVertical: space.s, gap: space.xs }}>
      <Text style={{ ...type.caption, color: c.textTertiary }}>{label.toUpperCase()}</Text>
      <Text style={{ ...type.body, color: value ? c.text : c.textTertiary }}>{value || 'Missing'}</Text>
    </View>
  );
}

/** A word held on the phone while offline (heldNotes.ts): not on the server yet, so there's nothing to open. */
function HeldRow({ entry, meaning, deck, first, onRemove }: { entry: string; meaning: string; deck: string; first: boolean; onRemove: () => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {first ? null : <Divider inset={space.l} />}
      <View accessible accessibilityLabel={`${entry}. ${meaning ? `${meaning}. ` : ''}Not sent yet`} style={{ flex: 1, gap: space.xs, minHeight: MIN_TAP + space.l, paddingVertical: space.m, paddingLeft: space.l, justifyContent: 'center' }}>
        <Text style={{ ...type.headline, color: c.text }}>{entry}</Text>
        {meaning ? <Text numberOfLines={1} style={{ ...type.subhead, color: c.textSecondary }}>{meaning}</Text> : null}
        <Text numberOfLines={1} style={{ ...type.footnote, color: c.textTertiary }}>{deck}</Text>
      </View>
      <CloseButton label={`Remove ${entry}`} onPress={onRemove} />
    </View>
  );
}

/**
 * The words in the note queue, by state. A ready note (or a failed one, to fill in by hand) opens in the
 * note editor with what Claude wrote in it; saving there is the approval, and the word leaves the queue
 * once it's saved. "Review" goes through the ready notes one after another until one is cancelled.
 * "Approve all" adds every ready note as written, after an alert naming how many. This screen writes
 * nothing to the deck itself: both ways save through its props (CLAUDE.md, Read & Listen).
 */
export function ReadNoteQueue({ queue, error, dropped, held, adopting, getItems, onReview, onApproveAll, onRetry, onAcceptDraft, onRemove, onStopReviewing, onRemoveHeld, onRefresh }: {
  /** Null until the server has answered. */
  queue: NoteQueue | null;
  /** The last problem reaching the server, if the last ask failed. */
  error: string | null;
  /** Words taken off the queue because the deck already had them (useNoteQueue), said once here. */
  dropped: DroppedWord[];
  /** Words added while offline, sent to the server when the connection comes back (useNoteQueue). */
  held: HeldWords[];
  /** Queue id to what saving it changes in a note the collection already has, for a WaniKani word (`adoptionLine`). */
  adopting: Record<number, string>;
  /** A WaniKani word not worth keeping: left out of WaniKani's reviews on this phone, and off the queue. */
  onStopReviewing: (note: QueuedNote) => Promise<void>;
  onRemoveHeld: (deck: string, entry: string) => void;
  /** The queue as it is now, since the screen's own copy is stale once an editor has closed. */
  getItems: () => QueuedNote[];
  /** Opens the note editor with the word filled in, resolving true once the note is saved. */
  onReview: (note: QueuedNote) => Promise<boolean>;
  /** Saves every ready note as it is and takes it off the queue (useApproveQueued); the alert asking first is this screen's. */
  onApproveAll: (notes: QueuedNote[], onProgress: (done: number, id: number, saved: boolean) => void) => Promise<Approval>;
  onRetry: (id: number) => Promise<void>;
  /** Makes a word's draft its note, ready to review, and returns it (undefined if the server has no such word). */
  onAcceptDraft: (id: number) => Promise<QueuedNote | undefined>;
  onRemove: (id: number) => Promise<void>;
  onRefresh: () => void;
}) {
  const paper = usePaper();
  const [problem, setProblem] = useState<string | null>(null);
  /** Duplicate notices the owner closed. A line that changes (another word dropped into the same deck) reads as new and shows again. */
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [approving, setApproving] = useState(false);
  /** Queue id to the reason the last "Approve all" didn't add it. Replaced on each approval. */
  const [refused, setRefused] = useState<Record<number, string>>({});
  const reviewing = useRef(false);
  /**
   * While "Approve all" runs, the ready notes as they were when it was tapped. The list shows these instead
   * of the live queue, so rows stay put (marked "Added" as they save) and the counts hold still, then the
   * saved ones leave together when the approval ends.
   */
  const [freeze, setFreeze] = useState<{ notes: QueuedNote[]; added: number[]; done: number } | null>(null);

  /** Queue ids with a retry or removal in flight, so a slow server shows on the row and a second tap does nothing. */
  const [pending, setPending] = useState<number[]>([]);

  /** `what` says what failed, e.g. "Couldn't remove kot from the queue." */
  const act = async (id: number, what: string, job: () => Promise<void>) => {
    if (pending.includes(id)) return;
    setProblem(null);
    setPending((p) => [...p, id]);
    try { await job(); } catch (e) { setProblem(failureText(e, { what, next: 'Try again.' })); }
    finally { setPending((p) => p.filter((x) => x !== id)); }
  };

  // `all` goes on through the ready notes after this one; a failed word filled in by hand is just itself.
  const review = async (first: QueuedNote, all: boolean) => {
    // A second tap while an editor is open would open another over it.
    if (reviewing.current) return;
    reviewing.current = true;
    setProblem(null);
    try {
      let note: QueuedNote | undefined = first;
      while (note) {
        const saved = await onReview(note);
        if (!saved) break;
        try {
          await onRemove(note.id);
        } catch (e) {
          setProblem(failureText(e, { what: "Saved the note, but couldn't take it off the queue.", next: 'Remove it from the list yourself.' }));
          break;
        }
        note = all ? firstReady(getItems()) : undefined;
        if (note) await new Promise((resolve) => setTimeout(resolve, BETWEEN_EDITORS_MS));
      }
    } finally {
      reviewing.current = false;
    }
  };

  // The alert names how many notes are added, and its button is the approval (useApproveQueued).
  const approveAll = () => {
    // A word judged not worth keeping is the owner's to decide on its row, like one that needs a choice.
    const ready = getItems().filter((x) => x.state === 'ready' && !(x.id in refused) && !notWorthKeeping(x));
    // A word that could be more than one is the owner's to choose, so it's never approved unopened.
    const notes = ready.filter((x) => !needsChoice(x));
    const left = ready.length - notes.length;
    const leftLine = left === 1
      ? '1 word matches more than one entry, so it stays here until you open it and pick one.'
      : `${left} words each match more than one entry, so they stay here until you open each one and pick.`;
    if (!notes.length) {
      if (left) Alert.alert(left === 1 ? 'This word needs a choice' : 'These words need a choice', leftLine);
      return;
    }
    const updating = notes.filter((x) => x.id in adopting).length;
    const updatingLine = updating === 1 ? ' 1 of them updates a note you already have, as its row says.'
      : updating ? ` ${updating} of them update notes you already have, as their rows say.` : '';
    Alert.alert(
      notes.length === 1 ? 'Add 1 note to your deck?' : `Add ${notes.length} notes to your deck?`,
      `They're saved as Claude wrote them, without opening each one. To change one first, open it from the list instead.${updatingLine}${left ? ` ${leftLine}` : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: notes.length === 1 ? 'Add 1 note' : `Add ${notes.length} notes`,
          onPress: async () => {
            if (reviewing.current) return;
            reviewing.current = true;
            setApproving(true);
            setProblem(null);
            setFreeze({ notes, added: [], done: 0 });
            try {
              const done = await onApproveAll(notes, (count, id, saved) => {
                setFreeze((f) => (f ? { ...f, done: count, added: saved ? [...f.added, id] : f.added } : f));
              });
              haptic.success();
              // The saved rows leave together, once, instead of one at a time as each is saved.
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setFreeze(null);
              setRefused(Object.fromEntries(done.refused.map((r) => [r.id, r.reason])));
              const lines = [
                ...(done.refused.length ? [`Added ${done.saved} of ${notes.length} notes. ${done.refused.length === 1 ? "The one that wasn't added is" : "The ones that weren't added are"} still queued, with the reason on ${done.refused.length === 1 ? 'its' : 'their'} row.`] : []),
                ...(done.stuck.length ? [failureText(done.stuckError, { what: `Saved ${done.stuck.join(', ')} but couldn't take ${done.stuck.length === 1 ? 'it' : 'them'} off the queue.`, next: `Remove ${done.stuck.length === 1 ? 'it' : 'them'} from the list yourself.` })] : []),
              ];
              if (lines.length) setProblem(lines.join('\n'));
            } catch (e) {
              setFreeze(null);
              setProblem(failureText(e, { what: "Couldn't add the notes.", next: 'Try again.' }));
            } finally {
              reviewing.current = false;
              setApproving(false);
            }
          },
        },
      ],
    );
  };

  const items = queue?.items ?? [];
  // During an approval the ready section shows the notes as they were when it started, not the shrinking queue.
  const readyRows = freeze ? freeze.notes : items.filter((x) => x.state === 'ready' && !notWorthKeeping(x));
  const sections = [
    { key: 'ready', title: 'Ready to review', rows: readyRows },
    { key: 'unwanted', title: 'Not worth keeping', rows: freeze ? [] : items.filter(notWorthKeeping) },
    { key: 'check', title: 'Needs a look', rows: items.filter(hasDraft) },
    { key: 'waiting', title: 'Filling in', rows: items.filter(isWorking) },
    { key: 'failed', title: "Couldn't fill in", rows: items.filter((x) => x.state === 'failed' && !isRetrying(x) && !hasDraft(x)) },
  ].filter((s) => s.rows.length);
  const ready = freeze ? freeze.notes[0] : firstReady(items);
  // Approve all skips the notes the deck just refused; Review still opens them, to change the word.
  const approvable = items.filter((x) => x.state === 'ready' && !(x.id in refused) && !notWorthKeeping(x)).length;

  return (
    <Screen
      title="Queued notes"
      {...sheetFooter(paper, ready ? (
        <>
          <Button label={readyRows.length === 1 ? 'Review 1 note' : `Review ${readyRows.length} notes`} onPress={() => review(ready, true)} disabled={approving} />
          {approvable || freeze ? <Button variant="secondary" label={approvable === 1 ? 'Approve 1 note' : `Approve all ${approvable}`} onPress={approveAll} busy={approving} busyLabel={freeze ? `Adding ${Math.min(freeze.done + 1, freeze.notes.length)} of ${freeze.notes.length}` : undefined} /> : null}
        </>
      ) : null)}
    >
      <SheetScroll>
        {queue && !queue.available ? (
          <ErrorNote message={noClaudeKey('fill in notes', 'try again')} onRetry={onRefresh} />
        ) : null}
        {error ? <ErrorNote message={error} onRetry={onRefresh} /> : null}
        {problem ? <ErrorNote message={problem} /> : null}
        {droppedNotice(dropped).filter((line) => !dismissed.includes(line)).map((line) => (
          <DroppedCard key={line} line={line} onDismiss={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setDismissed((d) => [...d, line]); }} />
        ))}
        {!queue && !error ? (
          <Ghost style={{ gap: space.s }}>
            <SectionTitle unread>Ready to review (12)</SectionTitle>
            <Group>
              {[6, 9, 5, 8, 7, 10].map((n, i) => (
                <NoteRow key={i} first={i === 0} note={{ id: i, language: 'es', deck: ghostWords(9), entry: ghostWords(n), meaning: ghostWords(n * 2), state: 'ready', fields: {}, error: '' }} onOpen={nothing} onRetry={nothing} onUseDraft={nothing} onEditDraft={nothing} onRemove={nothing} />
              ))}
            </Group>
          </Ghost>
        ) : null}
        {held.map((group, g) => (
          <View key={`held-${g}`} style={{ gap: space.s }}>
            <SectionTitle>{`${group.problem ? "Couldn't send to Claude" : 'Waiting to send'} (${group.entries.length})`}</SectionTitle>
            {group.problem ? <ErrorNote message={group.problem} /> : <Help>{"Couldn't reach your server when these were added. They go to Claude once it answers."}</Help>}
            <Group accessibilityRole="list">
              {group.entries.map((e, i) => (
                <HeldRow key={e.entry} entry={e.entry} meaning={e.meaning} deck={group.deck} first={i === 0} onRemove={() => onRemoveHeld(group.deck, e.entry)} />
              ))}
            </Group>
          </View>
        ))}
        {queue && !items.length && !held.length ? <EmptyState icon="tray" title="No words waiting" body="Use Quick add on the deck list to add words, and Claude fills in the rest." /> : null}
        {sections.map((section) => (
          <View key={section.key} style={{ gap: space.s }}>
            <SectionTitle>{`${section.title} (${section.rows.length})`}</SectionTitle>
            <Group accessibilityRole="list">
              {section.rows.map((note, i) => (
                <NoteRow
                  key={note.id}
                  note={note}
                  first={i === 0}
                  refusal={freeze ? undefined : refused[note.id]}
                  added={freeze?.added.includes(note.id)}
                  locked={approving}
                  pending={pending.includes(note.id)}
                  adopting={adopting[note.id]}
                  onOpen={() => review(note, note.state === 'ready' && !notWorthKeeping(note))}
                  onStopReviewing={() => act(note.id, `Couldn't stop reviewing ${note.entry}.`, () => onStopReviewing(note))}
                  onRetry={() => act(note.id, `Couldn't ask Claude again for ${note.entry}.`, () => onRetry(note.id))}
                  onUseDraft={() => act(note.id, `Couldn't use the romanization for ${note.entry}.`, async () => { await onAcceptDraft(note.id); })}
                  onEditDraft={() => act(note.id, `Couldn't open ${note.entry}.`, async () => {
                    const ready = await onAcceptDraft(note.id);
                    if (ready) void review(ready, false);
                  })}
                  onRemove={() => act(note.id, `Couldn't remove ${note.entry} from the queue.`, () => onRemove(note.id))}
                />
              ))}
            </Group>
            {section.key === 'check' ? <Help>{"Claude wrote these notes, but its romanization didn't pass the checks. Use it moves the note to Ready to review as written. Edit opens it so you can fix the romanization. Try again asks Claude to write it again."}</Help> : null}
            {section.key === 'unwanted' ? <Help>{"Claude doesn't think these are worth a card, even to help with a kanji. Stop reviewing takes the word out of your WaniKani reviews. Keep it opens it in the note editor."}</Help> : null}
          </View>
        ))}
        {items.length ? <Help>Claude fills in new words in a few minutes. They only join your deck once you save them.</Help> : null}
      </SheetScroll>
    </Screen>
  );
}
