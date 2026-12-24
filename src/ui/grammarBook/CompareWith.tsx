import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { GrammarState } from '../../reader/api';
import { grammarStateWord } from '../../reader/grammar';
import { pageRoute } from '../../tools/grammarBook/book';
import { grammarTag } from '../grammarTag';
import { haptic } from '../haptics';
import { Section, Tag, Tappable, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';

/** Pages worth comparing this one with, each with the choice made for it where one is (`choices`). Nothing with none. */
export function CompareWith({ pages, choices }: { pages: readonly { id: string; name: string }[]; choices?: Readonly<Record<string, GrammarState>> }) {
  const c = useTheme();
  const router = useRouter();
  if (!pages.length) return null;
  return (
    <Section title="Compare with">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {pages.map((p) => {
          const state = choices?.[p.id];
          return (
            <Tappable
              key={p.id}
              onPress={() => { haptic.tap(); router.push(pageRoute(p.id)); }}
              accessibilityRole="button"
              accessibilityLabel={state ? `${p.name}, ${grammarStateWord(state)}` : p.name}
              hitSlop={{ top: space.s, bottom: space.s }}
              style={{ maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: c.accentFill, borderRadius: radius.m, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s }}
            >
              <Text style={{ ...type.subhead, fontWeight: '600', color: c.accentInk, flexShrink: 1 }}>{p.name}</Text>
              {state ? <Tag {...grammarTag(c, state)} /> : null}
            </Tappable>
          );
        })}
      </View>
    </Section>
  );
}
