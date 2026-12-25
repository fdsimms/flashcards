import React from 'react';
import { SoundGuide } from '../SoundGuideScreen';
import type { ToolScreenProps } from './index';
import { ToolScreen, useToolLanguage } from './ToolScreen';

/** How it sounds (src/tools/soundGuides.ts) on the Practice tab: the language's guide, read and heard. Nothing is asked or marked. */
export function SoundsTool({ tool, params }: ToolScreenProps) {
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  return (
    <ToolScreen tool={tool} language={language} onLanguage={setLanguage} shown={false} onRandomize={() => {}} onShow={() => {}} onMark={() => {}} footer={false}>
      <SoundGuide language={language} />
    </ToolScreen>
  );
}
