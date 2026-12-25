import React from 'react';
import { View } from 'react-native';
import { Loading, Screen } from './kit';
import { ReviewFooter, FOOTER_BUTTON_HEIGHT, REVIEW_FOOTER_STYLE } from './ReviewFooter';
import { Pulse, SkeletonBar } from './Skeleton';
import { CardSurface } from './SwipeCard';
import { radius, space } from './theme';

/**
 * Review before its cards are read: the card with its word, and Show answer, in placeholder, where they'll be, so the
 * screen has its shape at once and nothing jumps in. A failed read shows `Loading`'s error and Try again.
 */
export function ReviewSkeleton({ title, error, onRetry }: { title: string; error?: string | null; onRetry: () => void }) {
  if (error) return <Screen title={title} largeTitle={false}><Loading error={error} onRetry={onRetry} /></Screen>;
  return (
    <Screen
      title={title}
      largeTitle={false}
      footerStyle={REVIEW_FOOTER_STYLE}
      footer={<ReviewFooter><Pulse><SkeletonBar width="100%" height={FOOTER_BUTTON_HEIGHT} radiusSize={radius.l + 2} /></Pulse></ReviewFooter>}
    >
      {/* The counts' row, then the card with its word in the middle. */}
      <View style={{ paddingHorizontal: space.l + space.xs, paddingTop: space.xs }}><Pulse><SkeletonBar width="60%" height={26} /></Pulse></View>
      <CardSurface>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Pulse>
            <View style={{ alignItems: 'center', gap: space.m }}>
              <SkeletonBar width="55%" height={36} />
              <SkeletonBar width="35%" height={16} />
            </View>
          </Pulse>
        </View>
      </CardSurface>
    </Screen>
  );
}
