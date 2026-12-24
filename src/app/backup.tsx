import React from 'react';
import { useApp } from '../ui/AppContext';
import { Backup } from '../ui/Backup';
import { OnTable } from '../ui/look';

export default function BackupRoute() {
  const { repo, syncSettings, refresh } = useApp();
  return <OnTable><Backup store={repo} syncOn={!!syncSettings?.enabled} onBackedUp={refresh} /></OnTable>;
}
