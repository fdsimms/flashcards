import React from 'react';
import { useColorScheme, View } from 'react-native';
import { Icon, Tappable, TextInput } from '../kit';
import { controlFill, hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { MissingKeyboardNote } from '../useMissingKeyboard';

/**
 * The box to type a line of a conversation in, with Send: Situations' (SituationsTalk.tsx) and a character's questions
 * after a text (ReaderAsks.tsx). It types `speech`'s language, and says how to add its keyboard when that's missing.
 */
export function LineBox({ value, onChange, canSend, onSend, placeholder, speech, autoFocus, onSpeak }: {
  value: string;
  onChange: (text: string) => void;
  canSend: boolean;
  onSend: () => void;
  /** What to type, which VoiceOver says too ("Your reply, in Thai"). */
  placeholder: string;
  speech: string;
  autoFocus?: boolean;
  /** Goes back to the microphone; left out where the line can't be spoken. */
  onSpeak?: () => void;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s }}>
        <TextInput
          keyboardLanguage={speech}
          value={value}
          onChangeText={onChange}
          multiline
          autoCorrect={false}
          spellCheck={false}
          placeholder={placeholder}
          accessibilityLabel={placeholder}
          placeholderTextColor={c.textTertiary}
          selectionColor={c.accent}
          keyboardAppearance={dark ? 'dark' : 'light'}
          autoFocus={autoFocus}
          style={{
            ...type.body, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.xl, flex: 1,
            borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.l, paddingVertical: space.s + 2, minHeight: MIN_TAP, maxHeight: 140,
          }}
        />
        <Tappable
          onPress={onSend}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send"
          restOpacity={canSend ? 1 : 0.45}
          style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="arrow.up" size={18} color={c.onAccent} weight="bold" />
        </Tappable>
        {onSpeak ? (
          <Tappable
            onPress={onSpeak}
            accessibilityRole="button"
            accessibilityLabel="Speak instead"
            style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: controlFill(c), alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="mic.fill" size={17} color={c.text} />
          </Tappable>
        ) : null}
      </View>
      <MissingKeyboardNote speechTag={speech} />
    </>
  );
}
