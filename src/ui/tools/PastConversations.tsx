import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import type { Language } from '../../reader/api';
import { CONVERSATIONS_KEPT, conversationRow, conversationsIn, type PastConversation } from '../../reader/pastConversations';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import { useApp } from '../AppContext';
import { Group, Help, Loading, NavRow, Screen, Section } from '../kit';
import { readable, space } from '../theme';

/**
 * Past conversations (src/reader/pastConversations.ts), opened from Situations: the finished Situations and Just
 * talk conversations in one language, newest first. A tap opens How it went for one, where any line of it can be
 * tried again. They're on this phone only, as text.
 */
export function PastConversations({ language }: { language: Language }) {
  const { repo } = useApp();
  const [all, setAll] = useState<PastConversation[] | null>(null);
  const [dayStartsAtHour, setHour] = useState(DAY_STARTS_AT_HOUR);
  useEffect(() => { repo.collectionSettings().then((s) => setHour(s.dayStartsAtHour), () => undefined); }, [repo]);
  // Read again on coming back: a line tried again adds a conversation.
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadPastConversations().then((p) => { if (live) setAll(p); });
    return () => { live = false; };
  }, []));
  const now = new Date();
  const list = conversationsIn(all ?? [], language);
  return (
    <Screen title="Past conversations" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
        {all === null ? <Loading /> : !list.length ? <Help>Nothing yet. After a conversation in Situations, how it went shows here.</Help> : (
          <Section footer={<Help>{`The last ${CONVERSATIONS_KEPT} in each language stay on this iPhone only, as text, not your voice.`}</Help>}>
            <Group>
              {list.map((p, i) => {
                const row = conversationRow(p, now, dayStartsAtHour);
                return <NavRow key={p.id} first={i === 0} label={row.title} detail={row.when} value={row.right} onPress={() => router.push({ pathname: '/tool', params: { id: 'situations', past: p.id } })} />;
              })}
            </Group>
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
