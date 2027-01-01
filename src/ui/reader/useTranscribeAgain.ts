import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';
import { failureText, splitFailure } from '../../core/failure';
import type { Api, ReaderText } from '../../reader/api';
import { transcribeAgainAsk, transcribeAgainFailure } from '../../reader/podcasts';

/** Episodes asked for here and not yet known to be done, so one that fails while Watch is closed says so when it's opened again. */
const asked = new Set<number>();

/**
 * Transcribe again, for an episode Azure transcribed before each word's time was kept: asks with the price, starts it on
 * the server, and says why if it fails. Watch reads the text again every few seconds while `busy` (`transcribing_again`),
 * and then while the new lines are translated. `ask` is undefined where there'd be nothing to gain, and while it's going.
 */
export function useTranscribeAgain({ api, text, setText }: {
  api: Api;
  text: ReaderText | null;
  setText: Dispatch<SetStateAction<ReaderText | null>>;
}): { ask: (() => void) | undefined; busy: boolean } {
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!text || text.transcribing_again || !asked.has(text.id)) return;
    asked.delete(text.id);
    const failure = transcribeAgainFailure(text);
    if (!failure) return;
    const { title, reason } = splitFailure(failure);
    Alert.alert(title ?? "Couldn't transcribe the episode", reason);
  }, [text]);

  const start = async (id: number) => {
    setStarting(true);
    try {
      await api.transcribeAgain(id);
      asked.add(id);
      // Said here rather than read again: a read that failed would look like the paid part had.
      setText((t) => (t?.id === id ? { ...t, transcribing_again: true } : t));
    } catch (e) {
      Alert.alert("Couldn't transcribe the episode", failureText(e, { next: 'Try again.' }));
    } finally {
      setStarting(false);
    }
  };

  const busy = starting || !!text?.transcribing_again;
  const usd = text?.transcribe_again_usd;
  const offered = text && usd != null && !busy && !text.retranslating;
  return {
    busy,
    ask: offered ? () => Alert.alert('Transcribe this episode again?', transcribeAgainAsk({ seconds: text.podcast?.seconds, usd }), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Transcribe again', onPress: () => void start(text.id) },
    ]) : undefined,
  };
}
