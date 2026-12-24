import { useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { useApp } from '../ui/AppContext';
import { missedOfParam } from '../core/cramMissed';
import { cramLanguageParam } from '../core/cram';
import { CramEditor } from '../ui/cram/CramEditor';
import { OnPaper } from '../ui/look';

/** A new cram, or the one named by `id` to edit, as a sheet. A new one opened from Situations' feedback is in its `language` with the lines got wrong there (`missed`). Its talking points and how formal they are need Read & Listen. */
export default function CramEditRoute() {
  const { id, language, missed } = useLocalSearchParams<{ id?: string; language?: string; missed?: string }>();
  const lines = useMemo(() => missedOfParam(missed), [missed]);
  const { repo, reader } = useApp();
  return <OnPaper><CramEditor repo={repo} id={id || undefined} startIn={cramLanguageParam(language)} lines={lines} canSuggest={!!reader.api} serverRegister={reader.settings?.register} /></OnPaper>;
}
