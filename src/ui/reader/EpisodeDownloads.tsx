import React from 'react';
import { Alert, ScrollView } from 'react-native';
import { SPACE_CHOICES, keptNewestFirst, queuedOf, savedKey, sizeLabel, totalBytes, usageLabel, type EpisodeSpace } from '../../reader/episodeDownloads';
import { Button, Group, Help, Meter, NavRow, Screen, Section, SECTION_GAP, Segments, SwitchRow, Text } from '../kit';
import { SettingAnchor, SettingFocus, useSettingFocus } from '../settingFocus';
import { readable, space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useQueueMenu } from '../useQueueMenu';
import { useOpenPlayer } from './useOpenPlayer';
import { episodeDownloads, useEpisodeDownloadSettings, useEpisodeDownloads } from './episodeDownloadStore';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { AutoPrepareLimit } from './AutoPrepareLimit';

/**
 * Podcast episodes on this iPhone (docs/read-and-listen/architecture.md, "Downloading episodes"):
 * how much room they take of Most space to use, when new ones download (Only on Wi-Fi), whether a
 * played one is deleted a day later, the month's limit on preparing new ones automatically
 * (AutoPrepareLimit), and the episodes kept, each to play or remove. Reached from the
 * Podcasts page and from Settings, Reading and listening, Podcasts.
 */
export function EpisodeDownloads({ setting }: { setting?: string }) {
  const c = useTheme();
  const focus = useSettingFocus(setting);
  const kept = useEpisodeDownloads();
  const settings = useEpisodeDownloadSettings();
  const queue = useAudioQueue();
  const queueMenu = useQueueMenu();
  const openPlayer = useOpenPlayer();
  const downloadActions = useEpisodeDownloadActions();
  const episodes = keptNewestFirst(kept);

  const removeAll = () => Alert.alert('Remove all episodes from this iPhone?', `${sizeLabel(totalBytes(kept))} of episodes. Shows set to download new episodes download them again.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => episodeDownloads.removeAll() },
  ]);

  return (
    <Screen title="Downloads">
      <ScrollView {...focus.scrollProps} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: SECTION_GAP }}>
        <SettingFocus value={focus.found}>
        <SettingAnchor id="episodeDownloads">
        <Section
          footer={<Help>New episodes wait once this is full. You can still download one yourself.</Help>}
        >
          <Text style={{ ...type.headline, color: c.text }}>{usageLabel(kept, settings.space)}</Text>
          <Meter value={Math.min(1, totalBytes(kept) / settings.space)} color={c.accent} label="Space used by episodes" />
          <Group>
            <SwitchRow
              first
              label="Only on Wi-Fi"
              hint="New episodes wait for Wi-Fi to download."
              value={settings.wifiOnly}
              onValueChange={(wifiOnly) => episodeDownloads.setSettings({ wifiOnly })}
            />
            <SwitchRow
              label="Remove after playing"
              hint="Deletes an episode's download a day after you finish it."
              value={settings.removePlayed}
              onValueChange={(removePlayed) => episodeDownloads.setSettings({ removePlayed })}
            />
          </Group>
        </Section>
        <Section title="Most space to use">
          <Segments<EpisodeSpace>
            options={SPACE_CHOICES.map((value) => ({ value, label: sizeLabel(value) }))}
            value={settings.space}
            onChange={(space) => episodeDownloads.setSettings({ space })}
          />
        </Section>
        </SettingAnchor>
        <AutoPrepareLimit />
        <Section
          title="On this iPhone"
          footer={episodes.length ? null : <Help>{"Touch and hold an episode in a show's list to download it, or turn on Download new episodes for a show you follow."}</Help>}
        >
          {episodes.length ? (
            <>
              <Group>
                {episodes.map((e, i) => {
                  const item = queuedOf(e);
                  return (
                    <NavRow
                      key={savedKey(e)}
                      first={i === 0}
                      label={e.title}
                      artwork={item.artwork}
                      detail={e.show}
                      badge={{ text: sizeLabel(e.bytes), color: c.textSecondary, fill: c.fill }}
                      onPress={() => { queue.playNow(item); openPlayer(item); }}
                      onLongPress={() => queueMenu(item, downloadActions.extras(item))}
                    />
                  );
                })}
              </Group>
              <Button label="Remove all from this iPhone" variant="destructive" onPress={removeAll} />
            </>
          ) : null}
        </Section>
        </SettingFocus>
      </ScrollView>
    </Screen>
  );
}
