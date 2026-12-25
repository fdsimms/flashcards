import React, { useRef } from 'react';
import { ghostWords, nothing } from '../../core/ghost';
import { Ghost } from '../Ghost';
import { RoundProgress } from '../RoundProgress';
import type { CardMotion } from '../SwipeCard';
import { PickFooter, PracticeCard } from './PracticeCard';

/**
 * A practice card before its question is here: the card, the pile under it and the round's line are the real ones,
 * and `children` is the tool's own front with sample words. `total` is the round's questions, for a tool that has
 * rounds and knows how many. Its footer is a `Ghost quiet` of the tool's own (`PickSkeleton`).
 */
export function CardSkeleton({ total, children }: { total?: number; children: React.ReactNode }) {
  const motion = useRef<CardMotion | null>(null);
  return (
    <Ghost style={{ flex: 1 }}>
      <PracticeCard
        questionKey="loading"
        cardKey="loading"
        swipe={false}
        motion={motion}
        onMark={nothing}
        waiting={total === undefined ? undefined : total - 1}
        progress={total === undefined ? undefined : <RoundProgress results={[]} total={total} at={0} />}
        front={children}
      />
    </Ghost>
  );
}

/** A quiz's footer before its question is here: `children` is the tool's own choices with sample words. `giveUp` as `PickFooter`'s. */
export function PickSkeleton({ giveUp, children }: { giveUp?: string; children: React.ReactNode }) {
  return (
    <Ghost quiet>
      <PickFooter answered={false} onNext={nothing} giveUp={giveUp ? { label: giveUp, onPress: nothing } : undefined}>{children}</PickFooter>
    </Ghost>
  );
}

/** Four words to pick from, as long as most are. */
export const SAMPLE_CHOICES = [7, 9, 6, 8].map((n) => ghostWords(n));
