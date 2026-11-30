/**
 * Whether an incoming link (`franki://wanikani`, `franki://read?language=de`) asks for a screen,
 * as opposed to just opening the app (`franki://`). `path` is what Expo Router hands
 * `redirectSystemPath`: a full URL or a bare path, with or without a query.
 */
export function linkOpensScreen(path: string): boolean {
  const withoutScheme = path.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const route = withoutScheme.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
  return route.length > 0;
}
