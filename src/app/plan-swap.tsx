import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { isSwapSlot } from '../tools/planSwap';
import { OnPaper } from '../ui/look';
import { PlanSwapSheet } from '../ui/PlanSwapSheet';

/** What a part of Today's plan can be swapped for, as a sheet: `slot` is the thing to take in (`in`) or to produce (`out`). */
export default function PlanSwapRoute() {
  const { slot } = useLocalSearchParams<{ slot?: string }>();
  return <OnPaper><PlanSwapSheet slot={isSwapSlot(slot) ? slot : 'in'} /></OnPaper>;
}
