import React, { useEffect, useRef, useState } from 'react';
import { Linking, Modal, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { showActionSheet } from './actionSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { claudeChatLink, GRAMMAR_QUESTIONS, noteDraft, SUGGESTED_QUESTIONS, withNoteRequest, withQuestion, withWordRequest, wordDraft, type AskTurn, type CardForClaude } from '../core/askCard';
import { failureText } from '../core/failure';
import type { FixProposal } from '../core/fixCard';
import { TURN_ON_SERVER } from '../core/serverCopy';
import { haptic } from './haptics';
import { Button, Chip, ErrorNote, Field, SheetHeader, Text, TextButton } from './kit';
import { radius, space, type, useTheme, smooth } from './theme';
import { AskingText } from './AskingText';
import { FixProposalView } from './FixProposalView';

/**
 * Ask Claude about the card on screen, from Review's ⋯ menu (or a grammar card's lesson, which asks about the point it teaches). It opens over the card as iOS's own
 * page sheet and sends nothing until a question is sent (`ask`, which reaches Read & Listen's
 * server, present only while it's signed in). The conversation is kept by Review while it's open
 * (`savedTurns`, `onTurns`), so closing the sheet doesn't lose it, and each follow-up sends it again. "Open in the Claude app" hands the card and the typed
 * question to claude.ai instead, for asking without the server's key.
 *
 * `onSaveAnswer` (present only for a note with a Notes field) adds a note there, under what's
 * already in it. An answer is never added as it is: Claude drafts a one or two line note from the
 * chat, the learner edits it, and Add to Notes saves what's in the box.
 * `fix` and `onApplyFix` (present while Read & Listen is signed in) let the chat change the card
 * itself: Change this card's text sends the chat to the server, which suggests new field values, and the
 * learner sees each changed field old above new. Nothing is saved until Apply.
 * `onAddWord` (present while Read & Listen is signed in) adds a word from the chat: Claude names
 * one word and its meaning from the chat, the learner edits both, and Add hands them to the note
 * queue (useAddMinedWord), where Claude writes the rest and the learner approves the note.
 * The three actions share one button, "Add or change card", which opens a menu of the ones that apply.
 * A swipe down closes the sheet, except while an answer is on its way.
 */
export function AskCardSheet({ card, ask, savedTurns, onTurns, visible = true, onDismiss, onSaveAnswer, fix, onApplyFix, onAddWord, onClose }: {
  card: CardForClaude;
  /** The chat about this card from an earlier opening of the sheet, which it starts from. */
  savedTurns?: AskTurn[];
  /** Called with the chat each time it ends on an answer, and with none when it's cleared, so Review can keep it for the next opening. */
  onTurns?: (turns: AskTurn[]) => void;
  ask?: (turns: AskTurn[]) => Promise<string>;
  /** False while the sheet is on its way out: it stays mounted until iOS reports it gone (`onDismiss`), so Review shows the next sheet only then (src/core/sheetQueue.ts). */
  visible?: boolean;
  onDismiss?: () => void;
  /** Adds a note to the note's Notes field; throws when it can't be saved, and the sheet says why. */
  onSaveAnswer?: (answer: string) => Promise<void>;
  /** Asks for a change to the card from the chat so far; throws when it can't. */
  fix?: (turns: AskTurn[]) => Promise<FixProposal>;
  /** Saves a suggested change to the note; throws when it can't. */
  onApplyFix?: (proposal: FixProposal) => Promise<void>;
  /** Adds a word to the deck. The caller closes this sheet (the note editor can't open over it) and says what happened. */
  onAddWord?: (word: string, meaning: string) => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [turns, setTurns] = useState<AskTurn[]>(savedTurns ?? []);
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The note being drafted for Notes (null until asked for), and the answer it was drafted from
  // once it's added, so the same answer isn't offered again.
  const [draft, setDraft] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [addedAnswer, setAddedAnswer] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // The change suggested for the card (null until asked for), and the answer it was asked after once
  // it's applied, so the same chat isn't offered the change again.
  const [proposal, setProposal] = useState<FixProposal | null>(null);
  const [fixing, setFixing] = useState(false);
  const [appliedAnswer, setAppliedAnswer] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  // The word Claude picked from the chat (null until asked for), in the box the learner edits.
  const [words, setWords] = useState<{ word: string; meaning: string } | null>(null);
  const [wording, setWording] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // Where the scroll follows content: to the bottom (a question just sent, a draft or an error
  // appearing), or to the top of the newest answer so a long reply is read from its first line.
  const follow = useRef<'end' | 'answer'>('end');
  const open = useRef(true);
  useEffect(() => () => { open.current = false; }, []);

  // A chat that ends on a question (it's being answered, or failed) isn't kept: reopening it would show a question nobody answered.
  useEffect(() => {
    if (!turns.length) onTurns?.([]);
    else if (turns.at(-1)?.role === 'assistant') onTurns?.(turns);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns]);

  const send = async (question: string) => {
    if (!ask || asking || !question.trim()) return;
    const next = withQuestion(turns, question);
    follow.current = 'end';
    setTurns(next);
    setText('');
    setDraft(null);
    setProposal(null);
    setWords(null);
    setAsking(true);
    setError(null);
    try {
      const answer = await ask(next);
      if (open.current) { follow.current = 'answer'; setTurns([...next, { role: 'assistant', content: answer }]); }
    } catch (e) {
      follow.current = 'end';
      if (open.current) setError(failureText(e, { what: "Couldn't get an answer.", next: 'Try again.' }));
    } finally {
      if (open.current) setAsking(false);
    }
  };

  // Claude's short version of the chat, for the learner to edit. The request isn't kept in the turns.
  const draftNote = async () => {
    if (!ask || drafting || asking) return;
    haptic.select();
    follow.current = 'end';
    setDrafting(true);
    setError(null);
    try {
      const note = noteDraft(await ask(withNoteRequest(turns)));
      if (open.current) setDraft(note);
    } catch (e) {
      if (open.current) setError(failureText(e, { what: "Couldn't write a note.", next: 'Try again.' }));
    } finally {
      if (open.current) setDrafting(false);
    }
  };

  // Claude's pick of one word from the chat, for the learner to edit. The request isn't kept in the turns.
  const pickWord = async () => {
    if (!ask || !onAddWord || wording || asking) return;
    follow.current = 'end';
    setWording(true);
    setError(null);
    try {
      const got = wordDraft(await ask(withWordRequest(turns)));
      if (!open.current) return;
      if (got) setWords(got);
      else setError("Couldn't find a word in this chat. Say which word you mean, then try again.");
    } catch (e) {
      if (open.current) setError(failureText(e, { what: "Couldn't get a word from Claude.", next: 'Try again.' }));
    } finally {
      if (open.current) setWording(false);
    }
  };

  const changeCard = async () => {
    if (!fix || fixing || asking) return;
    haptic.select();
    follow.current = 'end';
    setFixing(true);
    setError(null);
    try {
      const got = await fix(turns);
      if (open.current) setProposal(got);
    } catch (e) {
      if (open.current) setError(failureText(e, { what: "Couldn't get a change from Claude.", next: 'Nothing was changed. Try again.' }));
    } finally {
      if (open.current) setFixing(false);
    }
  };

  const applyChange = async (p: FixProposal, answer: string) => {
    if (!onApplyFix || applying) return;
    haptic.select();
    setApplying(true);
    setError(null);
    try {
      await onApplyFix(p);
      if (open.current) { setAppliedAnswer(answer); setProposal(null); }
    } catch (e) {
      if (open.current) setError(failureText(e, { what: "Couldn't change the card.", next: 'Nothing was changed. Try again.' }));
    } finally {
      if (open.current) setApplying(false);
    }
  };

  const addToNote = async (note: string, answer: string) => {
    if (!onSaveAnswer || adding) return;
    haptic.select();
    setAdding(true);
    setError(null);
    try {
      await onSaveAnswer(note);
      if (open.current) { setAddedAnswer(answer); setDraft(null); }
    } catch (e) {
      if (open.current) setError(failureText(e, { what: "Couldn't add this to the note.", next: 'Try again.' }));
    } finally {
      if (open.current) setAdding(false);
    }
  };

  const openInClaude = () => {
    haptic.tap();
    Linking.openURL(claudeChatLink(card, text)).catch(() => setError("Couldn't open Claude. Open claude.ai in a browser and ask there."));
  };

  const lastAnswer = [...turns].reverse().find((t) => t.role === 'assistant')?.content;
  // What the chat can do now: a change or a note isn't offered again for an answer it was already applied to.
  const actions = lastAnswer && ask && !asking ? [
    ...(onAddWord ? [{ label: 'Add a word', run: pickWord }] : []),
    ...(fix && appliedAnswer !== lastAnswer ? [{ label: "Change this card's text", run: changeCard }] : []),
    ...(onSaveAnswer && addedAnswer !== lastAnswer ? [{ label: 'Write a short note', run: draftNote }] : []),
  ] : [];
  const chooseAction = () => {
    haptic.select();
    showActionSheet(
      { title: 'What should Claude do?', message: 'You see the result before anything is saved.', options: [...actions.map((a) => a.label), 'Cancel'], cancelButtonIndex: actions.length },
      (i) => { if (i < actions.length) void actions[i].run(); },
    );
  };
  // A question that failed goes back in the box to resend, rather than staying as an unanswered turn.
  const failed = error && turns.at(-1)?.role === 'user' ? turns.at(-1)?.content : undefined;
  return (
    <Modal visible={visible} onDismiss={onDismiss} animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal={!asking} onRequestClose={() => { if (!asking) onClose(); }} backdropColor={c.surface}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onContentSizeChange={() => { if (follow.current === 'end') scroll.current?.scrollToEnd({ animated: true }); }}
        style={{ flex: 1, backgroundColor: c.surface }}
        contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.m }}
      >
        <SheetHeader onClose={onClose} disabled={asking}>
          <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>{`Ask about ${card.front}`}</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>
            {ask
              ? card.grammar
                ? 'Claude sees this lesson and its examples, and what you ask here. Nothing is sent until you send a question.'
                : 'Claude sees this card and its note, and what you ask here. Nothing is sent until you send a question.'
              : `Asking here uses your server. ${TURN_ON_SERVER} You can still ask in the Claude app.`}
          </Text>
        </SheetHeader>
        {turns.map((t, i) => (
          <View
            key={i}
            onLayout={t.role === 'assistant' && i === turns.length - 1
              ? (e) => { if (follow.current === 'answer') scroll.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - space.m), animated: true }); }
              : undefined}
            style={t.role === 'user'
              ? { alignSelf: 'flex-end', backgroundColor: c.accent, borderRadius: radius.l, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s, maxWidth: '85%' }
              : { alignSelf: 'flex-start', backgroundColor: c.fill, borderRadius: radius.l, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s, maxWidth: '92%' }}
          >
            <Text selectable={t.role === 'assistant'} style={{ ...type.subhead, color: t.role === 'user' ? c.onAccent : c.text }}>{t.content}</Text>
          </View>
        ))}
        {asking ? <AskingText style={{ ...type.subhead, color: c.textSecondary }} /> : null}
        {error ? <ErrorNote message={error} onRetry={failed ? () => { setTurns((prev) => prev.slice(0, -1)); void send(failed); } : undefined} /> : null}
        {ask && !asking && !turns.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {(card.grammar ? GRAMMAR_QUESTIONS : SUGGESTED_QUESTIONS).map((q) => (
              <Chip key={q} label={q} accessibilityLabel={`Ask: ${q}`} onPress={() => void send(q)} />
            ))}
          </View>
        ) : null}
        {lastAnswer && ask && !asking ? (
          <View style={{ gap: space.m }}>
            {appliedAnswer === lastAnswer ? <Text style={{ ...type.callout, fontWeight: '600', color: c.goodInk }}>Card changed</Text> : null}
            {addedAnswer === lastAnswer ? <Text style={{ ...type.callout, fontWeight: '600', color: c.goodInk }}>Added to Notes</Text> : null}
            {proposal !== null ? (
              <>
                <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>
                  {proposal.changes.length ? (proposal.changes.length === 1 ? 'Claude suggests one change' : `Claude suggests ${proposal.changes.length} changes`) : 'Claude found nothing to change'}
                </Text>
                <FixProposalView proposal={proposal} />
                {proposal.changes.length ? (
                  <View style={{ flexDirection: 'row', gap: space.m }}>
                    <Button label="Not now" variant="secondary" onPress={() => setProposal(null)} style={{ flex: 1 }} disabled={applying} />
                    <Button label="Apply" onPress={() => void applyChange(proposal, lastAnswer)} style={{ flex: 1 }} busy={applying} accessibilityLabel="Change the card as suggested" />
                  </View>
                ) : (
                  <Text style={{ ...type.footnote, color: c.textSecondary }}>
                    Say more in the chat about what to change, then try again.
                  </Text>
                )}
              </>
            ) : draft !== null ? (
              <>
                <Field label="Note" value={draft} onChangeText={setDraft} multiline />
                <View style={{ flexDirection: 'row', gap: space.m }}>
                  <Button label="Cancel" variant="secondary" onPress={() => setDraft(null)} style={{ flex: 1 }} disabled={adding} />
                  <Button label="Add to Notes" onPress={() => void addToNote(draft, lastAnswer)} style={{ flex: 1 }} busy={adding} disabled={!draft.trim()} accessibilityLabel="Add this note to the Notes field" />
                </View>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>
                  It goes under anything already in Notes, shows on the card's back and syncs to Anki.
                </Text>
              </>
            ) : words !== null ? (
              <>
                <Field label="Word" value={words.word} onChangeText={(word) => setWords({ ...words, word })} />
                <Field label="Meaning" value={words.meaning} onChangeText={(meaning) => setWords({ ...words, meaning })} />
                <View style={{ flexDirection: 'row', gap: space.m }}>
                  <Button label="Cancel" variant="secondary" onPress={() => setWords(null)} style={{ flex: 1 }} />
                  <Button label="Add" onPress={() => { haptic.select(); onAddWord?.(words.word.trim(), words.meaning.trim()); }} style={{ flex: 1 }} disabled={!words.word.trim() || !words.meaning.trim()} accessibilityLabel="Add this word to the deck" />
                </View>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>
                  The word goes to your note queue. Claude writes the example sentence there, and you approve the note before it becomes a card.
                </Text>
              </>
            ) : actions.length ? (
              <View style={{ gap: space.xs }}>
                <Button label="Add or change card" variant="secondary" onPress={chooseAction} busy={fixing || drafting || wording} accessibilityLabel="Add a word, change this card's text or write a note from this chat" />
                <Text style={{ ...type.footnote, color: c.textSecondary }}>
                  Claude works from this chat. You see the result before anything is saved.
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <Field label="Question" value={text} onChangeText={setText} placeholder={turns.length ? 'Ask a follow-up' : 'Why is it used this way?'} multiline />
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Button label="Close" variant="secondary" onPress={onClose} style={{ flex: 1 }} disabled={asking} />
          {ask ? <Button label="Ask" onPress={() => void send(text)} style={{ flex: 1 }} busy={asking} disabled={!text.trim()} /> : null}
        </View>
        {turns.length ? (
          <TextButton icon="arrow.counterclockwise" label="Start a new chat" accessibilityLabel="Clear this chat and start a new one" onPress={() => { haptic.select(); setTurns([]); setDraft(null); setProposal(null); setWords(null); setError(null); }} disabled={asking} style={{ alignSelf: 'flex-start' }} />
        ) : null}
        <TextButton icon="arrow.up.forward.app" label="Open in the Claude app instead" accessibilityLabel="Open this card in the Claude app" onPress={openInClaude} style={{ alignSelf: 'flex-start' }} />
        <Text style={{ ...type.footnote, color: c.textSecondary }}>
          Opens a new chat with this card and your question filled in, in the Claude app or on claude.ai. It uses your Claude plan, not your server's Claude key.
        </Text>
      </ScrollView>
    </Modal>
  );
}
