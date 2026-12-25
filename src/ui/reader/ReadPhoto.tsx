import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, useColorScheme, View } from 'react-native';
import { recognizeText, photoLanguages } from '../../../modules/text-recognition';
import { failureText, Refusal } from '../../core/failure';
import { ghostWords, nothing } from '../../core/ghost';
import { LISTENING_SETTING } from '../../core/serverCopy';
import type { SharedItem } from '../../core/shareInbox';
import { type Api, type GlossLanguage, MAX_OWN_TITLE_CHARS, type Word } from '../../reader/api';
import { readFont, scaledFontSize } from '../../reader/fonts';
import { heardSource, type Heard } from '../../reader/heardLine';
import { flaggedName, glossInfo, spokenLanguage, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { MAX_PHOTO_CHARS, PHOTO_READ_USD, photoLines, photoWhere, readingOrder, visionLanguage } from '../../reader/photoText';
import { prefs } from '../../reader/storage';
import { saidAs } from '../../reader/wordAudio';
import { besideNumber, wrapGroups } from '../../reader/wordLayout';
import { Form } from '../Ghost';
import { Button, Card, ErrorNote, Field, Help, Loading, Screen, Select, Text, TextInput } from '../kit';
import { OnPaper } from '../look';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { hairline, radius, smooth, space, type, usePaper } from '../theme';
import { pickImage, shrunk } from '../TopicImagePicker';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { GlossPopover, type Tapped } from './GlossPopover';
import { WordView, type ReadTextStyle } from './ReadWord';
import { useReadingFont } from './useReadingFont';

type Photo = { uri: string; width: number; height: number };

/** Where reading the photo has got to. `claude` asks before Claude reads it; `off` says how to allow that. */
type Stage = { at: 'none' } | { at: 'reading' } | { at: 'claude' } | { at: 'off' } | { at: 'read' };

/**
 * Read a photo (src/reader/photoText.ts): a photo taken or chosen here, or one shared to Franki, read on
 * this iPhone by Apple's Vision (modules/text-recognition) where it can read the language, else by Claude
 * once Settings, Reading and listening, Texts, videos and podcasts, Photos allows it and the owner says yes to this one. The text is
 * then shown with each word tappable, as in the reader, with Add to deck keeping the line it's in, and can
 * be edited where the photo was misread. Add to Your texts opens it as a pasted text, to be translated and
 * recorded. Only the text is kept: a shared photo is deleted with its share, and nothing is sent anywhere
 * but the glossing (and Claude's read, when asked for).
 */
export function ReadPhoto({ api, language: readerLanguage, shared, onPlayWord, miningFor, onKeep, toolbar }: {
  api: Api;
  language: GlossLanguage;
  /** A photo shared to Franki. */
  shared?: SharedItem;
  onPlayWord: (word: string, language: GlossLanguage, say?: string) => void;
  /** Add to deck, asked with the language the photo is being read in (it can differ from the reader's); undefined without a deck for it (useMiningFor). */
  miningFor?: (language: GlossLanguage) => { language: GlossLanguage; onAdd: (entry: string, meaning: string, pronunciation: Partial<Pick<Word, 'translit' | 'ipa' | 'ipa_source'>>, heard: Heard) => void } | undefined;
  /** Add to Your texts: the text, its name and language, for Your own text. */
  onKeep: (text: string, title: string, language: GlossLanguage) => void;
  toolbar: React.ReactNode;
}) {
  const c = usePaper();
  const dark = useColorScheme() === 'dark';
  const [language, setLanguage] = useState<GlossLanguage>(readerLanguage);
  const [photo, setPhoto] = useState<Photo | null>(shared?.file ? { uri: shared.file, width: 0, height: 0 } : null);
  const [stage, setStage] = useState<Stage>({ at: 'none' });
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState(false);
  const [lines, setLines] = useState<Word[][] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The lookup of its words failed: said where they'd be, with the text it read still there to keep or fix.
  const [wordsError, setWordsError] = useState<string | null>(null);
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const readingFont = useReadingFont(language);
  const name = glossInfo(language).name;
  // Only the latest read or gloss lands: a new photo or language can start while one is under way.
  const latest = useRef(0);

  const gloss = useCallback(async (from: string, lang: GlossLanguage, mine: number) => {
    setWordsError(null);
    const asked = photoLines(from);
    if (!asked.length) {
      setLines([]);
      return;
    }
    try {
      const got = await api.glosses(lang, asked.map((line) => ({ text: line, english: '' })));
      if (mine !== latest.current) return;
      if (!got.ready) throw new Refusal(`Your ${glossInfo(lang).name} deck is still being read on your server. Try again in a moment.`);
      setLines(got.sentences);
    } catch (e) {
      if (mine === latest.current) setWordsError(failureText(e, { what: "Couldn't look up the photo's words.", next: 'Try again.' }));
    }
  }, [api]);

  const found = useCallback((read: string[], lang: GlossLanguage, mine: number) => {
    const joined = read.join('\n').slice(0, MAX_PHOTO_CHARS);
    if (!joined.trim()) {
      setStage({ at: 'none' });
      setError(`Couldn't find any ${glossInfo(lang).name} text in this photo. Try a closer, sharper photo.`);
      return;
    }
    setText(joined);
    setStage({ at: 'read' });
    void gloss(joined, lang, mine);
  }, [gloss]);

  const read = useCallback(async (shot: Photo, lang: GlossLanguage) => {
    const mine = ++latest.current;
    setError(null);
    setLines(null);
    setText('');
    setStage({ at: 'reading' });
    try {
      const supported = await photoLanguages();
      if (supported === null) throw new Refusal('This build of Franki can\'t read photos yet. Rebuild the app on your Mac to add it.');
      const vision = visionLanguage(lang, supported);
      if (!vision) {
        if (mine === latest.current) setStage({ at: prefs().photosClaude ? 'claude' : 'off' });
        return;
      }
      const boxes = await recognizeText(shot.uri, [vision]);
      if (mine !== latest.current) return;
      found(readingOrder(boxes ?? []), lang, mine);
    } catch (e) {
      if (mine !== latest.current) return;
      setStage({ at: 'none' });
      setError(failureText(e, { what: "Couldn't read the photo.", next: 'Try another photo.' }));
    }
  }, [found]);

  const readWithClaude = async () => {
    if (!photo) return;
    const mine = ++latest.current;
    setError(null);
    setStage({ at: 'reading' });
    try {
      const image = await shrunk(photo.uri, photo.width, photo.height);
      const got = await api.readPhoto(language, image.base64, image.mediaType);
      if (mine === latest.current) found(got.lines, language, mine);
    } catch (e) {
      if (mine !== latest.current) return;
      setStage({ at: 'claude' });
      setError(failureText(e, { what: "Claude couldn't read the photo.", next: 'Try again.' }));
    }
  };

  // A shared photo is read as soon as the screen opens.
  useEffect(() => {
    if (shared?.file) void read({ uri: shared.file, width: 0, height: 0 }, readerLanguage);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (source: 'camera' | 'library') => {
    try {
      const shot = await pickImage(source);
      if (!shot) return;
      setPhoto(shot);
      setTitle('');
      void read(shot, language);
    } catch (e) {
      setError(failureText(e, { what: "Couldn't open the photo.", next: 'Try again.' }));
    }
  };

  const chooseLanguage = (next: GlossLanguage) => {
    setLanguage(next);
    if (photo) void read(photo, next);
  };

  const lookUp = () => {
    const mine = ++latest.current;
    setLines(null);
    void gloss(text, language, mine);
  };
  const doneEditing = () => {
    setEditing(false);
    lookUp();
  };

  const info = glossInfo(language);
  const fontSize = scaledFontSize(info.fontSize, prefs().textSize);
  const textStyle: ReadTextStyle = { fontSize, lineHeight: fontSize * info.lineHeight, font: readFont(language, readingFont) };
  const tappedLine = tapped && lines ? lines.find((l) => l.includes(tapped.word)) : undefined;
  const mining = miningFor?.(language);
  const canAdd = tapped && mining && !tapped.word.deck && tapped.word.status !== 'name';

  return (
    <Screen
      title="A photo"
      largeTitle={false}
      toolbar={toolbar}
      {...sheetFooter(c, stage.at === 'read' && text.trim() ? <Button label="Add to Your texts" variant="secondary" disabled={editing} onPress={() => onKeep(text, title.trim(), language)} /> : null)}
    >
      <SheetScroll keyboardShouldPersistTaps="handled" keyboard={bottomPadding} {...scrollProps}>
        {photo ? (
          <Image source={{ uri: photo.uri }} resizeMode="contain" accessibilityLabel="The photo" style={{ width: '100%', height: 180, borderRadius: radius.m, backgroundColor: c.fill }} />
        ) : (
          <About />
        )}
        <PickButtons again={!!photo} onPick={(from) => void pick(from)} />
        <Select
          label="Language"
          options={TEXT_LANGUAGE_ORDER.map(flaggedName)}
          value={flaggedName(language)}
          onChange={(v) => { const picked = TEXT_LANGUAGE_ORDER.find((l) => flaggedName(l) === v); if (picked) chooseLanguage(picked); }}
        />
        {error ? <ErrorNote message={error} /> : null}
        {stage.at === 'reading' ? <Loading /> : null}
        {stage.at === 'claude' ? (
          <Card style={{ gap: space.s }}>
            <Text style={{ ...type.headline, color: c.text }}>{`Your phone can't read ${name} in a photo`}</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>{`Claude can read it instead: the photo goes to your server and on to Anthropic, about $${PHOTO_READ_USD.toFixed(2)} a photo. It isn't kept.`}</Text>
            <Button label="Read with Claude" onPress={() => void readWithClaude()} />
          </Card>
        ) : null}
        {stage.at === 'off' ? (
          <Help>{`Your phone can't read ${name} in a photo. To have Claude read it instead, turn on Read photos with Claude in ${LISTENING_SETTING}.`}</Help>
        ) : null}
        {stage.at === 'read' ? (
          <>
            <Field label="Name (optional)" placeholder="e.g. Menu at the boat noodle shop" value={title} onChangeText={setTitle} maxLength={MAX_OWN_TITLE_CHARS} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ ...type.overline, color: c.textTertiary }}>{`What it read (${name})`}</Text>
              <Button size="small" variant="secondary" label={editing ? 'Done' : 'Fix the text'} onPress={() => (editing ? doneEditing() : setEditing(true))} />
            </View>
            {editing ? (
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                autoFocus
                keyboardAppearance={dark ? 'dark' : 'light'}
                accessibilityLabel="The photo's text"
                style={{ ...type.body, color: c.text, minHeight: 160, padding: space.m, borderRadius: radius.m, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border, textAlignVertical: 'top' }}
              />
            ) : lines ? (
              <Card style={{ gap: space.s }}>
                {lines.map((words, i) => (
                  <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                    {wrapGroups(words).map((chunk, j) => (
                      <View key={j} style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {chunk.map((word, m) => (
                          <WordView key={m} word={word} besideNumber={besideNumber(words, word)} textStyle={textStyle} grammar={null} flagged={false} highlighted={false} named={false} selected={tapped?.word === word} onPress={(w, x, y) => setTapped({ word: w, x, y })} />
                        ))}
                      </View>
                    ))}
                  </View>
                ))}
              </Card>
            ) : wordsError ? <ErrorNote message={wordsError} onRetry={lookUp} /> : <Loading />}
            <Help>Fix anything it misread with Fix the text. Franki keeps the text but not the photo. Add to Your texts translates and records it, just like pasted text.</Help>
          </>
        ) : null}
      </SheetScroll>
      <OnPaper>
        <GlossPopover
          tapped={tapped}
          sentence={tappedLine}
          language={spokenLanguage(language)}
          wordLanguage={language}
          meaningLookup={(word) => api.wordMeaning(language, word.text)}
          grammar={null}
          api={api}
          grammarChosen={{}}
          onGrammarChosen={() => undefined}
          flagged={false}
          onToggleFlag={null}
          onPlay={() => { if (tapped) onPlayWord(tapped.word.text, language, saidAs(language, tapped.word.text, tapped.word.translit)); }}
          noDeckFor={mining ? undefined : glossInfo(language).name}
          onAddToDeck={canAdd ? () => {
            const word = tapped!.word;
            setTapped(null);
            // The line it was read in goes with it, as a word from a text does (src/reader/heardLine.ts); a photo's has no recording.
            const source = tappedLine ? heardSource(tappedLine, tappedLine.indexOf(word), '', photoWhere(title)) : photoWhere(title);
            mining!.onAdd(word.text, word.gloss ?? '', word, { source, text_id: null, line: null, tag: '' });
          } : null}
          onClose={() => setTapped(null)}
        />
      </OnPaper>
    </Screen>
  );
}

const About = () => <Help>Take a photo of a menu, a sign or a page, or choose one. Franki reads its text on your phone, and you can tap any word for its meaning.</Help>;

function PickButtons({ again, onPick }: { again: boolean; onPick: (from: 'camera' | 'library') => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <View style={{ flex: 1 }}><Button label={again ? 'Take another' : 'Take a photo'} variant="secondary" onPress={() => onPick('camera')} /></View>
      <View style={{ flex: 1 }}><Button label={again ? 'Choose another' : 'Choose a photo'} variant="secondary" onPress={() => onPick('library')} /></View>
    </View>
  );
}

/** The page until the reader's language is known, which a photo is first read in. `shared` is a photo already chosen. */
export function ReadPhotoSkeleton({ shared }: { shared: boolean }) {
  const c = usePaper();
  return (
    <Screen title="A photo" largeTitle={false}>
      <SheetScroll>
        <Form loading gap={space.l}>
          {shared ? <View style={{ height: 180, borderRadius: radius.m, backgroundColor: c.fill }} /> : <About />}
          <PickButtons again={shared} onPick={nothing} />
          <Select label="Language" options={[]} value={ghostWords(10)} onChange={nothing} />
        </Form>
      </SheetScroll>
    </Screen>
  );
}
