import React, { useEffect, useState } from 'react';
import { NEW_PER_DAY, REVIEWS_PER_DAY } from '../core/config';
import { NEW_WHILE_MAINTAINING } from '../core/maintaining';
import { LIMIT_MAX, wholeNumber } from '../core/presetOptions';
import type { DeckSettings } from '../core/types';
import { Group, Help, Section } from './kit';
import { NumberRow } from './SettingRows';

/**
 * Daily limits for a deck with no Anki options preset to keep them (one made in Franki with no Anki
 * collection): kept in Franki (`DeckSettings.newPerDay` / `reviewsPerDay`) and read by the queue through
 * `queueInput`'s `ownLimitsFor`. A deck with a preset sets them in Anki options instead. Each is typed
 * and saved when its field is left; reviews left empty have no limit (`LIMIT_MAX`, Anki's largest).
 */
export function DeckDailyLimits({ settings, onChange, newSetByGoal, maintaining }: {
  settings: DeckSettings;
  onChange: (patch: Partial<DeckSettings>) => void;
  /** The daily goal sets the new card limit each day (src/core/dailyGoal.ts), so it's shown, not offered. */
  newSetByGoal?: boolean;
  /** The deck's language is being maintained (src/core/maintaining.ts): the limit is what it goes back to. */
  maintaining: boolean;
}) {
  const fresh = settings.newPerDay ?? NEW_PER_DAY;
  const reviews = settings.reviewsPerDay ?? REVIEWS_PER_DAY;
  const shown = { fresh: String(fresh), reviews: reviews >= LIMIT_MAX ? '' : String(reviews) };
  const [text, setText] = useState(shown);
  const [errors, setErrors] = useState<{ fresh?: string; reviews?: string }>({});
  // What's saved changes under the fields when the goal retunes, or another screen saves.
  useEffect(() => { setText(shown); setErrors({}); }, [fresh, reviews]); // eslint-disable-line react-hooks/exhaustive-deps

  const type = (field: 'fresh' | 'reviews') => (t: string) => {
    setText((x) => ({ ...x, [field]: t }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const saveNew = () => {
    const n = wholeNumber(text.fresh, 0, LIMIT_MAX);
    if (typeof n === 'string') return setErrors((e) => ({ ...e, fresh: n }));
    if (n !== fresh) onChange({ newPerDay: n });
  };
  const saveReviews = () => {
    const n = text.reviews.trim() ? wholeNumber(text.reviews, 0, LIMIT_MAX) : LIMIT_MAX;
    if (typeof n === 'string') return setErrors((e) => ({ ...e, reviews: n }));
    if (n !== reviews) onChange({ reviewsPerDay: n });
    else setText((x) => ({ ...x, reviews: shown.reviews }));
  };

  return (
    <Section
      title="Daily limits"
      footer={(
        <Help>
          More new cards a day means more reviews in the weeks after. Kept in Franki, since this deck isn't in an Anki collection.
        </Help>
      )}
    >
      <Group>
        <NumberRow
          first
          label="New cards a day"
          value={newSetByGoal ? String(fresh) : text.fresh}
          onChangeText={type('fresh')}
          onEndEditing={saveNew}
          editable={!newSetByGoal}
          hint={maintaining ? NEW_WHILE_MAINTAINING : newSetByGoal ? 'Set by your daily goal. Turn the goal off to set it yourself.' : undefined}
          error={errors.fresh}
        />
        <NumberRow
          label="Most reviews a day"
          value={text.reviews}
          onChangeText={type('reviews')}
          onEndEditing={saveReviews}
          placeholder="No limit"
          error={errors.reviews}
        />
      </Group>
    </Section>
  );
}
