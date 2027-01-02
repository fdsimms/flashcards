import React, { useState } from 'react';
import type { Language, Speakers } from '../../reader/api';
import { endListening } from '../listeningActivity';
import { useAudioQueue } from '../useAudioQueue';
import { ConversationCopiesSetting } from './ConversationCopiesSetting';
import { HandsFreeSendSetting } from './HandsFreeSendSetting';
import { ReadOfflineSettings } from './ReadOfflineSettings';
import { LANGUAGE_ORDER, flaggedName } from '../../reader/languages';
import { prefs, savePrefs } from '../../reader/storage';
import { voicesSummary } from '../../reader/voiceSlots';
import { router } from 'expo-router';
import { Group, Help, NavRow, Screen, Section, SECTION_GAP, SwitchRow } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { SettingAnchor, SettingFocus, useSettingFocus } from '../settingFocus';
import { episodeDownloadsNow } from './EpisodeAutoDownloads';
import { LISTENING_PAGE } from '../../core/serverCopy';

/**
 * Everything Read & Listen does once it's on, apart from turning it on (`ReadSettings`): each
 * language's voices, listening, slow speed, situations, topics, hearing texts again, meanings, word
 * forms, explain and Thai pronunciation. Read from Settings, Reading and listening, Texts, videos and podcasts.
 */
