---
paths:
  - "src/ui/**"
  - "src/app/**"
---

# Screens and styling

Moved out of `CLAUDE.md`, verbatim, so it loads only with the code it governs (see "Rules that
load by path" there). A comment that cites "CLAUDE.md" for one of these sections means this file.

## Screens and styling

- **Build screens from `src/ui/kit.tsx`** (`Screen`, `Group`, `NavRow`, `Button`, `Card`, `Help`,
  `MessageList`) before styling a `Pressable` or a box by hand, so a row or a button
  looks the same everywhere. Icons are SF Symbols (`Icon`), never a text glyph or an emoji (`›`, `✓`,
  `🔊`), which draw at the wrong weight and size next to the system's. A button or chip is a
  `Tappable`, not a hand-styled `Pressable`, so it gives under the finger, and a tap gives back a
  haptic (`haptic`). Text is kit's `Text` and a field kit's `TextInput`, never react-native's: they
  give Thai the room a `type.*` style lacks, or tone marks and lower vowels are clipped
  (`tests/noBareText.test.ts`). A field typed in a known language passes `keyboardLanguage`, which
  opens that keyboard, puts the language's marked letters in a bar over it (`src/ui/AccentBar.tsx`: always
  the whole set, since one that follows the question gives the answer away) and gives a Thai field its room
  before the first letter, so the box doesn't grow.
- **A typing box keeps its keyboard only while iOS keeps the same native view, editable.** One that should stay up takes
  `locked` (not `editable={false}`) and `submitBehavior="submit"`. A `View` around it whose `opacity` or `pointerEvents`
  changes takes `collapsable={false}`: React Native leaves out a view that draws nothing, and adding it moves the box.
