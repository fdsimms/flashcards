---
paths:
  - "src/import/**"
  - "src/core/template.ts"
  - "src/core/cards.ts"
  - "src/core/cloze.ts"
  - "src/core/html.ts"
  - "src/ui/CardWebView.tsx"
  - "src/ui/CardSide.tsx"
  - "src/core/noteIcon.ts"
  - "src/ui/NoteIcon.tsx"
  - "drawings/**"
  - "src/reader/heardSentence.ts"
  - "src/ui/useHeardSentence.ts"
  - "src/ui/AnkiTransfer.tsx"
  - "src/db/**"
  - "tests/import/**"
---

# Import and card rendering

Moved out of `CLAUDE.md`, verbatim, so it loads only with the code it governs (see "Rules that
load by path" there). A comment that cites "CLAUDE.md" for one of these sections means this file.

## Import

- **Ids are derived, never random.** A note's id comes from its source (Anki's note id, the TSV
  GUID column, or `tsv:<deck>:<entry>`), and a card's id is `<noteId>:<kind>`, so re-importing the
  same file updates rows instead of duplicating them. Any row the app writes unattended follows
  the same rule.
- **A re-import finds a note it already has even when the id differs** (`reconcileIds`): same id
  first, else the one stored note with the same note type and front field (`matchKey`), in any
  deck. Several matches means a homograph: import as new and warn, never guess. Import screens
  always pass results through it before writing.
- **Re-importing never resets a card already studied here.** The upsert only overwrites scheduling
  on a card still in state New, and never suspension, a flag or a bury: its callers (a TSV, the
  note editor) don't carry them, so overwriting them could only undo one set in Franki or Anki. An
  Anki import goes through `applyAnkiCollection`, where Anki's values win. Keep that true in both repos.
- **A card whose kind the note no longer generates is `retired`, not deleted or suspended.**
  Suspension is the user's (set in Franki or Anki) and a TSV re-import doesn't carry it, so the two
  must stay separate; retiring keeps the card's history, and turning the kind back on restores it.
- **An Anki card's `ord` is its template's position in the note type**, fixed whichever cards a
  note generates (`omnilanguageKindByOrd`). Matching it against the list of kinds a note happens to
  generate dropped the audio card's scheduling on notes with no reverse card.
- **`omnilanguageFieldNames` must match the live note type exactly** (check with AnkiMCP's
  `model_field_names`): a TSV without `#columns` is mapped by position, so a field added in Anki
  and missing here shifts every field after it.
- **A text file goes into the kept collection as Anki's own CSV import puts it there**
  (`importWordList`, `src/anki/wordListService.ts`; `importTextRows`): matched by GUID, else by the
  stripped first field within the note type, a match updated with only the fields the row gives
  (`RowGiven`), a row that changes nothing left alone, #tags included, and a missing deck made. A row
  matching a word an earlier import left in Franki only, or of a note type Anki lacks, stays in
  Franki. `make-textimport-vectors.py` holds it to what Anki writes.
