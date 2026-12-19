import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { decksPhrase } from '../core/fsrsFit';
import { newSkillSearch, preparedLine, type InboxItem } from '../core/inbox';
import { useApp } from './AppContext';
import { deckShortName } from './deckShortName';
import { markPreparedLookedAt, markSkillsLookedAt, useInboxItems } from './inboxStore';
import { Button, Card, Icon, Screen, Text } from './kit';
import { readable, space, type, useTheme } from './theme';
import { showFsrsResult } from './useFsrsServer';

const ROW_ICON = { fsrs: 'slider.horizontal.3', skills: 'rectangle.stack', prepared: 'headphones', notes: 'sparkles', 'notes-failed': 'exclamationmark.triangle.fill' } as const;

/**
 * Needs a look (src/core/inbox.ts): one row per source, each opening the screen that already exists and
 * clearing itself once the learner has been there. New weights go when they're applied or declined; a
 * deck's new skill cards go when they're opened or marked as seen.
 */
export function Inbox() {
  const c = useTheme();
  const router = useRouter();
  const { repo } = useApp();
  const items = useInboxItems();

  const lookThrough = async (item: Extract<InboxItem, { kind: 'skills' }>) => {
    const { dayStartsAtHour } = await repo.collectionSettings();
    void markSkillsLookedAt(item.deck);
    // A full screen pushed from inside a sheet isn't reliably shown: close it first (screens.md).
    router.back();
    router.push({ pathname: '/browse', params: { deck: item.deck, search: newSkillSearch(item.since, new Date(), dayStartsAtHour) } });
  };

  // The note queue's screen is a full screen too: close this sheet first, as `lookThrough` does.
  const openQueue = () => { router.back(); router.push('/read-note-queue'); };

  return (
    <Screen title="Needs a look" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m, flexGrow: 1 }}>
        {items.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s, paddingHorizontal: space.xl }}>
            <Icon name="checkmark.circle" size={40} color={c.textTertiary} />
            <Text style={{ ...type.headline, color: c.text, textAlign: 'center' }}>Nothing to look at</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>New FSRS weights, skill cards, episodes and videos the server prepares, and the notes Claude writes will show up here.</Text>
          </View>
        ) : items.map((item) => (
          <Card key={item.key} style={{ gap: space.m }}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <Icon name={ROW_ICON[item.kind]} size={22} color={item.kind === 'notes-failed' ? c.warning : c.accent} />
              <View style={{ flex: 1 }}>
                {item.kind === 'fsrs' ? (
                  <>
                    <Text style={{ ...type.callout, color: c.text }}>{`New FSRS weights for ${decksPhrase(item.proposal.decks_sharing_it.map(deckShortName))}`}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>Found by the monthly check. Nothing changes until you apply them.</Text>
                  </>
                ) : item.kind === 'prepared' ? (
                  <>
                    <Text style={{ ...type.callout, color: c.text }}>{preparedLine(item.episodes, item.videos)}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>Prepared by the server since you last looked.</Text>
                  </>
                ) : item.kind === 'notes' || item.kind === 'notes-failed' ? (
                  <>
                    <Text style={{ ...type.callout, color: c.text }}>{item.kind === 'notes' ? `${item.count === 1 ? '1 new note' : `${item.count} new notes`} written by Claude` : `Couldn't fill in ${item.count === 1 ? '1 note' : `${item.count} notes`}`}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>{item.kind === 'notes' ? 'Nothing is added until you approve it.' : 'Open them to see why and try again.'}</Text>
                  </>
                ) : (
                  <>
                    <Text style={{ ...type.callout, color: c.text }}>{`${item.count} new skill ${item.count === 1 ? 'card' : 'cards'} in ${deckShortName(item.deck)}`}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>Added by the server since you last looked.</Text>
                  </>
                )}
              </View>
            </View>
            {item.kind === 'fsrs' ? (
              <Button
                size="small" variant="tinted" label="Compare"
                accessibilityLabel={`Compare the new FSRS weights for ${decksPhrase(item.proposal.decks_sharing_it.map(deckShortName))}`}
                onPress={() => { router.back(); showFsrsResult(item.proposal.decks_sharing_it[0], 'optimize', item.proposal, { found: true }); }}
              />
            ) : item.kind === 'prepared' ? (
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button size="small" variant="tinted" label="Open Listen" accessibilityLabel="Open Listen to read or hear the new episodes and videos" onPress={() => { void markPreparedLookedAt(item.ids); router.back(); router.navigate('/lessons'); }} style={{ flex: 1 }} />
                <Button size="small" variant="secondary" label="Mark as seen" accessibilityLabel="Mark the new episodes and videos as seen" onPress={() => { void markPreparedLookedAt(item.ids); }} style={{ flex: 1 }} />
              </View>
            ) : item.kind === 'notes' || item.kind === 'notes-failed' ? (
              <Button
                size="small" variant="tinted" label={item.kind === 'notes' ? 'Review notes' : 'See why'}
                accessibilityLabel={item.kind === 'notes' ? 'Review the new notes Claude wrote' : "See why Claude couldn't fill in some notes"}
                onPress={openQueue}
              />
            ) : (
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button size="small" variant="tinted" label="Look through" accessibilityLabel={`Look through the new skill cards in ${deckShortName(item.deck)}`} onPress={() => { void lookThrough(item); }} style={{ flex: 1 }} />
                <Button size="small" variant="secondary" label="Mark as seen" accessibilityLabel={`Mark the new skill cards in ${deckShortName(item.deck)} as seen`} onPress={() => { void markSkillsLookedAt(item.deck); }} style={{ flex: 1 }} />
              </View>
            )}
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
