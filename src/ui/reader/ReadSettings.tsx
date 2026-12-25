import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { ApiError, createApi, readerAddress } from '../../reader/api';
import { guardedFetch } from '../connection';
import { savePassphrase } from '../../reader/storage';
import { Button, ErrorNote, Field, Group, Help, Screen, Section, SECTION_GAP, SwitchRow, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { space, type, usePaper } from '../theme';
import { useKeyboardScroll } from '../useKeyboardScroll';

/**
 * Turning Read & Listen on or off (Settings, Reading and listening, Server). It's the one part of Franki
 * besides sync that uses the network, so it's off until you sign in here with its passphrase
 * (CLAUDE.md, Read & Listen). Its server runs beside the Anki sync server, so its address comes from
 * the sync settings. The rest of its settings are `ReadListening`, `ReadDailyTasks` and `ReadLanguage`.
 */
export function ReadSettings({ syncServer, signedIn, notice, onSignedIn, onSignOut, onSyncSetup, shareCounts, onShareCounts }: {
  /** The sync server's address, or undefined while sync is off. */
  syncServer?: string;
  signedIn: boolean;
  /** Why the passphrase is needed again, e.g. it was changed on the server. */
  notice?: string | null;
  onSignedIn: (passphrase: string) => void;
  onSignOut: () => void;
  onSyncSetup: () => void;
  /** Whether the deck list's counts and the crams are sent to the server for dundundun. */
  shareCounts: boolean;
  onShareCounts: (on: boolean) => void;
}) {
  const c = usePaper();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const address = syncServer ? readerAddress(syncServer) : null;

  const turnOff = () => Alert.alert(
    'Turn off your server in Franki?',
    "Franki forgets the passphrase on this iPhone. Syncing carries on, but everything else that uses your server stops, texts, audio lessons and recording cards with Azure's voices included. Your topics, texts and reading log stay on the server, ready when you turn it back on.",
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Turn off', style: 'destructive', onPress: onSignOut },
    ],
  );

  const signIn = async () => {
    const passphrase = value.trim();
    if (!address || !passphrase || busy) return;
    setBusy(true);
    setError(null);
    try {
      await createApi(address, passphrase, guardedFetch(`${address}/api/check`)).check();
      await savePassphrase(passphrase);
      setValue('');
      onSignedIn(passphrase);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't sign in. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Server">
      <SheetScroll gap={SECTION_GAP} keyboard={bottomPadding} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
        <View style={{ gap: space.m }}>
          <Help>
            Short dialogues and stories written from the words in your language decks, with audio. Tap any word for its meaning. Reading never changes your cards.
          </Help>
          <Help>
            Texts are written on your Anki sync server, which sends the words in those decks to Claude and the lines to
            Azure for audio. Nothing goes anywhere until you turn this on.
          </Help>
          <Help>Where Wiktionary has no pronunciation (IPA), Claude writes one, labeled as written by AI. Wiktionary's are under the Creative Commons BY-SA 4.0 license.</Help>
        </View>
        {notice ? <Text style={{ ...type.subhead, color: c.warning }}>{notice}</Text> : null}
        {!address ? (
          <View style={{ gap: space.m }}>
            <Text style={{ ...type.headline, color: c.text }}>Set up sync first</Text>
            <Help>Texts and audio lessons come from your Anki sync server, so Franki needs to sync with it before this can be turned on.</Help>
            <Button label="Set up sync" onPress={onSyncSetup} />
          </View>
        ) : signedIn ? (
          <View style={{ gap: space.m }}>
            <Text style={{ ...type.headline, color: c.text }}>On</Text>
            <Help>{`Texts come from ${address}.`}</Help>
            <Button label="Turn off" variant="destructive" onPress={turnOff} />
          </View>
        ) : (
          <View style={{ gap: space.m }}>
            <Field
              label="Passphrase"
              value={value}
              onChangeText={setValue}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={signIn}
            />
            <Help>{`It's the passphrase you set for reading and listening on your server, not your sync password. Franki checks it with ${address} and keeps it in the Keychain.`}</Help>
            {error ? <ErrorNote message={error} /> : null}
            <Button label="Turn on" onPress={signIn} busy={busy} disabled={!value.trim()} />
          </View>
        )}
        {address && signedIn ? (
          <>
            <Section
              title="dundundun"
              footer={(
                <Help>
                  After each sync, sends your server the due and new counts the deck list shows, and each cram's name, date and last practice, for dundundun's Franki tasks. Nothing else is sent.
                </Help>
              )}
            >
              <Group>
                <SwitchRow first label="Share today's counts and crams" value={shareCounts} onValueChange={onShareCounts} />
              </Group>
            </Section>
          </>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}
