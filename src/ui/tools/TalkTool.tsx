import React, { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../../core/failure';
import { onlyHesitation } from '../../reader/hesitation';
import { LANGUAGES } from '../../reader/languages';
import { anotherTopicAsks, NO_TALKS, TALK_MIN_SECONDS, talkNow } from '../../reader/talk';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { Screen, Text } from '../kit';
import { space, type, usePaper } from '../theme';
import { useHeaderInset } from '../useHeaderInset';
import { useDayStartsAt } from '../useDayStartsAt';
import { useStudyDay } from '../useStudyDay';
import type { ToolScreenProps } from './index';
import { NeedsReadAndListen } from './NeedsReadAndListen';
import { FootButton } from './PracticeCard';
import { TalkAfter } from './TalkAfter';
import { TalkBefore, TalkStart } from './TalkBefore';
import { TalkCard, TalkChecking, TalkClock, TalkQuestions, TalkWave } from './TalkParts';
import { ToolScreen, useToolLanguage } from './ToolScreen';
import { remove, useTalkMic, type TalkHeard } from './useTalkMic';
import { useTalks } from './useTalks';

const NOTHING = () => undefined;

/**
 * One-minute talk (src/reader/talk.ts): one topic, talked about for a minute on three different days, with at most
 * two things to fix in between, and once more six weeks later. The words are shown only as corrections once the
 * minute is over, and a pause never ends it (useTalkMic.ts). The recordings stay on the phone; the words go to
 * Read & Listen's server to be counted and corrected. One talk a day in each language. Nothing grades a card.
 */
export function TalkTool({ tool, repo, readerApi, params, onClose }: ToolScreenProps) {
  const c = usePaper();
  // The minute's own screen isn't a ToolScreen, which pads its card below the header.
  const header = useHeaderInset();
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  const today = useStudyDay(useDayStartsAt(repo));
  const talks = useTalks(readerApi, language, today);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The day it was started on, which is the day it's for: one started just before the study day ends finishes after it.
  const day = useRef(today);

  const keep = async (heard: TalkHeard) => {
    if (heard.seconds < TALK_MIN_SECONDS || onlyHesitation(heard.text)) {
      remove(heard.parts.map((p) => p.uri));
      setProblem(heard.seconds < TALK_MIN_SECONDS
        ? `That was under ${TALK_MIN_SECONDS} seconds, so it doesn't count as a day. Start again when you're ready.`
        : "Didn't hear any words, so it doesn't count as a day. Hold the phone a little closer and start again.");
      return;
    }
    setSaving(true);
    try {
      await talks.keep(heard, day.current);
      haptic.success();
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't save this talk.", next: "Start again when you're ready." }));
    } finally {
      setSaving(false);
    }
  };
  const mic = useTalkMic({ speech: LANGUAGES[language].speech, onDone: (heard) => void keep(heard), onProblem: setProblem });
  const { now } = talks;

  const another = () => {
    const change = () => {
      setProblem(null);
      talks.anotherTopic().catch((e) => Alert.alert("Couldn't change the topic", failureText(e, { next: 'Try again.' })));
    };
    const asks = now && anotherTopicAsks(now);
    if (!asks) { change(); return; }
    Alert.alert(asks.title, asks.body, [{ text: 'Cancel', style: 'cancel' }, { text: 'Another topic', style: 'destructive', onPress: change }]);
  };

  if (now && mic.phase !== 'idle') {
    return (
      <Screen title={tool.title} largeTitle={false} lockGesture footer={<FootButton variant="secondary" label="Stop" disabled={mic.phase !== 'talking'} onPress={mic.stop} />}>
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <TalkCard>
            <Text accessibilityRole="header" style={{ ...type.title, color: c.text, textAlign: 'center' }}>{now.topic.title}</Text>
            <TalkClock left={mic.left} running={mic.phase === 'talking'} />
            <TalkWave levels={mic.levels} />
            <TalkQuestions questions={now.topic.questions} />
          </TalkCard>
        </View>
      </Screen>
    );
  }

  const done = now?.done;
  const footer = !readerApi ? false
    : !now ? <Ghost quiet><TalkStart canHear={mic.available} busy={false} onStart={NOTHING} onAnother={NOTHING} /></Ghost>
    : done ? <FootButton label="Done" onPress={onClose} />
      : <TalkStart canHear={mic.available} busy={saving} onStart={() => { setProblem(null); day.current = today; mic.start(); }} onAnother={another} />;
  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={(l) => { setProblem(null); setLanguage(l); }}
      shown={false}
      onRandomize={NOTHING}
      onShow={NOTHING}
      onMark={NOTHING}
      fill
      footer={footer}
    >
      {!readerApi ? <View style={{ padding: space.l }}><NeedsReadAndListen name={tool.title} body="It counts your words and picks what to fix, using your server. Your recordings stay on this iPhone." /></View>
        : !now ? <TalkCard key="before"><Ghost style={{ gap: space.xl }}><TalkBefore now={talkNow(NO_TALKS, language, today)} today={today} language={language} problem={null} /></Ghost></TalkCard>
          : (
            <TalkCard key={done ? 'after' : 'before'}>
              {done ? <TalkAfter now={now} done={done} language={language} checking={talks.checking} failed={talks.failed} onRetry={() => void talks.check()} onMark={talks.mark} repo={repo} readerApi={readerApi} /> : (
                <TalkBefore now={now} today={today} language={language} problem={problem}>
                  {talks.unchecked ? <TalkChecking what="Checking what you said last time" checking={talks.checking} failed={talks.failed} onRetry={() => void talks.check()} /> : null}
                </TalkBefore>
              )}
            </TalkCard>
          )}
    </ToolScreen>
  );
}
