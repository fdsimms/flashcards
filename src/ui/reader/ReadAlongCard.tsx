import React, { useState } from 'react';
import { View } from 'react-native';
import { type Api, type GlossLanguage, type VideoPreview } from '../../reader/api';
import { glossInfo } from '../../reader/languages';
import { newWordsLine, prepareForLabel } from '../../reader/library';
import { coverageNote, percentKnown } from '../../reader/ownText';
import { youtubeLink } from '../../reader/video';
import { fetchVideoCaptions, type VideoCaptions } from '../../reader/youtubeCaptions';
import { failureText } from '../../core/failure';
import { haptic } from '../haptics';
import { Button, Card, ErrorNote, Help, Meter, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { WorkingLine } from '../WorkingMark';
import { youtubeFetch } from './youtubeFetch';

/**
 * Read along, under a video playing on Watch that has no text yet (docs/read-and-listen/architecture.md,
 * "Playlists, channels and shows as pages"): optional, and asked for one video at a time. Read along reads its subtitles on the phone
 * and asks the server what preparing it gives (how much is known, the new words, the price); Prepare pays
 * for it. While it's prepared the video keeps playing, and Watch switches to its lines once they're made
 * (WatchVideo). `preparing`: the server is making its text already.
 */
export function ReadAlongCard({ api, language, videoId, preparing, onAdded }: {
  api: Api;
  language: GlossLanguage;
  videoId: string;
  preparing: boolean;
  /** It was added: the caller asks the server again until its text is made. */
  onAdded: () => void;
}) {
  const c = useTheme();
  const name = glossInfo(language).name;
  const [busy, setBusy] = useState<'check' | 'add' | null>(null);
  const [checked, setChecked] = useState<{ found: VideoPreview; captions: VideoCaptions } | null>(null);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const link = youtubeLink(videoId);

  const check = async () => {
    if (busy) return;
    setBusy('check');
    setError(null);
    try {
      // The phone reads the subtitles, since YouTube turns a server's address away.
      const captions = await fetchVideoCaptions(youtubeFetch(), videoId, language, name);
      setChecked({ found: await api.videoPreview(language, link, captions), captions });
    } catch (e) {
      setError(failureText(e, { what: "Couldn't check the video.", next: 'Try again.' }));
    } finally {
      setBusy(null);
    }
  };

  const prepare = async () => {
    if (busy || !checked) return;
    setBusy('add');
    setError(null);
    try {
      await api.addVideo(language, link, checked.captions);
      haptic.success();
      setAdded(true);
      onAdded();
    } catch (e) {
      setError(failureText(e, { what: "Couldn't prepare the video.", next: 'Try again.' }));
    } finally {
      setBusy(null);
    }
  };

  const waiting = preparing || added;
  const found = checked?.found;
  const note = found ? coverageNote(found) : null;
  return (
    <Card style={{ gap: space.s }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>Read along</Text>
      {waiting ? (
        <WorkingLine text="Ready in about a minute. Keep watching: the lines show up here once they're done." />
      ) : found ? (
        <>
          <Text style={{ ...type.subhead, color: c.text }} accessibilityLabel={`${percentKnown(found)} of the words in it are words you know`}>
            <Text style={{ ...type.headline, color: c.text, fontVariant: ['tabular-nums'] }}>{percentKnown(found)}</Text>
            {' of the words in it are words you know'}
          </Text>
          <Meter value={found.coverage} color={c.accent} />
          <View style={{ gap: 2 }}>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{newWordsLine(found.new_count)}</Text>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{found.generated ? "YouTube's automatic subtitles" : 'Subtitles by the channel'}</Text>
          </View>
          {note ? <Help>{note}</Help> : null}
          <Button label={prepareForLabel(found.cost_usd)} onPress={() => void prepare()} busy={busy === 'add'} busyLabel="Preparing" />
        </>
      ) : (
        <>
          <Help>{`Read the ${name} subtitles under the video as it plays, with the English and a gloss on every word.`}</Help>
          <Button label="Read along" variant="secondary" icon="text.alignleft" onPress={() => void check()} busy={busy === 'check'} busyLabel="Checking" />
        </>
      )}
      {error ? <ErrorNote message={error} /> : null}
    </Card>
  );
}
