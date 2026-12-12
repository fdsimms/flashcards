import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { decksPhrase } from '../core/fsrsFit';
import { newSkillSearch, type InboxItem } from '../core/inbox';
import { useApp } from './AppContext';
import { deckShortName } from './deckShortName';
import { markSkillsLookedAt, useInboxItems } from './inboxStore';
import { Button, Card, Icon, Screen, Text } from './kit';
import { readable, space, type, useTheme } from './theme';
import { showFsrsResult } from './useFsrsServer';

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

  return (
    <Screen title="Needs a look" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m, flexGrow: 1 }}>
        {items.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s, paddingHorizontal: space.xl }}>
            <Icon name="checkmark.circle" size={40} color={c.textTertiary} />
            <Text style={{ ...type.headline, color: c.text, textAlign: 'center' }}>Nothing to look at</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>New FSRS weights and skill cards the server adds will show up here.</Text>
          </View>
        ) : items.map((item) => (
          <Card key={item.key} style={{ gap: space.m }}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <Icon name={item.kind === 'fsrs' ? 'slider.horizontal.3' : 'rectangle.stack'} size={22} color={c.accent} />
              <View style={{ flex: 1 }}>
                {item.kind === 'fsrs' ? (
                  <>
                    <Text style={{ ...type.callout, color: c.text }}>{`New FSRS weights for ${decksPhrase(item.proposal.decks_sharing_it.map(deckShortName))}`}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>Found by the monthly check. Nothing changes until you apply them.</Text>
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