- **No button is words alone** (the owner's choice, 22 December 2026): words with nothing behind them
  don't read as something to press. A small action is kit's `TextButton` (gold words on a faint gold
  pill, `destructive` for taking something away), a larger one `Button`, never a `Tappable` around a
  bare `Text`. The reader's per-line `LineLink` is a smaller gray pill. A pill or small button styled by hand is filled with `controlFill(c)`, never `c.fill`: on the paper `fill` is opaque and boxes are drawn in it, so the button vanishes inside one. A link stays words: one that
  opens a place (with a chevron, or naming the source) or a timestamp that jumps to its time.
- **A row or tile a screen builds from a raw `Pressable` is a `HoverPressable`** (`src/ui/hover.tsx`), so it gets the iPad and Mac pointer effect: `highlight` for a row (the default), `hover="lift"` for a tile or a choice button. The `kit.tsx` controls already have it. Leave a plain `Pressable` where an effect would be noise: a backdrop that dismisses, a tap anywhere on a card to reveal it, a word in a sentence, a chart bar.
- **The header is the native stack's, never drawn by a screen.** `Screen` sets the title and
  header buttons; a ScrollView directly inside it takes `contentInsetAdjustmentBehavior="automatic"`
  so the large title collapses. Never pad a screen's top or bottom by a fixed number: the status
  bar and Dynamic Island differ by iPhone, and a hard-coded 56 put headers under them.
- **A header item is a `Stack.Toolbar.Button` or `Menu`, never a component of your own.** `Stack.Toolbar` drops any other child without an error, so `<ReviewMenu />` left Review's whole menu off the header. Build it in a plain function called inside the toolbar (`reviewMenu(props)`), or let a component return its own `<Stack.Toolbar placement>` (`LessonLanguageMenu`). `tests/noCustomToolbarChildren.test.ts` fails the build on one.
- **A screen that re-renders often (each keystroke, each answer, each line played) builds its toolbar with `steadyBuild`** (`src/core/steady.ts`; Review, the reader). A new `Stack.Toolbar` each render makes the navigator rebuild the native header, every menu item, before the frame is drawn, which held up Show answer. The tab screens count too (Today, Decks, Practice, Read, Listen): they stay mounted under every pushed screen and re-render on each change to `useApp()`'s value, so an inline toolbar there slows every push over them.
- **Work that reads the whole collection while a review is open runs in slices** (`inSlices`, `src/core/slices.ts`): written as a
  generator that yields between cards, with the thread handed back every few milliseconds. Run in one go, a tap on Show answer
  waits for all of it. Answers land while it runs, so what it writes goes through `useSessionNow`, which leaves out a card
  answered since it was read. What it saved goes into the open session through `useSavedCards`, never `setCards` alone: that
  builds the queue in slices first (`sessionBuildSteps`, `src/core/sessionBuild.ts`), or the cards coming in hold up the first card.
- **Nothing counts the decks again while a card is up** (`cardUp`, `src/core/cardUp.ts`). Work nobody is waiting for (a sync landing,
  a goal tuned, a tab coming into view) asks for `recount` from `useApp()`, which waits until the review is over; a screen that has just
  changed something asks for `refresh`, which counts at once. A new screen that asks cards one after another raises the hold with `useCardUp`.
  A daily goal is still tuned during a review, in slices: tuned after answers were given, it would allow no more new cards that day.
- **An index over every word that a review or the deck list reads is kept until a word changes** (`keptFor`, `src/core/keptIndex.ts`;
  `firstWords` in `src/tools/firstWords.ts` for the ones that read cards too). Worked out in a `useMemo` alone, it's built again each time Review
  opens and each time a skill card is released, which is during the first cards. What it reads that isn't a note has to be compared as well, or clear it.
- **Pulling a tab down opens the search** (`usePullToSearch`, `src/ui/spotlight/`), on all five tabs; a tab never pulls to sync or reload, which its header's sync button and the reload on focus do. Something new to find is a builder in `src/core/spotlightItems.ts`.
- **A sheet opens from a screen, never from over something else.** iOS won't present a sheet while an RN `Modal` is up (a word popup), so close the modal first, then push (`GlossPopover`'s How it's said). A full screen pushed from inside a `formSheet` isn't reliably shown over the screen beneath it, so a sheet that leads to a screen closes itself first (`router.back()`, then `push`), and leaves that link out when it opened over another sheet, which the route tells from `SHEET_ROUTES` (the `ipa` route).
- **A sentence in the language being learned, shown once it's answered or as an example or a correction, is drawn with `TapSentence`** (`src/ui/TapSentence.tsx`), so a word in it that isn't in the deck can be added. So is a line the other person says in a conversation (`TheirWords.tsx`), once its text shows. A sentence still asking for its answer stays plain, or its words give the answer away.
- **A sound a screen starts waits for `useOutputWake` first** (`src/ui/useOutputWake.ts`): Bluetooth headphones that have been quiet lose the first half second of it, all of a word. The same wait closes an open microphone first (`src/core/micHold.ts`), since leaving record mode under a playing sound cuts off its start. A sound that follows straight on from another doesn't wait. `tests/noUnwokenPlay.test.ts` fails the build on a file that plays without it.
- **A line a screen writes itself is said with `useRecordedVoice`** (`src/ui/useRecordedVoice.ts`): the language's Azure voice, recorded
  the first time, or the phone's where there's none. `usePhoneSpeech` alone is for a word tapped in a text (`useWordAudio`), a card
  with no recording and Anki's `{{tts:}}` tags.
- **Every screen is on the card table.** Its route wraps it in `OnTable`, or in `OnPaper` when it comes up as
  a sheet (`src/ui/look.tsx`). A page that scrolls uses `SheetScroll` (`src/ui/SheetScroll.tsx`), with the one
  thing to do next on a `CardStack` as its `top`, and `sheetFooter` for its buttons; a sheet pads its content by
  `SHEET_PAD`. Rows and fields lie straight on the paper: a `Card` there is only for something set apart (a
  preview, a sample). A component that calls `sheetFooter`, or draws its own words inside `SheetScroll`,
  takes its colors from `usePaper()`, since `useTheme()` in it still gives the table's.
- **Every color, gap, corner and text size comes from `src/ui/theme.ts`** (`useTheme()`, `space`,
  `radius`, `type`). `tests/noRawColors.test.ts` fails the build on a hex color in a screen; add a
  token with a light and a dark value instead. Text grows with the system text size, so a box
  holding text gets padding or a `minHeight`, never a fixed `height`. Words take the ink tokens,
  not the fills: `goodInk`, `danger` or `warningInk` rather than a rating color
  (`tests/noRatingColorText.test.ts`), and `accentInk` for gold text on `accentFill`.
- **A border that marks a state keeps one width in every state**, clear when off, so picking or answering doesn't shift the box's text. A quiz's answer choice spreads `answerLook` (`kit.tsx`), which does this. `tests/noShiftingBorder.test.ts` fails the build on a `borderWidth` chosen by a condition outside its list.
- **A card's or a button's edge is a `Backing`, and a box rounded on one side only a `HalfRound`** (`src/ui/shapes.tsx`), never a `boxShadow` or a corner radius of its own: React Native draws both through a mask, which iOS renders off screen on every frame, so a list with a few in each row doesn't scroll smoothly. A box with a `Backing` spreads `backed` and has no color of its own. `tests/noMaskedShapes.test.ts` fails the build on either.
- **A reading drawn as a bar is `Meter`, and a failure is `ErrorNote`** (both `kit.tsx`), never a hand-built bar or a bare red line; a red line is for what to fix in what was typed. `tests/noHandBuiltMeter.test.ts` and `tests/noBareFailureLine.test.ts` fail the build on either.
- **While a screen loads it shows its own rows and cards, given sample words, inside `Ghost`** (`src/ui/Ghost.tsx`; the words
  are `ghostWords`, `src/core/ghost.ts`), never gray bars drawn beside the row they stand for or a spinner in the middle of the
  page: the same components are the right height at any text size, so nothing moves when the content arrives, and a row that
  changes changes its skeleton with it. What's already known is `Real`, a button that can't work yet `Waiting`, and a page of
  settings a `Form`, where only the values are gray. `Loading` (`kit.tsx`) is for a failure, with Try again, and for work with
  no shape to draw (checking media, transcribing).
- **Romanization in a skill drill or a Practice tool waits for a tap** (`src/ui/Romanization.tsx`): wrap the line in `RomanOnly` (or read `useRomanShown`) and give the screen a `RomanizationButton`, so Settings, Show romanization and translation decides. It stays in view only where it is the answer being checked (the Script drill) or the choice itself (Hearing sounds).
- **Mock up a proposed UI change before building it, so the owner can see it.** There are no
  screen tests and no renderer, so a description in prose isn't something they can react to. For a
  new screen, a layout change or a change to how a card or row is presented, send a small HTML
  mock as a file in the chat (dark and light, at phone width, with the real strings from the screenshot or
  the code) and ask which direction to take. Don't publish it as an Artifact unless they ask
  (the owner's choice, 30 December 2026, over publishing an Artifact: the account ran out of room for them). Use the values from `src/ui/theme.ts` so the mock
  looks like the app, and for a choice between layouts show the options side by side. Build in
  the app only after they've picked. Skip it for a change too small to need one (a label, a
  spacing value, a color token). It covers how a screen moves and responds too (an animation, a
  swipe, a native control): where a mock can't show the change, describe each one in a line and
  ask before building, and keep one change in feel per PR, so a rejected one doesn't take the rest
  with it. The PR body says `Mock: <shown and picked>` or `Mock: skipped, <why>`.
- **Check a layout change at 320 points, at 390, on an iPad and with large text, in light and dark**, and say in the PR which were
  checked.

## Settings

- **Every setting is reachable from Settings and from its own page's gear.** `src/core/settingsPages.ts` lists the pages (one per tab) and one entry per setting, which is what Settings' search reads; `src/ui/SettingsPage.tsx` holds a page's rows, `src/app/settings-page.tsx` (`?page=lessons`) opens it, and each tab's header has the same `gearshape` button pushing it. A setting added to a page or to Settings gets an entry there, and a control that belongs to one tab (Lessons' narrator) lives on that tab's settings page, not on the tab. Search opens the setting's screen with its entry's id, and the screen scrolls to the row wrapped in `SettingAnchor` with that id and tints it briefly (`src/ui/settingFocus.tsx`; `row` for one row inside a `Group`): a setting with no screen of its own, or one sharing a screen with others, gets one (`tests/settingAnchors.test.ts`).

## Audio

Moved out of `CLAUDE.md`, verbatim.

**Something that plays on with the screen locked sets its session with `listen`** (`src/ui/listeningAudio.ts`), never
`setAudioModeAsync`: the mode is one for the whole app, and `idleMode()` answers with the listener's until
`stopListening`, so a card's or a word's sound doesn't switch background playing off.

**Audio plays with the silent switch on** (`idleMode()` in `src/ui/listeningAudio.ts`, set at launch by
`src/ui/useSilentSwitchAudio.ts` and by Review's `useReviewSound`): iOS otherwise mutes an app's recordings, TTS and WebView audio alike, which made every
play button look broken. Settings, Voices, Mute in Silent Mode (`src/ui/soundPrefs.ts`, off by default) lets iOS
mute it after all, so every session that isn't listening comes from `idleMode()`, read at each call, never a
`{ playsInSilentMode: true }` written out; Read & Listen's `LISTENING_MODE` ignores it. A mode that records sets
`playsInSilentMode: true` itself, since expo-audio refuses to record in a session that follows the switch. `expo-audio`'s config plugin asks for the microphone only for Record
yourself (`useSelfRecording`) and an audio lesson's turns (`useLessonTurns`): a take of your own
voice to play next to a card's, a line's or a lesson's recording, kept in the caches folder until
you move on and never saved or synced, and never sent anywhere (a scoring feature was tried and
removed; `architecture.md`, Speaking). A take plays from a copy raised to the recordings' loudness (`src/ui/levelTake.ts`), and
a recognizer that keeps one never uses iOS's measurement mode, which records far too quietly. The session allows recording only while a take is made,
since iOS's play-and-record category puts Bluetooth headphones into call quality; the one exception
is a lesson with a microphone setting on, which keeps it for the whole lesson because iOS won't
start a recording in the background, and Settings, Audio lessons says so. The plugin also allows background audio, which only Read & Listen's
reader turns on, while it's open (`shouldPlayInBackground`), so listening goes on with the screen locked.
