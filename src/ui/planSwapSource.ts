import { useSyncExternalStore } from 'react';
import type { Language } from '../reader/api';
import type { PlanItem, PlanOffer } from '../tools/plan';
import type { ProduceOffer } from '../tools/planSwap';

/**
 * Today's plan as the swap sheet (PlanSwapSheet.tsx) needs it: the day's items and what else is on offer. Today,
 * still there under the sheet, holds it here in memory, so the sheet opens at once: working the plan out again
 * reads every note and card. Nothing here is kept on the phone.
 */
export interface SwapSource {
  day: string;
  language: Language;
  items: readonly PlanItem[];
  /** Null until it's known. */
  offer: (ProduceOffer & Pick<PlanOffer, 'listen' | 'unit'>) | null;
  /** Whether an easy text to listen to may be asked for: its switch is on, and it isn't Quiet mode. */
  ear: boolean;
}

let source: SwapSource | null = null;
const listeners = new Set<() => void>();

export function setSwapSource(next: SwapSource | null) {
  source = next;
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useSwapSource = (): SwapSource | null => useSyncExternalStore(subscribe, () => source);
