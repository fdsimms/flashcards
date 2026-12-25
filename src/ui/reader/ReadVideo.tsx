import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Keyboard, ScrollView, View } from 'react-native';
import { type Api, ApiError, type GlossLanguage, type VideoFollowKind, type VideoPreview } from '../../reader/api';
import { flaggedName, glossInfo, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { coverageNote, costText, moreNewWords, newWordsTitle, percentKnown } from '../../reader/ownText';
import { prefs } from '../../reader/storage';
import { videoIdOf, videoLength } from '../../reader/video';
import { fetchVideoCaptions, type VideoCaptions } from '../../reader/youtubeCaptions';
import { playlistIdOf } from '../../reader/youtubePlaylist';
import { channelLinkOf, newVideosLabel, resolveChannel } from '../../reader/youtubeChannel';
import { followKey, followKindLabel } from '../../reader/videoFollows';
import { failureText, Refusal } from '../../core/failure';
import { LISTENING_PAGE, LISTENING_SETTING } from '../../core/serverCopy';
import { shareSource, type SharedItem } from '../../core/shareInbox';
import { haptic } from '../haptics';
import { Button, Card, ErrorNote, Field, Group, Help, Meter, NavRow, Screen, Select, Text } from '../kit';
import { radius, readable, space, type, useTheme } from '../theme';
import { useOpenOnce } from '../useOpenOnce';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { youtubeFetch } from './youtubeFetch';
import { useFollowedVideos } from './useFollowedVideos';

/**
 * A YouTube video to watch with its subtitles (docs/read-and-listen/architecture.md, "Videos";
 * server/reader video.py): a link pasted here, or a video shared to Franki (`shared`). Check reads its
 * subtitles in the language from YouTube on the phone (youtubeCaptions.ts), sends them to the server
 * and shows what adding it would give: its length, how much is known, the words that aren't, and
 * what translating it costs. Add to Listen puts it on Listen's Videos row, where it opens on Watch.
 * A playlist's or a channel's link opens its page (the `playlist` and `channel` routes, VideoPages.tsx),
 * where its videos play as a playlist and either can be followed; the ones followed are listed here too.
 * This sheet closes first, since a screen pushed from a sheet isn't reliably shown over the one beneath.
 * Off until Settings, Reading and listening, Texts, videos and podcasts, Videos turns it on, since the phone then asks YouTube.
 * `toolbar` is the sheet's Cancel.
 */
export function ReadVideo({ api, language: readerLanguage, shared, toolbar, onDone }: { api: Api; language: GlossLanguage; shared?: SharedItem; toolbar: React.ReactNode; onDone: () => void }) {
  const c = useTheme();
  const [language, setLanguage] = useState<GlossLanguage>(readerLanguage);
  const [footerHeight, setFooterHeight] = useState(0);
  const [link, setLink] = useState(shared?.url ?? shared?.text ?? '');
  const [preview, setPreview] = useState<{ language: GlossLanguage; link: string; found: VideoPreview; captions: VideoCaptions } | null>(null);
  const [busy, setBusy] = useState<'check' | 'add' | 'channel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const name = glossInfo(language).name;
  const on = prefs().videos;
  const id = videoIdOf(link);
  const listId = playlistIdOf(link);
  const channelLink = channelLinkOf(link) !== null;
  const follows = useFollowedVideos(api, on);
  const current = preview && preview.language === language && preview.link === link ? preview.found : null;

  const check = async () => {
    if (busy || !id) return;
    Keyboard.dismiss();
    setBusy('check');
    setError(null);
    const asked = { language, link };
    try {
      // The phone reads the subtitles, since YouTube turns a server's address away.
      const captions = await fetchVideoCaptions(youtubeFetch(), id, asked.language, glossInfo(asked.language).name);
      const found = await api.videoPreview(asked.language, asked.link, captions);
      setPreview({ ...asked, found, captions });
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Refusal ? e.message : "Couldn't check the video. Try again.");
    } finally {
      setBusy(null);
    }
  };

  // A playlist's or channel's page, in `lang`: this sheet closes first, then the page opens over Listen.
  const openPage = useOpenOnce((kind: VideoFollowKind, id: string, lang: GlossLanguage) => {
    Keyboard.dismiss();
    onDone();
    router.push({ pathname: kind === 'channel' ? '/channel' : '/playlist', params: { id, language: lang } });
  });

  // A channel's link is looked up to the channel first (a handle needs YouTube to say whose it is).
  const openChannel = async () => {
    if (busy || !channelLink) return;
    Keyboard.dismiss();
    setBusy('channel');
    setError(null);
    try {
      const id = await resolveChannel(youtubeFetch(), link);
      openPage('channel', id, language);
    } catch (e) {
      setError(failureText(e, { what: "Couldn't open the channel.", next: 'Try again.' }));
      setBusy(null);
    }
  };
  const openPlaylist = () => { if (listId && !busy) openPage('playlist', listId, language); };

  // A playlist or a channel shared to Franki opens at once, as a shared podcast link opens its show.
  useEffect(() => {
    if (!on || !shared) return;
    if (playlistIdOf(link)) openPlaylist();
    else if (channelLinkOf(link)) void openChannel();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async () => {
    if (busy || !current || !preview) return;
    setBusy('add');
    setError(null);
    try {
      await api.addVideo(language, link, preview.captions);
      haptic.success();
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't add the video. Try again.");
      setBusy(null);
    }
  };

  if (!on) {
    return (
      <Screen title="A video" largeTitle={false} toolbar={toolbar}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, gap: space.m }}>
          <Help>{`Watching videos with their subtitles is off. Turn it on in ${LISTENING_SETTING}. Your iPhone then asks YouTube for a video's subtitles when you add one, and sends them to your server.`}</Help>
          <Button label={`Open ${LISTENING_PAGE}`} variant="secondary" onPress={() => router.push('/read-listening')} />
        </ScrollView>
      </Screen>
    );
  }

  const footer = listId
    ? <Button label="Open playlist" onPress={openPlaylist} disabled={busy !== null} />
    : channelLink
    ? <Button label="Open channel" onPress={() => void openChannel()} busy={busy === 'channel'} busyLabel="Opening" disabled={busy !== null} />
    : current
    ? <Button label="Add to Listen" onPress={add} busy={busy === 'add'} busyLabel="Adding" />
    : <Button label="Check" onPress={check} busy={busy === 'check'} busyLabel="Checking" disabled={!id || busy !== null} />;

  return (
    <Screen title={`A ${name} video`} largeTitle={false} toolbar={toolbar} footer={footer} onFooterLayout={setFooterHeight}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l + footerHeight + bottomPadding, gap: space.m }}
        keyboardShouldPersistTaps="handled"
        {...scrollProps}
      >
        <Help>
          {shared
            ? `${shareSource(shared)}. Its ${name} subtitles become a text under the video, translated like the texts written for you, and you can tap any word.`
            : `Paste a YouTube video's link, or a playlist's or a channel's to pick from its videos. A video's ${name} subtitles become a text under the video, translated like the texts written for you, and you can tap any word.`}
        </Help>
        <Select
          label="Language"
          options={TEXT_LANGUAGE_ORDER.map(flaggedName)}
          value={flaggedName(language)}
          onChange={(v) => { const picked = TEXT_LANGUAGE_ORDER.find((l) => flaggedName(l) === v); if (picked) setLanguage(picked); }}
        />
        <Field
          label="Link"
          placeholder="e.g. https://youtu.be/…"
          value={link}
          onChangeText={setLink}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={check}
        />
        {link.trim() && !id && !listId && !channelLink ? <Text style={{ ...type.footnote, color: c.danger }}>That isn't a link to a YouTube video.</Text> : null}
        {current ? <VideoPreviewCards preview={current} /> : preview ? <Help>You changed the link or the language. Check it again before adding it.</Help> : null}
        {error ? <ErrorNote message={error} /> : null}
        {follows.follows.length && !link.trim() ? (
          <View style={{ gap: space.xs }}>
            <Text style={{ ...type.overline, color: c.textTertiary }}>Following</Text>
            <Group>
              {follows.follows.map((f, i) => (
                <NavRow
                  key={followKey(f.kind, f.source)}
                  first={i === 0}
                  label={f.title}
                  detail={newVideosLabel(follows.counts[followKey(f.kind, f.source)] ?? 0) ?? followKindLabel(f.kind)}
                  disabled={busy !== null}
                  onPress={() => openPage(f.kind, f.source, f.language)}
                />
              ))}
            </Group>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/** What adding it would give: the video, how much is known, the new words, and the cost. */
function VideoPreviewCards({ preview }: { preview: VideoPreview }) {
  const c = useTheme();
  const note = coverageNote(preview);
  const more = moreNewWords(preview);
  return (
    <>
      <Card style={{ gap: space.xs }}>
        <Text style={{ ...type.headline, color: c.text }}>{preview.title}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>
          {[preview.channel, videoLength(preview.seconds), preview.generated ? "YouTube's automatic subtitles" : 'Subtitles by the channel'].filter(Boolean).join('\n')}
        </Text>
        {preview.generated ? <Help>Automatic subtitles can mishear a word, and have no punctuation, so lines are joined where they look too short.</Help> : null}
      </Card>
      <Card style={{ gap: space.s }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>Words you know</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }} accessible accessibilityLabel={`${percentKnown(preview)} of the words in it`}>
          <Text style={{ ...type.title, fontSize: 30, color: c.text, fontVariant: ['tabular-nums'] }}>{percentKnown(preview)}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>of the words in it</Text>
        </View>
        <Meter value={preview.coverage} color={c.accent} />
        {note ? <Help>{note}</Help> : null}
      </Card>
      <Card style={{ gap: space.s }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>{newWordsTitle(preview)}</Text>
        {preview.new_words.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs + 2 }}>
            {preview.new_words.map((w) => (
              <Text key={w} style={{ ...type.subhead, color: c.text, backgroundColor: c.fill, borderRadius: radius.s, overflow: 'hidden', paddingHorizontal: space.s, paddingVertical: 3 }}>{w}</Text>
            ))}
            {more ? <Text style={{ ...type.subhead, color: c.textSecondary, paddingHorizontal: space.s, paddingVertical: 3 }}>{`+${more}`}</Text> : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
          <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{`${preview.lines} lines, translating`}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{costText(preview.cost_usd)}</Text>
        </View>
      </Card>
    </>
  );
}
