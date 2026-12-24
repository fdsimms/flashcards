import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { ReadPastTexts } from '../ui/reader/ReadPastTexts';

export default function ReadPastRoute() {
  const router = useRouter();
  const { reader: { api: readerApi } } = useApp();
  if (!readerApi) return <Redirect href="/read-settings" />;
  return (
    <OnTable><ReadPastTexts
      api={readerApi}
      onOpen={(text) => router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'past', text }) } })}
      onListen={(text) => router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'past', text, listen: [] }) } })}
    /></OnTable>
  );
}
