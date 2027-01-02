import React, { useEffect, useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';
import { compareTyped } from '../core/typedCompare';
import { LANGUAGES } from '../reader/languages';
import { AnswerButton } from './AnswerButton';
import { DrillAnswerRow } from './DrillAnswerRow';
import { haptic } from './haptics';
import { ErrorNote, Tappable, Text, TextButton } from './kit';
import { NotAMistake, sayNotAMistake } from './NotAMistake';
import { Reveal } from './motion';
import type { SkillDrillState } from './SkillDrill';
import { ListeningNote } from './SpeakButton';
import { SaidLine, TalkPlay } from './TalkParts';
import { emptyBubble, theirBubble } from './tools/bubble';
import { FootButton } from './tools/PracticeCard';
import { useApp } from './AppContext';
import type { useAnswerScroll } from './useAnswerScroll';
import type { Language } from '../reader/api';
import type { SkillTalk } from './useSkillTalk';
import { useGlossAhead } from './useSentenceGloss';
import { useSpokenAnswer } from './useSpokenAnswer';
import { answerSpeech } from '../core/speaking';
import { changedLine, replyLines, type ReplyLine } from '../tools/unitTalk';
import { space, type, useTheme } from './theme';

/**
 * A Replying card in Review (src/tools/unitTalk.ts): someone says a line to the learner, who answers it aloud or typed.
 * The server corrects the answer and says what they'd say back; offline, the answer is set beside an example. A rating is
 * outlined only from a correction (`talkRating`), and the learner taps it as on any card.
 */
export function ReplyingFace({ skill, talk, mark }: { skill: SkillDrillState; talk: SkillTalk; /** Scrolls the answer into view. */ mark: ReturnType<typeof useAnswerScroll>['mark'] }) {
  const c = useTheme();
  const [english, setEnglish] = useState(false);
  const line = talk.asked?.kind === 'replying' ? talk.asked.opener : undefined;
  useGlossAhead(skill.drill?.language, line?.text ?? '', line?.english ?? '');
  if (!skill.drill || talk.asked?.kind !== 'replying') return null;
  const { language } = skill.drill;
  const { who, place, text, english: meaning } = talk.asked.opener;
  if (!skill.shown && !talk.changing) {
    const meant = english ? <Text style={{ ...type.callout, color: c.textSecondary }}>{meaning}</Text> : null;
    // Their line as a message, with an empty one of the learner's under it: what to do is on the card (the owner's
    // choice, 28 December 2026, over only rewording the labels, and over a text field always under the card).
    return (
      <View style={{ alignSelf: 'stretch', gap: space.l }}>
        <View style={{ alignItems: 'center', gap: space.xs }}>
          <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{`Reply to ${who} in ${LANGUAGES[language].name}`}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{place}</Text>
        </View>
        <View style={{ ...theirBubble(c), backgroundColor: c.speakerB }}>
          <Text style={{ ...type.headline, fontWeight: '700', color: c.onSpeakerB }}>{who}</Text>
          <Text selectable accessibilityLanguage={LANGUAGES[language].speech} maxFontSizeMultiplier={1.5} style={{ ...type.reading, fontWeight: '600', color: c.text }}>{text}</Text>
          {meant}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
            <TalkPlay talk={talk} sound="text" label={`Play ${who}'s line`} />
            {english ? null : <TextButton label="Show the English" onPress={() => setEnglish(true)} />}
          </View>
        </View>
        <Tappable
          onPress={() => { haptic.select(); talk.openTyping(); }}
          disabled={talk.replying}
          accessibilityRole="button"
          accessibilityLabel="Type your reply"
          style={emptyBubble(c)}
        >
          <Text style={{ ...type.headline, color: c.accentInk }}>Your reply</Text>
        </Tappable>
      </View>
    );
  }
  return (
    <View style={{ alignSelf: 'stretch', gap: space.l }}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text style={{ ...type.headline, fontWeight: '700', color: c.onSpeakerB, textAlign: 'center' }}>{who}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{place}</Text>
      </View>
      <SaidLine center text={text} english={meaning} language={language} style={{ fontWeight: '600' }} />
      <Text style={{ ...type.callout, color: c.textSecondary, textAlign: 'center' }}>{meaning}</Text>
      {/* While the answer is being changed the line stays in view, so nothing scrolls to what's under it. */}
      <View key={talk.changing ? 'changing' : 'answered'} {...(talk.changing ? null : mark)} style={{ height: 1, backgroundColor: c.textTertiary, opacity: 0.6 }} />
      {talk.changing ? <AnswerLine line={changedLine(talk.changing)} language={language} /> : <Reveal rise={6} style={{ gap: space.l }}><ReplyBack skill={skill} talk={talk} /></Reveal>}
    </View>
  );
}

/** What was answered, or what the phone wrote of it, under its label. */
function AnswerLine({ line, language, children }: { line: ReplyLine; language: Language; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{line.label}</Text>
      <SaidLine text={line.text} language={language} style={line.quiet ? { color: c.textSecondary } : undefined} />
      {children}
    </View>
  );
}

/** Under the line once it's answered: what was said and how it should have gone, or an example, and what they say back. */
function ReplyBack({ skill, talk }: { skill: SkillDrillState; talk: SkillTalk }) {
  const c = useTheme();
  const { api } = useApp().reader;
  if (!skill.drill || !skill.reply || talk.asked?.kind !== 'replying') return null;
  const { language } = skill.drill;
  const { opener } = talk.asked;
  const { said, spoken, check, problem, dismissed = false } = skill.reply;
  const lines = replyLines(skill.reply);
  const label = { ...type.footnote, color: c.textSecondary };
  // Good answers in the language that don't answer the line have nothing to correct, and a note that says so.
  const fine = !!check && check.right && !check.missed;
  const back = check ? { text: check.reply, english: check.reply_english, written: false } : said === undefined ? { text: opener.reply, english: opener.reply_english, written: true } : undefined;
  // It shows at once, and goes back when it couldn't be saved. With it gone, Good is the rating outlined (`talkRating`).
  const mark = async (on: boolean) => {
    const id = check!.correction!;
    skill.notMistake(id, on);
    if (!await sayNotAMistake(api!, language, { id, case: check!.mistake?.case, governor: check!.mistake?.governor }, on)) skill.notMistake(id, !on);
  };
  return (
    <>
      {fine ? <Text style={{ ...type.headline, color: c.goodInk, textAlign: 'center' }}>Nothing to correct.</Text> : null}
      {lines.map((line, i) => (
        <AnswerLine key={line.label} line={line} language={language}>
          {i === lines.length - 1 && check?.right && check.corrected_english ? <Text style={label}>{check.corrected_english}</Text> : null}
          {/* There whether or not Claude changed a word: the phone can write a wrong one that makes sense. */}
          {i === lines.length - 1 && spoken ? <TextButton small label="Change what I said" onPress={talk.changeReply} style={{ alignSelf: 'flex-start' }} /> : null}
        </AnswerLine>
      ))}
      {check && !check.right && check.corrected && !dismissed ? (
        <View>
          <Text style={label}>Corrected</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ flex: 1 }}><CorrectedText corrected={check.corrected} said={said ?? ''} speech={LANGUAGES[language].speech} /></View>
            <TalkPlay talk={talk} sound="corrected" label="Play the corrected reply" />
          </View>
          <Text style={label}>{check.corrected_english}</Text>
        </View>
      ) : null}
      {check?.note && !dismissed ? <Text style={{ ...type.subhead, color: c.text }}>{check.note}</Text> : null}
      {typeof check?.correction === 'number' && api ? <NotAMistake dismissed={dismissed} onChange={(on) => void mark(on)} /> : null}
      {problem ? <Text style={{ ...type.subhead, color: c.text }}>{problem}</Text> : null}
      {/* What it could have been: with nothing given, nothing corrected, or an answer nobody could make out. */}
      {check?.corrected ? null : (
        <View>
          <Text style={label}>Example answer</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ flex: 1 }}><SaidLine text={opener.example} english={opener.example_english} language={language} /></View>
            <TalkPlay talk={talk} sound="example" label="Play the example answer" />
          </View>
          <Text style={label}>{opener.example_english}</Text>
        </View>
      )}
      {back?.text ? (
        <View style={{ ...theirBubble(c), alignSelf: 'stretch', maxWidth: '100%' }}>
          <Text style={{ ...type.headline, fontWeight: '700', color: c.onSpeakerB }}>{opener.who}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ flex: 1 }}><SaidLine text={back.text} english={back.written ? back.english : undefined} language={language} /></View>
            <TalkPlay talk={talk} sound="reply" label={`Play ${opener.who}'s reply`} />
          </View>
          <Text style={label}>{back.english}</Text>
        </View>
      ) : null}
    </>
  );
}

