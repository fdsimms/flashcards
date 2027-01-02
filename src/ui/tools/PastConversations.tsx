import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import { ghostWords, nothing } from '../../core/ghost';
import type { Language } from '../../reader/api';
import { COPY_DAYS } from '../../reader/conversationCopies';
import { CONVERSATIONS_KEPT, conversationRow, conversationsIn, type PastConversation } from '../../reader/pastConversations';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import { prefs } from '../../reader/storage';
import { useApp } from '../AppContext';
import { Form, Unread } from '../Ghost';
import { Group, Help, NavRow, Screen, Section, SwipeAction, SwipeToReveal } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { askToDelete } from './deleteConversation';

/**
 * Past conversations (src/reader/pastConversations.ts), opened from Situations: the finished Situations and Just
 * talk conversations in one language, newest first. A tap opens How it went for one, where any line of it can be
 * tried again or it can be deleted, as a swipe on its row does.
 */
export function PastConversations({ language }: { language: Language }) {
  const { repo } = useApp();
  const [all, setAll] = useState<PastConversation[] | null>(null);
  const [dayStartsAtHour, setHour] = useState(DAY_STARTS_AT_HOUR);
  useEffect(() => { repo.collectionSettings().then((s) => setHour(s.dayStartsAtHour), () => undefined); }, [repo]);
  // The row slid open to show its Delete.
  const [open, setOpen] = useState<string | null>(null);
  // Read again on coming back: a line tried again adds a conversation.
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadPastConversations().then((p) => { if (live) setAll(p); });
    return () => { live = false; };
  }, []));
  const remove = (p: PastConversation) => { setOpen(null); void askToDelete(p, () => void loadPastConversations().then(setAll)); };
  const now = new Date();
  const list = conversationsIn(all ?? [], language);
  return (
    <Screen title="Past conversations" largeTitle={false}>
      <SheetScroll>
        {all && !list.length ? <Help>Nothing yet. After a conversation in Situations, how it went shows here.</Help> : (
          <Form loading={!all} gap={0}>
          <Section footer={<Help>{`The last ${CONVERSATIONS_KEPT} in each language stay on this iPhone, as text, not your voice.${prefs().conversationCopies ? ` Your server has a copy of each for ${COPY_DAYS} days.` : ''}`}</Help>}>
            <Group>
              {!all ? <Unread>{[18, 26, 14, 22, 20, 24].map((n, i) => <NavRow key={i} first={i === 0} label={ghostWords(n)} detail="Yesterday" value="4 of 5 right" onPress={nothing} />)}</Unread> : list.map((p, i) => {
                const row = conversationRow(p, now, dayStartsAtHour);
                return (
                  <SwipeToReveal
                    key={p.id}
                    open={open === p.id}
                    onOpenChange={(o) => setOpen(o ? p.id : null)}
                    onFullSwipe={() => remove(p)}
                    action={<SwipeAction destructive icon="trash" label="Delete" accessibilityLabel={`Delete "${row.title}"`} onPress={() => remove(p)} />}
                  >
                    {/* Tapping a row that's slid open closes it, rather than opening the conversation. */}
                    <NavRow first={i === 0} label={row.title} detail={row.when} value={row.right} onPress={() => (open === p.id ? setOpen(null) : router.push({ pathname: '/tool', params: { id: 'situations', past: p.id } }))} />
                  </SwipeToReveal>
                );
              })}
            </Group>
          </Section>
          </Form>
        )}
      </SheetScroll>
    </Screen>
  );
}
