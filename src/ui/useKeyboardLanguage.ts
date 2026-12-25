import { useCallback, useEffect, useRef } from 'react';
import { setKeyboardLanguage } from '../../modules/keyboard-language';
import { keyboardRequest } from '../core/keyboardLanguage';

/**
 * Focus handlers for a TextInput that expects `speechTag`'s language (ru-RU): while it has focus, iOS
 * opens the keyboard for that language if the person has enabled one (modules/keyboard-language).
 * Screens pass `keyboardLanguage` to kit's `TextInput` or `Field`, which call this. A language written
 * in the Latin alphabet asks for its own keyboard, then English (`keyboardRequest`). A language that
 * changes while the field has focus (Look up's Language, the next card's) changes the keyboard with it,
 * so the handlers go on the field even while it has no language, or it wouldn't know it has focus.
 */
export function useKeyboardLanguage(speechTag: string | undefined | null) {
  const language = keyboardRequest(speechTag);
  const focused = useRef(false);
  const onFocus = useCallback(() => { focused.current = true; if (language) setKeyboardLanguage(language); }, [language]);
  const onBlur = useCallback(() => { focused.current = false; if (language) setKeyboardLanguage(null); }, [language]);
  useEffect(() => {
    if (!language) return undefined;
    // Focus isn't given again when only the language changes.
    if (focused.current) setKeyboardLanguage(language);
    // A field unmounted while focused (a sheet closing) doesn't blur.
    return () => setKeyboardLanguage(null);
  }, [language]);
  return { onFocus, onBlur };
}
