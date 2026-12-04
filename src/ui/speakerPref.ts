import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import type { Speaker } from '../core/speaker';
import type { AnkiLink } from '../db/ankiLink';
import { particleOf, type Particle } from '../reader/lessons';
import { setSpeakerForms } from '../tools/frames';

type SpeakerRepo = Pick<AnkiLink, 'ankiSpeaker' | 'setAnkiSpeaker'>;

/**
 * Speaking about yourself (src/core/speaker.ts), held for code that has no repo to ask: Thai's polite
 * ending (`loadParticle`) is read in a dozen places, and frames and Which word fits follow it
 * (`setSpeakerForms`, src/tools/frames.ts), which this keeps told. AppContext hands it the open
 * repo (`useSpeakerPref`); the value itself lives in the collection (AnkiLink's `ankiSpeaker`).
 */
let repo: SpeakerRepo | undefined;
let current: Promise<Speaker | null> | undefined;
let attached: () => void;
const repoReady = new Promise<void>((resolve) => { attached = resolve; });
const listeners = new Set<(speaker: Speaker | null) => void>();

/** Where Thai's choice of ครับ or ค่ะ was kept before this setting, on the phone. Read once, to carry it over. */
const OLD_PARTICLE_KEY = 'reader.lessonParticle';

async function read(r: SpeakerRepo): Promise<Speaker | null> {
  const kept = await r.ankiSpeaker().catch(() => null);
  if (kept) return kept;
  const old = await SecureStore.getItemAsync(OLD_PARTICLE_KEY).catch(() => null);
  if (old !== 'khrap' && old !== 'kha') return null;
  const carried: Speaker = old === 'kha' ? 'feminine' : 'masculine';
  await r.setAnkiSpeaker(carried).catch(() => undefined);
  SecureStore.deleteItemAsync(OLD_PARTICLE_KEY).catch(() => undefined);
  return carried;
}

function publish(speaker: Speaker | null): void {
  setSpeakerForms(speaker);
  for (const l of listeners) l(speaker);
}

export const speakerPref = {
  /** The repo the choice is read from and saved to; AppContext calls this once the repo is open. */
  attach(next: SpeakerRepo): void {
    if (repo === next) return;
    repo = next;
    current = read(next);
    void current.then(publish);
    attached();
  },
  /** The choice, null until made. Waits for the repo to open. */
  async load(): Promise<Speaker | null> {
    await repoReady;
    return current!;
  },
  /** The choice as read so far, without waiting for the repo: null until it's open. For Read & Listen's
   * requests (`createApi`), which must not wait on a repo that failed to open. */
  async now(): Promise<Speaker | null> {
    return current ?? null;
  },
  /** Saves the choice; throws when it can't be saved, and the caller says why. */
  async save(speaker: Speaker): Promise<void> {
    await repoReady;
    await repo!.setAnkiSpeaker(speaker);
    current = Promise.resolve(speaker);
    publish(speaker);
  },
  /** Re-reads the choice, after a sync may have brought one from another device. */
  reload(): void {
    if (!repo) return;
    current = repo.ankiSpeaker().catch(() => null);
    void current.then(publish);
  },
  /** The choice, following each change: undefined until it's been read. */
  use(): Speaker | null | undefined {
    const [speaker, setSpeaker] = useState<Speaker | null | undefined>(undefined);
    useEffect(() => {
      let live = true;
      listeners.add(setSpeaker);
      speakerPref.load().then((s) => { if (live) setSpeaker(s); });
      return () => { live = false; listeners.delete(setSpeaker); };
    }, []);
    return speaker;
  },
};

/** Hands the open repo to `speakerPref`, from AppContext, and reads the choice again after each sync. */
export function useSpeakerPref(r: SpeakerRepo | null | undefined, syncing: boolean): void {
  useEffect(() => { if (r) speakerPref.attach(r); }, [r]);
  const [wasSyncing, setWasSyncing] = useState(syncing);
  useEffect(() => {
    if (wasSyncing && !syncing) speakerPref.reload();
    setWasSyncing(syncing);
  }, [syncing, wasSyncing]);
}

/** The polite ending Thai's lessons, drills, Situations and crams are made for, from Speaking about yourself. */
export async function loadParticle(): Promise<Particle> {
  return particleOf(await speakerPref.load());
}
