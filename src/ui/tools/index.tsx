import type { SFSymbol } from 'expo-symbols';
import type React from 'react';
import type { Repo } from '../../db/repo';
import type { Api } from '../../reader/api';
import type { ToolId, ToolInfo } from '../../tools/tools';
import type { ToolColor } from '../theme';
import { CasesTool } from './CasesTool';
import { CountingTool } from './CountingTool';
import { DateTool } from './DateTool';
import { EarTool } from './EarTool';
import { HearingTool } from './HearingTool';
import { JournalTool } from './JournalTool';
import { MixupsTool } from './MixupsTool';
import { MoneyTool } from './MoneyTool';
import { NumbersTool } from './NumbersTool';
import { ScriptTool } from './ScriptTool';
import { SentencesTool } from './SentencesTool';
import { SoundsTool } from './SoundsTool';
import { SituationsTool } from './SituationsTool';
import { TalkTool } from './TalkTool';
import { GrammarTool } from './GrammarTool';
import { TimeTool } from './TimeTool';
import { WritingTool } from './WritingTool';

/** What every tool's screen is given. */
export interface ToolScreenProps {
  tool: ToolInfo;
  repo: Repo;
  /** Read & Listen's server, for a tool that needs it (Grammar); null while Read & Listen is off. */
  readerApi: Api | null;
  /** The route's parameters past `id`, such as the points a grammar drill opens on. */
  params: Record<string, string | undefined>;
  /** Leaves the tool, as Back does. */
  onClose: () => void;
}

/**
 * Each tool's screen and its icon in the Practice list, by id. Keyed by every `ToolId`, so a tool
 * added to src/tools/tools.ts doesn't typecheck until it has a screen here.
 */
export const TOOL_SCREENS: Record<ToolId, {
  Screen: React.ComponentType<ToolScreenProps>;
  icon: SFSymbol;
  /** The symbol's color in the Practice list, and its tile's in a list of settings-like rows (NavRow). */
  color: ToolColor;
}> = {
  mixups: { Screen: MixupsTool, icon: 'arrow.left.arrow.right', color: 'indigo' },
  sounds: { Screen: SoundsTool, icon: 'mouth.fill', color: 'rose' },
  hearing: { Screen: HearingTool, icon: 'ear.fill', color: 'teal' },
  journal: { Screen: JournalTool, icon: 'square.and.pencil', color: 'orange' },
  sentences: { Screen: SentencesTool, icon: 'text.bubble.fill', color: 'hard' },
  situations: { Screen: SituationsTool, icon: 'bubble.left.and.bubble.right.fill', color: 'good' },
  talk: { Screen: TalkTool, icon: 'mic.fill', color: 'rose' },
  time: { Screen: TimeTool, icon: 'clock.fill', color: 'easy' },
  dates: { Screen: DateTool, icon: 'calendar', color: 'again' },
  money: { Screen: MoneyTool, icon: 'banknote.fill', color: 'good' },
  numbers: { Screen: NumbersTool, icon: 'number', color: 'orange' },
  counting: { Screen: CountingTool, icon: 'square.stack.3d.up.fill', color: 'teal' },
  script: { Screen: ScriptTool, icon: 'character.book.closed.fill', color: 'rose' },
  writing: { Screen: WritingTool, icon: 'pencil.and.scribble', color: 'orange' },
  grammar: { Screen: GrammarTool, icon: 'text.book.closed.fill', color: 'violet' },
  cases: { Screen: CasesTool, icon: 'arrow.right.square.fill', color: 'indigo' },
  ear: { Screen: EarTool, icon: 'waveform', color: 'violet' },
};
