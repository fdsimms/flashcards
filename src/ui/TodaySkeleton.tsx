import React from 'react';
import { ScrollView, View } from 'react-native';
import { TWO_COLUMNS_WIDTH } from '../core/wide';
import { CardPile } from './CardPile';
import { Pulse, SkeletonBar } from './Skeleton';
import { MIN_TAP, radius, space } from './theme';
import { TodayColumns } from './TodayColumns';
import { SHEET_PAD, TodaySheet } from './TodaySheet';

/**
 * What Today shows while its pieces are still arriving (`ready` false): the pile of cards and the sheet as
 * they'll be, with placeholders where the words go, so a cold start isn't blank and nothing moves when the
 * real content fades in. A ScrollView, like the real one, so the large title sits and collapses the same
 * way, and in the real screen's columns (TodayColumns), so a wide screen's two don't shift either.
 */
export function TodaySkeleton() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ width: '100%', maxWidth: TWO_COLUMNS_WIDTH, alignSelf: 'center' }} scrollEnabled={false}>
      <TodayColumns
        table={(
          <>
            <CardPile>
              <View style={{ flex: 1, justifyContent: 'flex-end' }}>
                <Pulse>
                  <SkeletonBar width="60%" height={34} />
                  <SkeletonBar width="40%" height={18} />
                  <SkeletonBar width="100%" height={52} radiusSize={radius.l} />
                </Pulse>
              </View>
            </CardPile>
            <View style={{ paddingHorizontal: space.l, paddingTop: MIN_TAP }}>
              <Pulse>
                <View style={{ flexDirection: 'row', gap: space.xs + 1 }}>
                  {[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ flex: 1 }}><SkeletonBar width="100%" height={76} radiusSize={radius.m} /></View>)}
                </View>
              </Pulse>
            </View>
          </>
        )}
        sheet={(
          <TodaySheet>
            <View style={{ paddingHorizontal: SHEET_PAD }}>
              <Pulse>
                <SkeletonBar width={110} height={20} />
                {[55, 40, 48].map((width) => (
                  <View key={width} style={{ flexDirection: 'row', alignItems: 'center', gap: space.l, minHeight: 56 }}>
                    <SkeletonBar width={40} height={46} />
                    <View style={{ flex: 1 }}><SkeletonBar width={`${width}%`} height={18} /></View>
                    <SkeletonBar width={36} height={24} />
                  </View>
                ))}
              </Pulse>
            </View>
          </TodaySheet>
        )}
      />
    </ScrollView>
  );
}
