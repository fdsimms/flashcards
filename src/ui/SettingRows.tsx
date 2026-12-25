import { DatePicker, Host, Picker, Stepper, Text as SwiftText } from '@expo/ui/swift-ui';
import { datePickerStyle, labelsHidden, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import React, { useRef, useState } from 'react';
import { Pressable, useColorScheme, View, type TextInputInstance } from 'react-native';
import { Unread, useUnread } from './Ghost';
import { haptic } from './haptics';
import { Divider, Text, TextInput } from './kit';
import { MIN_TAP, space, type, useTheme } from './theme';

/**
 * The rows a settings page is built from, beside kit's `NavRow` (which shows a page's value on its
 * right) and `SwitchRow`: a choice from a list opens the native menu from the row (`PickerRow`), a
 * number is typed at the row's right edge (`NumberRow`), a time is iOS's own time button
 * (`TimeRow`), and a small count is a stepper (`StepperRow`). Each goes in a `Group`, with `first`
 * on the first row, so every settings page draws a value the same way.
 */

const ROW = { minHeight: MIN_TAP + space.m, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingHorizontal: space.l } as const;

/** The name of a row, with a line under it when there is one. */
function RowLabel({ label, hint, error, dim }: { label: string; hint?: string; error?: string; dim?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <Text style={{ ...type.body, color: dim ? c.textTertiary : c.text }}>{label}</Text>
      {error ? <Text style={{ ...type.footnote, color: c.danger }}>{error}</Text> : hint ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text> : null}
    </View>
  );
}

/** What a row's native control says while its setting is still being read: gray, in about the room the control takes. */
export function UnreadValue({ text }: { text: string }) {
  return <Unread><View style={{ minHeight: CONTROL, justifyContent: 'center', maxWidth: '50%', paddingHorizontal: space.m }}><Text numberOfLines={1} style={type.body}>{text}</Text></View></Unread>;
}
/** How tall the system draws a menu's or a time's button. */
const CONTROL = 34;

/** A row choosing one of a list: the current choice at its right, which opens the native menu with a check on it. */
export function PickerRow<T extends string | number>({ label, options, value, onChange, hint, first, disabled }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** A line under the name. */
  hint?: string;
  first?: boolean;
  disabled?: boolean;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const unread = useUnread();
  return (
    <View style={ROW}>
      {first ? null : <Divider inset={space.l} />}
      <RowLabel label={label} hint={hint} dim={disabled} />
      {unread ? <UnreadValue text={options.find((o) => o.value === value)?.label ?? ''} /> : (
      <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.accent}>
        <Picker
          label={label}
          modifiers={[pickerStyle('menu')]}
          selection={value}
          onSelectionChange={(v: T) => { if (disabled || v === value) return; haptic.select(); onChange(v); }}
        >
          {options.map((o) => <SwiftText key={String(o.value)} modifiers={[tag(o.value)]}>{o.label}</SwiftText>)}
        </Picker>
      </Host>
      )}
    </View>
  );
}

/**
 * A row with a number typed at its right edge, on the number pad. Tapping anywhere on the row
 * puts the cursor there. `error` replaces `hint` under the name, in red, while what's typed can't
 * be used. When it's written is the page's: on its Save, or when the field is left (`onEndEditing`).
 */
export function NumberRow({ label, value, onChangeText, onEndEditing, hint, error, placeholder, keyboard = 'number-pad', editable = true, autoFocus, first }: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onEndEditing?: () => void;
  hint?: string;
  error?: string;
  placeholder?: string;
  /** `numbers-and-punctuation` for a value with a dash or a mark in it (Set due date's "3-7"). */
  keyboard?: 'number-pad' | 'decimal-pad' | 'numbers-and-punctuation';
  editable?: boolean;
  /** Opens the keyboard on it when it appears, for a row shown by choosing Custom. */
  autoFocus?: boolean;
  first?: boolean;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const input = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable accessible={false} disabled={!editable} onPress={() => input.current?.focus()} style={ROW}>
      {first ? null : <Divider inset={space.l} />}
      <RowLabel label={label} hint={hint} error={error} dim={!editable} />
      <Unread>
      <TextInput
        ref={input}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onEndEditing={onEndEditing}
        editable={editable}
        autoFocus={autoFocus}
        keyboardType={keyboard}
        keyboardAppearance={dark ? 'dark' : 'light'}
        returnKeyType="done"
        autoCorrect={false}
        selectionColor={c.accent}
        placeholder={placeholder}
        placeholderTextColor={c.textTertiary}
        style={{
          ...type.body, fontVariant: ['tabular-nums'], textAlign: 'right', minWidth: 64, maxWidth: 160, minHeight: MIN_TAP,
          color: error ? c.danger : focused ? c.text : c.textSecondary,
        }}
      />
      </Unread>
    </Pressable>
  );
}

/** A row with a time of day: iOS's time button at its right, which opens its own wheels. */
export function TimeRow({ label, hour, minute, onChange, first }: { label: string; hour: number; minute: number; onChange: (hour: number, minute: number) => void; first?: boolean }) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const unread = useUnread();
  return (
    <View style={ROW}>
      {first ? null : <Divider inset={space.l} />}
      <RowLabel label={label} />
      {unread ? <UnreadValue text="10:00 AM" /> : (
      <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.accent}>
        <DatePicker
          title={label}
          selection={new Date(2000, 0, 1, hour, minute)}
          displayedComponents={['hourAndMinute']}
          modifiers={[datePickerStyle('compact'), labelsHidden()]}
          onDateChange={(d) => {
            if (d.getHours() === hour && d.getMinutes() === minute) return;
            haptic.select();
            onChange(d.getHours(), d.getMinutes());
          }}
        />
      </Host>
      )}
    </View>
  );
}

/** A row with a small count: the number, then iOS's minus and plus. */
export function StepperRow({ label, value, min, max, onChange, spoken, first }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** What VoiceOver says for the count, "3 rotating languages a day". */
  spoken: string;
  first?: boolean;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  return (
    <View style={ROW}>
      {first ? null : <Divider inset={space.l} />}
      <RowLabel label={label} />
      <Unread><Text accessibilityLabel={spoken} style={{ ...type.body, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{value}</Text></Unread>
      <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.accent}>
        <Stepper
          label={label}
          value={value}
          min={min}
          max={max}
          modifiers={[labelsHidden()]}
          onValueChange={(v) => { if (v === value) return; haptic.select(); onChange(v); }}
        />
      </Host>
    </View>
  );
}
