import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { CHECK_PARTS, type CheckPart } from '../tools/unitCheck';
import { OnTable } from '../ui/look';
import { UnitCheck } from '../ui/UnitCheck';

/** A course unit's check (src/tools/unitCheck.ts), from Today's course card or plan: `unit` is the unit's id, and `part` takes only that part. */
export default function UnitCheckRoute() {
  const { language, unit, part } = useLocalSearchParams<{ language: Language; unit: string; part?: string }>();
  const only = CHECK_PARTS.find((p) => p === part) as CheckPart | undefined;
  return <OnTable><UnitCheck language={language} unitId={unit} only={only} /></OnTable>;
}
