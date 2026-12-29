import { View, type KeyboardTypeOptions, type TextInputInstance } from 'react-native';
import { Button, Field } from './kit';
import { space } from './theme';

/**
 * A typed drill question's footer: the answer box, with Check or Next beside it. The one box stays
 * on screen from a question through its answer and into the next, since iOS drops the keyboard when
 * a box unmounts or stops being editable. So once checked it only ignores typing (the text is what
 * was typed, tinted by the verdict), and return goes on, as on WaniKani.
 */
export function DrillAnswerRow({ input, value, onChangeText, verdict, onSubmit, button, compact = false, label, placeholder, keyboardLanguage, keyboardType, warn, marking }: {
  input: React.Ref<TextInputInstance>;
  value: string;
  onChangeText: (text: string) => void;
  /** Set once the answer is checked. */
  verdict?: 'good' | 'near' | 'bad';
  /** The keyboard's return key: checks, then goes on. */
  onSubmit: () => void;
  /** The button beside the box, left out where the return key is enough. */
  button?: { label: string; onPress: () => void; disabled?: boolean };
  compact?: boolean;
  label: string;
  placeholder: string;
  keyboardLanguage?: string;
  keyboardType?: KeyboardTypeOptions;
  warn?: boolean;
  marking?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s }}>
      <View style={{ flex: 1 }}>
        <Field
          ref={input}
          label={label}
          compact={compact}
          besideButton={!!button}
          placeholder={placeholder}
          value={value}
          onChangeText={onChangeText}
          locked={!!verdict}
          tone={verdict}
          warn={warn}
          marking={marking}
          onSubmitEditing={onSubmit}
          keyboardLanguage={keyboardLanguage}
          keyboardType={keyboardType}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          // On a number pad, which has no return key, this adds a floating Done bar over the screen. The button does its job.
          returnKeyType={keyboardType === 'number-pad' ? undefined : 'done'}
          submitBehavior="submit"
        />
      </View>
      {button ? <Button label={button.label} disabled={button.disabled} onPress={button.onPress} /> : null}
    </View>
  );
}