/** The reply said right, with what changed marked. */
function CorrectedText({ corrected, said, speech }: { corrected: string; said: string; speech: string }) {
  const c = useTheme();
  return (
    <Text selectable accessibilityLanguage={speech} style={{ ...type.reading, color: c.text }}>
      {compareTyped(corrected, said).expected.map((p, i) => (p.kind === 'same' ? p.text : <Text key={i} style={{ color: c.goodInk, fontWeight: '700' }}>{p.text}</Text>))}
    </Text>
  );
}

/**
 * Under the card: Say it and Type your reply, over a way to see an example instead. Listening, checking and the typing box each take their
 * place. For an answer being changed there's a box with its words in it, over Say it again and Check.
 */
export function ReplyingFooter({ skill, talk }: { skill: SkillDrillState; talk: SkillTalk }) {
  const [text, setText] = useState(talk.changing?.said ?? '');
  // What the phone wrote when it was said again: unchanged, it's still the phone's words that go to be checked.
  const [heard, setHeard] = useState<string>();
  const input = useRef<TextInputInstance>(null);
  const language = skill.drill?.language;
  const speech = language ? LANGUAGES[language].speech : undefined;
  const spoken = useSpokenAnswer(answerSpeech(speech), { onHeard: () => undefined, onSaid: (said) => { setText(said); setHeard(said); void talk.send(said, true); }, onBeforeListen: talk.quietDown });
  useEffect(() => { talk.onHearing(spoken.listening); }, [spoken.listening]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!language || talk.asked?.kind !== 'replying') return null;
  if (talk.checking) return <FootButton label="Checking your reply" busy busyLabel="Checking your reply" onPress={() => undefined} />;
  if (spoken.listening) {
    return (
      <View style={{ gap: space.s }}>
        <ListeningNote spoken={spoken} language={LANGUAGES[language].name} />
        <View style={{ flexDirection: 'row' }}><AnswerButton kind="again" label="Stop" accessibilityLabel="Stop listening" onPress={() => spoken.stop()} /></View>
      </View>
    );
  }
  // Said aloud it can only be corrected by the server, so with no connection the reply is typed and compared.
  const canSay = spoken.available && talk.audible && !talk.offline;
  const check = () => { if (text.trim()) void talk.send(text, !!talk.changing && text === heard); };
  if (talk.changing) {
    return (
      <View style={{ gap: space.s }}>
        {talk.problem ? <ErrorNote message={talk.problem} /> : null}
        <ListeningNote spoken={spoken} language={LANGUAGES[language].name} />
        <TextButton label="Cancel" onPress={talk.keepReply} style={{ alignSelf: 'center' }} />
        <DrillAnswerRow input={input} compact label="What you said" placeholder="Your reply" value={text} onChangeText={setText} onSubmit={check} keyboardLanguage={speech} />
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {canSay ? <FootButton label="Say it again" variant="speak" onPress={() => void spoken.start()} style={{ flex: 1 }} /> : null}
          <FootButton label="Check" variant="write" disabled={!text.trim()} onPress={check} style={{ flex: 1 }} />
        </View>
      </View>
    );
  }
  if (talk.typing) {
    return (
      <View style={{ gap: space.s }}>
        <TextButton label="Cancel" onPress={() => { haptic.select(); talk.closeTyping(); }} style={{ alignSelf: 'center' }} />
        <DrillAnswerRow input={input} compact label="Your reply" placeholder="Your reply" value={text} onChangeText={setText} onSubmit={check} keyboardLanguage={speech} button={{ label: 'Check', onPress: check, disabled: !text.trim() }} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.s }}>
      <ListeningNote spoken={spoken} language={LANGUAGES[language].name} />
      <TextButton label="I don't know, show an example" onPress={() => { haptic.select(); talk.showExample(); }} style={{ alignSelf: 'center' }} />
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {canSay ? <FootButton label="Say it" variant="speak" icon="mic.fill" onPress={() => void spoken.start()} style={{ flex: 1 }} /> : null}
        <FootButton label="Type your reply" variant={canSay ? 'secondary' : 'write'} onPress={() => { haptic.select(); talk.openTyping(); }} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
