import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { FrameEditor } from '../ui/FrameEditor';
import { OnTable } from '../ui/look';

/** A frame of the owner's own: new, or the one named by `id`, for the deck named by `deck`. */
export default function FrameEditRoute() {
  const router = useRouter();
  const { deck, id } = useLocalSearchParams<{ deck: string; id?: string }>();
  return <OnTable><FrameEditor deck={deck} id={id} onDone={() => router.back()} /></OnTable>;
}