- **Words an earlier import kept in Franki only move into the collection with their history**
  (`moveToAnki`, `src/anki/moveToAnki.ts`, Settings, Anki): each card's schedule as an answer writes it
  (`cardUpdate`), its past answers as review log rows at their own times (`historyRevlog`; never
  `nextRevlogId`, which would move them to now and break Stats' one-second match), today's answers in the
  decks' studied-today counts, and Franki's cards given the new Anki ids before the decks are read in
  again, so `reconcileIds` matches them by id. `moveCheck` decides what can move, for the count and the
  move alike.
- **An unreadable file is refused with the reason and what to export instead**, never parsed as
  something else and left to fail with an unrelated message (a package exported for older Anki
  versions, and a backup `.db`, on the Import screen).
- **A deck package (.apkg) is merged into the kept collection, never swapped for it**
  (`src/anki/apkgMerge.ts`, as Anki's own import does with its defaults): notes match by guid, and
  one already here takes the package's fields and tags only when the package's copy is newer and
  within the same note type, never its cards' scheduling, so a re-import of the same file changes
  nothing (the owner's choice, 28 November 2026, #1012). A card the package has for a note here and
  the collection lacks comes in, and a newer copy of a note type here replaces its styling and
  templates. The rest come in with their scheduling and review log, unsent, so they sync and go back
  to Anki like notes added here. A media file whose name a different file here has comes in renamed
  (`flag-<sha1>.svg`) and the package's notes point at it (`renameMediaRefs`). It needs a kept
  collection and Anki's collation, and is refused without either. The screen previews what it changes
  before writing anything; `make-apkg.py` and `make-apkg-update.py` check the merge against Anki's
  import of the same files.

## Card rendering

- **Omnilanguage renders natively** (`renderCard`), playing the note's recorded `Audio` file
  (`RenderedCard.audioFile`, via `expo-audio`) and falling back to TTS only when there's none or
  the file isn't on the phone; **every other note type renders its
  Anki templates** (`src/core/template.ts`) in `CardWebView`, one `t<ord>` card per Anki card.
  Template rendering follows Anki's rules where they matter: a field holding only whitespace,
  `<br>` or `<div>` is empty but an image isn't (`fieldIsEmpty`), and a cloze card's ordinal is its
  cloze number - 1.
- **The WebView loads a page written to a file, not an HTML string**, with read access to the
  documents folder and `<base href>` at the media folder. iOS's WebView only reads local files for
  a page that came from a file URL; an HTML string with a file:// baseUrl shows no images.
- **A noun's meaning → word card asks its article and the forms learned noun by noun** (`nounAnswer`,
  `src/core/nounAnswer.ts`): German the article and plural, Polish the genitive and genitive plural, Russian the
  genitive, French always un or une, Spanish, Greek and Norwegian the article, Thai the classifier counted with two (โต๊ะสองตัว, the number and classifier in the accent shade, as an article is dimmed; a noun that is its own classifier takes the number before it, สองคน, never คนสองคน). The rule is fixed
  per language and the front says it (`cue`), so the learner never needs the answer to know what's asked. Only
  Franki draws it: Anki's own template is unchanged, so AnkiMobile shows the word as before. Type it gives each form a box
  of its own under its name (`nounBoxes`; the article goes in the word's box) and checks each part
  on its own (`checkNounTyped`): a right word with a missed part outlines Hard (`nounRating`), a missed word Again.
  Thai's classifier skill cards are retired for it (`RETIRED_GROUPS`, set aside by `useSkillRelease`).
  **Both of a Thai noun's word cards also offer four classifiers to pick from before the answer** (`classifierQuestion`,
  `src/core/classifierPick.ts`; the owner's choice from a mock, 1 January 2027, over only the meaning → word card's line to
  fill in, which is easy to skip). In Review the choices replace that line. A pick never rates: a wrong one outlines Hard
  on the meaning → word card alone. อัน is never a wrong choice, and a noun that is its own classifier isn't asked.
- **A listening card 21 days or more out plays one of its note's example sentences instead of the word** (`readyForSentence`,
  `src/reader/heardSentence.ts`; 23 December 2026, the owner, from a mock), since a word is easier to catch alone than inside
  what somebody says. The card's own interval decides, never the written card's, and a miss brings the word back. Only a
  sentence whose every other word is known is used, and a card without one plays its word. **The learner still rates one word**:
  the front asks what the sentence means and says so, and the answer marks the word. The Just the word chip plays the word by itself,
  on either side. Each deck has a switch (Deck options), on by default. Franki alone does this; Anki plays the word.
  **A word that sounds like another plays the word, then a sentence** (`wordFirst`; the owner's choice, 29 December 2026,
  over the sentence alone), at any interval: the word says which one is asked about, so any sentence with it will do, known
  words or not, and the front stays as it is.

## A note's picture

- **A drawing is of exactly the word's meaning, and the owner sees it before it goes on a card** (the owner's choice, 31 December
  2026, over emoji and Tabler icons, whose picture is of whatever the set has). Words that mean the same thing share one, in every
  language: before anything is drawn, the cards are looked at for one (`sharedPictures.ts` on the phone, `franki_speech/shared_pictures.py` on the servers).
  What makes two words the same thing is in both, so change them together, with a case in `server/speech/tests/same_thing.json`. A word that means something nearer or wider gets its own: a street in town isn't a road, and a bedroom isn't a bed.
  It shows what the word means in general, not what its example sentence is about (the owner's rule).
- **A word whose numbered meanings are different things has a drawing for each**, `;` between them in one Icon, in the
  meanings' order (αγώνας: a match, a struggle). An answer shows them side by side, each over its meaning, which is where a
  missed one is marked (`PicturedSenses`; the owner's choice, 2 January 2027, over a row for each). One for every numbered
  meaning or one picture: the MCP refuses some. Shades of one idea keep one picture.
- **A verb's drawing is on a blue arrow and an adjective's on a purple tag** (`notePicture`, `SIGNS`, `src/core/noteIcon.ts`; the
  owner's choice, 31 December 2026, over the word "verb" or "adjective" under the picture, and over a small symbol in its corner),
  from the note's PartOfSpeech, wherever a note's picture shows. A noun's is on nothing. A screen that shows a note's picture gets it
  from `notePictures`, never `parsePictures` alone, or the sign is missing there.
- **A verb is the same person in a red shirt every time** (`side`, `front` and `lookAt`, `drawings/person.ts`), with someone else in
  teal, what moves in blue (`mv`, `go`), and what isn't the point in gray (`pale`). **An adjective is the thing that has it beside one
  that doesn't**, the other one without its colors (`faded`, `drawings/props.ts`), or a face. A hand big enough to see its fingers
  comes from `drawings/hands.ts`: the owner turned down two sets before it, for a boxy fist and for black lines round each finger.
- **Drawings are written in `drawings/`**, with the helpers the pictures in practice use (`src/reader/picture/ink.ts`), and
  `npm run catalog:drawings` writes the server's copy, which `tests/drawings.test.ts` checks is up to date. A note keeps the drawing
  itself, so changing one here doesn't change the cards that already have it: say so, and write those notes again.
- **A picture is a drawing in color and nothing else**: an emoji or a line icon in the field shows as no picture (`parsePicture`), and the MCP
  refuses one. A new word with no drawing of its own gets one Claude draws (`card_pictures.py`), by the same instructions the MCP's draw-a-picture guide
  gives (`server/speech/franki_speech/drawing_guide.py`): change how pictures look there, not in a prompt.
- **What a picture may be is checked in the app and on the server** (`src/core/noteIcon.ts`, `server/speech/franki_speech/icons.py`):
  the same pattern and limits, which `server/speech/tests/test_icons.py` compares. A picture the installed app can't read isn't shown at
  all, so a new kind reaches cards only after the owner has a build that draws it.
