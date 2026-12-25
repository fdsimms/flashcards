import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import { recordingName } from '../core/recording';
import type { Api, AzureVoice } from '../reader/api';
import { isMultilingual, voiceNotes, voiceTag } from '../reader/storyCast';
import { Ghost, Real } from './Ghost';
import { CheckRow, Group, Help, Text } from './kit';
import { useTheme } from './theme';
import { startIdleSession } from './listeningAudio';
import { useOutputWake } from './useOutputWake';

/**
 * Azure's voices, as Read & Listen's server lists and speaks them: for Read & Listen's speakers
 * (ReadVoices) and for recording cards (Voices). Each screen asks for its language's list once.
 */

const errorText = (e: unknown) => failureText(e, { what: "Couldn't list the voices.", next: 'Try again.' });
const sampleErrorText = (e: unknown) => failureText(e, { what: "Couldn't play that voice.", next: 'Try another.' });

/** A language's Azure voices (any code: th, pl, es-MX), or why they couldn't be listed. */
export function useAzureVoices(api: Api | null, language: string | undefined) {
  const [voices, setVoices] = useState<AzureVoice[]>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!api || !language) return;
    let live = true;
    setError(undefined);
    api.azureVoices(language).then(
      (v) => { if (live) setVoices(v); },
      (e) => { if (live) setError(errorText(e)); },
    );
    return () => { live = false; };
  }, [api, language, attempt]);
  return { voices, error, retry: () => setAttempt((n) => n + 1) };
}

/**
 * Plays `text` in an Azure voice, to hear it before choosing. Each sample is asked for once and
 * kept in the cache folder, named as a recording would be, so tapping a voice again plays at once.
 * `language` is the text's (th-TH, or Read & Listen's code: th), for a Multilingual voice.
 */
export function useAzureSample(api: Api | null) {
  const player = useRef<AudioPlayer | null>(null);
  const latest = useRef(0);
  const wake = useOutputWake();
  const [error, setError] = useState<string>();
  // The sample asked for last is being recorded: the voice's row says so (`AzureVoiceRows`).
  const [busy, setBusy] = useState(false);
  // Bumping `latest` too, so a sample still being recorded when the screen goes never plays after it.
  useEffect(() => () => { latest.current++; player.current?.remove(); player.current = null; }, []);
  const play = useCallback(async (text: string, voice: string, language?: string) => {
    if (!api) return;
    // Only the latest sample plays: one still loading or waiting on the headphones gives way to a newer one.
    const mine = ++latest.current;
    setError(undefined);
    setBusy(false);
    player.current?.pause();
    try {
      const file = new File(Paths.cache, `sample-${recordingName(text, voice)}`);
      if (!file.exists) {
        setBusy(true);
        const bytes = await api.speech(text, voice, 1, language);
        file.create({ overwrite: true });
        await file.write(bytes);
        if (mine === latest.current) setBusy(false);
      }
      // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
      await wake();
      if (mine !== latest.current) return;
      await startIdleSession();
      if (mine !== latest.current) return;
      player.current ??= createAudioPlayer();
      player.current.replace({ uri: file.uri });
      player.current.play();
    } catch (e) {
      if (mine !== latest.current) return;
      setBusy(false);
      setError(sampleErrorText(e));
    }
  }, [api, wake]);
  return { play, error, busy };
}

/** One row per voice, the chosen one checked, or with a turning mark while its sample is recorded (`busy`); `none` adds a first row for choosing no voice. */
export function AzureVoiceRows({ voices, selected, busy = false, onChoose, none }: {
  voices: AzureVoice[];
  selected: string | undefined;
  busy?: boolean;
  onChoose: (voice: AzureVoice | undefined) => void;
  none?: { label: string; hint: string };
}) {
  return (
    <>
      {none ? <CheckRow first label={none.label} hint={none.hint} selected={!selected} working={busy && !selected} onPress={() => onChoose(undefined)} /> : null}
      {voices.map((v, i) => (
        <CheckRow
          key={v.voice}
          first={!none && i === 0}
          label={v.name}
          hint={[v.gender, v.locale, voiceTag(v.voice), isMultilingual(v.voice) ? 'any language' : ''].filter(Boolean).join(', ')}
          selected={selected === v.voice}
          working={busy && selected === v.voice}
          onPress={() => onChoose(v)}
        />
      ))}
    </>
  );
}

/** The list while it's asked for, in a `Group` of its own as the voices are. `none` is its first row, known already. */
export function AzureVoicesSkeleton({ none }: { none?: { label: string; hint: string } }) {
  return (
    <Ghost>
      <Group>
        {none ? <Real><CheckRow first label={none.label} hint={none.hint} selected={false} onPress={nothing} /></Real> : null}
        {[8, 10, 6, 9, 12, 7, 10, 8].map((n, i) => <CheckRow key={i} first={!none && i === 0} label={ghostWords(n)} hint={ghostWords(16)} selected={false} onPress={nothing} />)}
      </Group>
    </Ghost>
  );
}

/** What the qualifiers in the listed voices' names (HD, Flash, Omni, MAI) mean; nothing when none is listed. */
export function AzureVoiceTerms({ voices }: { voices: AzureVoice[] }) {
  const c = useTheme();
  const notes = voiceNotes(voices);
  if (!notes.length) return null;
  return (
    <Help>
      {notes.map((n, i) => (
        <Text key={n.term}>
          {i ? ' ' : ''}
          <Text style={{ fontWeight: '700', color: c.text }}>{n.term}</Text>: {n.note}
        </Text>
      ))}
    </Help>
  );
}

/** A voice's display name (Premwadee), from the list; its id when it isn't there. */
export function voiceName(voices: AzureVoice[] | undefined, voice: string): string {
  return voices?.find((v) => v.voice === voice)?.name ?? voice;
}
