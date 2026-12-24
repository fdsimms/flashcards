import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { toolLink } from '../tools/tools';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { TOOL_SCREENS } from '../ui/tools';
import { leaveScreen } from '../ui/leaveScreen';
import { PRACTICE_PATH } from '../ui/tabPaths';

/**
 * One Practice tool, named by the `id` parameter; the others go to the tool (a grammar drill's `points` and `count`, a topic Situations practices as `focus`, a past conversation as `past`, the `language` it opens in).
 * An id that moved into another tool's mode (`toolLink`: `contrast` is Similar words' In a sentence) opens that tool in that mode.
 */
export default function ToolRoute() {
  const router = useRouter();
  const { repo, reader } = useApp();
  const { id, ...rest } = useLocalSearchParams<{ id: string; points?: string; focus?: string; count?: string; past?: string; language?: string }>();
  const link = toolLink(id, rest);
  if (!link) return null;
  const { Screen } = TOOL_SCREENS[link.tool.id];
  return <OnTable><Screen tool={link.tool} repo={repo} readerApi={reader.api} params={link.params} onClose={() => leaveScreen(router, PRACTICE_PATH)} /></OnTable>;
}
