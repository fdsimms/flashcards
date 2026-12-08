import { ActionSheetIOS } from 'react-native';
import { tapGuard } from '../core/tapGuard';

type Options = Parameters<typeof ActionSheetIOS.showActionSheetWithOptions>[0];

const ok = tapGuard();

/**
 * `ActionSheetIOS.showActionSheetWithOptions` for a button that opens a sheet: a double tap shows
 * it once, not twice (the second would come up again after the first was answered). Every sheet in
 * the app goes through this. The window reopens as soon as the sheet is answered, so a sheet that
 * opens another from its choice is never held back.
 */
export function showActionSheet(options: Options, callback: (buttonIndex: number) => void): void {
  if (!ok()) return;
  ActionSheetIOS.showActionSheetWithOptions(options, (i) => { ok.release(); callback(i); });
}
