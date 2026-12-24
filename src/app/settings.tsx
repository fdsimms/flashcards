import { useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { Settings } from '../ui/Settings';

export default function SettingsRoute() {
  const router = useRouter();
  const { repo, backup, wanikani } = useApp();
  return (
    <OnTable>
      <Settings
        repo={repo}
        backup={backup}
        wanikaniOn={!!wanikani.on}
        onWaniKani={() => router.push('/wanikani-settings')}
        onAnki={() => router.push('/anki')}
        onBackup={() => router.push('/backup')}
        onVoices={() => router.push('/voices')}
        onSpeaking={() => router.push('/speaking')}
        onFont={() => router.push('/app-font')}
        onPage={(page, setting) => router.push({ pathname: '/settings-page', params: setting ? { page, setting } : { page } })}
        onOpen={(route) => router.push(route as never)}
      />
    </OnTable>
  );
}
