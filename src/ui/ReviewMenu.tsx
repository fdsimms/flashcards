import { Stack } from 'expo-router';
import React from 'react';
import type { TextSize } from '../reader/fonts';
import { textRows, type TextFont } from './textMenu';

/**
 * The "…" menu of Review's header: what can be done to the card on screen besides answering it,
 * in groups: the card (bury, suspend, Flag and Schedule as submenus), what to do with it now (ask Claude, say its sentence is odd, cram, replay), This note
 * and This session as submenus, and info. It fits on the screen without scrolling. Flag is a submenu with the card's current
 * color checked, so choosing one doesn't open a second sheet. Forget is the destructive one: it
 * clears the card's memory (and asks first). Each of them, and a flag, can be taken back with Undo
 * (Review's `actions`), as an answer can.
 *
 * A plain function called inside `<Stack.Toolbar>`, not a component to render there: the toolbar keeps only
 * its own Button, Menu, Spacer and View children and silently drops any other element, so `<ReviewMenu />`
 * left the whole menu off the header.
 */
export function reviewMenu({ text, textSize, flag, flagNames, marked, onMark, onReplay, onReposition, onGradeNow, onPreviousCardInfo, whiteboardOn, onWhiteboard, autoAdvanceOn, onAutoAdvance, cramOn, onCram, onLesson, onAskClaude, onOddSentence, onMnemonic, onLinkConfused, onFlag, onAgentFlag, onBuryCard, onBuryNote, onSuspend, onSuspendNote, onDueDate, onForget, onCardInfo, onBrowse, quietOn, onQuiet, onSettings }: {
  /** The Text submenu's font rows, for the card's language; none when `code` is missing (a deck with its own card font). */
  text: TextFont;
  /** The Text size shared with Read & Listen, which scales the card's text. */
  textSize: { value: TextSize; onChange: (s: TextSize) => void };
  /** The card's flag, 0 for none. */
  flag: number;
  /** The seven flags' names, Red first, as the learner named them (`flagNames`). */
  flagNames: string[];
  /** Whether the note has Anki's `marked` tag, and Mark note, which adds or takes it off. */
  marked: boolean;
  onMark: () => void;
  /** Plays the side's audio again; missing when the card has none to play. */
  onReplay?: () => void;
  /** Repositions the card among the new cards (Anki's Reposition); missing for a card that isn't new. */
  onReposition?: () => void;
  /** Answers the card with a rating without showing the answer (Anki's Grade Now): 1 Again to 4 Easy. */
  onGradeNow: (rating: 1 | 2 | 3 | 4) => void;
  /** Card info for the card answered last; missing before the first answer. */
  onPreviousCardInfo?: () => void;
  /** Whether the whiteboard is up over the card (Whiteboard.tsx), and its toggle. */
  whiteboardOn: boolean;
  onWhiteboard: () => void;
  /** Whether Auto Advance is on for this session (useAutoAdvance.ts), and its toggle. */
  autoAdvanceOn: boolean;
  onAutoAdvance: () => void;
  /** Whether the card is marked to come back a few more times this session (src/core/miniCram.ts). */
  cramOn: boolean;
  /** Marks or unmarks the card for a mini cram; missing for a card that can't (a skill card, which has its own drill). */
  onCram?: () => void;
  /** Opens a sentence frame's lesson again; missing on any other card, and once the answer is showing. */
  onLesson?: () => void;
  /** Opens Ask Claude for the card on screen. */
  onAskClaude: () => void;
  /** Leaves the word out of the sentence on screen and asks another (useOddSentence.ts); missing when there's no sentence made from one of the learner's words. */
  onOddSentence?: () => void;
  /** Write a mnemonic for the word; missing when the card's note can't take one (`canAddMnemonic`). */
  onMnemonic?: () => void;
  /** Link the word to one it's mixed up with (src/core/confusedPairs.ts); missing when the note can't be linked (`canLinkConfused`). */
  onLinkConfused?: () => void;
  onFlag: (flag: number) => void;
  /** Missing while nothing could check the card: Claude reaches the collection only through the sync server. */
  onAgentFlag?: () => void;
  onBuryCard: () => void;
  onBuryNote: () => void;
  onSuspend: () => void;
  /** Suspends every card of the note still studied (Anki's Suspend note). */
  onSuspendNote: () => void;
  onDueDate: () => void;
  onForget: () => void;
  onCardInfo: () => void;
  /** Opens Browse on this deck; missing for a filtered deck, which has no notes of its own. */
  onBrowse?: () => void;
  /** Whether Quiet mode is on (src/core/quietMode.ts), and the choices for its length (or turning it off). */
  quietOn: boolean;
  onQuiet: () => void;
  /** Whether Review shows how long each answer took to bring up the next card. */
  /** Opens Settings, Decks and cards: answer buttons, swiping, Thai text size, furigana. */
  onSettings: () => void;
}) {
  return (
    <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More for this card: bury, suspend, flag, schedule, ask Claude, cram, replay audio, this note, this session, card info, browse the deck or card settings">
      <Stack.Toolbar.Menu inline>
        <Stack.Toolbar.MenuAction icon="eye.slash" onPress={onBuryCard}>Bury card</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="pause.circle" onPress={onSuspend}>Suspend card</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.Menu title="Flag" icon="flag">
          {flagNames.map((name, i) => (
            <Stack.Toolbar.MenuAction key={i} isOn={flag === i + 1} onPress={() => onFlag(i + 1)}>{name}</Stack.Toolbar.MenuAction>
          ))}
          {flag ? <Stack.Toolbar.MenuAction icon="flag.slash" onPress={() => onFlag(0)}>Remove flag</Stack.Toolbar.MenuAction> : null}
          {onAgentFlag ? <Stack.Toolbar.MenuAction icon="sparkles" onPress={onAgentFlag}>Flag for Claude to check</Stack.Toolbar.MenuAction> : null}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu title="Schedule" icon="calendar">
          <Stack.Toolbar.MenuAction icon="calendar" onPress={onDueDate}>Set due date</Stack.Toolbar.MenuAction>
          {onReposition ? <Stack.Toolbar.MenuAction icon="arrow.up.arrow.down" onPress={onReposition}>Reposition</Stack.Toolbar.MenuAction> : null}
          <Stack.Toolbar.Menu title="Grade now" icon="checkmark.circle">
            <Stack.Toolbar.MenuAction onPress={() => onGradeNow(1)}>Again</Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction onPress={() => onGradeNow(2)}>Hard</Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction onPress={() => onGradeNow(3)}>Good</Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction onPress={() => onGradeNow(4)}>Easy</Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
          <Stack.Toolbar.MenuAction icon="arrow.counterclockwise" destructive onPress={onForget}>Forget card</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.Menu inline>
        <Stack.Toolbar.MenuAction icon="sparkles" onPress={onAskClaude}>Ask Claude</Stack.Toolbar.MenuAction>
        {onOddSentence ? <Stack.Toolbar.MenuAction icon="exclamationmark.bubble" onPress={onOddSentence}>This sentence is odd</Stack.Toolbar.MenuAction> : null}
        {onLesson ? <Stack.Toolbar.MenuAction icon="book" onPress={onLesson}>Lesson</Stack.Toolbar.MenuAction> : null}
        {onCram ? <Stack.Toolbar.MenuAction icon="repeat" isOn={cramOn} onPress={onCram}>Cram this card</Stack.Toolbar.MenuAction> : null}
        {onReplay ? <Stack.Toolbar.MenuAction icon="speaker.wave.2" onPress={onReplay}>Replay audio</Stack.Toolbar.MenuAction> : null}
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.Menu inline>
        <Stack.Toolbar.Menu title="This note" icon="note.text">
          <Stack.Toolbar.MenuAction icon="eye.slash.fill" onPress={onBuryNote}>Bury note</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="pause.circle.fill" onPress={onSuspendNote}>Suspend note</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="star" isOn={marked} onPress={onMark}>Mark note</Stack.Toolbar.MenuAction>
          {onMnemonic ? <Stack.Toolbar.MenuAction icon="lightbulb" onPress={onMnemonic}>Write a mnemonic</Stack.Toolbar.MenuAction> : null}
          {onLinkConfused ? <Stack.Toolbar.MenuAction icon="arrow.left.arrow.right" onPress={onLinkConfused}>Link a confusing word</Stack.Toolbar.MenuAction> : null}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu title="This session" icon="slider.horizontal.3">
          <Stack.Toolbar.MenuAction icon="speaker.slash" isOn={quietOn} onPress={onQuiet}>Quiet mode</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="pencil.tip" isOn={whiteboardOn} onPress={onWhiteboard}>Whiteboard</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="forward.end.alt" isOn={autoAdvanceOn} onPress={onAutoAdvance}>Auto advance</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.Menu title="Text" icon="textformat.size">
            {textRows(text, textSize)}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.Menu inline>
        <Stack.Toolbar.MenuAction icon="info.circle" onPress={onCardInfo}>Card info</Stack.Toolbar.MenuAction>
        {onPreviousCardInfo ? <Stack.Toolbar.MenuAction icon="clock.arrow.circlepath" onPress={onPreviousCardInfo}>Previous card info</Stack.Toolbar.MenuAction> : null}
        {onBrowse ? <Stack.Toolbar.MenuAction icon="magnifyingglass" onPress={onBrowse}>Browse this deck</Stack.Toolbar.MenuAction> : null}
        <Stack.Toolbar.MenuAction icon="gearshape" onPress={onSettings}>Card settings</Stack.Toolbar.MenuAction>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar.Menu>
  );
}
