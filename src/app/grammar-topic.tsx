import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { saveToolPrefs } from '../tools/storage';
import { topicFocus } from '../reader/topics';
import { useApp } from '../ui/AppContext';
import { GrammarTopicPage } from '../ui/GrammarTopicPage';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { READ_PATH } from '../ui/tabPaths';
import { type Language } from '../reader/api';

/** A grammar topic's page, for the topic named by the `id` parameter (Your topics). */
export default function GrammarTopicRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const { id, title, language } = useLocalSearchParams<{ id: string; title?: string; language?: Language }>();
  const topicId = Number(id);
  if (!reader.api) return <Redirect href="/read-settings" />;
  if (!Number.isInteger(topicId)) return <Redirect href="/read-settings" />;
  return (
    <OnTable>
      <GrammarTopicPage
        api={reader.api}
        id={topicId}
        known={title && language ? { title, language } : undefined}
        onSituations={(topic) => {
          // Situations opens in the language it was last used in, so set it to the topic's.
          saveToolPrefs({ language: topic.language });
          router.push({ pathname: '/tool', params: { id: 'situations', focus: JSON.stringify(topicFocus(topic)) } });
        }}
        onDeleted={() => leaveScreen(router, READ_PATH)}
      />
    </OnTable>
  );
}
