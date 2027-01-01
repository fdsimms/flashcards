// Not a mistake (docs/read-and-listen/architecture.md, "Mistakes that come back"): the learner says a correction was
// wrong, most often since the phone misheard what they said. It stops coming back and stops counting, and the line
// counts as right in How it went. Pure, so it's tested; nothing here grades a card.
import type { EarlierOutcome, SituationFeedback } from './api';

type Line = Pick<SituationFeedback['lines'][number], 'verdict' | 'dismissed'>;

/** Whether a line of a conversation counts as right: Claude said so, or the learner did. Whatever counts or lists lines asks this. */
export const lineRight = (line: Line): boolean => line.verdict === 'right' || !!line.dismissed;

/** How many of them do. */
export const linesRight = (feedback: { lines: readonly Line[] }): number => feedback.lines.filter(lineRight).length;

/** The feedback with correction `id` marked as no mistake, or that taken back. */
export function withDismissed(feedback: SituationFeedback, id: number, dismissed: boolean): SituationFeedback {
  const at = feedback.lines.findIndex((l) => l.correction === id && !!l.dismissed !== dismissed);
  if (at < 0) return feedback;
  return {
    ...feedback,
    lines: feedback.lines.map((l, i) => (i === at ? { ...l, dismissed } : l)),
    ...(feedback.kept === undefined ? {} : { kept: Math.max(0, feedback.kept + (dismissed ? -1 : 1)) }),
  };
}

/** The feedback with what the server says that changed: a mistake from before that was said right after all, or starts over again. */
export function withWent(feedback: SituationFeedback, went: readonly EarlierOutcome[]): SituationFeedback {
  if (!feedback.earlier || !went.length) return feedback;
  return { ...feedback, earlier: feedback.earlier.map((e) => went.find((w) => w.id === e.id) ?? e) };
}
