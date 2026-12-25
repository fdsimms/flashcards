import { useSyncExternalStore } from 'react';
import type { EarChoice } from '../tools/earTraining/cards';
import type { EarMode } from '../tools/earTraining/questions';

/** What's chosen on the Ear training screen, above it so the screen that picks a step (EarStart.tsx) can answer. */
const FRESH: EarChoice = { on: {}, at: {} };
let choice = FRESH;
const listeners = new Set<() => void>();
const set = (next: EarChoice) => { choice = next; for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const useEarChoice = (): EarChoice => useSyncExternalStore(subscribe, () => choice);

export const setEarOn = (mode: EarMode, on: boolean): void => set({ ...choice, on: { ...choice.on, [mode]: on } });
export const setEarStart = (mode: EarMode, step: number): void => set({ ...choice, at: { ...choice.at, [mode]: step } });
/** Back to every ladder from its first step, or from where it starts now. */
export const forgetEarChoice = (): void => set(FRESH);