export function ReadListening({ voices, setting, onVoices }: {
  /** Each language's speaker voices, once the server's settings are loaded. */
  voices?: Record<Language, Speakers>;
  /** The setting Settings' search opened the screen for (a `SettingsEntry.id`): the screen scrolls to it. */
  setting?: string;
  onVoices: (language: Language) => void;
}) {
  const focus = useSettingFocus(setting);
  const [followWords, setFollowWords] = useState(prefs().followWords);
  // Up Next's own setting, kept with the queue (useAudioQueue), shown here beside the other listening ones.
  const queue = useAudioQueue();
  const [listeningActivity, setListeningActivity] = useState(prefs().listeningActivity);
  const [listenFirst, setListenFirst] = useState(prefs().listenFirst);
  const [listenTwice, setListenTwice] = useState(prefs().listenTwice);
  const [situationsAzure, setSituationsAzure] = useState(prefs().situationsAzure);
  const [topicImages, setTopicImages] = useState(prefs().topicImages);
  const [videos, setVideos] = useState(prefs().videos);
  const [podcasts, setPodcasts] = useState(prefs().podcasts);
  const [photosClaude, setPhotosClaude] = useState(prefs().photosClaude);
  const [slowLanguages, setSlowLanguages] = useState(prefs().slowLanguages);
  const [guessFirst, setGuessFirst] = useState(prefs().guessFirst);
  const [quizKnown, setQuizKnown] = useState(prefs().quizKnown);
  const [formQuiz, setFormQuiz] = useState(prefs().formQuiz);
  const [explainInLanguage, setExplainInLanguage] = useState(prefs().explainInLanguage);
  const [thaiToneMarks, setThaiToneMarks] = useState(prefs().thaiToneMarks);

  return (
    <Screen title={LISTENING_PAGE}>
      <SheetScroll gap={SECTION_GAP} {...focus.scrollProps}>
        <SettingFocus value={focus.found}>
        <Section
          title="Voices"
        >
          <Group>
            {LANGUAGE_ORDER.map((l, i) => (
              <NavRow
                key={l}
                first={i === 0}
                label={flaggedName(l)}
                detail={voicesSummary(voices?.[l]) ?? 'The voices its texts are read in'}
                onPress={() => onVoices(l)}
              />
            ))}
          </Group>
        </Section>
        <Section
          title="Listening"
          footer={(
            <Help>
              Listen before reading hides a new text's words until every line has played, or until you tap Show the text now.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Highlight each word as it's read"
              value={followWords}
              onValueChange={(on) => {
                savePrefs({ followWords: on });
                setFollowWords(on);
              }}
            />
            <SwitchRow
              label="Lock screen and Dynamic Island controls"
              hint="While a text plays: previous and next line, Start over and Loop."
              value={listeningActivity}
              onValueChange={(on) => {
                savePrefs({ listeningActivity: on });
                setListeningActivity(on);
                if (!on) endListening();
              }}
            />
            <SettingAnchor id="keepPlaying" row>
              <SwitchRow
                label="Keep playing the shelf"
                hint="When Up Next runs out after a shelf text, play the next unread text in the same language."
                value={queue.queue.keepPlaying}
                onValueChange={queue.setKeepPlaying}
              />
            </SettingAnchor>
            <SwitchRow
              label="Listen before reading"
              value={listenFirst}
              onValueChange={(on) => {
                savePrefs({ listenFirst: on });
                setListenFirst(on);
              }}
            />
            {listenFirst ? (
              <SwitchRow
                label="Listen twice first"
                value={listenTwice}
                onValueChange={(on) => {
                  savePrefs({ listenTwice: on });
                  setListenTwice(on);
                }}
              />
            ) : null}
          </Group>
        </Section>
        <ReadOfflineSettings />
        <Section
          title="Slow speed"
          footer={(
            <Help>
              Adds a Slow speed to that language's lines. Each slow line is recorded by Azure the first time you play
              it.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="All languages"
              value={LANGUAGE_ORDER.every((l) => slowLanguages.includes(l))}
              onValueChange={(on) => {
                const next = on ? [...LANGUAGE_ORDER] : [];
                savePrefs({ slowLanguages: next });
                setSlowLanguages(next);
              }}
            />
            {LANGUAGE_ORDER.map((l) => (
              <SwitchRow
                key={l}
                label={flaggedName(l)}
                value={slowLanguages.includes(l)}
                onValueChange={(on) => {
                  const next = LANGUAGE_ORDER.filter((x) => (x === l ? on : slowLanguages.includes(x)));
                  savePrefs({ slowLanguages: next });
                  setSlowLanguages(next);
                }}
              />
            ))}
          </Group>
        </Section>
        <Section
          title="Situations"
          footer={(
            <Help>
              Azure's voices sound more natural than the iPhone's, and each person has their own. Each reply waits a moment and costs a little.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Use Azure voices"
              value={situationsAzure}
              onValueChange={(on) => {
                savePrefs({ situationsAzure: on });
                setSituationsAzure(on);
              }}
            />
            <NavRow label="What Just talk remembers" onPress={() => router.push('/just-talk-memory')} />
          </Group>
        </Section>
        <ConversationCopiesSetting />
        <HandsFreeSendSetting />
        <Section
          title="Topics"
          footer={(
            <Help>
              Photograph a grammar book page or pick a screenshot, and Claude names the grammar point. The image goes to Claude through your server and isn't kept.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Start a topic from an image"
              value={topicImages}
              onValueChange={(on) => {
                savePrefs({ topicImages: on });
                setTopicImages(on);
              }}
            />
          </Group>
        </Section>
        <SettingAnchor id="videos">
        <Section
          title="Videos"
          footer={(
            <Help>
              Read a YouTube video's subtitles under it as it plays. Your iPhone sends the subtitles to your server, and the video plays in YouTube's player, with its ads.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Watch videos with their subtitles"
              value={videos}
              onValueChange={(on) => {
                savePrefs({ videos: on });
                setVideos(on);
              }}
            />
          </Group>
        </Section>
        </SettingAnchor>
        <SettingAnchor id="podcasts">
        <Section
          title="Podcasts"
          footer={(
            <Help>
              Read an episode's transcript as it plays, for shows that publish one. Your server asks Apple's podcast directory and the show's feed, and the episode plays from the show's own site.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Listen to podcasts with their transcripts"
              value={podcasts}
              onValueChange={(on) => {
                savePrefs({ podcasts: on });
                setPodcasts(on);
                episodeDownloadsNow();
              }}
            />
            {podcasts ? <NavRow label="Downloads" detail="Episodes on this iPhone, and when new ones download" onPress={() => router.push('/episode-downloads')} /> : null}
          </Group>
        </Section>
        </SettingAnchor>
        <SettingAnchor id="photosClaude">
        <Section
          title="Photos"
          footer={(
            <Help>
              For Polish, Greek and Norwegian, which this iPhone can't read. Franki asks each time. The photo goes through your server to Anthropic, about $0.01 a photo, and isn't kept.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Read photos with Claude"
              value={photosClaude}
              onValueChange={(on) => {
                savePrefs({ photosClaude: on });
                setPhotosClaude(on);
              }}
            />
          </Group>
        </Section>
        </SettingAnchor>
        <Section
          title="Meanings"
          footer={(
            <Help>
              A word from your deck hides its meaning until you tap Show meaning. With the quiz on, you pick it from four choices instead.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Recall before the meaning"
              value={guessFirst}
              onValueChange={(on) => {
                savePrefs({ guessFirst: on });
                setGuessFirst(on);
              }}
            />
            {guessFirst ? (
              <SwitchRow
                label="Quiz me on words I know"
                value={quizKnown}
                onValueChange={(on) => {
                  savePrefs({ quizKnown: on });
                  setQuizKnown(on);
                }}
              />
            ) : null}
          </Group>
        </Section>
        <Section
          title="Word forms"
          footer={(
            <Help>
              In a longer text, a few words you know are hidden. Tap one and type the form the sentence needs. Not in Thai.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Practice word forms"
              value={formQuiz}
              onValueChange={(on) => {
                savePrefs({ formQuiz: on });
                setFormQuiz(on);
              }}
            />
          </Group>
        </Section>
        <Section
          title="Explain"
          footer={(
            <Help>
              Explain's notes are in simple words in the language you're reading. A phrase's meaning stays in English.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Explain in the language"
              value={explainInLanguage}
              onValueChange={(on) => {
                savePrefs({ explainInLanguage: on });
                setExplainInLanguage(on);
              }}
            />
          </Group>
        </Section>
        <Section
          title="Thai pronunciation"
          footer={(
            <Help>
              A word's popup and your marked words show ǎ rising, â falling, á high, à low and no mark for mid (hěn), instead of tone letters (hen˩˩˦). Cards you add keep the tone letters.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Show tones as accent marks"
              value={thaiToneMarks}
              onValueChange={(on) => {
                savePrefs({ thaiToneMarks: on });
                setThaiToneMarks(on);
              }}
            />
          </Group>
        </Section>
        </SettingFocus>
      </SheetScroll>
    </Screen>
  );
}
