import React, { useEffect, useState } from 'react';
import { failureText } from '../../core/failure';
import { ghostWords } from '../../core/ghost';
import { serverOutdated } from '../../core/serverCopy';
import { azureVoiceName } from '../../core/voices';
import type { Api, Language, Settings, Speakers } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { hasVoiceSlots, sharesVoice, VOICE_SLOTS } from '../../reader/voiceSlots';
import { Form } from '../Ghost';
import { ErrorNote, Group, Help, NavRow, Screen, Section, SECTION_GAP } from '../kit';
import { SheetScroll } from '../SheetScroll';

/**
 * The Azure voices a language's texts are read in, by gender: a man's and a woman's, and a second
 * of each for a dialogue between two men or two women. Each row opens its list (ReadVoicePick).
 * The server keeps the choice; the texts waiting to be read are recorded again in it, and a text
 * already read keeps its audio.
 */
export function ReadVoices({ api, language, voices, onSettings, onPick, onCast }: {
  api: Api;
  language: Language;
  /** The language's voices as the app last had them from the server, if it has them yet. */
  voices: Partial<Speakers> | undefined;
  /** The settings as the server has them after a load, for the rest of the app. */
  onSettings: (settings: Settings) => void;
  onPick: (slot: keyof Speakers) => void;
  /** Opens the voices of a story's characters; none from a server that doesn't have them yet. */
  onCast?: () => void;
}) {
  const name = LANGUAGES[language].name;
  const [error, setError] = useState<string>();
  // Bumped by Try again, to ask for the settings again.
  const [attempt, setAttempt] = useState(0);
  const known = hasVoiceSlots(voices);

  useEffect(() => {
    if (known) return;
    let live = true;
    setError(undefined);
    api.settings().then(
      (s) => { if (live) onSettings(s); },
      (e) => { if (live) setError(failureText(e, { what: "Couldn't load the voices.", next: 'Try again.' })); },
    );
    return () => { live = false; };
  }, [api, known, attempt]); // eslint-disable-line react-hooks/exhaustive-deps -- onSettings is the app's setter

  // The settings loaded, but the server sends voices by speaker: it hasn't been updated yet.
  const outdated = !known && voices !== undefined;
  const loading = voices === undefined && !error;

  return (
    <Screen title={`${name} voices`}>
      <SheetScroll gap={SECTION_GAP}>
        {error ? <ErrorNote message={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
        {outdated ? <ErrorNote message={serverOutdated('try again then')} /> : null}
        {known || loading ? (
          <Form loading={loading} gap={SECTION_GAP}>
          <Section
            footer={(
              <>
                <Help>
                  {`Texts use these voices for their speakers, with the second voice when both speakers are men or both are women. A story's narrator uses the man's voice.`}
                </Help>
                {known && sharesVoice(voices) ? (
                  <Help>{`A second voice that's the same as the first reads two men, or two women, in the same voice. Choose a different one to tell them apart.`}</Help>
                ) : null}
                <Help>
                  {`Unread texts are recorded again in the new voices. Texts you've already read keep their audio.`}
                </Help>
              </>
            )}
          >
            <Group>
              {VOICE_SLOTS.map((s, i) => (
                <NavRow key={s.slot} first={i === 0} label={s.label} detail={known ? azureVoiceName(voices[s.slot]) : ghostWords(10)} onPress={() => onPick(s.slot)} />
              ))}
            </Group>
            {onCast ? (
              <Group>
                <NavRow first label="Series characters" detail="Voices for the people in a series" onPress={onCast} />
              </Group>
            ) : null}
          </Section>
          </Form>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}
