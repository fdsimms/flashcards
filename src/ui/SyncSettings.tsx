import React, { useRef, useState } from 'react';
import { Alert, View, type TextInputInstance } from 'react-native';
import { syncErrorText } from '../anki/sync/runSync';
import { signIn, turnOffSync } from '../anki/syncService';
import { failureText } from '../core/failure';
import type { AnkiLink, SyncSettings as Settings } from '../db/ankiLink';
import { Button, ErrorNote, Field, Group, Help, NavRow, Screen, Section, SECTION_GAP, Text, ValueRow } from './kit';
import { SheetScroll } from './SheetScroll';
import { SyncStatusCard } from './SyncStatusCard';
import { space, type, usePaper } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';

/**
 * Setting up sync with an Anki sync server, and syncing by hand. Off until signed in. Sync itself
 * belongs to the app (useSync), since it also runs when the app opens and closes; what it is doing
 * right now is on the card at the top (SyncStatusCard).
 */
export function SyncSettings(props: {
  repo: AnkiLink;
  settings?: Settings;
  syncing: boolean;
  sync: (opts?: { force?: 'upload' | 'download' }) => Promise<string | undefined>;
  reload: () => Promise<void>;
}) {
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const c = usePaper();
  const s = props.settings;
  const [server, setServer] = useState(s?.server ?? '');
  const [user, setUser] = useState(s?.user ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  /** A failure, shown as an ErrorNote; `error` is what to fix in what was typed. */
  const [failed, setFailed] = useState<string>();
  /** What the last sync from this screen said, in place of the status line until the screen is left, and when the one before it had been. */
  const [last, setLast] = useState<{ line: string; before: string | null }>();
  const userField = useRef<TextInputInstance>(null);
  const passwordField = useRef<TextInputInstance>(null);

  // Return on the password field can land again while a sign-in runs; the button is disabled, it isn't.
  const signingIn = useRef(false);
  const submit = async () => {
    if (signingIn.current) return;
    if (!server.trim() || !user.trim() || !password) {
      setError('Fill in the server address, user name and password.');
      return;
    }
    signingIn.current = true;
    setBusy(true);
    setError(undefined); setFailed(undefined);
    try {
      await signIn(props.repo, server, user.trim(), password);
      setPassword('');
      await props.reload();
      const before = s?.lastSyncAt ?? null;
      const line = await props.sync();
      if (line) setLast({ line, before });
    } catch (e) {
      setFailed(syncErrorText(e));
    } finally {
      signingIn.current = false;
      setBusy(false);
    }
  };

  const syncNow = async () => {
    const before = s?.lastSyncAt ?? null;
    const line = await props.sync();
    if (line) setLast({ line, before });
  };

  // A one-way full sync on purpose (Anki's "force a one-way sync"), said first: it replaces one side.
  const oneWay = (force: 'upload' | 'download') => Alert.alert(
    force === 'upload' ? "Replace the server's collection?" : "Replace this iPhone's collection?",
    force === 'upload'
      ? "Franki's collection goes to the server as it is, and your other devices then have to download it, losing anything they haven't synced. Sync them first."
      : "The server's collection replaces Franki's, and answers or edits made here that haven't synced are lost.",
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: force === 'upload' ? 'Upload' : 'Download', style: 'destructive', onPress: async () => {
          const before = s?.lastSyncAt ?? null;
          const line = await props.sync({ force });
          if (line) setLast({ line, before });
        },
      },
    ],
  );

  const turnOff = () => Alert.alert(
    'Turn off sync?',
    'Franki stops syncing and forgets the sign-in. Your decks stay as they are, and answers given from now on wait until you turn sync back on.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Turn off', style: 'destructive', onPress: async () => {
          try {
            await turnOffSync(props.repo);
            await props.reload();
          } catch (e) {
            Alert.alert("Couldn't turn off sync", failureText(e, { next: 'Try again.' }));
          }
        },
      },
    ],
  );

  // Never so wide that its label breaks mid-word: a long address goes on to a second line.
  const value = { ...type.body, color: c.textSecondary, flexShrink: 1, maxWidth: '65%', textAlign: 'right' } as const;
  const host = s?.server.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return (
    <Screen title="Sync">
      <SheetScroll
        top={s?.enabled ? <SyncStatusCard settings={s} last={last} syncing={props.syncing} onSync={() => void syncNow()} /> : null}
        gap={SECTION_GAP}
        keyboard={bottomPadding}
        keyboardShouldPersistTaps="handled"
        {...scrollProps}
      >
        {s?.enabled ? (
          <>
            <Section footer={<Help>Franki syncs when you open it, when you finish a deck and when you leave it, but not in the middle of studying, so Undo still works. Images and sounds come down with each sync.</Help>}>
              <Group>
                <ValueRow first label="Server"><Text style={value}>{host}</Text></ValueRow>
                <ValueRow label="Signed in as"><Text style={value}>{s.user}</Text></ValueRow>
              </Group>
            </Section>
            <Section title="Replace one side" footer={<Help>For a collection that went wrong on one device, as Anki's one-way sync does.</Help>}>
              <Group>
                <NavRow first label="Upload Franki's collection" detail="Replaces the server's" onPress={() => oneWay('upload')} disabled={props.syncing} />
                <NavRow label="Download the server's collection" detail="Replaces this iPhone's" onPress={() => oneWay('download')} disabled={props.syncing} />
              </Group>
            </Section>
            <Button label="Turn off sync" variant="destructive" onPress={turnOff} disabled={props.syncing} />
          </>
        ) : (
          <>
            <Help>
              Franki syncs with an Anki sync server you run yourself, the same one Anki on your computer and AnkiMobile use.
              It can't sync with AnkiWeb. The server folder of Franki's repository has the steps to set one up.
            </Help>
            <View style={{ gap: space.m }}>
              <Field label="Server address" value={server} onChangeText={setServer} placeholder="e.g. anki.example.com"
                autoCapitalize="none" autoCorrect={false} keyboardType="url" textContentType="URL" error={!!error && !server.trim()}
                returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => userField.current?.focus()} />
              <Field ref={userField} label="User name" value={user} onChangeText={setUser} autoCapitalize="none" autoCorrect={false}
                textContentType="username" error={!!error && !user.trim()}
                returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordField.current?.focus()} />
              <Field ref={passwordField} label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password"
                onSubmitEditing={submit} returnKeyType="go" error={!!error && !password} />
              {error ? <Text style={{ ...type.subhead, color: c.danger }}>{error}</Text> : null}
              {failed ? <ErrorNote message={failed} /> : null}
              <Button label="Sign in and sync" onPress={submit} busy={busy || props.syncing} />
            </View>
            <Help>Franki doesn't store your password. It keeps a sign-in key in the iPhone's Keychain.</Help>
          </>
        )}
      </SheetScroll>
    </Screen>
  );
}
