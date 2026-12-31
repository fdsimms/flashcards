/**
 * Where Franki's JavaScript starts. iOS can start it with no window, to run a background task
 * (plugins/withBackgroundStart.js), and then this file is all that runs: the router draws nothing until a
 * window opens, so the root layout and everything under it isn't even loaded. So a background task is
 * defined by importing its file here, not in the root layout.
 *
 * What's imported here runs with the phone locked: nothing in it may read the Keychain at import, or
 * anything there but what's saved readable while locked (`allowPassphraseInBackground`).
 */
import './src/ui/reader/episodeBackgroundTask';
// Last, as Expo Router asks of an entry file of the app's own.
import 'expo-router/entry';
