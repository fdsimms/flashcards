import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { cramLanguageOf, cramNextStep, cramNotes, cramStarting, cramStepText, isAskingHowItWent, isRunning } from '../core/cram';
import { loadIntroducedToday } from './cram/useCramIntroduced';
import { cramsReport, stepReport, type CramStepReport } from '../core/cramsReport';
import { studyDayKey } from '../core/day';
import type { NoteStore } from '../anki/noteService';
import { LANGUAGES } from '../reader/languages';
import { canListen } from './cram/CramListen';
import { useCrams } from './useCrams';
import type { ReaderState } from './useReader';

/**
 * Sends the open crams to Read & Listen's server whenever they change, while Read & Listen is on and
 * its "Share today's counts and crams" setting is. dundundun's cram tasks read them from the
 * server's /api/status (src/core/cramsReport.ts). The crams are read again on every deck-list
 * refresh (`useCramCap`), so a send that failed is tried again then. Each cram carries what its Next
 * card asks for today (`cramNextStep`, worked out as its page does), and the report is sent again when a
 * new study day begins, so dundundun's task says the day's step. Turning the setting off sends
 * an empty list once, so dundundun takes its cram tasks away rather than keep the last ones, and
 * so does signing out of Read & Listen (`signOut` in useReader).
 */
export function useCramsReport(reader: ReaderState, repo: NoteStore | null, dayStartsAtHour: number): void {
  const { crams, loaded } = useCrams(repo);
  // The study day, checked each minute and when the app comes back, so a new day's steps are sent.
  const [today, setToday] = useState(() => studyDayKey(new Date(), dayStartsAtHour));
  useEffect(() => {
    const check = () => setToday(studyDayKey(new Date(), dayStartsAtHour));
    check();
    const tick = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => { clearInterval(tick); sub.remove(); };
  }, [dayStartsAtHour]);
  const sent = useRef<string | null>(null);
  const wasSharing = useRef(false);
  const { api, shareCounts } = reader;
  useEffect(() => {
    if (!api) return;
    if (!shareCounts) {
      // Only on the switch going off here, so nothing is sent while it stays off.
      if (wasSharing.current) {
        wasSharing.current = false;
        sent.current = null;
        api.reportCrams([]).catch(() => undefined);
      }
      return;
    }
    wasSharing.current = true;
    // Until the first read lands, an empty list would take every task away.
    if (!loaded || !repo) return;
    let live = true;
    (async () => {
      const at = new Date();
      // The notes as they are now, for each cram's words: read here, above any screen, rather than kept.
      const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
      const introduced = await loadIntroducedToday(repo, cards, at, dayStartsAtHour);
      // Each running or just-over cram's step today, as its page and Today card work it out.
      const steps = new Map<string, CramStepReport>();
      for (const c of crams) {
        if (!isRunning(c, at, dayStartsAtHour) && !isAskingHowItWent(c, at, dayStartsAtHour)) continue;
        const mine = cramNotes(c, notes);
        const ids = mine.map((n) => n.id);
        const language = cramLanguageOf(c, notes);
        const step = cramNextStep(c, ids, at, dayStartsAtHour, { canListen: canListen(api, c, mine, language, { now: at, dayStartsAtHour }), canRehearse: !!language, newToStart: cramStarting(c, notes, cards, introduced, { now: at, dayStartsAtHour }).offered });
        steps.set(c.id, stepReport(step, cramStepText(step, c, ids, language ? LANGUAGES[language].name : undefined, { now: at, dayStartsAtHour }).headline, studyDayKey(at, dayStartsAtHour)));
      }
      const report = cramsReport(crams, at, dayStartsAtHour, steps);
      const body = JSON.stringify(report);
      // A newer run (the crams changed meanwhile) sends its own.
      if (!live || body === sent.current) return;
      // Recorded before the await, so a second change while this is in flight doesn't send twice;
      // a failed send is forgotten, so the next change or refresh tries again.
      sent.current = body;
      api.reportCrams(report).catch(() => {
        if (sent.current === body) sent.current = null;
      });
    })().catch(() => undefined);
    return () => { live = false; };
  }, [api, shareCounts, crams, loaded, repo, dayStartsAtHour, today]);
}
