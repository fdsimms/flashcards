import { useNavigation } from 'expo-router';
import { SHEET_ROUTES } from '../homeButton';

/** Whether a page of the book can open from here: one pushed from a screen that is itself a sheet (a journal entry, Look up) isn't reliably shown, so there's no way to one there. */
export function usePagesOpen(): boolean {
  const routes = useNavigation().getState()?.routes ?? [];
  return !SHEET_ROUTES.includes(routes[routes.length - 1]?.name ?? '');
}
