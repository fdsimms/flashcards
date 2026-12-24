import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { OnTable } from '../ui/look';
import { PastConversations } from '../ui/tools/PastConversations';

/** The Situations and Just talk conversations kept on the phone, in one language (`language`). */
export default function PastConversationsRoute() {
  const { language } = useLocalSearchParams<{ language?: string }>();
  if (!language || !(language in LANGUAGES)) return <Redirect href="/" />;
  return <OnTable><PastConversations language={language as Language} /></OnTable>;
}
