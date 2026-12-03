import { Text, View } from 'react-native';
import type { Language } from '../../reader/api';
import { FRIENDS } from '../../reader/justTalk';
import { haptic } from '../haptics';
import { Icon, Tappable } from '../kit';
import { hairline, MIN_TAP, space, type, useTheme } from '../theme';
import { FriendBadge } from './JustTalkCard';

/**
 * How it went, after a Just talk call: what the friend will remember from it (already kept), each with
 * a way to forget it. `texts` are what's still kept, so a forgotten one leaves the list.
 */
export function JustTalkRemember({ language, texts, onForget }: { language: Language; texts: string[]; onForget: (text: string) => void }) {
  const c = useTheme();
  const { name } = FRIENDS[language];
  if (!texts.length) return null;
  return (
    <View style={{ gap: space.s, paddingTop: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <FriendBadge language={language} size={28} />
        <Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary }}>{`${name} will remember`}</Text>
      </View>
      {texts.map((t) => (
        <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
          <Text style={{ ...type.subhead, color: c.textBody, flex: 1, paddingVertical: space.s }}>{t}</Text>
          <Tappable
            onPress={() => { haptic.select(); onForget(t); }}
            accessibilityRole="button"
            accessibilityLabel={`Forget: ${t}`}
            style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="xmark" size={14} color={c.textTertiary} weight="semibold" />
          </Tappable>
        </View>
      ))}
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${name} may ask about these next time.`}</Text>
    </View>
  );
}
