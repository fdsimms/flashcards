import React from 'react';
import { OnTable } from '../ui/look';
import { TodayPlanSettings } from '../ui/TodayPlanSettings';

/** Today's plan's settings, from its card's gear and from Settings. */
export default function TodayPlanRoute() {
  return <OnTable><TodayPlanSettings /></OnTable>;
}
