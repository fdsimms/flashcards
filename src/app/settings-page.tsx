import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { dailyTasksSummary } from '../reader/dailyTasks';
import { settingsPage } from '../core/settingsPages';
import { NONE_MAINTAINED } from '../core/maintaining';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { useMaintaining } from '../ui/maintainingPref';
import { LessonSettingsRows } from '../ui/reader/LessonSettingsRows';
import { SettingsPage } from '../ui/SettingsPage';
import { useNarrator } from '../ui/useNarrator';
import { useParticle } from '../ui/useParticle';
import { spokenLanguage } from '../reader/languages';

/** One page's settings (`?page=lessons`): from the gear in a tab's header, or its row in Settings; `&setting=hints` from Settings' search scrolls to that row. */
export default function SettingsPageRoute() {
  const router = useRouter();
  const { page, setting } = useLocalSearchParams<{ page?: string; setting?: string }>();
  const { repo, reader } = useApp();
  const narrator = useNarrator();
  const particle = useParticle();
  const maintaining = useMaintaining() ?? NONE_MAINTAINED;
  const info = settingsPage(page);
  const open = (route: string) => router.push(route as never);
  if (!info) return <Redirect href="/settings" />;
  return (
    <OnTable>
      <SettingsPage
        page={info.id}
        setting={setting}
        repo={repo}
        readerOn={!!reader.api}
        dailySummary={dailyTasksSummary(reader.settings, maintaining)}
        lessonRows={(
          <LessonSettingsRows
            readerOn={!!reader.api}
            narrator={narrator}
            defaultNarrator={reader.settings?.voices?.en?.male}
            language={spokenLanguage(reader.settings?.language) ?? 'fr'}
            particle={particle}
            onOpen={open}
          />
        )}
        onOpen={open}
      />
    </OnTable>
  );
}
