import React, { useState } from 'react';
import { Alert } from 'react-native';
import { PLAN_ICONS } from './planIcons';
import { NextSteps, type NextStep } from './ReviewNextSteps';
import { useTheme } from './theme';
import { useTodayPlan } from './useTodayPlan';

/**
 * The end of a review's Keep going (ReviewNextSteps.tsx), with the plan's next item not done yet (past
 * reviews and new words) as its first row, which opens it as its card on Today does. Just the steps when
 * the plan is off or everything in it is done. It works out the plan itself, so only once it's shown:
 * the plan reads every note and card, and in the review route it held up opening a deck and redrew the
 * whole review screen as each read landed.
 */
export function PlanNextSteps({ steps }: { steps: NextStep[] }) {
  const plan = useTodayPlan();
  const c = useTheme();
  const [busy, setBusy] = useState(false);
  const item = plan.on ? plan.next : undefined;
  if (!item) return <NextSteps steps={steps} />;
  const go = async () => {
    if (busy) return;
    setBusy(true);
    const problem = await plan.open(item);
    setBusy(false);
    if (problem) Alert.alert("Couldn't open your plan's next item", problem);
  };
  const next: NextStep = { key: 'plan', label: `Next in today's plan: ${item.title}`, detail: `About ${item.minutes} min`, icon: { name: PLAN_ICONS[item.kind], color: c.accent }, busy, onPress: () => void go() };
  return <NextSteps steps={[next, ...steps]} />;
}
