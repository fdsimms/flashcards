/**
 * A button's first tap after typing works. React Native counts the touches on screen, and a text field whose caret
 * moves while there is one takes the touch lock (a drag of the caret). A touch the count never saw end left it above
 * zero until the app was closed, so every bit of typing locked the field and the next tap elsewhere did nothing, with
 * no press shown: WaniKani's Check needed two taps. patches/react-native keeps the count right; this fails if the
 * patch is missing, or a React Native upgrade drops it before its own code does the same.
 */
import { describe, expect, it } from 'vitest';
import { touchScreen, View, type Bundle } from './support/touchResponder';

/** A footer as WaniKani's: the answer box and Check side by side, under a card's button. */
function screen() {
  const pressed: string[] = [];
  const button = (parent: View, name: string) => new View(parent, { onStartShouldSetResponder: () => true, onResponderGrant: () => pressed.push(name) });
  const root = new View(null);
  const row = new View(root);
  const field = new View(row, { onStartShouldSetResponder: () => true, onSelectionChangeShouldSetResponder: () => true, onResponderGrant: () => pressed.push('field') });
  return { pressed, field, check: button(row, 'check'), replaced: button(root, 'replaced') };
}

describe.each<Bundle>(['dev', 'profiling', 'prod'])('the first tap after typing (%s renderer)', (bundle) => {
  it('presses the button', () => {
    const { pressed, field, check } = screen();
    const s = touchScreen(bundle);
    s.typeIn(field);
    s.down(check);
    s.up(check);
    expect(pressed).toEqual(['check']);
  });

  it('presses it after a touch whose view left the screen before the finger did', () => {
    const { pressed, field, check, replaced } = screen();
    const s = touchScreen(bundle);
    s.down(replaced);
    s.up(null);
    // Every question typed after it, not only the next one: nothing put the count right again.
    for (let question = 0; question < 3; question++) {
      s.typeIn(field);
      s.down(check);
      s.up(check);
    }
    expect(pressed).toEqual(['replaced', 'check', 'check', 'check']);
  });

  it('presses it after two fingers on one view were cancelled at once', () => {
    const { pressed, field, check, replaced } = screen();
    const s = touchScreen(bundle);
    s.down(replaced);
    s.down(replaced, 2);
    s.cancel(replaced);
    s.typeIn(field);
    s.down(check);
    s.up(check);
    expect(pressed).toEqual(['replaced', 'check']);
  });

  it('still gives the field the lock while a finger is moving its caret', () => {
    const { pressed, field, check } = screen();
    const s = touchScreen(bundle);
    s.down(field);
    s.typeIn(field);
    s.down(check, 2);
    s.up(check, 1);
    s.up(field);
    expect(pressed).toEqual(['field']);
  });
});
