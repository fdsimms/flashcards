import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LINE_QUESTIONS, MISHEARD_QUESTIONS, NO_WORD_IN_CHAT, WORD_FAILED } from '../../core/askCard';
import { failureText } from '../../core/failure';
import type { Language, SituationFeedback } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { lineComparison } from '../../reader/lineCompare';
import type { PhraseSource } from '../../reader/phraseSource';
import { usePhraseHost } from '../AskSentence';
import { ChatWord } from '../ChatWord';
import { Button, Chip, ErrorNote, Field, SheetHeader, Text, TextButton } from '../kit';
import { OnPaper } from '../look';
import { PhraseThread } from '../reader/ReaderPhraseAsk';
import { usePhraseQuestions } from '../reader/usePhraseQuestions';
import { space, type, useTheme } from '../theme';
import { TypedDiff } from '../TypedDiff';

interface Asked {
  line: Pick<SituationFeedback['lines'][number], 'index' | 'corrected' | 'misheard' | 'only_misheard'>;
  own: string;
  language: Language;
}

/**
 * Ask about this line, under a corrected line of How it went: a chat with Claude about it, for what the correction didn't get
 * ("I was trying to say grilled fish"), and the word that was missing can go to the deck from there. Nothing where a
 * conversation can't be asked about. What was asked stays while How it went is open.
 */
export function AskLine(asked: Asked) {
  const host = usePhraseHost();
  const [open, setOpen] = useState<'shown' | 'leaving' | null>(null);
  // Said to be added once the sheet is gone: iOS shows no alert over one that's on its way out.
  const word = useRef<{ word: string; meaning: string } | null>(null);
  const { index } = asked.line;
  const source = useMemo(() => host?.source({ index, correction: false }, asked.own), [host, index, asked.own]);
  if (!host || !source) return null;
  const gone = () => {
    setOpen(null);
    const add = word.current;
    word.current = null;
    if (!add) return;
    host.mining?.onAdd(add.word, add.meaning);
    host.onWanted?.({ word: add.word, english: add.meaning });
  };
  return (
    <>
      <TextButton small label="Ask about this line" onPress={() => setOpen('shown')} style={{ alignSelf: 'flex-start' }} />
      {open ? (
        <OnPaper>
          <AskLineSheet
            {...asked}
            source={source}
            visible={open === 'shown'}
            onClose={() => setOpen('leaving')}
            onGone={gone}
            onAdd={host.mining ? (w, meaning) => { word.current = { word: w, meaning }; setOpen('leaving'); } : undefined}
          />
        </OnPaper>
      ) : null}
    </>
  );
}

function AskLineSheet({ line, own, language, source, visible, onClose, onGone, onAdd }: Asked & {
  source: PhraseSource;
  visible: boolean;
  onClose: () => void;
  onGone: () => void;
  onAdd?: (word: string, meaning: string) => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const chat = usePhraseQuestions(source);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<{ word: string; meaning: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  // Where the page goes when it grows: down to a question just sent, then up to it once it's answered, so a long answer is read from its start.
  const follow = useRef<'end' | 'question' | null>(null);
  const at = useRef({ thread: 0, question: 0 });
  const open = useRef(true);
  useEffect(() => () => { open.current = false; }, []);

  const send = (question: string) => {
    if (!question.trim()) return;
    setText('');
    setPicked(null);
    setError(null);
    follow.current = 'end';
    void chat.send(question).then(() => { follow.current = 'question'; });
  };
  const pick = async () => {
    if (!source.word || picking) return;
    follow.current = 'end';
    setPicking(true);
    setError(null);
    try {
      const got = await source.word(chat.turns);
      if (!open.current) return;
      if (got) setPicked(got);
      else setError(NO_WORD_IN_CHAT);
    } catch (e) {
      if (open.current) setError(failureText(e, WORD_FAILED));
    } finally {
      if (open.current) setPicking(false);
    }
  };
  const grown = () => {
    if (follow.current === 'end') scroll.current?.scrollToEnd({ animated: true });
    else if (follow.current) scroll.current?.scrollTo({ y: Math.max(0, at.current.thread + at.current.question - space.m), animated: true });
    if (follow.current === 'question') follow.current = null;
  };
  const answered = !chat.asking && chat.turns.at(-1)?.role === 'assistant';
  return (
    <Modal visible={visible} onDismiss={onGone} animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal={!chat.asking} onRequestClose={() => { if (!chat.asking) onClose(); }} backdropColor={c.surface}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onContentSizeChange={grown}
        style={{ flex: 1, backgroundColor: c.surface }}
        contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.m }}
      >
        <SheetHeader onClose={onClose} disabled={chat.asking}>
          <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Ask about this line</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>Claude sees this conversation and what you ask here. Nothing is sent until you send a question.</Text>
        </SheetHeader>
        <TypedDiff comparison={lineComparison(line, own)} showExpected size="body" lang={LANGUAGES[language].speech} expectedLabel="Corrected" showLine={false} />
        <View onLayout={(e) => { at.current.thread = e.nativeEvent.layout.y; }}>
          <PhraseThread turns={chat.turns} asking={chat.asking} error={chat.error} onRetry={chat.retry} onQuestionAt={(y) => { at.current.question = y; }} />
        </View>
        {chat.turns.length ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {(line.only_misheard ? MISHEARD_QUESTIONS : LINE_QUESTIONS).map((q) => <Chip key={q} label={q} accessibilityLabel={`Ask: ${q}`} onPress={() => send(q)} />)}
          </View>
        )}
        {error ? <ErrorNote message={error} /> : null}
        {answered && onAdd && source.word ? (
          picked
            ? <ChatWord key={picked.word} picked={picked} onAdd={onAdd} onCancel={() => setPicked(null)} />
            : <Button label="Add a word" variant="secondary" onPress={() => void pick()} busy={picking} accessibilityLabel="Add a word from this chat to your deck" />
        ) : null}
        <Field label="Question" value={text} onChangeText={setText} placeholder={chat.turns.length ? 'Ask a follow-up' : 'e.g. How do I say grilled fish?'} multiline />
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Button label="Close" variant="secondary" onPress={onClose} style={{ flex: 1 }} disabled={chat.asking} />
          <Button label="Ask" onPress={() => send(text)} style={{ flex: 1 }} busy={chat.asking} disabled={!text.trim()} />
        </View>
      </ScrollView>
    </Modal>
  );
}
