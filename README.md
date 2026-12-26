# Franki

A small personal spaced-repetition app (React Native + Expo) built for language vocab and trivia, with import from Anki. The repo is still called `flashcards`; the app is Franki.

- **Scheduling:** FSRS via [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs), with each deck's FSRS weights, desired retention and daily limits carried over from Anki
- **Storage:** `expo-sqlite`, on the device only, with backup and restore through Files / iCloud Drive
- **Anki:** works on your real Anki collection, every answer written into it as Anki would. Syncs with your own Anki sync server (the one Anki on your computer and AnkiMobile sync with), or moves back and forth with AnkiMobile as a file
- **Audio:** each note's recorded audio from Anki (`expo-audio`), else `expo-speech` (on-device TTS, language picked from the note's `Language` field or deck name). Plays with the silent switch on.
- **Cards:** Omnilanguage notes render natively, playing the recording in their `Audio` field (or TTS when there's none): a front card (unless `SuppressFrontCard`), plus reverse / audio cards gated on `GenerateReverse` / `GenerateAudioCard`. Every other note type renders its own Anki templates and CSS in a WebView, with its images and sounds, one card per Anki card (cloze included).
- **Decks:** nested as in Anki. Opening a parent studies its subdecks too, within each deck's limits.

## Run it

```bash
npm install
npm run ios:device  # build and install the development build on a plugged-in iPhone (see below)
npx expo start      # serve the latest code to it
npm test            # scheduler, queue, study-day, importer, exporter and backup tests
npm run typecheck
npm run verify      # typecheck + tests, the loop to run before committing
```

## Moving between Anki and Franki

Franki works on your real Anki collection. It gets there one of two ways.

### Sync (recommended)

Run your own Anki sync server ([server/README.md](server/README.md) sets one up on a small cloud server, with HTTPS), and point Anki on your computer, AnkiMobile and Franki at it. Franki then syncs the way Anki does: when you open it, when you finish studying a deck, when you leave the app (unless you leave in the middle of studying, so Undo still works when you come back), and when you tap **Sync**. Your answers go to the server, and reviews, new notes and changes made in Anki come back, with images and sounds. Franki can't sync with AnkiWeb, whose terms allow only Anki's own apps.

New, renamed and deleted decks, deck options, note types and tags are merged the way Anki merges them. (On a build made before that was added, Franki sends its answers and then downloads the whole collection instead, so nothing is lost.) When the two collections can't be merged at all (the first sync, or after a field was added to a note type, which makes Anki upload), Franki downloads the server's, and asks first if that would lose answers given in Franki.

Settings, Sync has **Upload Franki's collection** and **Download the server's collection**, Anki's one-way sync for when you want one side to win: each replaces the other side's collection whole (images and sounds stay), after asking.

### By file

Everything happens on the phone, with AnkiMobile.

**Bring it in:** in AnkiMobile, tap the button at the bottom left of the deck list, choose **Export**, pick **Collection** with media included, and save it to Files. In Franki, tap **Settings**, then **Anki**, then **Choose file**, and pick it. Franki keeps the whole collection: every note and card with its scheduling and FSRS memory state, each deck's limits and FSRS settings, each note type's templates and styling, the images and sounds, and all of Anki's review history.

**Study in Franki.** Every answer is written into that collection the way Anki would write it.

**Send it back:** in Franki's **Anki** screen, tap **Send to Anki** and open the file in AnkiMobile (from the share sheet, or save it to Files and import it in AnkiMobile). AnkiMobile replaces its collection with this one, which now holds every answer you gave in Franki; then sync Anki as usual. The deck list says how many answers aren't in Anki yet.

One app holds the collection at a time: don't study in AnkiMobile between bringing the collection into Franki and sending it back, or those answers are replaced. Importing again into Franki warns you first if Franki has answers that haven't gone back to Anki.

Franki also imports Anki's "Notes in Plain Text" export, and other text files of notes (.txt, .tsv or .csv), separated as Anki guesses or as a `#separator` line says. With an Anki collection, the notes go into it as Anki's own import puts them there: new ones are added (and a deck the file names is made), so they sync to every device, and a row whose first field (or GUID) matches a note Anki has updates that note, keeping its progress. Notes of a note type Anki doesn't have stay in Franki only. Words imported before that change are in Franki only too, until **Move to Anki** on the Anki screen moves them, with their progress and past answers, so every device has them; a word Anki already has, or whose note type it lacks, stays, with the reason. Uses `#columns` / `#tags column` / `#deck` when present, otherwise the Omnilanguage field order in `src/import/models.ts`.

## Adding and editing notes

**Edit** while studying opens the note of the card on screen. **Browse** on the deck list lists every note, with **Add** for a new one (pick the deck and note type). Its search reads Anki's syntax (`deck:`, `tag:`, `note:`, `is:due`, `flag:1`, `added:7`, `rated:7:1`, `prop:ivl>=21`, `Front:word`, wildcards, `or`, `-` and parentheses); a plain word also matches tags and deck names, and forgives missing accents. **Select** picks several notes to act on at once, as Anki's browser does in its notes mode: Suspend or Unsuspend, add or remove tags, and under More: bury until tomorrow, flag, change deck, set due date, reposition new cards, Find and Replace and forget, or delete them. Each one is written into the Anki collection, so it syncs, and Undo takes back the last one until the next sync. The filter button makes a filtered deck from what Browse is showing.

Browse's **…** menu has Anki's upkeep tools, each showing what it would change before it changes anything:
- **Find and Replace**, on the notes Browse shows (or, from Select's More, the ones picked): in every field, one field, or the tags, with **Match case** and **Regular expression** (Anki's syntax, `$1` for a group). **Preview** lists every change, and **Replace** makes them.
- **Find Duplicates**: the notes Browse shows that have the same text in a field (formatting aside), each group listing its notes; **Tag duplicates** tags them `duplicate`, as Anki's does.
- **Tags**: every tag with how many notes have it. Tap one to browse its notes, rename it (its subtags with it) or delete it from its notes; **Clear unused tags** takes off the tag list the ones no note has.

Each is written as Anki writes it, so it syncs, and Undo takes it back.

Settings, Decks and cards, **Collection upkeep** has the rest of Anki's Tools menu:
- **Check Database** syncs, then finds and fixes problems in the collection as Anki's does (cards out of range, cards whose note or deck is gone, duplicate cards, notes with the wrong number of fields, review history out of range, ids in the future), and lists what it fixed. A fix that only a full sync can carry makes the next sync ask which collection to keep, as in Anki. A note whose note type is gone it leaves for Anki on a computer.
- **Check Media** syncs, then lists the images and sounds no note uses, which **Delete** removes here and, at their next sync, on your other devices, and the ones notes use that aren't on the phone, whose notes it can tag `missing-media`.
- **Empty Cards** lists the cards whose front would show nothing now (a reverse card after its Back was cleared, a cloze taken out) and deletes them, keeping the notes and their review history. A note whose every card is empty keeps its first. Undo takes it back.

**Filtered decks:** **New filtered deck** in the deck list's **…** menu gathers cards from any of Anki's searches into a deck of their own, as Anki's Create Filtered Deck does: one or two searches, each with a limit and one of Anki's orders, and whether answers reschedule the cards or only preview them. The search is read exactly as Anki reads it (a plain word looks in the fields only, accents and all), so the deck Franki builds is the one Anki or AnkiMobile builds when it rebuilds it. A filtered deck's menu has **Rebuild**, **Empty** (its cards go back to their own decks) and **Options**, its searches. The editor shows each field of the note type, and the note's deck, which you can change to move it. Select text in a field and tap **Bold**, **Italic** or **Underline** (again to undo), or **Plain text** to take formatting away; a field with formatting shows how it will look underneath. A line break is kept as one, and other formatting shows as HTML and is kept as it is. It says which cards the note makes, refuses one that makes none, and warns when another note of the type has the same first field. On a cloze note type, **Cloze 2** wraps the selected text in the next cloze number, and **Cloze 1 again** in the highest one used so far. Tags offer the collection's existing ones as you type. When adding, **Save and add another** keeps the editor open, and **Keep for next note** on a field carries its text over. **Delete note** removes it with its cards.

**Note types** (Settings, Decks and cards) lists the collection's note types. Open one to edit each card type's front and back template and the styling; Franki checks them as Anki does (a field the note type doesn't have, a front that shows no field) and says what to change. A change reaches Anki at the next sync, without replacing either collection. A change that would give notes a card they don't have yet is refused, since Anki would add those cards and Franki can't yet: make it in Anki.

**From another app:** select text in Safari, Notes, a subtitle app or anywhere else, tap **Share**, then **Franki**, and choose **Read it**, **Add as words**, or for a few words **Look it up**. Sharing a Safari page with nothing selected hands over the page's article. Franki opens to Your own text or Quick add with it filled in the next time you open it (a share more than an hour old waits on Today instead), and nothing is added until you add it there.

**Native recordings:** in Settings, Voices, turn on Native recordings and a word's audio becomes a native speaker's recording from Wikimedia Commons (Lingua Libre, then Wiktionary) wherever one exists, with Azure's voice where none does. Each recording's credit goes in the note's AudioCredit field, which the Omnilanguage note type needs first (ask Claude to add it with the MCP's add_field, after syncing every device). New words get one as they're added; Deck options, Native recordings does a deck's existing words, and the note editor has Another speaker and Use Azure voice.

**Start a language from zero:** an empty deck in a language Read & Listen has offers **Start from zero**. It picks the most common words first (you check them in Words to add before they're added), sets 15 new cards a day, and puts a path on Today: how the language sounds, your first 50 words, studying them, audio lessons made from them 15 at a time, and texts once you've studied about 150 words.

**Grammar book:** Practice, Grammar opens a book of the language's grammar where there is one (Polish, Thai and Russian so far), also on its deck's page. Browse it by chapter or by what you want to say, or look up a form or an ending you met ("okna", "-ach"), a small Thai word ("แล้ว") or an English one ("can"). Russian has its stress marked throughout ("молоко́"). Its tables use the words in your deck, and it works offline. Tap a word's form in a sentence to see why it has that form, or a small Thai word to see what it does there.

**Journal:** the Practice tab's **Journal** is for writing anything in the language, a paragraph or more. Claude checks it sentence by sentence: first it marks each mistake with a hint so you can fix it yourself, then shows the corrections and why. An English word in [brackets] is filled in, with Add to deck. Entries are kept, and the mistakes you keep making are counted. A case ending you get wrong comes up more in Which case (and in Today's extras), and a grammar point you're practicing isn't moved to Know it while your writing still gets it wrong. Uses Read & Listen; an entry written offline is checked once it can be reached.

**Ear training:** Ear training in Decks' ⋯ menu adds cards for naming chords and notes by ear, in a deck of their own. Each card is a step that adds one new chord or note (1, 4 and 5, then 6m, and so on). The steps are Tinpan's: 29 for chords, with inversions, 7ths, sus chords and minor keys, and 16 for notes. It plays 8 questions in different keys, and you tap what you heard on a staircase of the scale. At the end Franki outlines a rating and you choose. Chords and notes each start at the step you pick. A step starts once you know the one it builds on, so once you know the chords in the key, inversions, 7ths, sus chords and the rest go on side by side. A step comes back at least once a week, until a later one asks everything it does. The same screen (also in the deck's options) shows each group of steps, with the one you're on and how many you know.

**Look up a word:** the magnifier on Today (or Look up a word in Decks' ⋯ menu) shows a word's dictionary form, meaning, whether it's in your deck and a line from your reading that uses it, with Hear it and Add to deck. On a card drawn from an Anki template, tap a word on the answer side, or touch and hold one on the question side, for the same. Both use Read & Listen, and a word looked up before shows offline.

Changes to an Anki note go into your Anki collection as Anki would make them, so the next sync (or Send to Anki) brings them to Anki. An edit keeps every card's schedule and adds any card the note now makes; a card it no longer makes stays in Anki, as Anki keeps it. A note added to a deck Anki doesn't have stays in Franki only.

## Decks

The deck list shows every deck in your Anki collection, empty ones too (all but Anki's Default deck when it has nothing in it). **New deck**, in the **…** menu at the top right (or **Make a deck** when there are none), makes one; "::" puts it inside another, as in `Polski::Verbs`, and makes any deck above it that's missing. It also asks the language the deck's words are in (read from the name until you pick one; **No language** for trivia) and whether each word should also ask its meaning, to answer in the language. A word added to a new deck in a language is a note in that language, read aloud and shown in Practice, with no note type from Anki needed. A deck with no cards yet offers **Add words** and **Import a word list** (a .csv or .txt file with a word and its meaning on each line). A deck that isn't in an Anki collection keeps its daily limits in Franki: **Deck options** sets new cards and reviews a day. The **…** button on a deck's row opens its menu:

- **Add note** opens the note editor in that deck, which is how to fill a deck you just made.
- **Rename** renames it and every deck inside it. "::" moves it inside another deck. A name another deck has (in any capitalization) is refused, as is one inside the deck itself.
- **Deck options** opens its options, as swiping the row left does.
- **Delete** says how many cards will go, then deletes the deck, every deck inside it, their cards, and any note left with no cards. Anki keeps its Default deck: deleting it deletes what's in it and leaves it empty.

**Hold a deck and drag it** to move it. Up and down chooses where it goes; sideways chooses how deep: right puts it inside the deck above, left takes it out of the deck it's in. A line shows where it will land, and the decks inside it move with it. Moving a deck into another renames it, as Rename does. The order of decks next to each other is Franki's own: Anki lists decks by name, so AnkiMobile and Anki on the computer still show them A to Z. A deck you haven't dragged comes after the ones you have, by name. With VoiceOver, a deck's row has Move up and Move down actions.

These changes go into your Anki collection as Anki would make them, so the next sync (or Send to Anki) brings them to Anki. Without an Anki collection in Franki, a deck you make or change stays in Franki. An app built before Franki could register Anki's collation can't change Anki's decks and says so.

## Stats

**Stats** (in the **…** menu at the top of the deck list) shows today's answers, time spent, new cards and Agains; what comes due over the next 30 days, with an estimate of the new cards and returning reviews on top of it and a "What if I change my limits?" panel that tries other daily limits for each deck (it saves nothing); answers over the last 30; a calendar of the last year's answers, a square per study day, darker for more (like Anki's Calendar); cards by stage (new, learning, relearning, young, mature, suspended, buried); review cards by interval, from a day to over two years (like Anki's Card Intervals); and how often reviews were remembered, against the deck's desired retention. Pick a top-level deck at the top, or all of them. It counts your whole history from Anki, not just answers given in Franki. Tap a bar or a square to see its count.

## Backing up

Everything lives on the phone. **Backup** (in Settings) makes one file with the database and the imported images and sounds, and opens the share sheet: choose **Save to Files** to keep it in iCloud Drive. **Restore from a backup** on the same screen replaces everything with a backup's contents (it asks first). Without sync, the deck list says when you last backed up, and warns after a week. With sync on it doesn't, since your Anki server holds the collection; a backup still keeps Franki's own settings, such as progress gates.

## Studying

Tap a deck to study it with its subdecks. **Overview** in a deck's menu (a long press, or its **…** button) shows today's counts, the deck's description from Anki, its cards by state, **Unbury** while any of its cards are buried, **Custom study** and **Study**, as Anki's overview does; on a wide screen the panel beside the list shows the same. **Undo** in the top right takes back the latest thing you did, an answer, something from the menu below, or a note you edited or deleted (and the one before, and so on), and shows that card again. As in Anki, it goes back only to the last sync.

Outside studying, adding or editing a note (in the editor or **Quick add**), deleting notes or a deck, **Suspend all** or **Unsuspend all**, Browse's **Select** actions and upkeep tools, **Delete skill cards**, saving **Anki options** (with the cards a new retention rescheduled), the **Scheduling** settings, and building, rebuilding or emptying a filtered deck can be undone too. Right after one, a strip at the bottom offers **Undo**. After it fades, the **Undo** button at the top of the deck list and Browse takes back the latest change, whichever screen it was made on, and offers **Redo** for the one just undone. A deleted note comes back with its review history. Undo goes back to the last sync, and not past a change to the same cards since (an answer, say) until that is undone first.

**Accented letters** are in a bar over the keyboard wherever you type in Spanish, French, German, Polish, Norwegian, Greek or Russian, here and in Practice, so none needs a key held down. Tapping one right after the plain letter replaces it (`ataje`, then é, is `atajé`), and tapping it again adds another (`creé`). In a drill that gives a second try, an answer with only a mark off is also shown letter by letter: tap a letter to change its mark.

What you typed or said shows right under the word, with how close it was. When a language card's answer is longer than the screen, pills under the card (**Word**, **Notes**, **Examples**, **Reading** and so on) name its parts: tap one to scroll to it. They take the last answer's place, which comes back with the next question; **Undo** stays in the top right.

The button with three dots in the top right flags, buries or suspends the card on screen (or every card of its note), as in Anki. **Mark note** adds Anki's `marked` tag (Browse shows a **Marked** marker and filter), and **Replay audio** plays the side's sounds again (on the answer side, the question's first, unless the deck's options skip them). It has more:

- **Reposition** (a new card) moves it among the new cards, e.g. to 1 to study it next; **Shift others** moves the cards already there along.
- **Grade now** answers the card Again, Hard, Good or Easy without showing the answer, as Anki's does.
- **Previous card info** opens Card info for the card you just answered.
- **Whiteboard** puts a clear layer over the card to write on with a finger, e.g. a word from memory before showing the answer. The writing stays while the answer shows, to compare, and is cleared for the next card. **Undo** takes back a stroke, **Clear** wipes it, and **Done** puts it away.
- **Auto Advance** (off each time you start studying) moves on by itself, as Anki's does, with the seconds and actions set under Auto Advance in the deck's Anki options: the answer shows once the question has been up its seconds, then the card is answered Again, Hard or Good, buried, or you're reminded, once the answer has been up its seconds. With **Wait for audio** it waits for the card's sounds to finish. A chip above the card shows the seconds left, with **Stop**; leaving the app turns it off.
- **Set due date** makes the card a review due that many days from today (0 is today; a range like 3-7 picks a day in it at random). It keeps the card's FSRS memory.
- **Forget card** makes it a new card again, back in the place it had among the new cards, with its memory cleared. **Forget and reset counts** also sets its review and lapse counts to zero.
- **Card info** shows when the card was added, first and last studied, when it's due, its interval, its FSRS stability, difficulty and retrievability, its review and lapse counts, how long it takes you, and every answer in its history, including those given in Anki.

Both changes go into your Anki collection the way Anki makes them, so sync and Send to Anki carry them, and Undo takes them back the way Anki's does.

Two of your Anki settings show while you study. With **Show answer timer** on in a deck's options in Anki, Review shows how long the card has been up, stopping at its maximum answer seconds (and at the answer, with **Stop timer on answer**). A **Timebox time limit** in Anki's preferences brings an alert after that many minutes, saying how many cards you studied; **Keep studying** starts the next stretch.

**Limit cards in progress** (a deck's **Options**) works like WaniKani's Apprentice limit. A card is in progress from when you first learn it until its next review is a week or more away, which is what Guru means on WaniKani. If you forget it, or its next review comes back under a week, it counts again. With the limit on, a deck shows new cards only while fewer than the cap (100 to start) of its cards, subdecks included, are in progress, and its daily new card limit no longer applies.

**Taps and swipes** (**Settings** on the deck list) chooses what a tap on each third of the card does, on the question and on the answer, and what a swipe left or right on the answer does, as AnkiMobile's tap areas do: show the answer, a rating, Undo, Replay audio, Bury card, Flag red, Mark note, or nothing. By default a tap on the question shows the answer, a tap on the answer does nothing, and with **Swipe to answer** on (also here) the answer swipes left for Again and right for Good.

**Show intervals on answer buttons** and **Show remaining card count** (**Settings** on the deck list) hide the intervals above the answer buttons and the counts above the card, as Anki's options do, and **Flag names** gives each flag a name of your own. All three are kept in your Anki collection, so Anki and AnkiMobile follow after a sync, and the MCP calls flags by your names too.

**Answer buttons** (**Settings** on the deck list) chooses which buttons Review shows for every deck: all four as in Anki, Again, Good and Easy, or just Again and Good. Whether you remembered a card matters most to FSRS; Hard and Easy only nudge the next interval. Always press Again for a card you didn't remember. After changing how you use the buttons, run Optimize in Anki's deck options after a few weeks so the schedule learns the new habit.

## Read & Listen

Short dialogues and stories in Thai or Spanish, written from the words in your decks so that nearly every word is one you know, with a few you're learning mixed in. Tap any word for its meaning, play the text line by line at 0.7x to 1.0x (it keeps playing with the screen locked), and rate it at the end so the next one is easier or harder. Reading never answers or adds cards.

**Practice what you just studied:** when you finish a Thai or Spanish deck, **Read a text with these words** writes a text with the words you just reviewed and opens it. **Add words to your deck:** words you mark as unknown while reading are listed under **Marked words**, where **Add to deck** opens a new note with the word and its meaning filled in. Nothing is added until you save it, and at most 10 a day, so your reviews stay manageable. Which deck each language's words come from is a setting on the Read & Listen screen.

The texts are written by Read & Listen's server, which runs beside your Anki sync server (`server/README.md`, Read & Listen) and uses Claude and Azure's voices. Once it's running, turn it on in **Settings**, **Reading and listening**, **Server**, with its passphrase; the **Read** and **Listen** tabs then appear. Sync has to be set up first, since the server is at the same address.

## WaniKani

Your WaniKani reviews and lessons as one more deck, above the Anki decks: reviews up now count as due and today's lessons as new, in the deck list's totals too. Answers go to WaniKani, which does the scheduling, so your progress is the same on wanikani.com. Turn it on in **Settings**, **WaniKani**, with an API token from wanikani.com (Settings, API Tokens) that has **reviews:create** and **assignments:start** checked.

**Answers** are typed as on WaniKani (romaji turns into kana for a reading; small typos in a meaning are allowed, and your own synonyms count), or shown and rated Again or Good. Meaning and reading can be asked as two questions or one. A missed question comes back later in the session, and the item goes to WaniKani once both are right, with how many times each was missed. When a typed answer is marked wrong, **Mark as correct** counts it as right instead. **Ask later** (the menu at the top right, before you answer) moves the question to the back of the current pile without counting a miss. **Undo** takes back answers until the next item is sent; the latest finished item is held until you answer the next card or leave. Answers given offline are kept and sent once WaniKani can be reached.

**Lessons** come after the reviews, up to the lessons per day in WaniKani's options (lessons done on wanikani.com that day count too), in batches the size of your WaniKani lesson batch setting. Each item of a batch is shown with its mnemonics, then the batch is quizzed, and an item starts on WaniKani once its quiz answers are right. Quiz misses are asked again but don't count against it, as on WaniKani.

**Stats** counts WaniKani answers given in Franki with the rest, and the **WaniKani** chip shows them alone (answers given on wanikani.com aren't included).

**Production cards:** when a WaniKani word reaches Guru, Franki adds an English to Japanese card for it to your Anki deck (an Omnilanguage note with only the Reverse card, with WaniKani's recording and an example sentence, tagged `wanikani`). These are ordinary Anki cards, scheduled by FSRS and synced like the rest; WaniKani never sees them. WaniKani's recordings are quieter than the rest, so with the server's MCP on, each is raised to the same loudness within about an hour of its card's first sync. The deck is chosen in WaniKani's options (the deck named 日本語 to start).

## Installing on your iPhone

Everything builds on your Mac; nothing is built on Expo's servers. You need a Mac with **Xcode** (open it once so it installs the iOS components, then add your Apple ID under **Settings > Accounts**), **CocoaPods** and **fastlane** (`brew install cocoapods fastlane`), and a paid Apple Developer account. The app doesn't use Expo Go. The bundle identifier is `com.fdsimms.franki` (`app.json`); once the first build is on App Store Connect it can't change without starting over as a new app.

### For trying changes: a development build

Plug the iPhone into the Mac, turn on **Settings > Privacy & Security > Developer Mode** on it (iOS asks you to restart), then:

```bash
npm run ios:device      # npx expo run:ios --device: builds in Xcode, installs on the phone, starts the dev server
```

The first time, it asks you to pick the iPhone and your developer team for signing. After that, code changes reload on the phone as you save. Run it again only when a native dependency changes (a new `expo-*` package with native code, or `app.json`'s plugins); otherwise `npx expo start` is enough to reconnect.

### For everyday use: TestFlight

Once:

```bash
npx eas-cli@latest login     # a free Expo account: it keeps your signing certificate and build number
npx eas-cli@latest init      # links the project and adds its id to app.json (commit that)
```

Each release:

```bash
npm run build:ios            # eas build --local: the full release build, run on this Mac; writes the .ipa to ~/Builds as <date>_<time>_franki.ipa
```

The first time, it asks to sign in to your Apple account and creates the distribution certificate and provisioning profile. Answer that the app doesn't use non-exempt encryption. The build number goes up by itself on every build.

Then upload the `.ipa`, either way:

- `npx eas-cli@latest submit --platform ios --path <the .ipa>` (uploads through Expo, and the first time creates the app on App Store Connect for you), or
- Apple's **Transporter** app (Mac App Store): drag the `.ipa` in and click **Deliver**. For this route, first create the app in App Store Connect yourself: **Apps > + > New App**, with the bundle id `com.fdsimms.franki`.

If App Store Connect says the name "Franki" is taken, register it as something like "Franki Flashcards"; the home screen still shows "Franki". Apple processes an upload in 10 to 30 minutes. Then add yourself to an internal testing group in App Store Connect's **TestFlight** tab and install from the TestFlight app. TestFlight builds stop working 90 days after upload, so upload a fresh one before then.

## Layout

```
src/core     types, FSRS wrapper, queue, deck tree, study day, card rendering, Anki templates,
             session bookkeeping, config, kana input (pure TS, unit-tested)
src/import   TSV + Anki JSON importers, re-import matching
src/db       Repo interface, in-memory repo (tests), SQLite repo (app), backup planning
src/media    the images and sounds folder
src/app      the routes (Expo Router)
src/ui       deck list, review, import, backup and Read & Listen screens, the card WebView
src/reader   Read & Listen: its server's API, the reading session, playback
src/wanikani WaniKani: its API, the study session, answer checking, production cards
src/anki     Anki collection packages: reading, writing answers back, packing; sync/ talks to an Anki sync server
modules/     anki-unicase: Anki's text ordering for the phone's SQLite, so sync can write Anki's decks and note types
targets/     the iOS extensions added at prebuild by plugins/: the listening Live Activity, and the share
             extension (Franki in another app's share sheet)
server/      a ready-to-run Anki sync server (Docker, with HTTPS from Caddy), the MCP for Claude, and
             Read & Listen's server
docs/        Read & Listen's design
tests/       vitest, mirroring src/; tests/fixtures/anki holds a collection and package Anki wrote
```

Studying several languages at once? Settings, Decks and cards, **Languages** sets each one to **Learning** or **Maintaining**. Maintaining stops a language's new cards, new skill cards and daily reading tasks, keeps its reviews as they are, and brings an easy text to listen to every two weeks in Today's plan. The page shows what each language took last week, and you can switch back at any time.

The study day starts at 4 AM, as in Anki, so a late-night session counts toward the day before. Settings, Decks and cards, **Scheduling** changes that hour and the rest of Anki's collection-wide scheduling preferences: the learn ahead limit, the session time limit, whether new cards count toward the review limit, whether parent decks' limits apply, and the load balancer. They're written into the Anki collection, so every device follows after a sync. A deck's **Anki options** (in Deck options) lists Anki's groups of deck options, each on a page of its own with its own **Save**: daily limits, **This deck only** (the deck's own limits and desired retention, and limits for today only), steps, scheduling, burying, leeches, easy days, audio and the answer timer, Auto Advance, and display order. Every group but This deck only changes the preset, so every deck that uses it, and the list says which decks those are. Its **Preset** row opens the deck's presets: tap one to move the deck to it, or use the **…** menu for **New preset**, **Clone**, **Rename**, **Use for subdecks** (Anki's "Save to all subdecks") and **Remove**. When a move gives cards other FSRS weights or another retention, their memory states are worked out again from their reviews, as Anki does, and Franki asks whether to reschedule them. Removing a preset moves its decks to Default and, as in Anki, can only reach your other devices by replacing their collection, so Franki says how first. Scheduling's **Optimize** fits the preset's FSRS weights to its reviews, and **Evaluate** says how well the current ones fit (log loss and RMSE). Both run on your sync server with Anki's own optimizer (it needs the server's MCP), and new weights are applied only when you tap Apply, which also asks whether to reschedule. Saving a new desired retention asks whether to reschedule the cards it reaches, as Anki's "Reschedule cards on change" does. Rules for working in the repo are in `CLAUDE.md`.

## Not built yet

Changing a note's type, and adding, renaming or removing a note type's fields or card types (do these in Anki and sync). Making Image Occlusion notes (Image Occlusion cards made in Anki study as they do there), and LaTeX in cards (MathJax works). Browse's search refuses `re:`, `dupe:`, `nc:`, `introduced:`, `card:` and Anki's id searches (and `prop:ease`, `resched:` and the kinds of `is:buried`, which only a filtered deck reads), and it has no cards view. Adding pictures or your own recordings to a note in the editor.
